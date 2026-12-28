import { randomInt } from "node:crypto";
import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { isRight, says, tooClose } from "./match.ts";
import type { ChatLine, Face, Phase, PlayerView, Refused, Result, State } from "./protocol.ts";
import { imposterCount, usablePairs, type ImposterSettings } from "./settings.ts";
import { WORDS, type Category, type Pair } from "./words.ts";

/** All times in milliseconds. */
export const TIMING = {
  deal: 15_000,
  /** One second of the times from the settings. */
  second: 1000,
  vote: 45_000,
  runoff: 25_000,
  tally: 6000,
  guess: 30_000,
  reveal: 25_000,
  end: 11_000,
  /** How long someone may be offline before nobody waits for them any more. */
  away: 12_000,
};
export type Timing = typeof TIMING;

const LEAST_PLAYERS = 3;
const POINTS = { escaped: 3, guessed: 2, caught: 2, vote: 1 };
const MAX_HINT = 30;
const MAX_CHAT = 200;
const CHAT_LINES = 80;

type Player = Person & { online: boolean; away: boolean; timer?: NodeJS.Timeout | undefined };
type Secret = Pair & { category: Category | "own" };

/** One line without control characters. */
const clean = (text: string, max: number) => text.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, max).trim();
const pick = <T>(list: readonly T[]): T => list[randomInt(list.length)]!;
function shuffled<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** Who gives the first hint. An imposter is drawn less often, but not never, because that would clear whoever begins. */
export function drawOrder(ids: readonly string[], imposters: ReadonlySet<string>, random: (max: number) => number = randomInt): string[] {
  let first = random(ids.length);
  if (imposters.has(ids[first]!) && random(3)) first = random(ids.length);
  return [...ids.slice(first), ...ids.slice(0, first)];
}

/** Who gets voted out for so many seats, and who is tied for the last ones. */
export function tally(ballots: Iterable<readonly string[]>, seats: number): { accused: string[]; tied: string[]; open: number } {
  const count = new Map<string, number>();
  for (const ballot of ballots) for (const id of ballot) count.set(id, (count.get(id) ?? 0) + 1);
  const accused: string[] = [];
  for (const votes of [...new Set(count.values())].sort((a, b) => b - a)) {
    const level = [...count].filter(([, n]) => n === votes).map(([id]) => id);
    const open = seats - accused.length;
    if (level.length > open) return { accused, tied: open ? level : [], open };
    accused.push(...level);
  }
  return { accused, tied: [], open: 0 };
}

export default class Game implements Playing {
  readonly #deps: Deps<ImposterSettings>;
  readonly #timing: Timing;
  readonly #settings: ImposterSettings;
  readonly #players: Player[] = [];
  /** Kept for people who leave and come back. */
  readonly #scores = new Map<string, number>();
  readonly #used = new Set<string>();
  readonly #chat: ChatLine[] = [];

  #phase: Phase = "deal";
  #timer: NodeJS.Timeout | undefined;
  #endsAt = 0;
  #closed = false;

  // --- This round ---
  #round = 0;
  #secret!: Secret;
  /** Who plays, in the order of their hints. */
  #order: string[] = [];
  #imposters = new Map<string, Face>();
  #hints = new Map<string, (string | null)[]>();
  #hintRound = 1;
  #at = -1;
  /** Who is ready to go on. */
  #ready = new Set<string>();
  #runoff = false;
  #candidates: string[] = [];
  /** How many can be voted out in this vote. */
  #seats = 1;
  #ballots = new Map<string, string[]>();
  #accused: string[] = [];
  #tied: string[] = [];
  /** How many imposters each player has voted for, in any vote. */
  #goodVotes = new Map<string, Set<string>>();
  #guesses = new Map<string, string>();
  #result: Result | undefined;
  #winners: string[] = [];

  constructor(deps: Deps<ImposterSettings>, timing: Timing = TIMING) {
    this.#deps = deps;
    this.#timing = timing;
    this.#settings = deps.settings;
    for (const person of shuffled(deps.people)) this.#add(person, false);
    this.#deal();
    this.#update();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    for (const player of this.#players) clearTimeout(player.timer);
  }

  // --- People ---

  #player = (id: string) => this.#players.find((player) => player.id === id);
  #plays = (id: string) => this.#order.includes(id);
  #present = (ids: Iterable<string>) => [...ids].filter((id) => this.#player(id)?.away === false);

  #add({ id, name, avatar }: Person, connected: boolean): void {
    const player: Player = { id, name, avatar, online: true, away: false };
    this.#players.push(player);
    if (!connected) this.#waitFor(player);
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    if (this.#closed) return;
    player.timer = setTimeout(() => {
      player.online = false;
      player.away = true;
      this.#settle();
      this.#update();
    }, this.#timing.away);
  }

  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    this.#add(person, connected);
    this.#update();
  }

