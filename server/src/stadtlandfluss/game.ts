import { randomInt } from "node:crypto";
import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { isKnown } from "./known.ts";
import type { Answer, Pair, Phase, State, Votes } from "./protocol.ts";
import type { StadtLandFlussSettings } from "./settings.ts";
import { begins, forms, nameOf, plausible } from "./shared.ts";

/** All times in milliseconds. */
export const TIMING = {
  draw: 3400,
  /** One second of the settings. */
  second: 1000,
  /** After the time is up, for pages to send what was typed last. */
  collect: 700,
  /** A category in the review: at least, for each answer, and at most. */
  review: 8000,
  answer: 3000,
  longest: 45_000,
  /** A category without answers. */
  nothing: 4000,
  /** What is left at least when a new doubt comes up. */
  doubt: 12_000,
  scores: 12_000,
  end: 12_000,
  /** How long everyone waits for someone who is offline. */
  away: 10_000,
};
export type Timing = typeof TIMING;

const POINTS = { only: 20, unique: 10, shared: 5 };
export const MAX_TEXT = 60;

type Player = Person & {
  online: boolean;
  /** Offline for so long that nobody waits for them. */
  away: boolean;
  timer?: NodeJS.Timeout | undefined;
  score: number;
  gain: number;
  answers: string[];
  ready: boolean;
};
type Ballot = Map<string, boolean>;
type Entry = {
  id: number; text: string; by: string[]; wrong: boolean; known: boolean; votes: Ballot;
  /** It was doubted before, so another doubt does not give more time. */
  asked: boolean;
};
type Likeness = { id: number; a: Entry; b: Entry; votes: Ballot };

/** Whether two words differ only by a typo: one letter, or two in long words. Swapped neighbours count as one. */
export function similar(a: string, b: string): boolean {
  const length = Math.min(a.length, b.length);
  if (length < 5) return false;
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      let cost = Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, rows[i - 2]![j - 2]! + 1);
      row.push(cost);
    }
    rows.push(row);
  }
  return rows[a.length]![b.length]! <= (length < 9 ? 1 : 2);
}

const count = (votes: Ballot, value: boolean) => [...votes.values()].filter((vote) => vote === value).length;
const agreed = (votes: Ballot) => count(votes, true) > count(votes, false);

export default class Game implements Playing {
  readonly #deps: Deps<StadtLandFlussSettings>;
  readonly #timing: Timing;
  readonly #categories: string[];
  #players: Player[] = [];
  /** Scores of people who left, in case they come back. */
  readonly #scores = new Map<string, number>();
  #host: string;

  #phase: Phase = "draw";
  #step = 0;
  #timer: NodeJS.Timeout | undefined;
  #endsAt = 0;
  #next: () => void = () => {};
  #closed = false;
  #round = 0;
  #letter = "";
  #used = "";
  #stoppedBy: string | null = null;
  /** The category under review. */
  #category = 0;
  #entries: Entry[] = [];
  #pairs: Likeness[] = [];
  #winners: string[] = [];

  constructor(deps: Deps<StadtLandFlussSettings>, timing: Timing) {
    this.#deps = deps;
    this.#timing = timing;
    this.#host = deps.host;
    this.#categories = deps.settings.categories.map((id) => nameOf(id, deps.language));
    for (const person of deps.people) this.#add(person, false);
    this.#draw();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    for (const { timer } of this.#players) clearTimeout(timer);
  }

  #player = (id: string) => this.#players.find((player) => player.id === id);

  // --- People ---

  #add({ id, name, avatar }: Person, connected: boolean): void {
    const player: Player = {
      id, name, avatar, online: connected, away: false, score: this.#scores.get(id) ?? 0, gain: 0, answers: this.#blank(), ready: false,
    };
    this.#players.push(player);
    if (!connected) this.#waitFor(player);
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    if (this.#closed) return;
    player.timer = setTimeout(() => {
      player.away = true;
      this.#proceed();
    }, this.#timing.away);
  }

  /** Whoever comes while the others write can still write. Later it is the next round. */
  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    this.#add(person, connected);
    this.#update();
  }

