import type { Teams } from "../golf/settings.ts";
import { smallest } from "../golf/settings.ts";
import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import Field, { RATE } from "./field.ts";
import type { FieldEvent, Phase, Round, State, Turn } from "./protocol.ts";
import type { CurvesSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  count: 3500,
  scores: 3500,
  end: 10_000,
  /** How long someone may be offline before new rounds begin without them. */
  away: 20_000,
};
export type Timing = typeof TIMING;

const SPEED = { slow: 0.75, normal: 1, fast: 1.35 };
/** Ticks between two messages. */
const EVERY = 3;
/** After a hiccup of the server, at most this many ticks are caught up. The rest of the time is lost. */
const MOST = 15;
/** Messages a page may be behind. Two seconds. */
const BEHIND = 40;
const LEAD = 2;
const COLORS = 24;
const SKINS = 10;

type Player = Person & {
  color: number;
  team: number | null;
  score: number;
  gained: number;
  online: boolean;
  /** When they went offline. */
  since: number;
  /** The newest message their page has confirmed. */
  seen: number;
  /** Their page is behind and gets nothing until it has caught up. */
  behind: boolean;
  /** The newest message that was sent to them. */
  last: number;
};

export default class Game implements Playing {
  readonly players: Player[] = [];
  /** Points and colours of people who left, in case they return. */
  readonly #left = new Map<string, Player>();
  readonly #settings: CurvesSettings;
  readonly #deps: Deps<CurvesSettings>;
  readonly #timing: Timing;
  readonly #random: () => number;
  readonly #teams: Teams;

  phase: Phase = "round";
  field!: Field;
  #round = 0;
  #target = 0;
  #frame = 0;
  #sentTick = 0;
  #survivors: string[] = [];
  #winners: string[] = [];
  #timer: NodeJS.Timeout | undefined;
  #loop: NodeJS.Timeout | undefined;
  #closed = false;
  /** The time that the ticks have reached. */
  #clock = 0;

  constructor(deps: Deps<CurvesSettings>, timing = TIMING, random = Math.random) {
    this.#deps = deps;
    this.#settings = deps.settings;
    this.#timing = timing;
    this.#random = random;
    this.#teams = new Map(deps.teams);
    // They count as online once their page connects.
    for (const person of deps.people) this.#add(person, false);
    this.#begin();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearInterval(this.#loop);
  }

  #player = (id: string) => this.players.find((player) => player.id === id);

  // --- People ---

  #add({ id, name, avatar }: Person, online: boolean): void {
    const old = this.#left.get(id);
    this.#left.delete(id);
    const player: Player = old ?? {
      id, name, avatar, color: this.#color(avatar[0] ?? 0), team: null, score: 0, gained: 0, online, since: 0, seen: 0, behind: false, last: 0,
    };
    // A colour may have been taken while they were away.
    if (this.players.some(({ color }) => color === player.color)) player.color = this.#color(player.color);
    if (this.#settings.teams) {
      if (!this.#teams.has(id)) this.#teams.set(id, smallest(this.players.map(({ team }) => team!), this.#settings.teams));
      player.team = this.#teams.get(id)!;
    }
    Object.assign(player, { name, avatar, online, since: Date.now(), seen: this.#frame, behind: false });
    this.players.push(player);
  }

  /** The first colours are those of the characters' skins, so most lines look like their player. */
  #color(wish: number): number {
    const used = new Set(this.players.map(({ color }) => color));
    if (!used.has(wish)) return wish;
    // Then those that no character has
    for (let i = 0; i < COLORS; i++) if (!used.has((SKINS + i) % COLORS)) return (SKINS + i) % COLORS;
    return wish;
  }

  /** People who come during a round watch it and play in the next one. */
  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    this.#add(person, false);
    if (connected) this.setOnline(person.id, true);
    else this.#update();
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
    this.players.splice(this.players.indexOf(player), 1);
    this.#left.set(id, player);
    if (this.phase === "round" && this.field.remove(id)) this.#score([id]);
    this.#update();
  }

