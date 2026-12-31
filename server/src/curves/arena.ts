import { ANGLE, layBody, LEAST, lengthOf, MASS, PLACE, radiusOf, SPRINT, sprints, START, step } from "../../public/assets/curves-rules.js";
import type { CurvesEvent, Why } from "./protocol.ts";

/** Steering can be sent this many ticks ahead. */
const MAX_AHEAD = 30;
/** How far a snake reaches for food, from the edge of its head. */
const REACH = 1.1;
/** Area for one piece of food. */
const ROOM = 16;
/** Food lies in squares of this size, so that only the ones nearby have to be looked at. */
const SQUARE = 4;
/** How much of a snake turns into food after a crash. */
const REMAINS = 0.75;

export type Point = { x: number; y: number };
export type Food = Point & { id: number; worth: number; side: number };
export type Snake = Point & {
  slot: number;
  side: number;
  alive: boolean;
  angle: number;
  goal: number;
  boost: boolean;
  /** How much it has eaten. Decides how long and wide it is. */
  mass: number;
  /** Stands still until their page is there. */
  awake: boolean;
  /** From the end to the head. */
  body: Point[];
  /** Length of `body`. */
  long: number;
  /** What a sprint has cost but has not been dropped yet. */
  owed: number;
  steers: { tick: number; goal: number; boost: boolean }[];
  /** See `Tick` in protocol.ts. */
  early: number | null;
};

/** The arena with all snakes and the food. It knows nothing about people or time limits. */
export default class Arena {
  readonly radius: number;
  readonly speed: number;
  readonly snakes = new Map<number, Snake>();
  readonly food = new Map<number, Food>();
  tick = 0;
  onOut: (slot: number, by: number) => void = () => {};
  readonly #squares = new Map<number, Set<Food>>();
  readonly #random: () => number;
  /** Pieces of food that should lie around. */
  readonly #plenty: number;
  #foodId = 0;
  #fresh: Food[] = [];
  #eaten: number[] = [];
  #events: CurvesEvent[] = [];

