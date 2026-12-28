import type { Deps as Room, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { flags, fold, reach } from "./match.ts";
import type { Phase, PlayerView, State } from "./protocol.ts";
import type { TypeRaceSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  /** The first race has a longer countdown, because the rules are shown. */
  first: 9000,
  countdown: 6000,
  /** Everyone has finished, and a moment is left to see it. */
  linger: 1800,
  result: 14_000,
  end: 11_000,
  /** Between two "run" events. */
  run: 200,
  /** How long someone may be offline before nobody waits for them. */
  away: 20_000,
  /** The race is over when nobody types for this long. */
  idle: 40_000,
  /** The longest a race takes, per character. About 15 words per minute. */
  perCharacter: 800,
  shortest: 45_000,
  /** Time left after the first finish, if it depends on the winner's time. */
  grace: [15_000, 120_000] as [number, number],
};
export type Timing = typeof TIMING;

const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
/** Nobody types faster than 250 words per minute for long. */
const FASTEST = (250 * 5) / 60_000;
/** Characters that may come at once on top of that. */
const BURST = 15;
/** How much of a finishing time may be put down to a slow connection. */
const ALLOWANCE = 500;

type Player = Person & {
  online: boolean;
  /** Nobody waits for them any more. */
  away: boolean;
  timer?: NodeJS.Timeout | undefined;
  runs: boolean;
  out: number | null;
  /** Whole words typed in this race. */
  words: number;
  /** Right characters of the next word. */
  partial: number;
  /** Everything typed in this race, also what sudden death took away again. */
  spent: number;
  mistakes: number;
  time: number | null;
  place: number | null;
  wpm: number | null;
  points: number;
  gained: number;
  /** Words per minute of all races, added up. */
  total: number;
  raced: number;
  ready: boolean;
};

export type Deps = Pick<Room<TypeRaceSettings>, "language" | "settings" | "wins" | "won" | "send" | "ended"> & {
  timing: Timing;
  /** The text for the next race. */
  text(): string;
};

/** Like a - b, but two infinite numbers are equal. */
const compare = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
const between = (value: number, [least, most]: [number, number]) => Math.min(most, Math.max(least, value));

export default class Game implements Playing {
  readonly players: Player[] = [];
  /** Everyone who has played. Whoever leaves and returns to a knockout can only watch. */
  readonly #seen = new Set<string>();
  readonly #deps: Deps;
  readonly #settings: TypeRaceSettings;

  phase: Phase = "countdown";
  #timer: NodeJS.Timeout | undefined;
  /** When the phase ends. */
  #until = 0;
  #idle: NodeJS.Timeout | undefined;
  #runTimer: NodeJS.Timeout | undefined;
  #moved = new Set<Player>();
  #closed = false;

  #race = 0;
  #text = "";
  #words: string[] = [];
  /** Where each word begins in the text. */
  #starts: number[] = [];
  #flags: number[] = [];
  #startedAt = 0;
  /** When this race ended. */
  #stoppedAt = 0;
  #winner: string | null = null;
  #fastest: State["fastest"];

  constructor(people: Person[], deps: Deps) {
    this.#deps = deps;
    this.#settings = deps.settings;
    for (const person of people) this.#add(person, false);
    this.#prepare();
  }

  close(): void {
    this.#closed = true;
    for (const timer of [this.#timer, this.#idle, this.#runTimer]) clearTimeout(timer);
    for (const player of this.players) clearTimeout(player.timer);
  }

  #player = (id: string) => this.players.find((player) => player.id === id);
  /** Everyone who is still in the cup. */
  #still = () => this.players.filter((player) => player.out === null);
  #runners = () => this.players.filter((player) => player.runs);

  // --- People ---

  #add({ id, name, avatar }: Person, connected: boolean): void {
    // Before the first green light everyone can still take part.
    const early = this.#race === 0 || (this.#race === 1 && this.phase === "countdown");
    const watches = this.#settings.mode === "knockout" && (!early || this.#seen.has(id));
    this.#seen.add(id);
    const player: Player = {
      id, name, avatar, online: connected, away: false, runs: early && !watches, out: watches ? 0 : null,
      words: 0, partial: 0, spent: 0, mistakes: 0, time: null, place: null, wpm: null,
      points: 0, gained: 0, total: 0, raced: 0, ready: false,
    };
    this.players.push(player);
    if (!connected) this.#waitFor(player);
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    if (this.#closed) return;
    player.timer = setTimeout(() => {
      player.away = true;
      if (!this.#checkFinished() && !this.#checkReady()) this.#update();
    }, this.#deps.timing.away);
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

  leave(id: string): void {
    const player = this.#player(id);
    if (!player) return;
    clearTimeout(player.timer);
    this.players.splice(this.players.indexOf(player), 1);
    this.#moved.delete(player);
    if (this.phase !== "end" && this.#still().length < 2) return this.#finish();
    if (!this.#checkFinished() && !this.#checkReady()) this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    player.online = online;
    clearTimeout(player.timer);
    if (online) player.away = false;
    else this.#waitFor(player);
    if (online || !this.#checkReady()) this.#update();
  }

  // --- The cup ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#until = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
  }

  /** Shows the next text under the traffic light. */
  #prepare(): void {
    this.#race += 1;
    this.#text = this.#deps.text();
    this.#words = this.#text.split(" ");
    let at = 0;
    this.#starts = this.#words.map((word) => (at += word.length + 1) - word.length - 1);
    this.#flags = this.#settings.mode === "sudden" ? flags(this.#words) : [];
    for (const player of this.players) {
      player.runs = player.out === null;
      Object.assign(player, { words: 0, partial: 0, spent: 0, mistakes: 0, time: null, wpm: null, gained: 0, ready: false });
      // Whoever is out keeps their last place for the standings.
      if (player.runs) player.place = null;
    }
    const { first, countdown } = this.#deps.timing;
    this.#enter("countdown", this.#race === 1 ? first : countdown, () => this.#go());
    this.#update();
  }

  #go(): void {
    this.#startedAt = Date.now();
    const { perCharacter, shortest } = this.#deps.timing;
    this.#enter("race", Math.max(shortest, this.#text.length * perCharacter), () => this.#stop());
    this.#awake();
    this.#update();
  }

  /** Someone typed, so the race goes on. */
  #awake(): void {
    clearTimeout(this.#idle);
    this.#idle = setTimeout(() => this.phase === "race" && this.#stop(), this.#deps.timing.idle);
  }

  /** Ends the race soon if there is nobody left to wait for. */
  #checkFinished(): boolean {
    if (this.phase !== "race" || this.#runners().some((player) => player.time === null && !player.away)) return false;
    const { linger } = this.#deps.timing;
    if (this.#until - Date.now() > linger) this.#enter("race", linger, () => this.#stop());
    this.#update();
    return true;
  }

  #at = (player: Player) =>
    player.words === this.#words.length ? this.#text.length : (this.#starts[player.words] ?? 0) + player.partial;

  /** The fastest first, then whoever got furthest. */
  #ranking = () =>
    this.#runners().sort((a, b) => compare(a.time ?? Infinity, b.time ?? Infinity) || this.#at(b) - this.#at(a));

  #races = () => {
    const { mode, races } = this.#settings;
    if (mode !== "knockout") return races;
    // At least one drops out in every race.
    const over = this.phase === "result" || this.phase === "end";
    return Math.min(races, this.#race + Math.max(0, this.#still().length - (over ? 1 : 2)));
  };
  /** How many have to drop out now, so that one is left after the last race. */
  #drops = () =>
    this.#settings.mode === "knockout" ? Math.ceil((this.#still().length - 1) / Math.max(1, this.#settings.races - this.#race + 1)) : 0;

  /** The race is over: places, points and who drops out. */
  #stop(): void {
    clearTimeout(this.#idle);
    clearTimeout(this.#runTimer);
    this.#runTimer = undefined;
    this.#moved.clear();
    this.#stoppedAt = Date.now();
    const ranking = this.#ranking();
    ranking.forEach((player, i) => {
      player.place = i + 1;
      if (player.time === null) player.wpm = this.#speed(this.#at(player), this.#stoppedAt - this.#startedAt);
      else {
        // Everyone who finishes gets something, also in a big room.
        player.gained = this.#settings.mode === "knockout" ? 0 : POINTS[i] ?? 1;
        if (player.wpm! > (this.#fastest?.wpm ?? 0)) this.#fastest = { name: player.name, wpm: player.wpm! };
      }
      player.points += player.gained;
      player.total += player.wpm!;
      player.raced += 1;
    });
    if (this.#settings.mode === "knockout") for (const player of ranking.slice(ranking.length - this.#drops())) player.out = this.#race;
    this.#enter("result", this.#deps.timing.result, () => this.#next());
    this.#update();
  }

  #next(): void {
    if (this.#still().length < 2 || (this.#settings.mode !== "knockout" && this.#race >= this.#settings.races)) this.#finish();
    else this.#prepare();
  }

  /** Goes on early if everyone has seen the result. */
  #checkReady(): boolean {
    const here = this.players.filter((player) => player.online);
    if (this.phase !== "result" || !here.length || here.some((player) => !player.ready)) return false;
    this.#next();
    return true;
  }

  /** Best first: whoever is in for longest, then points. With equal points, whoever was faster on average. */
  #standings = () => {
    const rounds = (player: Player) => player.out ?? Infinity;
    const place = (player: Player) => (this.#settings.mode === "knockout" ? player.place ?? Infinity : -this.#average(player));
    return [...this.players].sort((a, b) =>
      compare(rounds(b), rounds(a)) || b.points - a.points || compare(place(a), place(b)));
  };

  #finish(): void {
    if (this.phase === "end") return;
    clearTimeout(this.#idle);
    clearTimeout(this.#runTimer);
    const best = this.#standings()[0];
    if (best && best.out === null && (best.points > 0 || this.#settings.mode === "knockout")) {
      this.#winner = best.id;
      this.#deps.won(best.id);
    }
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
    this.#update();
  }

  // --- Typing ---

  on(id: string, event: string, args: any[]): void {
    const player = this.#player(id);
    if (!player || args[0] !== this.#race) return;
    if (event === "type") this.#type(player, ...(args.slice(1) as [number, string[], string, number, number]));
    if (event === "ready" && this.phase === "result" && !player.ready) {
      player.ready = true;
      if (!this.#checkReady()) this.#update();
    }
  }

  #speed = (characters: number, ms: number) => Math.round((characters / 5 / Math.max(1, ms)) * 60_000);
  #average = (player: Player) => (player.raced ? Math.round(player.total / player.raced) : 0);

  #type(player: Player, from: number, words: string[], partial: string, mistakes: number, ms: number): void {
    if (this.phase !== "race" || !player.runs || player.time !== null) return;
    const elapsed = Date.now() - this.#startedAt;
    const before = this.#at(player);
    let missing = from > player.words;
    for (const typed of missing ? [] : words.slice(player.words - from)) {
      const word = this.#words[player.words];
      if (word === undefined) break;
      const length = word.length + 1;
      if (fold(typed) !== fold(word) || player.spent + length > BURST + elapsed * FASTEST) {
        missing = true;
        break;
      }
      player.spent += length;
      player.words += 1;
      player.partial = 0;
    }
    if (!missing && player.words < this.#words.length) player.partial = reach(this.#words[player.words]!, partial);
    if (mistakes > player.mistakes) {
      player.mistakes = mistakes;
      if (this.#settings.mode === "sudden" && player.words < this.#words.length) {
        player.words = this.#flags.findLast((flag) => flag <= player.words)!;
        player.partial = 0;
      }
    }
    if (missing) this.#deps.send(player.id, "sync", { race: this.#race, words: player.words });
    if (this.#at(player) === before) return;

    this.#awake();
    if (player.words === this.#words.length) return this.#arrive(player, between(ms, [elapsed - ALLOWANCE, elapsed]));
    this.#moved.add(player);
    this.#runTimer ??= setTimeout(() => {
      this.#runTimer = undefined;
      const at = Object.fromEntries([...this.#moved].map((runner) => [runner.id, this.#at(runner)]));
      this.#moved.clear();
      this.#toAll("run", { race: this.#race, at });
    }, this.#deps.timing.run);
  }

  /** Someone crosses the line. */
  #arrive(player: Player, time: number): void {
    player.time = Math.max(1, time);
    player.wpm = this.#speed(this.#text.length, player.time);
    const done = this.#ranking().filter((runner) => runner.time !== null);
    // Someone with a slow connection can still slip in front.
    done.forEach((runner, i) => (runner.place = i + 1));
    if (done.length === 1) {
      const { grace } = this.#settings;
      const wait = grace ? grace * 1000 : between(player.time, this.#deps.timing.grace);
      if (this.#until - Date.now() > wait) this.#enter("race", wait, () => this.#stop());
    }
    if (!this.#checkFinished()) this.#update();
  }

  // --- What players get to see ---

  #toAll(event: string, data: unknown): void {
    for (const { id } of this.players) this.#deps.send(id, event, data);
  }

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const { phase } = this;
    const over = phase === "result" || phase === "end";
    const me = this.#player(you);
    const view = (player: Player): PlayerView => ({
      id: player.id, name: player.name, avatar: player.avatar, online: player.online,
      runs: player.runs, out: player.out, at: this.#at(player), time: player.time, place: player.place, wpm: player.wpm,
      accuracy: player.time !== null || (over && player.spent) ? player.spent / (player.spent + player.mistakes) : null,
      points: player.points, gained: player.gained, average: this.#average(player), ready: player.ready,
      wins: this.#deps.wins(player.id),
    });
    return {
      you, phase, language: this.#deps.language, mode: this.#settings.mode,
      race: this.#race, races: this.#races(),
      left: phase !== "race" || this.players.some((player) => player.time !== null) ? Math.max(0, this.#until - Date.now()) : null,
      elapsed: phase === "countdown" ? 0 : (phase === "race" ? Date.now() : this.#stoppedAt) - this.#startedAt,
      text: this.#text, flags: this.#flags,
      players: (over ? this.#standings() : this.players).map(view),
      mine: { words: me?.words ?? 0, mistakes: me?.mistakes ?? 0 },
      drops: phase === "countdown" || phase === "race" ? this.#drops() : 0,
      ...(phase === "end" && { winner: this.#winner, ...(this.#fastest && { fastest: this.#fastest }) }),
    };
  }
}
