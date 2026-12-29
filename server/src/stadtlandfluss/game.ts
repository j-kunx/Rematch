import { randomInt } from "node:crypto";
import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import type { Answer, Phase, State } from "./protocol.ts";
import type { StadtLandFlussSettings } from "./settings.ts";
import { filled, forms, nameOf } from "./shared.ts";

/** All times in milliseconds. */
export const TIMING = {
  draw: 3400,
  /** One second of the settings. */
  second: 1000,
  /** After the time is up, for pages to send what was typed last. */
  collect: 700,
  scores: 12_000,
  end: 12_000,
  /** How long everyone waits for someone who is offline. */
  away: 10_000,
};
export type Timing = typeof TIMING;

const POINTS = { only: 20, unique: 10, shared: 5 };
/** For each thumbs up, unless the answer is struck. */
export const BONUS = 5;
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
/** What one person wrote in one category. In `votes`, false is a vote to strike it and true is a thumbs up. */
type Entry = { id: number; category: number; by: string; text: string; votes: Map<string, boolean> };

const count = (votes: Entry["votes"], value: boolean) => [...votes.values()].filter((vote) => vote === value).length;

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
  /** null: the phase only ends when the players want it to. */
  #endsAt: number | null = 0;
  #next: () => void = () => {};
  #closed = false;
  #round = 0;
  #letter = "";
  #used = "";
  #stoppedBy: string | null = null;
  /** All answers of this round, for the review. */
  #entries: Entry[] = [];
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
      if (!this.#proceed()) this.#update();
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
    this.#entries = this.#entries.filter((entry) => entry.by !== id);
    for (const { votes } of this.#entries) votes.delete(id);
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

  #enter(phase: Phase, ms: number | null, next: () => void): void {
    this.#phase = phase;
    this.#step += 1;
    this.#next = next;
    this.#wait(ms);
    this.#update();
  }
  #wait(ms: number | null): void {
    clearTimeout(this.#timer);
    this.#endsAt = ms === null ? null : Date.now() + ms;
    if (this.#closed || ms === null) return;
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
    this.#enter("collect", this.#timing.collect, () => this.#review());
  }

  /** All answers at once, and as much time as everyone wants. */
  #review(): void {
    this.#unready();
    this.#entries = this.#categories.flatMap((_, category) => this.#players
      .filter(({ answers }) => filled(answers[category]!))
      .map(({ id, answers }) => ({ category, by: id, text: answers[category]!, votes: new Map() })))
      .map((entry, id) => ({ ...entry, id }));
    this.#enter("review", null, () => this.#count());
  }

  /** Gives the points for this round and goes on. */
  #count(): void {
    for (const [entry, points] of this.#points()) {
      const player = this.#player(entry.by)!;
      const sum = points + this.#bonus(entry);
      player.gain += sum;
      player.score += sum;
    }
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

  /** How many votes strike an answer: more than half of the others. */
  #needed({ by, votes }: Entry): number {
    const others = this.#players.filter(({ id, away }) => id !== by && (!away || votes.has(id)));
    return Math.floor(others.length / 2) + 1;
  }

  #struck = (entry: Entry) => count(entry.votes, false) >= this.#needed(entry);

  #bonus = (entry: Entry) => (this.#struck(entry) ? 0 : BONUS * count(entry.votes, true));

  /** Everyone has as many thumbs up in a round as there are categories. */
  #likesLeft = (id: string) => this.#categories.length - this.#entries.filter(({ votes }) => votes.get(id) === true).length;

  /** What the answers are worth without their bonus. */
  #points(): Map<Entry, number> {
    const points = new Map(this.#entries.map((entry) => [entry, 0]));
    for (const category of this.#categories.keys()) {
      // The same answers are in one group.
      const groups: { spelled: string[]; entries: Entry[] }[] = [];
      for (const entry of this.#entries) {
        if (entry.category !== category || this.#struck(entry)) continue;
        const spelled = forms(entry.text);
        const group = groups.find((other) => other.spelled.some((form) => spelled.includes(form)));
        if (group) {
          group.spelled.push(...spelled);
          group.entries.push(entry);
        } else groups.push({ spelled, entries: [entry] });
      }
      for (const { entries } of groups) {
        const value = entries.length > 1 ? POINTS.shared : groups.length > 1 ? POINTS.unique : POINTS.only;
        for (const entry of entries) points.set(entry, value);
      }
    }
    return points;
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
    } else if (event === "vote" && this.#phase === "review") this.#vote(id, rest[0], rest[1]);
  }

  #filled = (player: Player) => player.answers.filter(filled).length;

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
    const now = this.#filled(player);
    if (now !== before) for (const { id } of this.#players) this.#deps.send(id, "filled", { id: player.id, filled: now });
  }

  #stop(player: Player): void {
    if (player.id === this.#stoppedBy || !player.answers.every(filled)) return;
    player.ready = true;
    if (this.#stoppedBy === null) {
      this.#stoppedBy = player.id;
      const grace = this.#deps.settings.grace * this.#timing.second;
      if (!grace) return this.#collect();
      this.#wait(Math.min(grace, this.#endsAt! - Date.now()));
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
    if (!entry || entry.by === id) return;
    if (value && !entry.votes.get(id) && this.#likesLeft(id) < 1) return;
    if (value === null) entry.votes.delete(id);
    else entry.votes.set(id, value);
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
      phase: this.#phase, step: this.#step, left: this.#endsAt === null ? null : Math.max(0, this.#endsAt - Date.now()),
      round: this.#round, rounds: this.#deps.settings.rounds,
      letter: this.#letter, letters: this.#deps.settings.letters, used: this.#used,
      categories: this.#categories,
      players: this.#players.map((player) => ({
        id: player.id, name: player.name, avatar: player.avatar, online: player.online,
        score: player.score, gain: player.gain, filled: this.#filled(player), ready: player.ready, wins: this.#deps.wins(player.id),
      })),
      stoppedBy: this.#stoppedBy,
      ...(writing && mine && { mine }),
      ...(this.#phase === "review" && { answers: this.#answersFor(you), likes: this.#likesLeft(you) }),
      ...(this.#phase === "end" && { winners: this.#winners }),
    };
  }

  #answersFor(you: string): Answer[] {
    const points = this.#points();
    return this.#entries.map((entry) => ({
      id: entry.id, category: entry.category, by: entry.by, text: entry.text,
      up: count(entry.votes, true), down: count(entry.votes, false), needed: this.#needed(entry),
      mine: entry.votes.get(you) ?? null, struck: this.#struck(entry), points: points.get(entry)!, bonus: this.#bonus(entry),
    }));
  }
}
