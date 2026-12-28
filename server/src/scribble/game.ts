import { randomInt } from "node:crypto";
import type { Language } from "../geobingo/words.ts";
import type { Person } from "../rooms.ts";
import type { ChatLine, Op, Phase, State } from "./protocol.ts";
import { splitWords, type ScribbleSettings } from "./settings.ts";
import type { Word } from "./words.ts";

/** All times in milliseconds. */
export const TIMING = {
  round: 2000,
  choosing: 15_000,
  /** One second of drawing time. */
  second: 1000,
  reveal: 5000,
  end: 8000,
  /** How long someone may be offline, for example to reload, before the game goes on without them. */
  away: 8000,
  /** How long someone may take to open the game. */
  arrive: 15_000,
  /** How long the game goes on with fewer than two players. */
  alone: 10_000,
};
export type Timing = typeof TIMING;

const MAX_NUMBERS = 100_000;
const LETTER = /[\p{L}\p{N}]/u;

type Player = Person & {
  score: number;
  online: boolean;
  /** Offline for so long that nobody waits for them. */
  absent: boolean;
  timer?: NodeJS.Timeout | undefined;
  /** The last round in which they drew. */
  drew: number;
};
type Deps = {
  words: Word[];
  timing: Timing;
  send(id: string, event: "state" | "chat" | "canvas" | "draw" | "undo", data?: unknown): void;
  /** Returns whether the player was removed. */
  kick(id: string): boolean;
  /** The game is over by itself, after the winners were shown. */
  ended(): void;
};

const roundTo5 = (n: number) => Math.round(n / 5) * 5;

function shuffled<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

// --- Comparing words ---

const simplify = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").replace(/['’`´]/g, "").replace(/[\s\-–+]+/g, " ").trim() || text.trim();
/** The ways to write a text: "Bär" is "bar" and "baer". */
function spellings(text: string): string[] {
  const lower = text.normalize("NFC").toLowerCase().replaceAll("ß", "ss");
  return [simplify(lower), simplify(lower.replace(/[äöü]/g, (c) => ({ ä: "ae", ö: "oe", ü: "ue" })[c]!))];
}
/** Whether one typed, missing, extra or wrong letter is the only difference. */
function oneApart(a: string, b: string): boolean {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (long.length - short.length > 1) return false;
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  return short.slice(short.length === long.length ? i + 1 : i) === long.slice(i + 1);
}
export function compare(guess: string, word: string): "right" | "close" | "wrong" {
  const words = spellings(word);
  const guesses = spellings(guess);
  if (guesses.some((g) => words.includes(g))) return "right";
  return guesses.some((g) => words.some((w) => w.length >= 3 && oneApart(g, w))) ? "close" : "wrong";
}

/** Hands out words in random order. */
class Deck {
  #all: string[];
  #pool: string[];
  readonly drawn = new Set<string>();

  constructor(words: Iterable<string>) {
    this.#all = [...new Map([...words].map((word) => [word.toLowerCase(), word])).values()];
    this.#pool = shuffled(this.#all);
  }

  /** A word that is not in `skip`. When none are left, `refill` brings them back, unpicked ones first. */
  next(skip: Set<string>, refill: boolean): string | undefined {
    for (;;) {
      const word = this.#pool.pop();
      if (word !== undefined) {
        if (!skip.has(word)) return word;
        continue;
      }
      if (!refill) return;
      refill = false;
      const free = this.#all.filter((w) => !skip.has(w));
      const fresh = free.filter((w) => !this.drawn.has(w));
      this.#pool = shuffled(fresh.length ? fresh : free);
    }
  }
}

export default class Game {
  readonly players: Player[] = [];
  /** People who left. They get their points back when they return. */
  readonly #left = new Map<string, Player>();
  readonly #kicked = new Set<string>();
  readonly #settings: ScribbleSettings;
  readonly #deps: Deps;
  readonly #own: Deck;
  readonly #list: Deck;
  host: string;

  phase: Phase = "round";
  #round = 1;
  #endsAt = 0;
  #timer: NodeJS.Timeout | undefined;
  #aloneTimer: NodeJS.Timeout | undefined;
  #hintTimers: NodeJS.Timeout[] = [];
  #closed = false;

