// Paints the land. It is made of square cells, but its borders look round.
import { emptyLand, OUTSIDE, unpack, widthOf } from "./turf-rules.js";

/** How far the side of the land can be seen below it, in cells. */
const DEPTH = 0.5;
/** Cells on each side that decide where a border runs. With fewer, slanted borders look like stairs. */
const REACH = 2;
/** Rows that matter for one cell: its own, those around it, and one more above for the side of the land. */
const ROWS = REACH * 2 + 2;

const parse = (color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));

export class Land {
  /** One canvas for all land, `size` pixels for each cell. */
  canvas = document.createElement("canvas");
  counts = new Uint32Array(256);
  total;
  #ctx;
  #colors;
  #pixels;
  #across;
  #down;
  #above;
  #first = 0;
  #second = 0;
  #clear = 1;

  /** `colorOf` gives each side's colour like #aabbcc. */
  constructor(radius, colorOf) {
    this.radius = radius;
    this.width = widthOf(radius);
    this.cells = emptyLand(radius);
    this.total = this.cells.reduce((sum, side) => sum + (side !== OUTSIDE), 0);
    // Phones cannot have very large canvases.
    this.size = Math.max(6, Math.min(12, Math.floor(2800 / this.width)));
    this.canvas.width = this.canvas.height = this.width * this.size;
    this.#ctx = this.canvas.getContext("2d");
    this.#pixels = this.#ctx.createImageData(this.size, this.size);
    this.#colors = Array.from({ length: 256 }, (_, side) => {
      const color = side && side !== OUTSIDE ? parse(colorOf(side)) : [0, 0, 0];
      return { color, dark: color.map((part) => part * 0.55), css: `rgb(${color})` };
    });
    this.#across = this.#weights(REACH * 2 + 1, REACH, 0);
    this.#down = this.#weights(ROWS, REACH + 1, 0);
    this.#above = this.#weights(ROWS, REACH + 1, DEPTH);
  }

  /** For each pixel of a cell: how much the cells around it count there, less and less further away. */
  #weights(cells, middle, shift) {
    return Array.from({ length: this.size }, (_, pixel) => {
      const place = middle + (pixel + 0.5) / this.size - shift;
      const near = Float64Array.from({ length: cells }, (_, i) => (Math.abs(i - Math.floor(place)) > REACH ? 0 : Math.exp(-((i + 0.5 - place) ** 2) / 2)));
      const sum = near.reduce((a, b) => a + b);
      return near.map((weight) => weight / sum);
    });
  }

  /** Takes over packed cells and paints them. */
  set(runs) {
    const dirty = new Set();
    const { cells, counts, width } = this;
    unpack(runs, (cell, side) => {
      counts[cells[cell]] -= 1;
      counts[side] += 1;
      cells[cell] = side;
      // The neighbours' borders change too, and what is below them.
      for (let row = -REACH; row <= REACH + 1; row++) for (let column = -REACH; column <= REACH; column++) dirty.add(cell + row * width + column);
    });
    for (const cell of dirty) this.#paint(cell);
  }

  /** How much of each side is around each pixel of a cell: a list for the cell, and one for what is a bit above it. */
  #fields(row, column, sides) {
    const { cells, width, size } = this;
    const part = new Float64Array(size);
    return sides.map((side) => {
      const here = new Float64Array(size * size);
      const above = new Float64Array(size * size);
      for (let y = 0; y < ROWS; y++) {
        part.fill(0);
        for (let x = 0; x <= REACH * 2; x++) {
          const at = column + x - REACH;
          if (at < 0 || at >= width || cells[(row + y - REACH - 1) * width + at] !== side) continue;
          for (let i = 0; i < size; i++) part[i] += this.#across[i][x];
        }
        for (let j = 0; j < size; j++) {
          const [down, up] = [this.#down[j][y], this.#above[j][y]];
          for (let i = 0; i < size; i++) {
            here[j * size + i] += part[i] * down;
            above[j * size + i] += part[i] * up;
          }
        }
      }
      return { side, here, above };
    });
  }
  /** Finds the side with the most and the one after it at a pixel, and how clear it is from 0 to 1. */
  #most(fields, list, at) {
    let [first, second, most, more] = [0, 0, 0, 0];
    for (const field of fields) {
      const sum = field[list][at];
      if (sum > most) {
        second = first;
        more = most;
        first = field.side;
        most = sum;
      } else if (sum > more) {
        second = field.side;
        more = sum;
      }
    }
    this.#first = first;
    this.#second = second;
    this.#clear = Math.min(1, 0.5 + (most - more) * this.size * 0.6);
  }

  #paint(cell) {
    const { cells, width, size } = this;
    const column = cell % width;
    const row = Math.floor(cell / width);
    if (row < 0 || row >= width) return;
    const side = cells[cell];
    let plain = true;
    for (let y = -REACH - 1; y <= REACH && plain; y++) for (let x = -REACH; x <= REACH; x++) if (cells[cell + y * width + x] !== side) plain = false;
    if (plain) {
      this.#ctx.clearRect(column * size, row * size, size, size);
      if (!side || side === OUTSIDE) return;
      this.#ctx.fillStyle = this.#colors[side].css;
      this.#ctx.fillRect(column * size, row * size, size, size);
      return;
    }
    const { data } = this.#pixels;
    const sides = new Set();
    for (let y = -REACH - 1; y <= REACH; y++) for (let x = -REACH; x <= REACH; x++) sides.add(cells[cell + y * width + x] ?? OUTSIDE);
    sides.delete(OUTSIDE);
    const fields = this.#fields(row, column, [...sides]);
    const NOTHING = [[0, 0, 0], 0];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        this.#most(fields, "here", y * size + x);
        const [first, second, clear] = [this.#first, this.#second, this.#clear];
        let below = NOTHING;
        if (!first || (!second && clear < 1)) {
          this.#most(fields, "above", y * size + x);
          const [owner, other, sure] = [this.#first, this.#second, this.#clear];
          if (owner) below = [this.#colors[owner].dark, other ? 1 : sure];
          else if (other) below = [this.#colors[other].dark, 1 - sure];
        }
        const [one, a] = first ? [this.#colors[first].color, 1] : below;
        const [two, b] = second ? [this.#colors[second].color, 1] : below;
        const [m, n] = [a * clear, b * (1 - clear)];
        const at = (y * size + x) * 4;
        for (let part = 0; part < 3; part++) data[at + part] = m + n ? (one[part] * m + two[part] * n) / (m + n) : 0;
        data[at + 3] = (m + n) * 255;
      }
    }
    this.#ctx.putImageData(this.#pixels, column * size, row * size);
  }
}
