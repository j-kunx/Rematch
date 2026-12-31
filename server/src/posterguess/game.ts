import { randomInt } from "node:crypto";
import { shortTitle } from "../beatguess/answers.ts";
import type { Deps as SiteDeps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { RateLimiter } from "../security.ts";
import { judge } from "./answers.ts";
import type { Poster } from "./posters.ts";
import type { ChatLine, Phase, Picture, State } from "./protocol.ts";
import type { PosterGuessSettings } from "./settings.ts";
import type { Title } from "./titles.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 3000,
  /** One second of guessing time. */
  second: 1000,
  reveal: 7000,
  end: 8000,
  /** How long someone may be offline, for example to reload, before the game goes on without them. */
  away: 8000,
  /** How long someone may take to open the game. */
  arrive: 15_000,
  /** How long the game goes on with fewer than two players. */
  alone: 10_000,
};
export type Timing = typeof TIMING;

/** How many posters in a row may fail to load. */
const TRIES = 5;
const LETTER = /[\p{L}\p{N}]/u;
/** How long the clear poster takes to fade in. */
const CLEAR = 500;

type Player = Person & {
  score: number;
  online: boolean;
  /** Offline for so long that nobody waits for them. */
  absent: boolean;
  timer?: NodeJS.Timeout | undefined;
};
type Loaded = { title: Title; poster: Poster };
type Deps = Pick<SiteDeps<PosterGuessSettings>, "people" | "settings" | "won" | "send" | "ended"> & {
  /** The titles to choose from, one list for each kind. */
  titles: Title[][];
  /** Titles that this room has seen already, also in earlier games. */
  seen: Set<unknown>;
  timing: Timing;
  load(title: Title): Promise<Poster | undefined>;
};

const roundTo5 = (n: number) => Math.round(n / 5) * 5;

export default class Game implements Playing {
  readonly players: Player[] = [];
  /** People who left. They get their points back when they return. */
  readonly #left = new Map<string, Player>();
  readonly #settings: PosterGuessSettings;
  readonly #deps: Deps;
  readonly #chatLimiter = new RateLimiter(10, 5000);

  phase: Phase = "ready";
  #number = 0;
  #endsAt = 0;
  #timer: NodeJS.Timeout | undefined;
  #aloneTimer: NodeJS.Timeout | undefined;
  /** For the hints and the steps of the blur. */
  #roundTimers: NodeJS.Timeout[] = [];
  #closed = false;
  #failed = false;

  /** The poster after this one, loaded while this one is guessed. */
  #next: Promise<Loaded | undefined>;
  #now: Loaded | undefined;
  #step = 0;
  /** Letters of the title that everyone sees. */
  #shown = new Set<number>();
  /** The points of those who guessed this poster. */
  #gains = new Map<string, number>();
  #everyone = false;

  constructor(deps: Deps) {
    this.#deps = deps;
    this.#settings = deps.settings;
    for (const person of deps.people) this.#add(person, false);
    this.#next = this.#find();
    void this.#ready();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearTimeout(this.#aloneTimer);
    this.#roundTimers.forEach(clearTimeout);
    for (const player of this.players) clearTimeout(player.timer);
  }

  #player = (id: string) => this.players.find((player) => player.id === id);

  // --- People ---