  /** `speed` is in units per tick, `random` gives a number from 0 to 1. */
  constructor(options: { radius: number; speed: number; food?: boolean; random: () => number }) {
    this.radius = options.radius;
    this.speed = options.speed;
    this.#random = options.random;
    this.#plenty = options.food === false ? 0 : Math.min(1500, Math.round((Math.PI * this.radius ** 2) / ROOM));
    while (this.food.size < this.#plenty) this.#grow();
  }

  living = (): Snake[] => [...this.snakes.values()].filter(({ alive }) => alive);

  // --- Food ---

  #square = (x: number, y: number) => Math.floor(x / SQUARE) * 1000 + Math.floor(y / SQUARE);

  put(x: number, y: number, worth: number, side = 0): void {
    // Nothing lies where nobody can get it
    const far = Math.max(1, Math.hypot(x, y) / (this.radius - 1.5));
    const food = { id: ++this.#foodId, x: x / far, y: y / far, worth, side };
    this.food.set(food.id, food);
    const key = this.#square(food.x, food.y);
    const square = this.#squares.get(key) ?? new Set();
    this.#squares.set(key, square);
    square.add(food);
    this.#fresh.push(food);
  }
  /** One piece at a random place. */
  #grow(): void {
    const far = (this.radius - 2) * Math.sqrt(this.#random());
    const angle = this.#random() * 2 * Math.PI;
    this.put(Math.cos(angle) * far, Math.sin(angle) * far, this.#random() < 0.1 ? 3 : 1);
  }
  /** All food this close to a place. */
  *near({ x, y }: Point, reach: number): Generator<Food> {
    for (let column = Math.floor((x - reach) / SQUARE); column <= Math.floor((x + reach) / SQUARE); column++) {
      for (let row = Math.floor((y - reach) / SQUARE); row <= Math.floor((y + reach) / SQUARE); row++) {
        for (const food of this.#squares.get(column * 1000 + row) ?? []) if (Math.hypot(food.x - x, food.y - y) <= reach) yield food;
      }
    }
  }
  #eat(snake: Snake): void {
    for (const food of [...this.near(snake, radiusOf(snake.mass) + REACH)]) {
      snake.mass += food.worth;
      this.food.delete(food.id);
      this.#squares.get(this.#square(food.x, food.y))?.delete(food);
      this.#eaten.push(food.id, snake.slot);
    }
  }

  // --- Coming and going ---

  /** Puts a snake into the arena, at `place` or wherever there is room. */
  spawn(slot: number, side: number, place: Point = this.#freePlace()): Snake {
    // Towards the middle, where there is always room
    const angle = Math.atan2(-place.y, -place.x);
    const awake = this.snakes.get(slot)?.awake ?? false;
    const { x, y } = place;
    const body = layBody({ x, y, angle, mass: START });
    const snake: Snake = {
      slot, side, x, y, angle, goal: angle, boost: false, mass: START, awake, alive: true, body, long: lengthOf(START), owed: 0, steers: [], early: null,
    };
    this.snakes.set(slot, snake);
    return snake;
  }
  /** The place that is the furthest from all snakes. */
  #freePlace(): Point {
    let best = { x: 0, y: 0, room: -1 };
    for (let i = 0; i < 30; i++) {
      const far = (this.radius - 13) * Math.sqrt(this.#random());
      const angle = this.#random() * 2 * Math.PI;
      const place = { x: Math.cos(angle) * far, y: Math.sin(angle) * far };
      let room = 40;
      for (const { body } of this.living()) for (let n = 0; n < body.length; n += 4) room = Math.min(room, Math.hypot(body[n]!.x - place.x, body[n]!.y - place.y));
      if (room > best.room) best = { ...place, room };
    }
    return best;
  }

  /** Takes a snake out. It turns into food. */
  out(snake: Snake, by: number, why: Why): void {
    if (!snake.alive) return;
    snake.alive = false;
    const { body, mass, side, slot } = snake;
    const total = mass * REMAINS;
    const count = Math.min(90, Math.max(5, Math.round(total / 3)));
    const wide = radiusOf(mass) * 1.4;
    for (let i = 0; i < count; i++) {
      const { x, y } = body[Math.floor(((i + 0.5) / count) * body.length)]!;
      this.put(x + (this.#random() - 0.5) * wide, y + (this.#random() - 0.5) * wide, Math.max(1, Math.round(total / count)), side);
    }
    snake.body = [];
    this.#events.push([slot, by, why]);
    this.onOut(slot, by);
  }

  // --- Playing ---

  steer(slot: number, tick: number, goal: number, boost: boolean): void {
    const snake = this.snakes.get(slot);
    if (!snake) return;
    snake.awake = true;
    const early = tick - this.tick - 1;
    snake.early = Math.min(early, snake.early ?? Infinity);
    if (!snake.alive || early > MAX_AHEAD) return;
    // The newest counts. Before the game starts, all of them are for the first tick.
    snake.steers = snake.steers.filter((one) => one.tick < tick);
    snake.steers.push({ tick, goal: goal / ANGLE, boost });
  }

  next(): void {
    this.tick += 1;
    const living = this.living();
    for (const snake of living) this.#move(snake);
    // First everyone is checked, then they go. So it does not matter who comes first in the list.
    const outs = living.map((snake) => [snake, this.#crash(snake, living)] as const);
    for (const [snake, crash] of outs) if (crash) this.out(snake, ...crash);
    for (const snake of living) if (snake.alive) this.#eat(snake);
    // What was eaten grows again, but not all at once
    for (let i = 0; i < 1 + this.#plenty / 600 && this.food.size < this.#plenty; i++) this.#grow();
  }

  #move(snake: Snake): void {
    while (snake.steers.length && snake.steers[0]!.tick <= this.tick) {
      const { goal, boost } = snake.steers.shift()!;
      Object.assign(snake, { goal, boost });
    }
    if (!snake.awake) return;
    const { body } = snake;
    const last = body.at(-1)!;
    const sprinting = sprints(snake);
    step(snake, this.speed);
    body.push({ x: snake.x, y: snake.y });
    snake.long += Math.hypot(snake.x - last.x, snake.y - last.y);
    if (sprinting) this.#pay(snake);
    const length = lengthOf(snake.mass);
    let gone = 0;
    while (gone < body.length - 2) {
      const part = Math.hypot(body[gone + 1]!.x - body[gone]!.x, body[gone + 1]!.y - body[gone]!.y);
      if (snake.long - part < length) break;
      snake.long -= part;
      gone += 1;
    }
    if (gone) body.splice(0, gone);
  }
  /** Sprinting costs length, which stays behind as food. */
  #pay(snake: Snake): void {
    const cost = Math.min((5 + snake.mass * 0.03) / 30, snake.mass - LEAST);
    snake.mass -= cost;
    snake.owed += cost;
    const worth = Math.max(1, Math.round(snake.mass / 150));
    if (snake.owed < worth) return;
    snake.owed -= worth;
    this.put(snake.body[0]!.x, snake.body[0]!.y, worth, snake.side);
  }

  /** What a snake has run into. Its own body and its team are no danger. */
  #crash(snake: Snake, living: Snake[]): [by: number, why: Why] | undefined {
    const radius = radiusOf(snake.mass);
    if (Math.hypot(snake.x, snake.y) > this.radius - radius * 0.5) return [-1, "edge"];
    // Only the front counts, so whoever gets cut off is out, and not the one in front.
    const front = { x: snake.x + Math.cos(snake.angle) * radius * 0.6, y: snake.y + Math.sin(snake.angle) * radius * 0.6 };
    for (const other of living) {
      if (other === snake || other.side === snake.side) continue;
      const reach = radiusOf(other.mass) + radius * 0.4;
      if (Math.hypot(other.x - front.x, other.y - front.y) < reach) return [other.slot, "head"];
      if (this.distance(other, front, reach) < reach) return [other.slot, "body"];
    }
  }
  /** How far a body is from a place. Stops as soon as it is closer than `enough`. */
  distance({ body }: Snake, { x, y }: Point, enough: number): number {
    // Points are never further apart than this, so those that cannot be close enough are left out.
    const gap = Math.max(0.5, this.speed * SPRINT);
    let least = Infinity;
    for (let i = body.length - 1; i >= 0;) {
      const far = Math.hypot(body[i]!.x - x, body[i]!.y - y);
      least = Math.min(least, far);
      if (far < enough) break;
      i -= Math.max(1, Math.floor((far - enough) / gap));
    }
    return least;
  }

  // --- For the pages ---

  /** Every snake, see `Tick` in protocol.ts. */
  places(): number[] {
    return this.living().flatMap((snake) => [
      snake.slot, Math.round(snake.x * PLACE), Math.round(snake.y * PLACE), Math.round(Math.atan2(Math.sin(snake.angle), Math.cos(snake.angle)) * ANGLE),
      Math.round(snake.goal * ANGLE), Math.round(snake.mass * MASS), (snake.boost ? 1 : 0) + (snake.awake ? 2 : 0),
    ]);
  }
  bodies(): [number, number[]][] {
    return this.living().map(({ slot, body }) => [slot, body.flatMap(({ x, y }) => [Math.round(x * PLACE), Math.round(y * PLACE)])]);
  }
  static #pack = (food: Iterable<Food>) =>
    [...food].flatMap(({ id, x, y, worth, side }) => [id, Math.round(x * PLACE), Math.round(y * PLACE), worth, side]);
  allFood = (): number[] => Arena.#pack(this.food.values());
  /** What happened since the last time. */
  take(): { food: number[]; eaten: number[]; events: CurvesEvent[] } {
    const news = { food: Arena.#pack(this.#fresh), eaten: this.#eaten, events: this.#events };
    this.#fresh = [];
    this.#eaten = [];
    this.#events = [];
    return news;
  }
}
