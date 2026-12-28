/** The bottom rows are rock that nothing gets through. */
export const ROCK = 16;

/** Solid parts of each column from top to bottom: [start, end, start, end, ...]. The end is not included. */
export type Columns = number[][];

/** The ground as one byte per point, so it can have holes, tunnels and overhangs. */
export class Terrain {
  readonly width: number;
  readonly height: number;
  readonly #cells: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.#cells = new Uint8Array(width * height);
  }

  /** Below the field everything is solid. Beside it the ground goes on as high as at its edge. */
  solid(x: number, y: number): boolean {
    const [column, row] = [Math.min(this.width - 1, Math.max(0, Math.round(x))), Math.round(y)];
    if (row >= this.height) return true;
    return row >= 0 && this.#cells[row * this.width + column] === 1;
  }

  /** Digs (0) or fills (1) a circle. The page does exactly the same. */
  circle(cx: number, cy: number, r: number, value: 0 | 1): void {
    const bottom = Math.min(this.height - ROCK - 1, Math.floor(cy + r));
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= bottom; y++) {
      const half = Math.sqrt(r * r - (y - cy) ** 2);
      const from = Math.max(0, Math.ceil(cx - half));
      const to = Math.min(this.width - 1, Math.floor(cx + half));
      if (from <= to) this.#cells.fill(value, y * this.width + from, y * this.width + to + 1);
    }
  }

  fill(x: number, from: number, to: number): void {
    for (let y = Math.max(0, Math.round(from)); y < Math.min(this.height, to); y++) this.#cells[y * this.width + x] = 1;
  }

  /** The first solid row at x, looking down from y. */
  ground(x: number, y: number): number {
    let row = Math.round(y);
    while (!this.solid(x, row)) row++;
    return row;
  }

  columns(): Columns {
    return Array.from({ length: this.width }, (_, x) => {
      const runs: number[] = [];
      let inside = false;
      for (let y = 0; y < this.height; y++) {
        const now = this.#cells[y * this.width + x] === 1;
        if (now !== inside) runs.push(y);
        inside = now;
      }
      if (inside) runs.push(this.height);
      return runs;
    });
  }
}

/** Makes hills with a level spot for each tank, and sometimes a rock in the air. */
export function landscape(tanks: number, random: () => number): { terrain: Terrain; spots: number[] } {
  const width = tanks <= 4 ? 1200 : tanks <= 8 ? 1500 : 1800;
  const height = Math.round(width * 0.42);
  const terrain = new Terrain(width, height);
  const waves = [[1.2, 1], [2.3, 0.7], [4.1, 0.38], [7.3, 0.16], [17, 0.035]].map(([turns, size]) => ({
    turns: turns! * (0.8 + random() * 0.4), size: size!, start: random() * Math.PI * 2,
  }));
  const shape = Array.from({ length: width }, (_, x) =>
    waves.reduce((sum, { turns, size, start }) => sum + size * Math.sin((x / width) * turns * Math.PI * 2 + start), 0));
  const [low, high] = [Math.min(...shape), Math.max(...shape)];
  const steep = 0.38 + random() * 0.14;
  const tops = shape.map((value) => height * (0.4 + ((value - low) / (high - low)) * steep));

  const margin = 50;
  const room = (width - 2 * margin) / tanks;
  const spots = Array.from({ length: tanks }, (_, i) => Math.round(margin + room * (i + 0.5 + (random() - 0.5) * 0.4)));
  for (const spot of spots) {
    const level = tops[spot]!;
    for (let x = Math.max(0, spot - 60); x <= Math.min(width - 1, spot + 60); x++) {
      const pull = Math.min(1, (60 - Math.abs(x - spot)) / 38);
      tops[x] = tops[x]! * (1 - pull) + level * pull;
    }
  }
  tops.forEach((top, x) => terrain.fill(x, top, height));

  if (random() < 0.6) {
    const [cx, cy] = [width * (0.3 + random() * 0.4), height * (0.2 + random() * 0.08)];
    const [rx, ry] = [80 + random() * 60, 20 + random() * 12];
    for (let x = Math.ceil(cx - rx); x < cx + rx; x++) {
      const half = ry * Math.sqrt(1 - ((x - cx) / rx) ** 2);
      // Leaves the hills below free, or the rock would stand on them
      if (tops[x]! - cy > 100) terrain.fill(x, cy - half * 0.6, cy + half * (1.3 + 0.25 * Math.sin(x / 9)));
    }
  }
  return { terrain, spots };
}