  #add(person: Person, connected: boolean): Player {
    const old = this.#left.get(person.id);
    this.#left.delete(person.id);
    const player: Player = { score: 0, ...old, id: person.id, name: person.name, avatar: person.avatar, online: true, absent: false };
    this.players.push(player);
    if (!connected) {
      player.timer = setTimeout(() => {
        player.online = false;
        this.#giveUpOn(player);
      }, this.#deps.timing.arrive);
    }
    return player;
  }

  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    const { name, id } = this.#add(person, connected);
    this.#say({ kind: "join", id, name, text: `${name} joined the game!` });
    this.#countPeople();
    this.#update();
    if (connected) this.#show(id);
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
    this.#say({ kind: "leave", id, name: player.name, text: `${player.name} left the game!` });
    this.#countPeople();
    this.#checkGuessed();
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
    if (online) this.#show(id);
  }

  #giveUpOn(player: Player): void {
    player.absent = true;
    this.#countPeople();
    this.#checkGuessed();
    this.#update();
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

  // --- Posters ---

  /** A title nobody has seen yet. Every kind has the same chance, no matter how long its list is. */
  #draw(): Title {
    const { titles, seen } = this.#deps;
    const fresh = () => titles.map((list) => list.filter((title) => !seen.has(title))).filter((list) => list.length);
    let lists = fresh();
    if (!lists.length) {
      for (const title of titles.flat()) seen.delete(title);
      lists = fresh();
    }
    const list = lists[randomInt(lists.length)]!;
    const title = list[randomInt(list.length)]!;
    seen.add(title);
    return title;
  }

  async #find(): Promise<Loaded | undefined> {
    for (let i = 0; i < TRIES && !this.#closed; i++) {
      const title = this.#draw();
      const poster = await this.#deps.load(title).catch(() => undefined);
      if (poster) return { title, poster };
    }
  }

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    this.#roundTimers.forEach(clearTimeout);
    this.#roundTimers = [];
    if (this.#closed) return;
    this.phase = phase;
    this.#endsAt = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
  }

  async #ready(): Promise<void> {
    this.#now = undefined;
    this.#number += 1;
    this.#step = 0;
    this.#gains.clear();
    this.#shown.clear();
    this.phase = "ready";
    this.#endsAt = 0;
    this.#update();
    const next = await this.#next;
    if (this.#closed || this.phase !== "ready") return; // It ended while loading
    if (!next) {
      this.#failed = true;
      return this.#finish();
    }
    this.#now = next;
    this.#next = this.#number < this.#settings.posters ? this.#find() : Promise.resolve(undefined);
    this.#enter("ready", this.#deps.timing.ready, () => this.#play());
    this.#update();
  }

  /** The whole time to guess, in milliseconds. */
  #time = () => this.#settings.seconds * this.#deps.timing.second;
  /** How long each step of the blur lasts. The last one stays for as long as the others. */
  #stepTime = () => this.#time() / this.#now!.poster.steps.length;

  #play(): void {
    const ms = this.#time();
    this.#enter("playing", ms, () => this.#reveal(false));
    for (let step = 1; step < this.#now!.poster.steps.length; step++) {
      this.#roundTimers.push(setTimeout(() => {
        this.#step = step;
        // Those who know it are looking at the clear poster already.
        for (const { id } of this.players) if (!this.#gains.has(id)) this.#show(id, this.#stepTime());
      }, step * this.#stepTime()));
    }
    if (this.#settings.lengths) {
      const letters = [...this.#name()].flatMap((c, i) => (LETTER.test(c) ? [i] : []));
      const count = Math.min(this.#settings.hints, letters.length - 1);
      for (let k = 1; k <= count; k++) {
        const [letter] = letters.splice(randomInt(letters.length), 1);
        this.#roundTimers.push(setTimeout(() => {
          this.#shown.add(letter!);
          this.#update();
        }, (ms * k) / (count + 1)));
      }
    }
    this.#update();
    for (const { id } of this.players) this.#show(id);
  }

  /** The title to guess, without anything in brackets. */
  #name = () => shortTitle(this.#now!.title.title).normalize("NFC");

  /** Everyone who guesses or has guessed, without those who have been gone for a while. */
  #guessers = () => this.players.filter((player) => !player.absent || this.#gains.has(player.id));

  #checkGuessed(): void {
    if (this.phase !== "playing") return;
    const guessers = this.#guessers();
    if (guessers.length && guessers.every(({ id }) => this.#gains.has(id))) this.#reveal(true);
  }

  #reveal(everyone: boolean): void {
    this.#everyone = everyone;
    for (const [id, gain] of this.#gains) {
      const player = this.#player(id) ?? this.#left.get(id);
      if (player) player.score += gain;
    }
    const { title, year } = this.#now!.title;
    this.#enter("reveal", this.#deps.timing.reveal, () => {
      if (this.#number >= this.#settings.posters) this.#finish();
      else void this.#ready();
    });
    this.#say({ kind: "word", text: `That was '${title}' from ${year}` });
    this.#update();
    for (const { id } of this.players) this.#show(id, CLEAR);
  }

  #finish(): void {
    if (this.phase === "end") return;
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
    const best = Math.max(0, ...this.players.map(({ score }) => score));
    if (best) for (const { id, score } of this.players) if (score === best) this.#deps.won(id);
    this.#countPeople();
    this.#update();
  }

  // --- What players do ---

  on(id: string, _event: string, [text]: [string]): void {
    if (!this.#player(id)) return;
    if (!this.#chatLimiter.hit(id)) return this.#say({ kind: "info", text: "You are writing too fast." }, (other) => other === id);
    this.chat(id, text);
  }

  chat(id: string, input: string): void {
    const player = this.#player(id);
    const text = [...input.normalize("NFC").replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ").trim()].slice(0, 100).join("");
    if (!player || !text) return;
    const { name } = player;
    if (this.phase !== "playing") return this.#say({ kind: "chat", id, name, text });

    const verdict = judge(text, this.#now!.title);
    const only = (other: string) => other === id;
    if (this.#gains.has(id)) {
      // Nobody else may read what would give it away.
      if (verdict === "right") return this.#say({ kind: "info", text: "You already have it." }, only);
      return this.#say({ kind: "secret", id, name, text }, (other) => this.#gains.has(other));
    }
    if (verdict === "close") return this.#say({ kind: "close", text: `'${text}' is close!` }, only);
    if (verdict === "wrong") return this.#say({ kind: "chat", id, name, text });

    const guessers = this.#guessers();
    const still = guessers.filter((other) => !this.#gains.has(other.id)).length / guessers.length;
    const time = Math.min(1, Math.max(0, this.#endsAt - Date.now()) / this.#time());
    this.#gains.set(id, roundTo5(100 + 350 * time + 50 * still));
    this.#say({ kind: "guessed", id, name, text: `${name} guessed it!` });
    this.#checkGuessed();
    if (this.phase !== "playing") return; // That was the last one, and everyone has been told
    this.#update();
    this.#show(id, CLEAR);
  }

  // --- What players get to see ---

  #say(line: ChatLine, to: (id: string) => boolean = () => true): void {
    if (this.#closed) return;
    for (const { id } of [...this.players]) if (to(id)) this.#deps.send(id, "chat", line);
  }

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  /** Sends the picture that someone may see now. */
  #show(id: string, fade = 0): void {
    if (this.#closed || !this.#now || (this.phase !== "playing" && this.phase !== "reveal")) return;
    const { steps, clear } = this.#now.poster;
    const image = this.phase === "reveal" || this.#gains.has(id) ? clear : steps[this.#step]!;
    this.#deps.send(id, "picture", { poster: this.#number, image, fade } satisfies Picture);
  }

  state(you: string): State {
    const inRound = this.phase === "playing" || this.phase === "reveal";
    const state: State = {
      you,
      phase: this.phase,
      poster: this.#number,
      posters: this.#settings.posters,
      endsAt: this.#endsAt,
      now: Date.now(),
      players: this.players.map(({ id, name, avatar, score, online }) => ({
        id, name, avatar, score, online,
        rank: 1 + this.players.filter((other) => other.score > score).length,
        guessed: inRound && this.#gains.has(id),
      })).sort((a, b) => a.rank - b.rank),
    };
    if (this.#failed) state.failed = true;
    if (!this.#now || !inRound) return state;
    const { title, year, kind, genre } = this.#now.title;
    Object.assign(state, { kind, genre });
    if (this.phase === "reveal" || this.#gains.has(you)) Object.assign(state, { title, year });
    if (this.phase === "playing" && this.#settings.lengths) {
      state.mask = [...this.#name()].map((c, i) => (LETTER.test(c) && !this.#shown.has(i) ? "_" : c)).join("");
    }
    if (this.phase === "reveal") {
      const points = Object.fromEntries(this.players.map(({ id }) => [id, this.#gains.get(id) ?? 0]));
      state.result = { everyone: this.#everyone, points, link: this.#now.poster.link };
    }
    return state;
  }
}
