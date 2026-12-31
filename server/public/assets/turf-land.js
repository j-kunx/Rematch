// Keeps the land and finds the outlines of what belongs to each side. The land is made of square cells, but its
// borders are smooth curves, so that they are sharp at every size.
import { emptyLand, OUTSIDE, unpack, widthOf } from "./turf-rules.js";

/** Cells on each side that decide where a border runs. With fewer, slanted borders look like stairs. */
const REACH = 2;
/** How often an outline is evened out. */
const EVEN = 2;

// Outlines run between the middles of four cells each: top left 1, top right 2, bottom right 4, bottom left 8.
// For every mix of cells that belong to a side: where its outline comes from and goes to, with the side on the right.
const [TOP, RIGHT, BOTTOM, LEFT] = [0, 1, 2, 3];
const WAYS = {
  1: [TOP, LEFT], 2: [RIGHT, TOP], 4: [BOTTOM, RIGHT], 8: [LEFT, BOTTOM],
  3: [RIGHT, LEFT], 6: [BOTTOM, TOP], 12: [LEFT, RIGHT], 9: [TOP, BOTTOM],
  14: [LEFT, TOP], 13: [TOP, RIGHT], 11: [RIGHT, BOTTOM], 7: [BOTTOM, LEFT],
};

export class Land {
  counts = new Uint32Array(256);
  total;
  /** By side: its outline as a path, and the box around it as [left, top, right, bottom]. */
  #shapes = new Map();
  #stale = new Set();
  /** Who has the most around the middle of each cell. */
  #owners;
  /** The cells around one, and how much each of them counts. */
  #around;
  #weights;
  /** Cells whose surroundings changed. */
  #near;
  #isNear;
  // For an outline that is being traced, by edge: the next edge, and if it goes through the middle
  // of four cells, the first of them + 1
  #next;
  #through;

  constructor(radius) {
    this.radius = radius;
    this.width = widthOf(radius);
    this.cells = emptyLand(radius);
    this.total = this.cells.reduce((sum, side) => sum + (side !== OUTSIDE), 0);
    this.#owners = new Uint8Array(this.cells.length);
    this.#next = new Int32Array(this.cells.length * 2).fill(-1);
    this.#through = new Int32Array(this.cells.length * 2);
    this.#near = new Int32Array(this.cells.length);
    this.#isNear = new Uint8Array(this.cells.length);
    const places = Array.from({ length: (2 * REACH + 1) ** 2 }, (_, i) => [(i % (2 * REACH + 1)) - REACH, Math.floor(i / (2 * REACH + 1)) - REACH]);
    this.#around = Int32Array.from(places, ([x, y]) => y * this.width + x);
    this.#weights = Float64Array.from(places, ([x, y]) => Math.exp(-(x * x + y * y) / 2));
  }