  /** Lines of people who are offline go on, straight or in circles, until they crash. So nobody has to wait. */
  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    if (online) this.#sync(player);
    else this.field.steer(id, 0, 0, 0);
    Object.assign(player, { online, since: Date.now() });
    this.#update();
  }

  on(id: string, event: string, args: any[]): void {
    const player = this.#player(id);
    if (!player) return;
    if (event === "steer") {
      if (this.phase === "round") this.field.steer(id, args[0] as Turn, args[1], args[2]);
    } else if (event === "ping") {
      player.seen = Math.max(player.seen, Math.min(args[1], this.#frame));
      this.#deps.send(id, "pong", [args[0], this.field.tick]);
      // It has worked through everything that was on its way.
      if (player.behind && player.seen >= player.last) {
        this.#sync(player);
        this.#deps.send(id, "state", this.state(id));
      }
    }
  }

  // --- Rounds ---

  #begin(): void {
    const now = Date.now();
    const people = this.players.filter(({ online, since }) => online || now - since < this.#timing.away);
    if (this.#sides(people).length < 2) return this.#finish(people);
    this.phase = "round";
    this.#round += 1;
    this.#survivors = [];
    for (const player of this.players) player.gained = 0;
    this.#target = this.#settings.target || this.#goal(people);
    const count = Math.round((this.#timing.count / 1000) * RATE);
    this.field = new Field(people.map(({ id, team }, i) => ({ id, team: team ?? i })), {
      speed: SPEED[this.#settings.speed], powerups: this.#settings.powerups, random: this.#random, count,
    });
    this.#frame += 1;
    this.#sentTick = this.field.tick;
    this.#clock = now;
    for (const player of this.players) if (player.online && !player.behind) this.#deps.send(player.id, "round", this.round());
    this.#update();
    clearInterval(this.#loop);
    this.#loop = setInterval(() => this.#run(), 1000 / RATE);
  }

  /** Enough for about seven rounds: ten times what a side gets in an even round, halved because the best get more. */
  #goal(people: Player[]): number {
    const sides = this.#sides(people);
    const pairs = sides.reduce((sum, side) => sum + side.length * (people.length - side.length), 0) / 2;
    return Math.max(5, Math.round((10 * pairs) / sides.length));
  }

  /** People who win and lose together. */
  #sides(people: Player[]): Player[][] {
    if (!this.#settings.teams) return people.map((player) => [player]);
    return Array.from({ length: this.#settings.teams }, (_, team) => people.filter((player) => player.team === team)).filter((side) => side.length);
  }

  /** Does as many ticks as time has passed. */
  #run(): void {
    const now = Date.now();
    const tick = 1000 / RATE;
    // The small extra is for timers that count in whole milliseconds.
    let due = Math.floor((now - this.#clock) / tick + 0.01);
    if (due < 0 || due > MOST) {
      this.#clock = now - MOST * tick;
      due = MOST;
    }
    this.#clock += due * tick;
    for (; due > 0 && this.phase === "round"; due--) {
      const crashed = this.field.step();
      if (crashed.length) this.#score(crashed.map(({ id }) => id));
    }
    if (this.phase === "round" && this.field.tick - this.#sentTick >= EVERY) this.#send(this.field.take());
  }

  /** Points for everyone who outlived the others, and the end of the round. */
  #score(crashed: string[]): void {
    const { lines } = this.field;
    const alive = lines.filter((line) => line.alive);
    for (const { id, team } of alive) {
      const player = this.#player(id);
      if (!player) continue;
      const points = lines.filter((line) => crashed.includes(line.id) && line.team !== team).length;
      player.score += points;
      player.gained += points;
    }
    if (new Set(alive.map(({ team }) => team)).size > 1) return this.#update();
    clearInterval(this.#loop);
    this.#send(this.field.take());
    this.#survivors = alive.map(({ id }) => id);
    this.phase = "scores";
    this.#timer = setTimeout(() => {
      const winners = this.#leaders(this.players);
      if (winners) this.#finish(winners);
      else this.#begin();
    }, this.#timing.scores);
    this.#update();
  }

  #total = (side: Player[]) => side.reduce((sum, { score }) => sum + score, 0);
  /** Points of everyone who has played for a team, also of those who left. */
  #teamScore = (team: number) => this.#total([...this.players, ...this.#left.values()].filter((player) => player.team === team));
  #points = (side: Player[]) => (side[0]!.team === null ? side[0]!.score : this.#teamScore(side[0]!.team));

  /** The side that has reached the target with a lead of 2. */
  #leaders(people: Player[]): Player[] | undefined {
    const sides = this.#sides(people).sort((a, b) => this.#points(b) - this.#points(a));
    if (!sides[0] || this.#points(sides[0]) < this.#target) return;
    if (sides[1] && this.#points(sides[0]) - this.#points(sides[1]) < LEAD) return;
    return sides[0];
  }

  /** The best of these people win. Usually they are the winning side already, but not when too few are left to go on. */
  #finish(people: Player[]): void {
    clearInterval(this.#loop);
    const sides = this.#sides(people.length ? people : this.players);
    const best = Math.max(...sides.map(this.#points));
    this.#winners = sides.filter((side) => this.#points(side) === best).flat().map(({ id }) => id);
    this.phase = "end";
    for (const id of this.#winners) this.#deps.won(id);
    this.#timer = setTimeout(() => this.#deps.ended(), this.#timing.end);
    this.#update();
  }

  // --- What players get to see ---

  #send(events: FieldEvent[]): void {
    this.#frame += 1;
    this.#sentTick = this.field.tick;
    for (const player of this.players) {
      if (!player.online || player.behind) continue;
      if (this.#frame - player.seen > BEHIND) {
        player.behind = true;
        continue;
      }
      player.last = this.#frame;
      this.#deps.send(player.id, "frame", [this.#frame, this.field.tick, events]);
    }
  }

  /** Sends the whole field. */
  #sync(player: Player): void {
    // What the others have not got yet goes out first. Otherwise it would come twice.
    if (this.phase === "round" && this.field.tick > this.#sentTick) this.#send(this.field.take());
    player.behind = false;
    player.seen = this.#frame;
    this.#deps.send(player.id, "round", this.round());
  }

  #update(): void {
    if (this.#closed) return;
    for (const { id, behind, online } of this.players) if (online && !behind) this.#deps.send(id, "state", this.state(id));
  }

  round(): Round {
    const { tick, width, height, bend, lines, log } = this.field;
    return { frame: this.#frame, tick, width, height, bend, line: lines.map(({ id }) => id), events: log };
  }

  state(you: string): State {
    const lines = new Map(this.field.lines.map((line) => [line.id, line]));
    return {
      you,
      phase: this.phase,
      round: this.#round,
      target: this.#target,
      teams: this.#settings.teams,
      powerups: this.#settings.powerups !== "off",
      players: this.players.map(({ id, name, avatar, color, team, score, gained, online }) => ({
        id, name, avatar, color, team, score, gained, online,
        alive: lines.get(id)?.alive ?? false, plays: lines.has(id), wins: this.#deps.wins(id),
      })),
      scores: Array.from({ length: this.#settings.teams }, (_, team) => this.#teamScore(team)),
      ...(this.phase === "scores" && { survivors: this.#survivors }),
      ...(this.phase === "end" && { winners: this.#winners }),
    };
  }
}