  rename({ id, name, avatar }: Person): void {
    const player = this.#player(id);
    if (!player) return;
    Object.assign(player, { name, avatar });
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    player.online = online;
    clearTimeout(player.timer);
    if (online) {
      player.away = false;
      this.#deps.send(id, "chats", this.#chat);
    } else this.#waitFor(player);
    this.#update();
  }

  leave(id: string): void {
    const index = this.#players.findIndex((player) => player.id === id);
    if (index < 0) return;
    clearTimeout(this.#players[index]!.timer);
    this.#players.splice(index, 1);
    const place = this.#order.indexOf(id);
    if (place >= 0) this.#drop(id, place);
    this.#settle();
    this.#update();
  }

  /** Takes someone out of the round. */
  #drop(id: string, place: number): void {
    const decided = this.#phase === "guess" || this.#phase === "reveal" || this.#phase === "end" || (this.#phase === "tally" && !this.#tied.length);
    this.#order.splice(place, 1);
    this.#ballots.delete(id);
    if (decided) return;
    if (this.#imposters.has(id)) return this.#reveal("left");
    if (this.#order.length < LEAST_PLAYERS) return this.#reveal("few");
    this.#candidates = this.#candidates.filter((other) => other !== id);
    this.#tied = this.#tied.filter((other) => other !== id);
    for (const [voter, ballot] of this.#ballots) {
      const left = ballot.filter((other) => other !== id);
      // Whoever only voted for this person may vote again.
      if (left.length) this.#ballots.set(voter, left);
      else if (this.#phase === "vote") this.#ballots.delete(voter);
    }
    if (place > this.#at) return;
    this.#at -= 1;
    if (this.#phase === "hint" && place === this.#at + 1) this.#nextTurn();
  }

  // --- Course of a round ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.#phase = phase;
    this.#ready.clear();
    this.#endsAt = Date.now() + ms;
    this.#timer = setTimeout(() => {
      next();
      this.#update();
    }, ms);
  }

  /** Goes on early once nobody has to be waited for. */
  #settle(): void {
    const all = (ids: Iterable<string>, done: { has(id: string): boolean }) => {
      const present = this.#present(ids);
      return present.length > 0 && present.every((id) => done.has(id));
    };
    if (this.#phase === "deal" && all(this.#order, this.#ready)) this.#nextTurn();
    else if (this.#phase === "talk" && all(this.#order, this.#ready)) this.#vote();
    else if (this.#phase === "reveal" && all(this.#players.map(({ id }) => id), this.#ready)) this.#next();
    else if (this.#phase === "vote" && all(this.#order.filter((id) => this.#candidates.some((other) => other !== id)), this.#ballots)) this.#count();
    else if (this.#phase === "guess" && this.#present(this.#exposed()).every((id) => this.#guesses.has(id))) this.#reveal("vote");
    else if (this.#phase === "hint" && this.#player(this.#turn()!)?.away && this.#present(this.#order).length) this.#hinted(null);
  }

  #draw(): Secret {
    const unused = ({ word }: Pair) => !this.#used.has(word);
    const own = usablePairs(this.#settings).filter(unused);
    let secret: Secret;
    if (own.length && (this.#settings.ownWordsOnly || randomInt(2))) secret = { ...pick(own), category: "own" };
    else {
      // Every category is as likely as the others, no matter how many words it has.
      const category = pick(this.#settings.categories);
      const list = WORDS[this.#deps.language][category];
      const left = list.filter(unused);
      secret = { ...pick(left.length ? left : list), category };
    }
    const { word, similar } = secret;
    this.#used.add(word);
    // Own words without a similar one stay as they are. All others can be swapped.
    if (similar === undefined || !randomInt(2)) return secret;
    this.#used.add(similar);
    return { ...secret, word: similar, similar: word };
  }

  #deal(): void {
    // Whoever is away for long would only hold up the others, but they are better than no game.
    const here = this.#players.filter((player) => !player.away);
    const ids = (here.length < LEAST_PLAYERS ? this.#players : here).map(({ id }) => id);
    this.#round += 1;
    this.#secret = this.#draw();
    const chosen = new Set(shuffled(ids).slice(0, imposterCount(this.#settings.imposters, ids.length)));
    this.#imposters = new Map([...chosen].map((id) => {
      const { name, avatar } = this.#player(id)!;
      return [id, { id, name, avatar }];
    }));
    this.#order = drawOrder(ids, chosen);
    this.#hints = new Map(ids.map((id) => [id, []]));
    this.#hintRound = 1;
    this.#at = -1;
    this.#runoff = false;
    this.#candidates = [];
    this.#ballots.clear();
    this.#accused = [];
    this.#tied = [];
    this.#goodVotes.clear();
    this.#guesses.clear();
    this.#result = undefined;
    this.#enter("deal", this.#timing.deal, () => this.#nextTurn());
  }

  #turn = () => (this.#phase === "hint" ? this.#order[this.#at] ?? null : null);

  #nextTurn(): void {
    this.#at += 1;
    if (this.#at >= this.#order.length) {
      this.#at = 0;
      this.#hintRound += 1;
    }
    if (this.#hintRound > this.#settings.hintRounds) {
      this.#hintRound = this.#settings.hintRounds;
      return this.#enter("talk", this.#settings.talkSeconds * this.#timing.second, () => this.#vote());
    }
    this.#enter("hint", this.#settings.hintSeconds * this.#timing.second, () => this.#hinted(null));
    this.#settle();
  }

  /** Ends a turn, with or without a hint. */
  #hinted(hint: string | null): void {
    this.#hints.get(this.#order[this.#at]!)!.push(hint);
    this.#nextTurn();
  }

  #vote(): void {
    this.#runoff = false;
    this.#candidates = [...this.#order];
    this.#seats = this.#imposters.size;
    this.#ballots.clear();
    this.#enter("vote", this.#timing.vote, () => this.#count());
  }

  #count(): void {
    for (const [id, ballot] of this.#ballots) {
      const good = this.#goodVotes.get(id) ?? new Set();
      this.#goodVotes.set(id, good);
      for (const other of ballot) if (this.#imposters.has(other)) good.add(other);
    }
    const { accused, tied, open } = tally(this.#ballots.values(), this.#seats);
    this.#accused.push(...accused);
    this.#tied = tied;
    this.#seats = open;
    this.#enter("tally", this.#timing.tally, () => this.#afterTally());
  }

  #afterTally(): void {
    if (this.#tied.length && !this.#runoff) {
      this.#runoff = true;
      this.#candidates = this.#tied;
      this.#tied = [];
      this.#ballots.clear();
      return this.#enter("vote", this.#timing.runoff, () => this.#count());
    }
    // Still tied: nobody is caught.
    if (!this.#exposed().length) return this.#reveal("vote");
    this.#enter("guess", this.#timing.guess, () => this.#reveal("vote"));
    this.#settle();
  }

  #exposed = () => this.#accused.filter((id) => this.#imposters.has(id));

  #reveal(reason: Result["reason"]): void {
    const { word, similar } = this.#secret;
    const imposters = [...this.#imposters.values()].map((face) => {
      const text = this.#guesses.get(face.id);
      const caught = reason === "vote" && this.#accused.includes(face.id);
      return { ...face, caught, ...(text && { guess: { text, right: isRight(text, word, similar, this.#deps.language) } }) };
    });
    const points: Record<string, number> = {};
    if (reason === "vote") {
      const give = (id: string, n: number) => {
        if (n) points[id] = (points[id] ?? 0) + n;
      };
      for (const { id, caught, guess } of imposters) give(id, !caught ? POINTS.escaped : guess?.right ? POINTS.guessed : 0);
      const beaten = imposters.filter(({ caught, guess }) => caught && !guess?.right).length;
      for (const id of this.#order) {
        if (this.#imposters.has(id)) continue;
        give(id, beaten * POINTS.caught + (this.#goodVotes.get(id)?.size ?? 0) * POINTS.vote);
      }
    }
    for (const [id, n] of Object.entries(points)) this.#scores.set(id, (this.#scores.get(id) ?? 0) + n);
    this.#result = {
      reason, word, imposters, points,
      ...(this.#settings.mode === "undercover" && similar !== undefined && { similar }),
    };
    this.#enter("reveal", this.#timing.reveal, () => this.#next());
  }

  #next(): void {
    if (this.#round < this.#settings.rounds && this.#players.length >= LEAST_PLAYERS) return this.#deal();
    const best = Math.max(0, ...this.#players.map(({ id }) => this.#scores.get(id) ?? 0));
    this.#winners = best ? this.#players.filter(({ id }) => this.#scores.get(id) === best).map(({ id }) => id) : [];
    for (const id of this.#winners) this.#deps.won(id);
    this.#enter("end", this.#timing.end, () => this.#deps.ended());
  }

  // --- What players do ---

  on(id: string, event: string, [value]: any[]): void {
    if (!this.#player(id)) return;
    if (event === "chat") return this.#say(id, value);
    if (event === "ready") {
      const counts = this.#phase === "reveal" || ((this.#phase === "deal" || this.#phase === "talk") && this.#plays(id));
      if (!counts || this.#ready.has(id)) return;
      this.#ready.add(id);
    } else if (event === "hint" || event === "done") {
      if (id !== this.#turn() || this.#settings.aloud !== (event === "done")) return;
      if (event === "done") this.#hinted(null);
      else if (!this.#hint(id, value)) return;
    } else if (event === "vote") {
      if (!this.#choose(id, value)) return;
    } else if (event === "guess") {
      const text = clean(value, MAX_HINT * 2);
      if (this.#phase !== "guess" || !text || !this.#exposed().includes(id) || this.#guesses.has(id)) return;
      this.#guesses.set(id, text);
    }
    this.#settle();
    this.#update();
  }

  /** The word that this player has got. */
  #wordOf(id: string): string | undefined {
    if (!this.#plays(id)) return;
    if (!this.#imposters.has(id)) return this.#secret.word;
    return this.#settings.mode === "undercover" ? this.#secret.similar : undefined;
  }

  #hint(id: string, input: string): boolean {
    const hint = clean(input, MAX_HINT);
    if (!hint) return false;
    const refuse = (reason: Refused["reason"]) => {
      this.#deps.send(id, "refused", { reason } satisfies Refused);
      return false;
    };
    if (hint.split(" ").length > this.#settings.hintWords) return refuse("many");
    // Only their own word counts. A refusal because of another word would tell imposters what it is.
    const word = this.#wordOf(id);
    if (word !== undefined && tooClose(hint, word, this.#deps.language)) return refuse("word");
    const given = [...this.#hints.values()].flat();
    if (given.some((other) => other?.toLowerCase() === hint.toLowerCase())) return refuse("given");
    this.#hinted(hint);
    return true;
  }

  #choose(id: string, ids: string[]): boolean {
    if (this.#phase !== "vote" || !this.#plays(id) || this.#ballots.has(id)) return false;
    const chosen = [...new Set(ids)];
    if (!chosen.length || chosen.length > this.#seats) return false;
    if (chosen.some((other) => other === id || !this.#candidates.includes(other))) return false;
    this.#ballots.set(id, chosen);
    return true;
  }

  #say(id: string, input: string): void {
    const text = clean(input, MAX_CHAT);
    // Nobody may help the imposters while they guess.
    if (!text || this.#settings.aloud || !["talk", "vote", "tally", "reveal", "end"].includes(this.#phase)) return;
    const word = this.#phase === "reveal" || this.#phase === "end" ? undefined : this.#wordOf(id);
    if (word !== undefined && says(text, word, this.#deps.language)) {
      return this.#deps.send(id, "refused", { reason: "chat" } satisfies Refused);
    }
    const { name, avatar } = this.#player(id)!;
    const line: ChatLine = { id, name, avatar, text };
    this.#chat.push(line);
    if (this.#chat.length > CHAT_LINES) this.#chat.shift();
    for (const player of this.#players) this.#deps.send(player.id, "chat", [line]);
  }

  // --- What players get to see ---

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.#players) this.#deps.send(id, "state", this.state(id));
  }

  #views(): PlayerView[] {
    const done = this.#phase === "vote" ? this.#ballots : this.#phase === "guess" ? this.#guesses : this.#ready;
    const watching = this.#players.filter(({ id }) => !this.#plays(id));
    return [...this.#order.map((id) => this.#player(id)!), ...watching].map(({ id, name, avatar, online }) => ({
      id, name, avatar, online, score: this.#scores.get(id) ?? 0, wins: this.#deps.wins(id),
      plays: this.#plays(id), hints: this.#plays(id) ? this.#hints.get(id) ?? [] : [], done: done.has(id),
    }));
  }

  state(you: string): State {
    const { mode, aloud, hintWords, rounds, hintRounds } = this.#settings;
    const plays = this.#plays(you);
    const clueless = mode === "clueless" && this.#imposters.has(you);
    const word = this.#wordOf(you);
    const mine = this.#phase === "vote" ? this.#ballots.get(you) : undefined;
    return {
      you, language: this.#deps.language, phase: this.#phase, mode, aloud, hintWords,
      round: this.#round, rounds, hintRound: this.#hintRound, hintRounds, imposters: this.#imposters.size,
      endsAt: this.#endsAt, now: Date.now(), players: this.#views(), turn: this.#turn(),
      ...(word !== undefined && { word }),
      ...(plays && (!clueless || this.#settings.category) && { category: this.#secret.category }),
      ...(plays && clueless && { imposter: true as const }),
      runoff: this.#runoff,
      candidates: this.#phase === "vote" ? this.#candidates : [],
      picks: this.#seats,
      ...(mine && { mine }),
      ...(this.#phase === "tally" && { votes: Object.fromEntries(this.#ballots), accused: this.#accused, tied: this.#tied }),
      ...(this.#phase === "guess" && { exposed: this.#exposed() }),
      ...(this.#phase === "reveal" && this.#result && { result: this.#result }),
      ...(this.#phase === "end" && { winners: this.#winners }),
    };
  }
}