  /** Takes over packed cells. Returns the box in which the picture changes as [left, top, right, bottom], if any. */
  set(runs) {
    const { cells, counts, width } = this;
    const [around, near, isNear, owners] = [this.#around, this.#near, this.#isNear, this.#owners];
    let count = 0;
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    unpack(runs, (cell, side) => {
      counts[cells[cell]] -= 1;
      counts[side] += 1;
      cells[cell] = side;
      for (let i = 0; i < around.length; i++) {
        const other = cell + around[i];
        if (other < 0 || other >= cells.length || isNear[other]) continue;
        isNear[other] = 1;
        near[count++] = other;
      }
    });
    for (let i = 0; i < count; i++) {
      const cell = near[i];
      isNear[cell] = 0;
      const column = cell % width;
      const row = Math.floor(cell / width);
      box[0] = Math.min(box[0], column);
      box[1] = Math.min(box[1], row);
      box[2] = Math.max(box[2], column);
      box[3] = Math.max(box[3], row);
      // Nothing at the rim, so that every outline is closed
      if (cell < width || column < 1 || cell >= cells.length - width || column >= width - 1) continue;
      this.#stale.add(owners[cell]);
      owners[cell] = this.#ownerAt(cell);
      this.#stale.add(owners[cell]);
    }
    // Evening out an outline moves it a little further away too
    return count ? box.map((at, i) => at - width / 2 + (i < 2 ? -EVEN - 1 : EVEN + 2)) : undefined;
  }

  /** How much of a side is around a cell. */
  #amount(cell, side) {
    const [cells, around, weights] = [this.cells, this.#around, this.#weights];
    let sum = 0;
    for (let i = 0; i < around.length; i++) if (cells[cell + around[i]] === side) sum += weights[i];
    return sum;
  }
  #ownerAt(cell) {
    const [cells, around] = [this.cells, this.#around];
    let best = OUTSIDE;
    let most = -1; // Not counted yet
    for (let i = 0; i < around.length; i++) {
      const side = cells[cell + around[i]] ?? OUTSIDE;
      if (side === OUTSIDE || side === best) continue;
      if (best === OUTSIDE) {
        best = side;
        continue;
      }
      if (most < 0) most = this.#amount(cell, best);
      const amount = this.#amount(cell, side);
      if (amount > most) [best, most] = [side, amount];
    }
    return best === OUTSIDE ? 0 : best;
  }

  /** The outlines of all sides that have land. */
  shapes() {
    for (const side of this.#stale) {
      if (!side) continue;
      const shape = this.#trace(this.#owners, side, (from, to) => {
        // The place where both sides have the same amount
        const other = this.#owners[to];
        const here = this.#amount(from, side) - this.#amount(from, other);
        const there = this.#amount(to, other) - this.#amount(to, side);
        return here + there > 0 ? here / (here + there) : 0.5;
      });
      if (shape) this.#shapes.set(side, shape);
      else this.#shapes.delete(side);
    }
    this.#stale.clear();
    return this.#shapes;
  }
  /** The outline of only those of these packed cells that belong to a side. */
  shapeOf(runs, side) {
    const some = new Uint8Array(this.cells.length);
    unpack(runs, (cell, owner) => (some[cell] = owner === side ? 1 : 0));
    return this.#trace(some, 1, () => 0.5);
  }

  /** Walks around everything that belongs to a side. `cross` tells how far a border is from one cell to the next. */
  #trace(owners, side, cross) {
    const { width } = this;
    const [next, through] = [this.#next, this.#through];
    const starts = [];
    for (let row = 0; row < width - 1; row++) {
      for (let cell = row * width, end = cell + width - 1; cell < end; cell++) {
        const a = owners[cell];
        const b = owners[cell + 1];
        const c = owners[cell + width + 1];
        const d = owners[cell + width];
        const mine = (a === side ? 1 : 0) + (b === side ? 2 : 0) + (c === side ? 4 : 0) + (d === side ? 8 : 0);
        if (!mine || mine === 15) continue;
        // An edge is known by the cell at its start: twice the cell, + 1 if it goes down
        const edges = [cell * 2, cell * 2 + 3, (cell + width) * 2, cell * 2 + 1];
        const link = ([from, to], middle = false) => {
          next[edges[from]] = edges[to];
          through[edges[from]] = middle ? cell + 1 : 0;
          starts.push(edges[from]);
        };
        if (mine === 5 || mine === 10) {
          // Two corners across from each other. Only one of the two pairs can be connected.
          const others = mine === 5 ? [b, d] : [a, c];
          const joined = others[0] !== others[1] || side > others[0];
          if (mine === 5) for (const one of joined ? [13, 7] : [1, 4]) link(WAYS[one]);
          else for (const one of joined ? [14, 11] : [2, 8]) link(WAYS[one]);
        } else {
          // Where three sides meet, they all meet in the middle.
          const meet = a !== c && b !== d && new Set([a, b, c, d]).size > 2;
          link(WAYS[mine], meet);
        }
      }
    }
    if (!starts.length) return;
    const path = new Path2D();
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    const half = width / 2;
    for (const start of starts) {
      if (next[start] < 0) continue;
      const points = [];
      for (let edge = start; next[edge] >= 0; ) {
        const from = edge >> 1;
        const to = from + (edge & 1 ? width : 1);
        const part = owners[from] === side ? cross(from, to) : 1 - cross(to, from);
        const [x, y] = [(from % width) + 0.5 - half, Math.floor(from / width) + 0.5 - half];
        points.push(edge & 1 ? { x, y: y + part } : { x: x + part, y });
        const after = next[edge];
        if (through[edge]) {
          const cell = through[edge] - 1;
          points.push({ x: (cell % width) + 1 - half, y: Math.floor(cell / width) + 1 - half, fixed: true });
        }
        next[edge] = -1;
        edge = after;
      }
      this.#draw(path, box, points);
    }
    return { path, box };
  }

  /** Adds a closed curve along these points. Neighbours get exactly the same curve from the other side. */
  #draw(path, box, points) {
    const count = points.length;
    let even = points;
    for (let i = 0; i < EVEN; i++) {
      const now = even;
      even = now.map((point, n) => {
        if (point.fixed) return point;
        const [a, b] = [now[(n + count - 1) % count], now[(n + 1) % count]];
        return { x: (a.x + 2 * point.x + b.x) / 4, y: (a.y + 2 * point.y + b.y) / 4 };
      });
    }
    const middle = (n) => {
      const [a, b] = [even[n % count], even[(n + 1) % count]];
      return [(a.x + b.x) / 2, (a.y + b.y) / 2];
    };
    path.moveTo(...middle(0));
    for (let n = 1; n <= count; n++) {
      const { x, y, fixed } = even[n % count];
      if (fixed) {
        path.lineTo(x, y);
        path.lineTo(...middle(n));
      } else path.quadraticCurveTo(x, y, ...middle(n));
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
    path.closePath();
  }
}