  leave(id: string): void {
    const player = this.#player(id);
    if (!player) return;
    clearTimeout(player.timer);
    this.#scores.set(id, player.score);
    this.#players = this.#players.filter((other) => other !== player);
    for (const entry of this.#entries) {
      entry.by = entry.by.filter((other) => other !== id);
      entry.votes.delete(id);
    }
    this.#entries = this.#entries.filter((entry) => entry.by.length);
    this.#pairs = this.#pairs.filter(({ a, b }) => a.by.length && b.by.length);
    for (const { votes } of this.#pairs) votes.delete(id);
    if (this.#stoppedBy === id) this.#stoppedBy = null;
    if (this.#phase === "end") this.#winners = this.#winners.filter((winner) => winner !== id);
    else if (this.#players.length < 2) this.#finish();
    if (!this.#proceed()) this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    player.online = online;
    player.away = false;
    clearTimeout(player.timer);
    if (!online) this.#waitFor(player);
    this.#update();
  }

  rename({ id, name, avatar }: Person): void {
    const player = this.#player(id);
    if (!player) return;
    Object.assign(player, { name, avatar });
    this.#update();
  }

  setHost(id: string): void {
    this.#host = id;
    this.#update();
  }

  // --- The course of the game ---

  #blank = () => this.#categories.map(() => "");

  #enter(phase: Phase, ms: number, next: () => void): void {
    this.#phase = phase;
    this.#step += 1;
    this.#next = next;
    this.#wait(ms);
    this.#update();
  }
  #wait(ms: number): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.#endsAt = Date.now() + ms;
    this.#timer = setTimeout(() => this.#next(), ms);
  }

  #unready(): void {
    for (const player of this.#players) player.ready = false;
  }

  /** Goes on when everyone who is there wants to. Tells whether it did. */
  #proceed(): boolean {
    if (!["write", "review", "scores"].includes(this.#phase)) return false;
    const here = this.#players.filter((player) => !player.away);
    if (!here.length || !here.every((player) => player.ready)) return false;
    this.#next();
    return true;
  }

  #draw(): void {
    const { letters } = this.#deps.settings;
    if (this.#used.length === letters.length) this.#used = "";
    // The last letter does not come again right after all were used up.
    const open = [...letters].filter((letter) => !this.#used.includes(letter) && (letter !== this.#letter || letters.length === 1));
    const letter = open[randomInt(open.length)]!;
    this.#letter = "";
    this.#round += 1;
    this.#stoppedBy = null;
    this.#entries = [];
    this.#pairs = [];
    this.#unready();
    for (const player of this.#players) {
      player.gain = 0;
      player.answers = this.#blank();
    }
    this.#enter("draw", this.#timing.draw, () => {
      this.#letter = letter;
      this.#used += letter;
      this.#enter("write", this.#deps.settings.seconds * this.#timing.second, () => this.#collect());
    });
  }

  #collect(): void {
    this.#enter("collect", this.#timing.collect, () => this.#review(0));
  }

  #review(category: number): void {
    this.#category = category;
    this.#unready();
    this.#entries = [];
    for (const { id, answers } of this.#players) {
      const text = answers[category]!;
      const spelled = forms(text);
      if (!spelled[0]) continue;
      const entry = this.#entries.find((other) => forms(other.text).some((form) => spelled.includes(form)));
      const known = isKnown(this.#deps.settings.categories[category]!, spelled);
      // "The Hague" and "Hague" are the same, so together they count if one of them does.
      const wrong = !begins(text, this.#letter);
      if (entry) {
        entry.by.push(id);
        entry.known ||= known;
        if (entry.wrong && !wrong) Object.assign(entry, { text, wrong });
      } else this.#entries.push({ id: this.#entries.length, text, by: [id], wrong, known, votes: new Map(), asked: false });
    }
    this.#pairs = this.#entries.flatMap((a, i) => this.#entries.slice(i + 1).flatMap((b) =>
      // Two known answers are really different ones, like Maria and Marie.
      a.wrong || b.wrong || (a.known && b.known) || !similar(forms(a.text)[0]!, forms(b.text)[0]!) ? [] : [{ a, b }]))
      .map((pair, id) => ({ ...pair, id, votes: new Map() }));
    const { nothing, review, answer, longest } = this.#timing;
    const ms = this.#entries.length ? Math.min(longest, review + answer * this.#entries.length) : nothing;
    this.#enter("review", ms, () => this.#count());
  }

  /** Gives the points for this category and goes on. */
  #count(): void {
    const { points } = this.#results();
    for (const entry of this.#entries) {
      for (const id of entry.by) {
        const player = this.#player(id)!;
        player.gain += points.get(entry)!;
        player.score += points.get(entry)!;
      }
    }
    if (this.#category + 1 < this.#categories.length) return this.#review(this.#category + 1);
    if (this.#round === this.#deps.settings.rounds) return this.#finish();
    this.#unready();
    this.#enter("scores", this.#timing.scores, () => this.#draw());
  }

  #finish(): void {
    const best = Math.max(0, ...this.#players.map((player) => player.score));
    this.#winners = best ? this.#players.filter((player) => player.score === best).map((player) => player.id) : [];
    for (const id of this.#winners) this.#deps.won(id);
    this.#enter("end", this.#timing.end, () => this.#deps.ended());
  }

  // --- What counts ---

  /** Whoever wrote an answer stands by it, unless they vote against it. */
  #tally({ by, votes }: Entry): { up: number; down: number } {
    return { up: count(votes, true) + by.filter((id) => !votes.has(id)).length, down: count(votes, false) };
  }

  #results(): { struck: Set<Entry>; points: Map<Entry, number> } {
    const struck = new Set(this.#entries.filter((entry) => {
      const { up, down } = this.#tally(entry);
      return entry.wrong || down > up;
    }));
    // Answers that were voted to be the same are in one group.
    const groups = this.#entries.filter((entry) => !struck.has(entry)).map((entry) => new Set([entry]));
    for (const { a, b, votes } of this.#pairs) {
      if (!agreed(votes)) continue;
      const one = groups.find((group) => group.has(a));
      const other = groups.find((group) => group.has(b));
      if (!one || !other || one === other) continue;
      for (const entry of other) one.add(entry);
      groups.splice(groups.indexOf(other), 1);
    }
    const points = new Map(this.#entries.map((entry) => [entry, 0]));
    for (const group of groups) {
      const people = [...group].reduce((sum, entry) => sum + entry.by.length, 0);
      const value = people > 1 ? POINTS.shared : groups.length > 1 ? POINTS.unique : POINTS.only;
      for (const entry of group) points.set(entry, value);
    }
    return { struck, points };
  }