  // This turn
  #drawer: string | null = null;
  #choices: string[] = [];
  #word = "";
  #shown = new Set<number>();
  #gains = new Map<string, number>();
  #rated = new Set<string>();
  #result: State["result"];
  #canvas: Op[] = [];
  #numbers = 0;
  readonly #votes = new Map<string, Set<string>>();

  constructor(people: Person[], host: string, language: Language, settings: ScribbleSettings, deps: Deps) {
    this.host = host;
    this.#settings = { ...settings };
    this.#deps = deps;
    this.#own = new Deck(splitWords(settings.ownWords));
    this.#list = new Deck(deps.words.map((word) => word[language]));
    for (const person of people) this.#add(person, false);
    this.#startRound();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearTimeout(this.#aloneTimer);
    this.#hintTimers.forEach(clearTimeout);
    for (const player of this.players) clearTimeout(player.timer);
  }

  points(): Record<string, number> {
    return Object.fromEntries([...this.#left.values(), ...this.players].map(({ id, score }) => [id, score]));
  }

  #player = (id: string | null) => this.players.find((player) => player.id === id);

  // --- People ---

  #add(person: Person, connected: boolean): Player {
    const old = this.#left.get(person.id);
    this.#left.delete(person.id);
    const player: Player = { score: 0, drew: 0, ...old, id: person.id, name: person.name, avatar: person.avatar, online: true, absent: false };
    this.players.push(player);
    if (!connected) {
      player.timer = setTimeout(() => {
        player.online = false;
        this.#giveUpOn(player);
      }, this.#deps.timing.arrive);
    }
    return player;
  }

  /** `connected`: whether they have the game open already. */
  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    const { name, id } = this.#add(person, connected);
    this.#say({ kind: "join", id, name, text: `${name} joined the game!` });
    this.#countPeople();
    this.#update();
  }

  rename({ id, name, avatar }: Person): void {
    const player = this.#player(id);
    if (!player) return;
    Object.assign(player, { name, avatar });
    this.#update();
  }

  leave(id: string): void {
    const player = this.#player(id);
    if (!player) return;
    clearTimeout(player.timer);
    this.players.splice(this.players.indexOf(player), 1);
    this.#left.set(id, player);
    this.#votes.delete(id);
    for (const voters of this.#votes.values()) voters.delete(id);
    const { name } = player;
    this.#say({ kind: "leave", id, name, text: this.#kicked.delete(id) ? `${name} was kicked!` : `${name} left the game!` });
    this.#countPeople();
    this.#goOnWithout(id);
    this.#update();
  }

  kick(id: string): void {
    if (this.#player(id)) this.#kicked.add(id);
    this.leave(id);
  }

  setHost(id: string): void {
    this.host = id;
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    clearTimeout(player.timer);
    player.online = online;
    if (online) player.absent = false;
    else player.timer = setTimeout(() => this.#giveUpOn(player), this.#deps.timing.away);
    this.#countPeople();
    this.#update();
  }

  #giveUpOn(player: Player): void {
    player.absent = true;
    this.#countPeople();
    this.#goOnWithout(player.id);
    this.#update();
  }

  /** Ends the turn if it was only waiting for this person. */
  #goOnWithout(id: string): void {
    if (id === this.#drawer) {
      if (this.phase === "choosing") this.#nextTurn();
      else if (this.phase === "drawing") this.#reveal("left");
    } else this.#checkGuessed();
  }

  #countPeople(): void {
    const enough = this.players.filter((player) => player.online).length >= 2;
    if (enough || this.phase === "end") {
      clearTimeout(this.#aloneTimer);
      this.#aloneTimer = undefined;
    } else {
      this.#aloneTimer ??= setTimeout(() => this.#finish(), this.#deps.timing.alone);
    }
  }

  // --- Rounds and turns ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    this.#hintTimers.forEach(clearTimeout);
    this.#hintTimers = [];
    if (this.#closed) return;
    this.phase = phase;
    this.#endsAt = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
  }

  #startRound(): void {
    this.#drawer = null;
    this.#enter("round", this.#deps.timing.round, () => this.#nextTurn());
    this.#update();
  }

  #nextTurn(): void {
    const drawer = this.players.find((player) => player.drew < this.#round && !player.absent);
    if (!drawer) {
      if (this.#round >= this.#settings.rounds) return this.#finish();
      this.#round += 1;
      return this.#startRound();
    }
    drawer.drew = this.#round;
    this.#drawer = drawer.id;
    this.#word = "";
    this.#shown.clear();
    this.#gains.clear();
    this.#rated.clear();
    this.#result = undefined;
    this.#canvas = [];
    this.#numbers = 0;
    this.#choices = this.#pickChoices();
    this.#enter("choosing", this.#deps.timing.choosing, () => this.#draw(randomInt(this.#choices.length)));
    this.#toAll("canvas", []);
    this.#update();
  }

  #pickChoices(): string[] {
    const { choices, mode, ownWordsOnly, ownWords } = this.#settings;
    const taken = new Set<string>();
    const onlyOwn = ownWordsOnly && Boolean(ownWords);
    const next = () => {
      const word = onlyOwn
        ? this.#own.next(taken, true)
        : (randomInt(2) ? this.#own.next(taken, false) : undefined) ?? this.#list.next(taken, true);
      if (word) taken.add(word);
      return word;
    };
    const picked: string[] = [];
    while (picked.length < choices) {
      const parts = [next(), mode === "combination" ? next() : undefined].filter((word) => word !== undefined);
      if (!parts.length) break;
      picked.push(parts.join(" + "));
    }
    return picked;
  }

  choose(id: string, index: number): void {
    if (this.phase === "choosing" && id === this.#drawer && this.#choices[index]) this.#draw(index);
  }

  #draw(index: number): void {
    this.#word = this.#choices[index]!.normalize("NFC");
    for (const part of this.#choices[index]!.split(" + ")) {
      this.#own.drawn.add(part);
      this.#list.drawn.add(part);
    }
    this.#choices = [];
    const ms = this.#settings.seconds * this.#deps.timing.second;
    this.#enter("drawing", ms, () => this.#reveal("time"));
    if (this.#settings.mode !== "hidden") {
      const letters = [...this.#word].flatMap((c, i) => (LETTER.test(c) ? [i] : []));
      const hints = shuffled(letters).slice(0, Math.min(this.#settings.hints, letters.length - 1));
      this.#hintTimers = hints.map((letter, k) =>
        setTimeout(() => {
          this.#shown.add(letter);
          this.#update();
        }, (ms * (k + 1)) / (hints.length + 1)));
    }
    const { id, name } = this.#player(this.#drawer)!;
    this.#say({ kind: "drawing", id, name, text: `${name} is drawing now!` });
    this.#update();
  }

  /** Everyone who guesses or has guessed, without those who have been gone for a while. */
  #guessers = () =>
    this.players.filter((player) => player.id !== this.#drawer && (!player.absent || this.#gains.has(player.id)));

  #checkGuessed(): void {
    if (this.phase !== "drawing") return;
    const guessers = this.#guessers();
    if (guessers.length && guessers.every((player) => this.#gains.has(player.id))) this.#reveal("guessed");
  }

  #reveal(reason: "guessed" | "time" | "left"): void {
    const guessers = this.#guessers();
    if (reason !== "left" && this.#gains.size && guessers.length) {
      const sum = guessers.reduce((total, player) => total + (this.#gains.get(player.id) ?? 0), 0);
      // Half of the average, or two players would always end in a tie.
      this.#gains.set(this.#drawer!, roundTo5(sum / guessers.length / 2));
    }
    for (const [id, gain] of this.#gains) {
      const player = this.#player(id) ?? this.#left.get(id);
      if (player) player.score += gain;
    }
    this.#result = {
      reason,
      points: Object.fromEntries(this.players.map(({ id }) => [id, this.#gains.get(id) ?? 0])),
    };
    this.#enter("reveal", this.#deps.timing.reveal, () => this.#nextTurn());
    this.#say({ kind: "word", text: `The word was '${this.#word}'` });
    this.#update();
  }

  #finish(): void {
    if (this.phase === "end") return;
    this.#drawer = null;
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
    this.#countPeople();
    this.#update();
  }

  // --- What players do ---

  #knowsWord = (id: string) => id === this.#drawer || this.#gains.has(id);

  chat(id: string, input: string): void {
    const player = this.#player(id);
    const text = [...input.normalize("NFC").replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ").trim()].slice(0, 100).join("");
    if (!player || !text) return;
    const { name } = player;
    if (this.phase !== "drawing") return this.#say({ kind: "chat", id, name, text });
    if (this.#knowsWord(id)) {
      return this.#say({ kind: "secret", id, name, text }, (other) => this.#knowsWord(other));
    }
    const answer = compare(text, this.#word);
    if (answer !== "right") {
      this.#say({ kind: "chat", id, name, text });
      if (answer === "close") this.#say({ kind: "close", text: `'${text}' is close!` }, (other) => other === id);
      return;
    }
    const guessers = this.#guessers();
    const still = guessers.filter((other) => !this.#gains.has(other.id)).length / guessers.length;
    const time = Math.max(0, this.#endsAt - Date.now()) / (this.#settings.seconds * this.#deps.timing.second);
    this.#gains.set(id, roundTo5(100 + 350 * Math.min(1, time) + 50 * still));
    this.#say({ kind: "guessed", id, name, text: `${name} guessed the word!` });
    this.#checkGuessed();
    this.#update();
  }

  rate(id: string, good: boolean): void {
    const player = this.#player(id);
    if (!player || id === this.#drawer || this.#rated.has(id)) return;
    if (this.phase !== "drawing" && this.phase !== "reveal") return;
    this.#rated.add(id);
    const { name } = player;
    this.#say({ kind: good ? "good" : "bad", id, name, text: `${name} ${good ? "liked" : "disliked"} the drawing!` });
  }

  votekick(id: string, targetId: string): void {
    const [voter, target] = [this.#player(id), this.#player(targetId)];
    if (!voter || !target || voter === target || targetId === this.host || this.phase === "end") return;
    const voters = this.#votes.get(targetId) ?? new Set();
    this.#votes.set(targetId, voters);
    if (voters.has(id)) return;
    voters.add(id);
    const needed = Math.max(2, Math.ceil(this.players.filter((player) => player.online).length / 2));
    this.#say({
      kind: "vote", id, name: voter.name,
      text: `${voter.name} wants to kick ${target.name} (${voters.size}/${needed})`,
    });
    if (voters.size < needed) return;
    this.#kicked.add(targetId);
    if (!this.#deps.kick(targetId)) this.#kicked.delete(targetId);
  }

  // --- Drawing ---

  draw(id: string, ops: Op[]): void {
    if (this.phase !== "drawing" || id !== this.#drawer) return;
    if (!this.#canvas.length && ops[0]?.[0] !== 0) return;
    const numbers = ops.reduce((sum, op) => sum + op.length, 0);
    if (this.#numbers + numbers > MAX_NUMBERS) return;
    this.#numbers += numbers;
    this.#canvas.push(...ops);
    this.#toAll("draw", ops, (other) => other !== id);
  }

  undo(id: string): void {
    if (this.phase !== "drawing" || id !== this.#drawer || !this.#canvas.length) return;
    this.#canvas.length = this.#canvas.findLastIndex((op) => op[0] === 0);
    this.#toAll("undo", undefined, (other) => other !== id);
  }

  // --- What players get to see ---

  #toAll(event: "chat" | "canvas" | "draw" | "undo", data?: unknown, to: (id: string) => boolean = () => true): void {
    for (const { id } of [...this.players]) if (to(id)) this.#deps.send(id, event, data);
  }

  #say(line: ChatLine, to?: (id: string) => boolean): void {
    this.#toAll("chat", line, to);
  }

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  get canvas(): Op[] {
    return this.#canvas;
  }

  state(you: string): State {
    const state: State = {
      you,
      host: this.host,
      phase: this.phase,
      round: this.#round,
      rounds: this.#settings.rounds,
      mode: this.#settings.mode,
      drawer: this.#drawer,
      endsAt: this.#endsAt,
      now: Date.now(),
      players: this.players.map(({ id, name, avatar, score, online }) => ({
        id, name, avatar, score, online,
        rank: 1 + this.players.filter((other) => other.score > score).length,
        guessed: id !== this.#drawer && (this.phase === "drawing" || this.phase === "reveal") && this.#gains.has(id),
      })),
    };
    if (this.phase === "choosing" && you === this.#drawer) state.choices = this.#choices;
    if (this.phase === "drawing") {
      if (this.#knowsWord(you)) state.word = this.#word;
      if (this.#settings.mode !== "hidden") {
        state.mask = [...this.#word].map((c, i) => (LETTER.test(c) && !this.#shown.has(i) ? "_" : c)).join("");
      }
    }
    if (this.phase === "reveal") {
      state.word = this.#word;
      if (this.#result) state.result = this.#result;
    }
    return state;
  }
}
