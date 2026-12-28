import {
  BACKWARDS, BOMB, BOOTS, BURNING, CRATE, DIRS, FAST, FLAME, FLAMES, FLOOR, GLOVE, KICK, LOOSE, NO_BOMBS, PILLAR,
  REMOTE, SHORT, SKULL, SLOW, speedOf, spiral, step, TILE, tileOf, WALL, wayOf,
} from "../../public/assets/blast-rules.js";
import type { ActorView, Arena as View, BlastView, Change, Life } from "./protocol.ts";
import type { BlastSettings } from "./settings.ts";

const SECOND = 40;
const FUSE = 2.5 * SECOND;
/** A remote bomb goes off by itself in the end, so nobody can keep the arena mined. */
const REMOTE_FUSE = 12 * SECOND;
const ROLL = 40;
const THROW = 3;
/** Ticks a bomb flies for each tile. */
const FLIGHT = 5;
const REVENGE_PAUSE = 4 * SECOND;
const REVENGE_RANGE = 2;
const CURSE = 9 * SECOND;
/** Whoever just got a curse cannot pass it on right away. */
const CURSE_REST = SECOND;
/** The walls need about this long to close everything. */
const CLOSING = 30 * SECOND;
/** Most ticks someone can catch up on after a hiccup of their connection. */
const CATCH_UP = 10;
const MAX_QUEUE = 16;
export const MOST = { bombs: 8, range: 9, boots: 5 };

const SHARE = { none: 0, few: 0.25, normal: 0.42, many: 0.65 };
const DENSITY = { few: 0.45, normal: 0.7, many: 0.9 };
/** How often each item comes up. */
const MIX = [[BOMB, 10], [FLAMES, 10], [BOOTS, 7], [KICK, 4], [GLOVE, 3], [REMOTE, 2], [SKULL, 4]] as const;

/** For up to how many people an arena is good, its size, and where they begin. */
const SIZES = [[2, 11, 9], [4, 13, 11], [6, 15, 13], [8, 17, 13], [10, 19, 15], [12, 21, 15]] as const;
export const MAX_FIELD = 12;

export type Entry = { id: string; side: string };
export type Actor = Entry & {
  x: number; y: number; face: number;
  life: Life;
  curse: number; curseEnds: number; cursedAt: number;
  bombs: number; range: number; boots: number;
  kick: boolean; glove: boolean; remote: boolean;
  /** Items to drop when they are out. */
  bag: number[];
  queue: number[];
  /** Number of the last command that was handled, and the last that arrived. */
  seq: number; received: number;
  budget: number;
  nextRevenge: number;
  /** Who burned them in this tick. -1: a wall. */
  burnedBy?: number | undefined;
  moved: boolean;
};
type Bomb = {
  id: number; by: number; x: number; y: number;
  fuse: number; range: number; remote: boolean;
  roll: number; halt: boolean;
  /** Counts as one of the owner's bombs. */
  counts: boolean;
  flight?: { dir: number; left: number } | undefined;
};
type Setup = Pick<BlastSettings, "crates" | "items" | "skulls" | "revenge" | "seconds">;

/** Where people begin: the corners first, then the sides and the middle. All in even rows and columns. */
export function spots(w: number, h: number, count: number): [number, number][] {
  const even = (n: number) => Math.round(n / 2) * 2;
  const [right, bottom, middle, half] = [w - 1, h - 1, even((w - 1) / 2), even((h - 1) / 2)];
  if (count === 2) return [[0, 0], [right, bottom]];
  const corners: [number, number][] = [[0, 0], [right, 0], [right, bottom], [0, bottom]];
  const sides: [number, number][] = [[right, half], [0, half]];
  const ends = (columns: number[]) => columns.flatMap((x): [number, number][] => [[x, 0], [x, bottom]]);
  const more = count > 11 ? [...ends([even(right / 4), middle, even((right * 3) / 4)]), ...sides]
    : count > 9 ? [...ends([even(right / 3), even((right * 2) / 3)]), ...sides]
      : count > 7 ? [...ends([middle]), ...sides] : count > 5 ? ends([middle]) : [];
  const all = [...corners, ...more];
  if (all.length < count) all.push([middle, half]);
  // Around the arena, so that teams stand together
  const angle = ([x, y]: [number, number]) => Math.atan2(y - bottom / 2, x - right / 2);
  return all.slice(0, count).sort((a, b) => angle(a) - angle(b));
}