  // --- What players do ---

  on(id: string, event: string, args: any[]): void {
    const player = this.#player(id);
    if (!player) return;
    const [at, ...rest] = args;
    if (event === "write") return this.#write(player, at, rest[0], rest[1]);
    if (event === "stop" || event === "done") {
      if (this.#phase !== "write" || at !== this.#round) return;
      return event === "stop" ? this.#stop(player) : this.#done(player, rest[0]);
    }
    if (at !== this.#step) return;
    if (event === "next") {
      if (id === this.#host && (this.#phase === "review" || this.#phase === "scores")) this.#next();
    } else if (event === "ready") {
      if (this.#phase !== "review" && this.#phase !== "scores") return;
      player.ready = true;
      if (!this.#proceed()) this.#update();
    } else if (this.#phase === "review") {
      if (event === "vote") this.#vote(id, rest[0], rest[1]);
      else if (event === "same") {
        const pair = this.#pairs.find((other) => other.id === rest[0]);
        if (pair) this.#cast(pair.votes, id, rest[1]);
      }
    }
  }

  #filled = (player: Player) => player.answers.filter((text) => forms(text)[0]).length;

  #write(player: Player, round: number, field: number, input: string): void {
    if ((this.#phase !== "write" && this.#phase !== "collect") || round !== this.#round) return;
    // Whoever stopped the clock has handed in.
    if (field >= this.#categories.length || player.id === this.#stoppedBy) return;
    const before = this.#filled(player);
    player.answers[field] = input.replace(/[\p{C}\s]+/gu, " ").slice(0, MAX_TEXT);
    if (this.#phase === "write" && player.ready) {
      player.ready = false;
      return this.#update();
    }
    const filled = this.#filled(player);
    if (filled !== before) for (const { id } of this.#players) this.#deps.send(id, "filled", { id: player.id, filled });
  }

  #stop(player: Player): void {
    if (player.id === this.#stoppedBy || !player.answers.every((text) => plausible(text, this.#letter))) return;
    player.ready = true;
    if (this.#stoppedBy === null) {
      this.#stoppedBy = player.id;
      const grace = this.#deps.settings.grace * this.#timing.second;
      if (!grace) return this.#collect();
      this.#wait(Math.min(grace, this.#endsAt - Date.now()));
    }
    if (!this.#proceed()) this.#update();
  }

  #done(player: Player, on: boolean): void {
    if (player.id === this.#stoppedBy) return;
    player.ready = on;
    if (!this.#proceed()) this.#update();
  }

  #vote(id: string, answer: number, value: boolean | null): void {
    const entry = this.#entries.find((other) => other.id === answer);
    if (!entry || entry.wrong) return;
    const doubted = () => count(entry.votes, false) > 0;
    // Thumbs up are only needed against a doubt.
    if (!doubted() && value !== false) return;
    if (!entry.asked) {
      entry.asked = true;
      // Everyone should get to vote on it.
      this.#unready();
      if (this.#endsAt - Date.now() < this.#timing.doubt) this.#wait(this.#timing.doubt);
    }
    if (value === null) entry.votes.delete(id);
    else entry.votes.set(id, value);
    this.#update();
  }

  #cast(votes: Ballot, id: string, value: boolean | null): void {
    if (value === null) votes.delete(id);
    else votes.set(id, value);
    this.#update();
  }

  // --- What players get to see ---

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.#players) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const writing = this.#phase === "write" || this.#phase === "collect";
    const mine = this.#player(you)?.answers;
    return {
      you, host: this.#host, language: this.#deps.language,
      phase: this.#phase, step: this.#step, left: Math.max(0, this.#endsAt - Date.now()),
      round: this.#round, rounds: this.#deps.settings.rounds,
      letter: this.#letter, letters: this.#deps.settings.letters, used: this.#used,
      categories: this.#categories,
      players: this.#players.map((player) => ({
        id: player.id, name: player.name, avatar: player.avatar, online: player.online,
        score: player.score, gain: player.gain, filled: this.#filled(player), ready: player.ready, wins: this.#deps.wins(player.id),
      })),
      stoppedBy: this.#stoppedBy,
      ...(writing && mine && { mine }),
      ...(this.#phase === "review" && { review: this.#reviewFor(you) }),
      ...(this.#phase === "end" && { winners: this.#winners }),
    };
  }

  #reviewFor(you: string): NonNullable<State["review"]> {
    const { struck, points } = this.#results();
    const mine = (votes: Ballot) => votes.get(you) ?? null;
    const answers = this.#entries.map((entry): Answer => ({
      id: entry.id, text: entry.text, by: entry.by, wrong: entry.wrong, known: entry.known,
      ...this.#tally(entry), mine: mine(entry.votes),
      doubted: count(entry.votes, false) > 0, struck: struck.has(entry), points: points.get(entry)!,
    }));
    const pairs = this.#pairs.map(({ id, a, b, votes }): Pair & Votes => ({
      id, a: a.text, b: b.text, up: count(votes, true), down: count(votes, false), mine: mine(votes), same: agreed(votes),
    }));
    const wrote = new Set(this.#entries.flatMap((entry) => entry.by));
    return { category: this.#category, answers, pairs, empty: this.#players.map(({ id }) => id).filter((id) => !wrote.has(id)) };
  }
}
