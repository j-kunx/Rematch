import { FLAG, type FieldEvent, type Kind, KINDS, type Turn } from "./protocol.ts";

/** Ticks per second. */
export const RATE = 60;
const SPEED = 1.4; // Units per tick
const BEND = 0.05; // Radians per tick
const RADIUS = 2.5;
/** How close the middle of a line has to come to an item, without its own radius. */
const REACH = 14;
/** How long power-ups work, in ticks. */
const DURATION: Record<Kind, number> = {
  fastSelf: 240, slowSelf: 420, thinSelf: 480, sharpSelf: 420, wallsSelf: 480, flySelf: 200,
  fastOthers: 240, slowOthers: 300, thickOthers: 360, sharpOthers: 300, reverseOthers: 300,
  wallsAll: 480, gapsAll: 420, clearAll: 0,
};
/** Average ticks between two items for a small field, and how many can lie around. */
const ITEMS = { few: { every: 270, most: 6 }, many: { every: 110, most: 14 } };

export type Line = {
  id: string;
  team: number;
  x: number;
  y: number;
  angle: number;
  turn: Turn;
  speed: number;
  radius: number;
  /** The largest radius lately, because the line's own fresh end does not count as an obstacle. */
  wide: number;
  flags: number;
  alive: boolean;
  steer: number;
  /** Units travelled. */
  way: number;
  /** Where the next gap begins, or the current one ends. */
  gapAt: number;
  gap: boolean;
  /** Steering that has arrived but is for later. */
  queue: { turn: Turn; tick: number; steer: number }[];
  effects: { kind: Kind; until: number }[];
};
type Item = { id: number; kind: Kind; x: number; y: number };
type Options = {
  speed: number;
  powerups: "off" | "few" | "many";
  random(): number;
  /** Ticks of the countdown. */
  count: number;
};

const round = (n: number, by: number) => Math.round(n * by) / by;
const mod = (n: number, by: number) => ((n % by) + by) % by;

/** One round: the field, the lines on it and the items. It knows nothing about people or points. */
export default class Field {
  readonly width: number;
  readonly height: number;
  readonly bend: number;
  readonly lines: Line[];
  tick: number;
  /** Everything since the start or the last clearing. For people who come later. */
  log: FieldEvent[] = [];
  /** What happened since it was last taken. */
  #fresh: FieldEvent[] = [];
  readonly items: Item[] = [];
  readonly #options: Options;
  /** One number per square unit: who drew there (from 1), and how far that line was by then. 0 is empty. */
  readonly #grid: Uint32Array;
  #nextItem = 0;
  #itemId = 0;

