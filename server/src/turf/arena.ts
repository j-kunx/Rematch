import { ANGLE, cellAt, emptyLand, OUTSIDE, pack, PLACE, step, widthOf } from "../../public/assets/turf-rules.js";
import type { TurfEvent, Why } from "./protocol.ts";

/** Someone touches a trail if they come this close to its middle. */
const TOUCH = 1.2;
const TOUCH_OWN = 0.8;
/** The end of their own trail that is always too close to count. */
const OWN_END = 4;
/** Two heads meet. */
const CRASH = 1.8;
/** Radius of the land that people start with. */
const START = 3.6;
/** With fewer cells than this a side has lost its land. Such a rest can hardly be seen. */
const LEAST = 12;
/** Half the width of a trail when it becomes land. */
const TRAIL = 1.05;
/** Steering can be sent this many ticks ahead. */
const MAX_AHEAD = 30;

type Point = { x: number; y: number };
export type Actor = Point & {
  slot: number;
  side: number;
  alive: boolean;
  angle: number;
  goal: number;
  /** Stands still until their page is there. */
  awake: boolean;
  trail: Point[];
  steers: { tick: number; goal: number }[];
  /** See `Tick` in protocol.ts. */
  early: number | null;
};

/** The land, who owns it, and everyone on it. */
export default class Arena {
  readonly radius: number;
  readonly land: Uint8Array;
  readonly actors = new Map<number, Actor>();
  /** Cells of each side. */
  readonly counts = new Uint32Array(256);
  tick = 0;
  events: TurfEvent[] = [];
  onOut: (slot: number, by: number) => void = () => {};
  readonly #width: number;
  readonly #speed: number;
  /** With teams, land stays when someone is out. */
  readonly #teams: boolean;
  readonly #random: () => number;
  readonly #changed = new Set<number>();
  /** Who took the last land from a side. */
  readonly #takers = new Map<number, number>();
  readonly #seen: Uint8Array;
  readonly #stack: Int32Array;

  /** `speed` is in cells per tick, `random` gives a number from 0 to 1. */
  constructor(options: { radius: number; speed: number; teams: boolean; random: () => number }) {
    this.radius = options.radius;
    this.#speed = options.speed;
    this.#teams = options.teams;
    this.#random = options.random;
    this.#width = widthOf(this.radius);
    this.land = emptyLand(this.radius);
    this.#seen = new Uint8Array(this.land.length);
    this.#stack = new Int32Array(this.land.length);
  }

  at = (x: number, y: number): number => this.land[cellAt(this.radius, x, y)]!;
  living = (): Actor[] => [...this.actors.values()].filter(({ alive }) => alive);
  #home = (actor: Actor) => this.at(actor.x, actor.y) === actor.side;