export function shuffle<T>(list: T[], random: (max: number) => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** One round. It has no clock of its own: every tick() is 25 ms. */
export default class Arena {
  readonly w: number;
  readonly h: number;
  readonly cells: Uint8Array;
  readonly items: Uint8Array;
  readonly actors: Actor[];
  readonly bombs = new Map<number, Bomb>();
  tick = 0;
  /** What happened since the last take(). */
  #changes: Change[] = [];
  /** What is in the crates. Pages never hear of it. */
  readonly #hidden: Uint8Array;
  readonly #flames = new Map<number, { until: number; by: number }>();
  readonly #burning = new Map<number, number>();
  #blasts: { at: number; view: BlastView }[] = [];
  readonly #random: (max: number) => number;
  readonly #revenge: boolean;
  readonly #walls: { from: number; pace: number; closed: number };
  readonly #spiral: number[];
  #ids = 0;
  /** Set when the round is decided. Nobody can be hurt any more. */
  done = false;
  /** Called when someone is out. */
  onOut: (who: number, by: number) => void = () => {};

  /** `entries` have to be sorted by team. `random` returns a whole number below its argument. */
  constructor(entries: Entry[], setup: Setup, random: (max: number) => number) {
    this.#random = random;
    this.#revenge = setup.revenge;
    const [, w, h] = SIZES.find(([most]) => entries.length <= most) ?? SIZES.at(-1)!;
    this.w = w;
    this.h = h;
    this.cells = new Uint8Array(w * h);
    this.items = new Uint8Array(w * h);
    this.#hidden = new Uint8Array(w * h);
    this.#spiral = spiral(w, h);
    this.#walls = { from: setup.seconds * SECOND, pace: Math.max(1, Math.round(CLOSING / this.#spiral.length)), closed: 0 };

    const places = spots(w, h, entries.length);
    const turn = random(places.length);
    this.actors = entries.map(({ id, side }, i) => {
      const [x, y] = places[(i + turn) % places.length]!;
      return {
        id, side, x: x * TILE, y: y * TILE, face: 3, life: 1, curse: 0, curseEnds: 0, cursedAt: 0,
        bombs: 1, range: 2, boots: 0, kick: false, glove: false, remote: false, bag: [],
        queue: [], seq: 0, received: 0, budget: 0, nextRevenge: 0, moved: false,
      };
    });

    const safe = new Set(places.flatMap(([x, y]) => [[x, y], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]
      .filter(([a, b]) => this.#inside(a!, b!)).map(([a, b]) => this.#at(a!, b!))));
    const open: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x % 2 && y % 2) this.cells[this.#at(x, y)] = PILLAR;
        else if (!safe.has(this.#at(x, y))) open.push(this.#at(x, y));
      }
    }
    const crates = shuffle(open, random).slice(0, Math.round(open.length * DENSITY[setup.crates]));
    for (const cell of crates) this.cells[cell] = CRATE;
    // Dealt like cards, so that every round has about the same mix
    const mix = MIX.flatMap(([item, often]) => (item === SKULL && !setup.skulls ? [] : Array<number>(often).fill(item)));
    let deck: number[] = [];
    for (const cell of crates.slice(0, Math.round(crates.length * SHARE[setup.items]))) {
      if (!deck.length) deck = shuffle([...mix], random);
      this.#hidden[cell] = deck.pop()!;
    }
  }

  #at = (x: number, y: number) => y * this.w + x;
  #inside = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h;
  #cellOf = ({ x, y }: { x: number; y: number }) => this.#at(tileOf(x), tileOf(y));

  #bombAt(x: number, y: number, except?: Bomb): Bomb | undefined {
    for (const bomb of this.bombs.values()) {
      if (bomb !== except && !bomb.flight && tileOf(bomb.x) === x && tileOf(bomb.y) === y) return bomb;
    }
  }
  /** Whether nothing but people is on a tile. */
  #free = (x: number, y: number, except?: Bomb) =>
    this.#inside(x, y) && this.cells[this.#at(x, y)] === FLOOR && !this.#bombAt(x, y, except);
  /** The edge around the arena, where people walk who are out. */
  #edge = (x: number, y: number) =>
    x >= -1 && y >= -1 && x <= this.w && y <= this.h && (x === -1 || y === -1 || x === this.w || y === this.h);

  // --- What players do ---

  /** Puts commands in line. `seq` is the number of the last one. */
  go(who: Actor, seq: number, commands: number[]): void {
    commands.forEach((command, i) => {
      const number = seq - commands.length + 1 + i;
      if (number <= who.received) return;
      who.received = number;
      who.queue.push(command);
    });
    // Whoever sends too much loses the oldest. Their page finds out where they really are.
    if (who.queue.length > MAX_QUEUE) who.queue.splice(0, who.queue.length - MAX_QUEUE);
  }

  #command(who: Actor, command: number): void {
    const dir = wayOf(command & 7, who.curse);
    if (dir) {
      who.face = dir;
      const before = [who.x, who.y];
      const { x, y, hit } = step(who.x, who.y, dir, speedOf(who.boots, who.curse), who.life === 1 ? this.#free : this.#edge);
      Object.assign(who, { x, y, moved: true });
      if (hit && who.life === 1 && who.kick && before[0] === x && before[1] === y) this.#kick(hit, dir);
    }
    if (this.done) return;
    if (who.life === 1) {
      const cell = this.#cellOf(who);
      const flame = this.#flames.get(cell);
      if (flame) who.burnedBy ??= flame.by;
      else if (this.items[cell]) this.#take(who, cell);
      if (command & 8) this.#place(who);
      if (command & 16) this.#act(who);
    } else if (command & 8) this.#revengeThrow(who);
  }

  #place(who: Actor): void {
    const [x, y] = [tileOf(who.x), tileOf(who.y)];
    const index = this.actors.indexOf(who);
    if (who.curse === NO_BOMBS || !this.#free(x, y)) return;
    if ([...this.bombs.values()].filter((bomb) => bomb.counts && bomb.by === index).length >= who.bombs) return;
    this.#add(index, x, y, who.curse === SHORT ? 1 : who.range, who.remote);
  }

  #add(by: number, x: number, y: number, range: number, remote: boolean, counts = true): Bomb {
    const bomb: Bomb = {
      id: ++this.#ids, by, x: x * TILE, y: y * TILE, range, remote, counts,
      fuse: remote ? REMOTE_FUSE : FUSE, roll: 0, halt: false,
    };
    this.bombs.set(bomb.id, bomb);
    this.#changes.push(["bomb", bomb.id, by, bomb.x, bomb.y, bomb.fuse, remote ? 1 : 0]);
    return bomb;
  }

  #kick([x, y]: [number, number], dir: number): void {
    const bomb = this.#bombAt(x, y);
    if (!bomb || bomb.roll || bomb.x % TILE || bomb.y % TILE) return;
    if (!this.#rollsTo(bomb, dir)) return;
    bomb.roll = dir;
    bomb.halt = false;
  }

  /** The action key: throws the bomb you stand on, or stops your rolling one, or sets off your oldest. */
  #act(who: Actor): void {
    const index = this.actors.indexOf(who);
    const under = this.#bombAt(tileOf(who.x), tileOf(who.y));
    if (who.glove && under && !under.roll) return void this.#throw(under, who.face, THROW);
    const mine = [...this.bombs.values()].filter((bomb) => bomb.by === index && !bomb.flight);
    const rolling = mine.find((bomb) => bomb.roll);
    if (rolling) return void (rolling.halt = true);
    const remote = mine.find((bomb) => bomb.remote);
    if (remote) this.#explode(remote);
  }

  /** Lets a bomb fly at least `reach` tiles, and on until there is room for it. */
  #throw(bomb: Bomb, dir: number, reach: number): boolean {
    const [dx, dy] = DIRS[dir]!;
    const [x, y] = [tileOf(bomb.x), tileOf(bomb.y)];
    const fits = (n: number) => this.#free(x + dx * n, y + dy * n, bomb);
    let far = reach;
    while (!fits(far) && far <= this.w) far++;
    if (!fits(far)) for (far = reach - 1; far > 0 && !fits(far);) far--;
    if (far <= 0) return false;
    this.#changes.push(["fly", bomb.id, bomb.x, bomb.y, (x + dx * far) * TILE, (y + dy * far) * TILE, far * FLIGHT]);
    Object.assign(bomb, { x: (x + dx * far) * TILE, y: (y + dy * far) * TILE, roll: 0, flight: { dir, left: far * FLIGHT } });
    return true;
  }

  #revengeThrow(who: Actor): void {
    const [x, y] = [tileOf(who.x), tileOf(who.y)];
    const dir = y === -1 ? 3 : y === this.h ? 1 : x === -1 ? 2 : 4;
    if ((x === -1 || x === this.w) && (y === -1 || y === this.h)) return; // Nothing to hit from a corner
    if (this.tick < who.nextRevenge) return;
    const bomb = this.#add(this.actors.indexOf(who), x, y, REVENGE_RANGE, false, false);
    if (this.#throw(bomb, dir, THROW)) who.nextRevenge = this.tick + REVENGE_PAUSE;
    else this.#remove(bomb);
  }

  // --- Items ---

  #take(who: Actor, cell: number): void {
    const item = this.items[cell]!;
    this.items[cell] = 0;
    this.#changes.push(["take", cell, this.actors.indexOf(who)]);
    if (item === SKULL) return this.#curse(who, [SLOW, FAST, BACKWARDS, LOOSE, NO_BOMBS, SHORT][this.#random(6)]!, CURSE);
    who.bag.push(item);
    if (item === BOMB) who.bombs = Math.min(MOST.bombs, who.bombs + 1);
    if (item === FLAMES) who.range = Math.min(MOST.range, who.range + 1);
    if (item === BOOTS) who.boots = Math.min(MOST.boots, who.boots + 1);
    if (item === KICK) who.kick = true;
    if (item === GLOVE) who.glove = true;
    if (item === REMOTE) who.remote = true;
    this.#changes.push(["gear", this.actors.indexOf(who), ...this.#gear(who)]);
  }
  #gear = (who: Actor): ActorView["gear"] =>
    [who.bombs, who.range, who.boots, (who.kick ? 1 : 0) + (who.glove ? 2 : 0) + (who.remote ? 4 : 0)];

  #curse(who: Actor, curse: number, ticks: number): void {
    Object.assign(who, { curse, curseEnds: this.tick + ticks, cursedAt: this.tick });
    this.#changes.push(["curse", this.actors.indexOf(who), curse]);
  }

  /** Curses wear off, and go to whoever you touch. */
  #curses(): void {
    for (const who of this.actors) {
      if (!who.curse || who.life !== 1) continue;
      if (this.tick >= who.curseEnds) {
        this.#curse(who, 0, 0);
        continue;
      }
      if (who.curse === LOOSE && this.tick % 12 === 0) this.#place(who);
      if (this.tick - who.cursedAt < CURSE_REST) continue;
      const other = this.actors.find((actor) => actor !== who && actor.life === 1 && !actor.curse
        && this.tick - actor.cursedAt >= CURSE_REST && Math.abs(actor.x - who.x) + Math.abs(actor.y - who.y) < TILE * 0.6);
      if (!other) continue;
      this.#curse(other, who.curse, who.curseEnds - this.tick);
      this.#curse(who, 0, 0);
    }
  }

  // --- Bombs ---

  #rollsTo(bomb: Bomb, dir: number): boolean {
    const [x, y] = [tileOf(bomb.x) + DIRS[dir]![0], tileOf(bomb.y) + DIRS[dir]![1]];
    return this.#free(x, y, bomb) && !this.actors.some((actor) => actor.life === 1 && tileOf(actor.x) === x && tileOf(actor.y) === y);
  }

  #remove(bomb: Bomb): void {
    this.bombs.delete(bomb.id);
    this.#changes.push(["gone", bomb.id]);
  }

  #moveBombs(): void {
    for (const bomb of [...this.bombs.values()]) {
      if (!this.bombs.has(bomb.id)) continue; // Went off together with another one
      if (bomb.flight) {
        if (--bomb.flight.left > 0) continue;
        const { dir } = bomb.flight;
        bomb.flight = undefined;
        // Something can have come to its place in the meantime. Then it bounces on.
        if (!this.#free(tileOf(bomb.x), tileOf(bomb.y), bomb) && !this.#throw(bomb, dir, 1)) this.#remove(bomb);
        continue;
      }
      if (bomb.roll) {
        const centred = bomb.x % TILE === 0 && bomb.y % TILE === 0;
        if (centred && (bomb.halt || !this.#rollsTo(bomb, bomb.roll))) bomb.roll = 0;
        else {
          bomb.x += DIRS[bomb.roll]![0] * ROLL;
          bomb.y += DIRS[bomb.roll]![1] * ROLL;
          this.#changes.push(["roll", bomb.id, bomb.x, bomb.y]);
        }
      }
      if (--bomb.fuse <= 0 || this.#flames.has(this.#cellOf(bomb))) this.#explode(bomb);
    }
  }

  /** Sets off a bomb and every other one that its flames reach. */
  #explode(first: Bomb): void {
    const line = [first];
    this.bombs.delete(first.id);
    for (let bomb; (bomb = line.shift());) {
      const [x, y] = [tileOf(bomb.x), tileOf(bomb.y)];
      const crates: number[] = [];
      this.#burn(this.#at(x, y), bomb.by);
      const reach = [1, 2, 3, 4].map((dir) => {
        const [dx, dy] = DIRS[dir]!;
        for (let n = 1; n <= bomb.range; n++) {
          const [a, b] = [x + dx * n, y + dy * n];
          const cell = this.#at(a, b);
          if (!this.#inside(a, b) || this.cells[cell] !== FLOOR) {
            if (this.#inside(a, b) && this.cells[cell] === CRATE) {
              this.cells[cell] = BURNING;
              this.#burning.set(cell, this.tick + FLAME);
              crates.push(cell);
            }
            return n - 1;
          }
          const other = this.#bombAt(a, b);
          const item = this.items[cell];
          this.#burn(cell, bomb.by);
          if (other) {
            this.bombs.delete(other.id);
            line.push(other);
          }
          if (other || item) return n;
        }
        return bomb.range;
      }) as [number, number, number, number];
      const view: BlastView = [x, y, ...reach];
      this.#blasts.push({ at: this.tick, view });
      this.#changes.push(["blast", bomb.id, ...view, crates]);
    }
  }

  #burn(cell: number, by: number): void {
    this.#flames.set(cell, { until: this.tick + FLAME, by });
    if (!this.items[cell]) return;
    this.items[cell] = 0;
    this.#changes.push(["take", cell, -1]);
  }

  #burnOut(): void {
    for (const [cell, { until }] of this.#flames) if (this.tick >= until) this.#flames.delete(cell);
    for (const [cell, until] of this.#burning) {
      if (this.tick < until) continue;
      this.#burning.delete(cell);
      this.#reveal(cell, this.#hidden[cell]!);
    }
    this.#blasts = this.#blasts.filter(({ at }) => this.tick - at < FLAME);
  }
  #reveal(cell: number, item: number): void {
    this.cells[cell] = FLOOR;
    this.items[cell] = item;
    this.#changes.push(["floor", cell, item]);
  }

  // --- The end of a round ---

  #closeWalls(): void {
    const { from, pace, closed } = this.#walls;
    if (this.done || closed >= this.#spiral.length || this.tick < from + closed * pace) return;
    const cell = this.#spiral[closed]!;
    this.#walls.closed += 1;
    this.cells[cell] = WALL;
    this.items[cell] = 0;
    this.#burning.delete(cell);
    this.#flames.delete(cell);
    for (const bomb of [...this.bombs.values()]) if (!bomb.flight && this.#cellOf(bomb) === cell) this.#remove(bomb);
    this.#changes.push(["wall", closed + 1]);
    for (const actor of this.actors) if (actor.life === 1 && this.#cellOf(actor) === cell) actor.burnedBy = -1;
  }

  /** Takes someone out of the round. Some of what they had stays behind. */
  out(index: number, by: number, leaves = false): void {
    const who = this.actors[index]!;
    const was = who.life;
    who.life = this.#revenge && !leaves ? 2 : 0;
    if (was !== 1) {
      if (was !== who.life) this.#changes.push(["out", index, index, who.life]);
      return;
    }
    // Nobody is left to set these off
    for (const bomb of this.bombs.values()) if (bomb.by === index) bomb.fuse = Math.min(bomb.fuse, FUSE);
    this.#changes.push(["out", index, by, who.life]);
    const [x, y] = [tileOf(who.x), tileOf(who.y)];
    if (who.life === 2) this.#toEdge(who, x, y);
    who.curse = 0;
    const open = [...this.cells.keys()].filter((cell) => this.cells[cell] === FLOOR && !this.items[cell] && !this.#flames.has(cell)
      && !this.#bombAt(cell % this.w, Math.floor(cell / this.w)) && !this.actors.some((actor) => actor.life === 1 && this.#cellOf(actor) === cell));
    const places = shuffle(open, this.#random);
    for (const item of shuffle(who.bag, this.#random).slice(0, Math.ceil(who.bag.length / 2))) {
      const cell = places.pop();
      if (cell !== undefined) this.#reveal(cell, item);
    }
    who.bag = [];
    this.onOut(index, by);
  }

  /** Puts someone on the nearest part of the edge. */
  #toEdge(who: Actor, x: number, y: number): void {
    const ways = [[x + 1, -1, y], [y + 1, x, -1], [this.w - x, this.w, y], [this.h - y, x, this.h]];
    const [, a, b] = ways.reduce((best, way) => (way[0]! < best[0]! ? way : best));
    Object.assign(who, { x: a! * TILE, y: b! * TILE, moved: true, nextRevenge: this.tick + REVENGE_PAUSE / 2 });
  }

  /** The teams or people who are still in. */
  sides = () => new Set(this.actors.filter((actor) => actor.life === 1).map((actor) => actor.side));

  /** Goes on by 25 ms. */
  next(): void {
    this.tick += 1;
    for (const who of this.actors) {
      who.budget = Math.min(CATCH_UP, who.budget + 1);
      while (who.queue.length && who.budget && who.burnedBy === undefined) {
        who.budget -= 1;
        const command = who.queue.shift()!;
        who.seq = who.received - who.queue.length;
        if (who.life) this.#command(who, command);
      }
    }
    this.#burnOut();
    if (!this.done) this.#curses();
    this.#moveBombs();
    this.#closeWalls();
    if (this.done) return;
    const burned = this.actors.map((who) => (who.life === 1 ? who.burnedBy ?? this.#flames.get(this.#cellOf(who))?.by : undefined));
    burned.forEach((by, index) => {
      this.actors[index]!.burnedBy = undefined;
      if (by !== undefined) this.out(index, by);
    });
  }

  /** What changed since the last time. */
  take(): { moves: number[]; changes: Change[] } {
    const changes = this.#changes;
    this.#changes = [];
    const moves = this.actors.flatMap((who, i) => (who.moved ? [i, who.x, who.y, who.face] : []));
    for (const who of this.actors) who.moved = false;
    return { moves, changes };
  }

  view(): View {
    return {
      tick: this.tick, w: this.w, h: this.h,
      cells: this.cells.join(""), items: this.items.join(""),
      actors: this.actors.map((who) => ({ id: who.id, x: who.x, y: who.y, face: who.face, life: who.life, curse: who.curse, gear: this.#gear(who) })),
      bombs: [...this.bombs.values()].map((bomb) => [bomb.id, bomb.by, bomb.x, bomb.y, bomb.fuse, bomb.remote ? 1 : 0]),
      blasts: this.#blasts.map(({ at, view }) => [this.tick - at, ...view]),
      walls: { ...this.#walls },
    };
  }
}