  constructor(people: { id: string; team: number }[], options: Options) {
    this.#options = options;
    this.tick = -options.count;
    // More room for more people, always 8 to 5. That fills wide windows and phones held sideways.
    const size = Math.sqrt(Math.min(3, 0.75 + 0.13 * people.length));
    this.width = Math.round(880 * size);
    this.height = Math.round(550 * size);
    this.bend = round(BEND * options.speed, 1e5);
    this.#grid = new Uint32Array(this.width * this.height);
    this.lines = [];
    for (const { id, team } of people) this.lines.push(this.#place(id, team));
    this.lines.forEach((line, i) => this.#change(line, i));
    this.#fresh = [];
    this.#planItem();
  }

  /** The new events since the last call. */
  take(): FieldEvent[] {
    const fresh = this.#fresh;
    this.#fresh = [];
    return fresh;
  }

  steer(id: string, turn: Turn, tick: number, steer: number): void {
    const line = this.lines.find((one) => one.id === id);
    if (!line?.alive || line.queue.length >= 20) return;
    // Never before the last one, and not further ahead than a slow connection needs
    const at = Math.max(this.tick, line.queue.at(-1)?.tick ?? this.tick, Math.min(tick, this.tick + 15));
    line.queue.push({ turn, tick: at, steer });
  }

  /** Someone left. Their line stays. */
  remove(id: string): boolean {
    const i = this.lines.findIndex((line) => line.id === id && line.alive);
    if (i < 0) return false;
    this.#crash(i, -2);
    return true;
  }

  /** Moves everything by one tick. Returns the lines that crashed. */
  step(): Line[] {
    const crashed: [number, number][] = [];
    if (this.tick < 0) {
      // Steering in the countdown only sets how the line begins.
      this.lines.forEach((line) => {
        for (const { turn, steer } of line.queue.splice(0)) Object.assign(line, { turn, steer });
      });
      this.tick += 1;
      return [];
    }
    this.#dropItems();
    // First everyone moves, then everyone draws. So nobody has an advantage by being first in the list.
    const before = this.lines.map(({ x, y }) => ({ x, y }));
    this.lines.forEach((line, i) => {
      if (!line.alive) return;
      this.#prepare(line, i);
      const by = this.#move(line, i);
      if (by !== undefined) crashed.push([i, by]);
    });
    for (const [i, by] of crashed) this.#crash(i, by);
    this.lines.forEach((line, i) => {
      if (line.alive && !(line.flags & (FLAG.gap | FLAG.fly))) this.#draw(line, i, before[i]!);
    });
    this.tick += 1;
    this.lines.forEach((line, i) => line.alive && this.#collect(line, i));
    return crashed.map(([i]) => this.lines[i]!);
  }

  // --- Lines ---

  /** Finds a free place away from the others, with room ahead. */
  #place(id: string, team: number): Line {
    const { random } = this.#options;
    const { width, height } = this;
    let best = { x: width / 2, y: height / 2, room: -1 };
    for (let i = 0; i < 40; i++) {
      const x = width * (0.12 + random() * 0.76);
      const y = height * (0.12 + random() * 0.76);
      const room = Math.min(width, ...this.lines.map((line) => Math.hypot(line.x - x, line.y - y)));
      if (room > best.room) best = { x, y, room };
    }
    let angle = 0;
    for (let i = 0; i < 40; i++) {
      angle = random() * 2 * Math.PI;
      const [x, y] = [best.x + Math.cos(angle) * 190, best.y + Math.sin(angle) * 190];
      if (x > 0 && y > 0 && x < width && y < height) break;
    }
    return {
      id, team, x: best.x, y: best.y, angle, turn: 0, speed: 0, radius: RADIUS, wide: RADIUS, flags: 0, alive: true,
      steer: 0, way: 0, gapAt: 120 + random() * 200, gap: false, queue: [], effects: [],
    };
  }

  #has = (line: Line, ...kinds: Kind[]) => line.effects.some(({ kind }) => kinds.includes(kind));

  /** Works out how a line goes on from here, and tells everyone. */
  #change(line: Line, i: number): void {
    const count = (kind: Kind) => line.effects.filter((effect) => effect.kind === kind).length;
    const speed = 1.65 ** (count("fastSelf") + count("fastOthers")) * 0.6 ** (count("slowSelf") + count("slowOthers"));
    const radius = 2 ** count("thickOthers") * 0.5 ** count("thinSelf");
    line.speed = round(SPEED * this.#options.speed * Math.min(2.8, Math.max(0.5, speed)), 1e3);
    line.radius = RADIUS * Math.min(3, Math.max(0.4, radius));
    line.flags = (line.gap ? FLAG.gap : 0)
      | (this.#has(line, "flySelf") ? FLAG.fly : 0)
      | (this.#has(line, "wallsSelf", "wallsAll", "flySelf") ? FLAG.wrap : 0)
      | (this.#has(line, "reverseOthers") ? FLAG.reverse : 0)
      | (this.#has(line, "sharpSelf", "sharpOthers") ? FLAG.sharp : 0);
    // The server goes on with the same rounded numbers, so that the pages do not drift away from it.
    line.x = round(line.x, 100);
    line.y = round(line.y, 100);
    line.angle = round(mod(line.angle, 2 * Math.PI), 1e4);
    this.#add(["line", Math.max(0, this.tick), i, line.x, line.y, line.angle, line.turn, line.speed, line.radius, line.flags, line.steer]);
  }

  /** Everything that changes a line before it moves: effects that end, steering and gaps. */
  #prepare(line: Line, i: number): void {
    let changed = this.tick === 0;
    const old = line.effects.length;
    line.effects = line.effects.filter(({ until }) => until > this.tick);
    if (line.effects.length !== old) {
      line.wide = line.radius;
      changed = true;
    }
    while (line.queue[0] && line.queue[0].tick <= this.tick) {
      const { turn, steer } = line.queue.shift()!;
      if (line.flags & FLAG.sharp && turn && turn !== line.turn) line.angle += (turn * (line.flags & FLAG.reverse ? -1 : 1) * Math.PI) / 2;
      Object.assign(line, { turn, steer });
      this.#change(line, i);
      changed = false;
    }
    if (line.way >= line.gapAt) {
      const { random } = this.#options;
      line.gap = !line.gap;
      line.gapAt = line.way + (line.gap ? line.radius * 8 : this.#has(line, "gapsAll") ? 20 + random() * 40 : 110 + random() * 200);
      changed = true;
    }
    if (changed) this.#change(line, i);
  }

  /** Moves a line. Returns what it crashed into: -1 for the wall, or whose line. */
  #move(line: Line, i: number): number | undefined {
    if (!(line.flags & FLAG.sharp)) line.angle += line.turn * (line.flags & FLAG.reverse ? -1 : 1) * this.bend;
    const steps = Math.ceil(line.speed);
    const [dx, dy] = [(Math.cos(line.angle) * line.speed) / steps, (Math.sin(line.angle) * line.speed) / steps];
    for (let n = 0; n < steps; n++) {
      line.x += dx;
      line.y += dy;
      if (line.flags & FLAG.wrap) {
        line.x = mod(line.x, this.width);
        line.y = mod(line.y, this.height);
      }
      line.way += line.speed / steps;
      const by = line.flags & FLAG.fly ? undefined : this.#hit(line, i);
      if (by !== undefined) return by;
    }
  }

  /** What is right in front of a line. */
  #hit(line: Line, i: number): number | undefined {
    const { width, height } = this;
    const reach = line.radius + 0.5;
    const sides = Math.ceil(line.radius * 1.4);
    const own = 3 * Math.max(line.radius, line.wide) + 3;
    for (let n = -sides; n <= sides; n++) {
      const angle = line.angle + (n / sides) * 1.35;
      let x = Math.floor(line.x + Math.cos(angle) * reach);
      let y = Math.floor(line.y + Math.sin(angle) * reach);
      if (x < 0 || y < 0 || x >= width || y >= height) {
        if (!(line.flags & FLAG.wrap)) return -1;
        x = mod(x, width);
        y = mod(y, height);
      }
      const cell = this.#grid[y * width + x]!;
      if (!cell) continue;
      const by = (cell & 31) - 1;
      if (by !== i || line.way - (cell >>> 5) > own) return by;
    }
  }

  /** Marks where a line went during this tick. */
  #draw(line: Line, i: number, from: { x: number; y: number }): void {
    let [dx, dy] = [line.x - from.x, line.y - from.y];
    // Went over the edge: only the new end
    if (Math.abs(dx) > this.width / 2 || Math.abs(dy) > this.height / 2) dx = dy = 0;
    const steps = Math.ceil(line.speed);
    const mark = ((Math.floor(line.way) << 5) | (i + 1)) >>> 0;
    const { radius } = line;
    for (let n = 0; n < steps; n++) {
      const x = line.x - (dx * n) / steps;
      const y = line.y - (dy * n) / steps;
      const bottom = Math.min(this.height - 1, Math.floor(y + radius));
      for (let row = Math.max(0, Math.floor(y - radius)); row <= bottom; row++) {
        const half = Math.sqrt(Math.max(0, radius * radius - (row + 0.5 - y) ** 2));
        const start = row * this.width + Math.max(0, Math.round(x - half));
        const end = row * this.width + Math.min(this.width, Math.round(x + half));
        for (let cell = start; cell < end; cell++) this.#grid[cell] = mark;
      }
    }
  }

  #crash(i: number, by: number): void {
    const line = this.lines[i]!;
    line.alive = false;
    this.#add(["crash", Math.max(0, this.tick), i, round(line.x, 100), round(line.y, 100), by]);
  }

  #add(event: FieldEvent): void {
    this.log.push(event);
    this.#fresh.push(event);
  }

  // --- Items ---

  #planItem(): void {
    if (this.#options.powerups === "off") return;
    const { every } = ITEMS[this.#options.powerups];
    this.#nextItem = Math.max(0, this.tick) + (every * (0.5 + this.#options.random())) / (0.8 + this.lines.length / 10);
  }

  #dropItems(): void {
    const { powerups, random } = this.#options;
    if (powerups === "off" || this.tick < this.#nextItem) return;
    this.#planItem();
    if (this.items.length >= ITEMS[powerups].most) return;
    const kind = KINDS[Math.floor(random() * KINDS.length)]!;
    for (let i = 0; i < 20; i++) {
      const x = Math.round(30 + random() * (this.width - 60));
      const y = Math.round(30 + random() * (this.height - 60));
      const near = (other: { x: number; y: number }, by: number) => Math.hypot(other.x - x, other.y - y) < by;
      if (this.items.some((item) => near(item, 50)) || this.lines.some((line) => line.alive && near(line, 60))) continue;
      return this.put(kind, x, y);
    }
  }

  /** Puts an item on the field. */
  put(kind: Kind, x: number, y: number): void {
    const item = { id: ++this.#itemId, kind, x, y };
    this.items.push(item);
    this.#add(["item", this.tick, item.id, kind, x, y]);
  }

  #collect(line: Line, i: number): void {
    for (const item of [...this.items]) {
      if (Math.hypot(item.x - line.x, item.y - line.y) > REACH + line.radius) continue;
      this.items.splice(this.items.indexOf(item), 1);
      this.#add(["pick", this.tick, item.id, i, item.kind]);
      if (item.kind === "clearAll") {
        this.#clear();
        continue;
      }
      const until = this.tick + DURATION[item.kind];
      this.lines.forEach((other, n) => {
        const works = item.kind.endsWith("Self") ? other === line : item.kind.endsWith("All") || other.team !== line.team;
        if (!other.alive || !works) return;
        other.effects.push({ kind: item.kind, until });
        other.wide = other.radius;
        if (item.kind === "gapsAll" && !other.gap) other.gapAt = Math.min(other.gapAt, other.way + 20);
        this.#add(["effect", this.tick, n, item.kind, until]);
        this.#change(other, n);
      });
    }
  }

  #clear(): void {
    this.#grid.fill(0);
    // Whatever came before does not matter any more, only how things are now.
    const fresh = this.#fresh;
    this.log = [];
    for (const { id, kind, x, y } of this.items) this.#add(["item", this.tick, id, kind, x, y]);
    this.lines.forEach((line, i) => {
      if (!line.alive) return;
      for (const { kind, until } of line.effects) this.#add(["effect", this.tick, i, kind, until]);
    });
    this.#fresh = fresh;
    this.lines.forEach((line, i) => line.alive && this.#change(line, i));
  }
}