  #set(cell: number, side: number): void {
    const old = this.land[cell]!;
    if (old === side || old === OUTSIDE) return;
    if (old) this.counts[old]! -= 1;
    if (side) this.counts[side]! += 1;
    this.land[cell] = side;
    this.#changed.add(cell);
  }
  /** Cells whose middle is this close to a place. */
  *#around({ x, y }: Point, radius: number): Generator<number> {
    const half = this.#width / 2;
    for (let row = Math.floor(y - radius + half); row <= y + radius + half; row++) {
      for (let column = Math.floor(x - radius + half); column <= x + radius + half; column++) {
        if (row < 0 || column < 0 || row >= this.#width || column >= this.#width) continue;
        if (Math.hypot(column + 0.5 - half - x, row + 0.5 - half - y) <= radius) yield row * this.#width + column;
      }
    }
  }

  // --- Coming and going ---

  /** Puts someone on the land, at `place`, on their team's land, or wherever there is room. */
  spawn(slot: number, side: number, place?: Point): Actor {
    const own = !place && this.#teams && this.counts[side] ? this.#ownPlace(side) : undefined;
    const { x, y } = own ?? place ?? this.#freePlace(side);
    if (!own) for (const cell of this.#around({ x, y }, START)) this.#set(cell, side);
    // Towards the middle, where there is always room
    const angle = Math.atan2(-y, -x);
    const awake = this.actors.get(slot)?.awake ?? false;
    const actor: Actor = { slot, side, x, y, angle, goal: angle, awake, alive: true, trail: [], steers: [], early: null };
    this.actors.set(slot, actor);
    return actor;
  }

  /** How far the closest enemy or enemy trail is. */
  #danger(side: number, { x, y }: Point): number {
    let near = 30;
    for (const enemy of this.living()) {
      if (enemy.side === side) continue;
      near = Math.min(near, Math.hypot(enemy.x - x, enemy.y - y));
      for (let i = 0; i < enemy.trail.length; i += 4) near = Math.min(near, Math.hypot(enemy.trail[i]!.x - x, enemy.trail[i]!.y - y));
    }
    return near;
  }
  #freePlace(side: number): Point {
    let best = { x: 0, y: 0, score: -Infinity };
    for (let i = 0; i < 40; i++) {
      const far = (this.radius - START - 2) * Math.sqrt(this.#random());
      const angle = this.#random() * 2 * Math.PI;
      const place = { x: Math.cos(angle) * far, y: Math.sin(angle) * far };
      const cells = [...this.#around(place, START)];
      const taken = cells.filter((cell) => this.land[cell]).length / cells.length;
      const score = this.#danger(side, place) - taken * 25;
      if (score > best.score) best = { ...place, score };
    }
    return best;
  }
  /** The safest of some places on a team's land. */
  #ownPlace(side: number): Point {
    const cells: number[] = [];
    this.land.forEach((owner, cell) => owner === side && cells.push(cell));
    let best = { x: 0, y: 0, score: -Infinity };
    for (let i = 0; i < 30; i++) {
      const cell = cells[Math.floor(this.#random() * cells.length)]!;
      const place = { x: (cell % this.#width) + 0.5 - this.#width / 2, y: Math.floor(cell / this.#width) + 0.5 - this.#width / 2 };
      const score = this.#danger(side, place);
      if (score > best.score) best = { ...place, score };
    }
    return best;
  }

  out(actor: Actor, by: number, why: Why): void {
    if (!actor.alive) return;
    actor.alive = false;
    actor.trail = [];
    this.events.push(["out", actor.slot, by, why]);
    if (!this.#teams) this.clear(actor.side);
    this.onOut(actor.slot, by);
  }
  /** Gives up a side's land. */
  clear(side: number): void {
    if (this.counts[side]) this.land.forEach((owner, cell) => owner === side && this.#set(cell, 0));
  }

  // --- Playing ---

  steer(slot: number, tick: number, goal: number): void {
    const actor = this.actors.get(slot);
    if (!actor) return;
    actor.awake = true;
    const early = tick - this.tick - 1;
    actor.early = Math.min(early, actor.early ?? Infinity);
    if (!actor.alive || early > MAX_AHEAD) return;
    // The newest counts. Before the game starts, all of them are for the first tick.
    actor.steers = actor.steers.filter((one) => one.tick < tick);
    actor.steers.push({ tick, goal: goal / ANGLE });
  }

  next(): void {
    this.tick += 1;
    const living = this.living();
    for (const actor of living) this.#move(actor);
    // Whoever gets home in the last moment is safe
    for (const actor of living) if (actor.trail.length && this.#home(actor)) this.#capture(actor);
    const outs = new Map<Actor, [by: number, why: Why]>();
    for (const actor of living) this.#touch(actor, living, outs);
    for (const [actor, [by, why]] of outs) this.out(actor, by, why);
    for (const actor of living) {
      if (!actor.alive || this.counts[actor.side]! >= LEAST) continue;
      this.clear(actor.side);
      this.out(actor, this.#takers.get(actor.side) ?? -1, "land");
    }
  }

  #move(actor: Actor): void {
    while (actor.steers.length && actor.steers[0]!.tick <= this.tick) actor.goal = actor.steers.shift()!.goal;
    if (!actor.awake) return;
    const before = { x: actor.x, y: actor.y };
    step(actor, this.#speed, this.radius);
    if (this.#home(actor)) return;
    const { x, y, trail } = actor;
    if (!trail.length) trail.push(before);
    const last = trail.at(-1)!;
    if (Math.hypot(last.x - x, last.y - y) >= 0.35) trail.push({ x, y });
  }

  /** Finds out whose trail someone touches, and whom they run into. */
  #touch(actor: Actor, living: Actor[], outs: Map<Actor, [number, Why]>): void {
    const { x, y } = actor;
    for (const other of living) {
      if (other !== actor && other.side === actor.side) continue;
      const mine = other === actor;
      const end = other.trail.length - (mine ? Math.ceil(OWN_END / this.#speed) : 0);
      const reach = (mine ? TOUCH_OWN : TOUCH) ** 2;
      for (let i = 0; i < end; i++) {
        const point = other.trail[i]!;
        if ((point.x - x) ** 2 + (point.y - y) ** 2 >= reach) continue;
        outs.set(other, [actor.slot, mine ? "own" : "cut"]);
        break;
      }
      // On their own land people are safe. Outside, both are out.
      if (!mine && Math.hypot(other.x - x, other.y - y) < CRASH && !this.#home(other) && !outs.has(other)) outs.set(other, [actor.slot, "crash"]);
    }
  }

  /** Turns someone's trail and everything it closes in into their side's land. */
  #capture(actor: Actor): void {
    const { side, slot } = actor;
    const had = this.counts[side]!;
    const take = (cell: number) => {
      const old = this.land[cell]!;
      if (old && old !== side && old !== OUTSIDE) this.#takers.set(old, slot);
      this.#set(cell, side);
    };
    const fresh: number[] = [];
    for (const point of [...actor.trail, actor]) {
      for (const cell of this.#around(point, TRAIL)) {
        if (this.land[cell] === side || this.land[cell] === OUTSIDE) continue;
        take(cell);
        fresh.push(cell);
      }
    }
    actor.trail = [];
    // Whatever can be reached from outside is not closed in.
    this.#seen.fill(0);
    this.#flood(0, side);
    // Only what the trail closed in just now. Others may have come back in the middle of this land earlier.
    for (const cell of fresh) {
      for (const next of [cell - 1, cell + 1, cell - this.#width, cell + this.#width]) {
        if (!this.#seen[next] && this.land[next] !== side) for (const inside of this.#flood(next, side).slice()) take(inside);
      }
    }
    this.events.push(["take", slot, this.counts[side]! - had]);
  }
  /** Marks all cells that can be reached without crossing this side's land, and returns them. */
  #flood(from: number, side: number): Int32Array {
    const [stack, seen, land, width] = [this.#stack, this.#seen, this.land, this.#width];
    let size = 0;
    const visit = (cell: number) => {
      if (cell < 0 || cell >= land.length || seen[cell] || land[cell] === side) return;
      seen[cell] = 1;
      stack[size++] = cell;
    };
    visit(from);
    // The outermost cells are always outside, so going around the end of a row changes nothing.
    for (let i = 0; i < size; i++) {
      const cell = stack[i]!;
      visit(cell - 1);
      visit(cell + 1);
      visit(cell - width);
      visit(cell + width);
    }
    return stack.subarray(0, size);
  }

  // --- For the pages ---

  /** Everyone who is in, see `Tick` in protocol.ts. */
  places(): number[] {
    return this.living().flatMap(({ slot, x, y, angle, goal, trail, awake }) => [
      slot, Math.round(x * PLACE), Math.round(y * PLACE), Math.round(Math.atan2(Math.sin(angle), Math.cos(angle)) * ANGLE), Math.round(goal * ANGLE),
      (trail.length ? 1 : 0) + (awake ? 2 : 0),
    ]);
  }
  trails(): [number, number[]][] {
    return this.living().filter(({ trail }) => trail.length)
      .map(({ slot, trail }) => [slot, trail.flatMap(({ x, y }) => [Math.round(x * PLACE), Math.round(y * PLACE)])]);
  }
  /** All land that belongs to someone. */
  cells(): number[] {
    const cells: number[] = [];
    this.land.forEach((side, cell) => side && side !== OUTSIDE && cells.push(cell));
    return pack(this.land, cells);
  }
  /** What changed since the last time. */
  take(): { cells: number[]; events: TurfEvent[] } {
    const cells = pack(this.land, [...this.#changed].sort((a, b) => a - b));
    const { events } = this;
    this.#changed.clear();
    this.events = [];
    return { cells, events };
  }
}
