import { randomInt } from "node:crypto";
import { createLayout, edgeVertices, type Cell } from "../../public/assets/cloudstead-geometry.js";
import { GOODS, type Board, type Good } from "./protocol.ts";
import { MAPS, type MapName } from "./settings.ts";

export type Random = (max: number) => number;

const SIDES: Cell[] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const key = ([q, r]: Cell) => `${q},${r}`;
const distance = ([q, r]: Cell) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));

export function shuffled<T>(items: Iterable<T>, random: Random = randomInt): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** All cells up to a distance from the middle. */
function disc(radius: number): Cell[] {
  const cells: Cell[] = [];
  for (let q = -radius; q <= radius; q++) for (let r = -radius; r <= radius; r++) if (distance([q, r]) <= radius) cells.push([q, r]);
  return cells;
}

/** The isles of a map, more of them for more players. */
export function cellsOf(map: Exclude<MapName, "random">, players: number, random: Random): Cell[] {
  const big = players > 4;
  // One solid piece of land, row by row
  if (map === "plateau") {
    const rows = big ? [5, 6, 7, 6, 5] : [3, 4, 5, 4, 3];
    return rows.flatMap((count, i) => Array.from({ length: count }, (_, n): Cell => [(2 * n - count + 1 - (i - 2)) / 2, i - 2]));
  }
  // A ring around a hole in the sky
  if (map === "eye") return disc(3).filter((cell) => distance(cell) > (big ? 0 : 1) && (big || distance(cell) < 3 || (cell[0] + 2 * cell[1] + 12) % 3 !== 0));
  // Two groups and a narrow way between them
  if (map === "twins") {
    const one = disc(big ? 2 : 1);
    const apart = big ? 3 : 2;
    const cells = new Map<string, Cell>();
    for (const [q, r] of one) for (const side of [-1, 1]) {
      const cell: Cell = [q + side * apart, r - (side * (apart - 1)) / (big ? 2 : 1)];
      cells.set(key(cell), cell);
    }
    for (const cell of [[0, 0], [0, 1], [0, -1], [1, 1], [-1, -1]] as Cell[]) cells.set(key(cell), cell);
    return [...cells.values()];
  }
  // A half moon
  if (map === "crescent") return disc(3).filter(([q, r]) => distance([q - 2, r + 1]) > (big ? 1 : 2) && (big || r > -3));
  // Something else every time. It grows from the middle, so it is always in one piece
  const cells = new Map<string, Cell>([["0,0", [0, 0]]]);
  const wanted = big ? 28 : 19;
  while (cells.size < wanted) {
    const [q, r] = [...cells.values()][random(cells.size)]!;
    const [dq, dr] = SIDES[random(6)]!;
    const cell: Cell = [q + dq, r + dr];
    if (distance(cell) <= 4) cells.set(key(cell), cell);
  }
  return [...cells.values()];
}

const NUMBERS = [6, 8, 5, 9, 4, 10, 3, 11, 5, 9, 6, 8, 4, 10, 2, 12, 3, 11];

export function makeBoard(map: MapName, players: number, random: Random = randomInt): Board {
  const name = map === "random" ? (MAPS[1 + random(MAPS.length - 1)] as Exclude<MapName, "random">) : map;
  const cells = cellsOf(name, players, random);
  // From the back to the front
  cells.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const layout = createLayout(cells);

  // One bare rock, then all goods as evenly as possible
  const goods: (Good | null)[] = [null];
  const order = shuffled(GOODS, random);
  while (goods.length < cells.length) goods.push(order[(goods.length - 1) % order.length]!);
  const numbers = Array.from({ length: cells.length - 1 }, (_, i) => NUMBERS[i % NUMBERS.length]!);
  const next = cells.map((a) => cells.flatMap((b, i) => (distance([a[0] - b[0], a[1] - b[1]]) === 1 ? [i] : [])));
  let isles: Board["isles"] = [];
  let best = Infinity;
  // Of many tries the one where good numbers and the same goods are spread out best
  for (let i = 0; i < 300 && best > 0; i++) {
    const land = shuffled(goods, random);
    const left = shuffled(numbers, random);
    const tried = cells.map(([q, r], n) => ({ q, r, good: land[n]!, number: land[n] ? left.pop()! : null }));
    let bad = 0;
    tried.forEach((isle, a) => next[a]!.forEach((b) => {
      const other = tried[b]!;
      if (b < a || !isle.good || !other.good) return;
      if ([6, 8].includes(isle.number!) && [6, 8].includes(other.number!)) bad += 20;
      if (isle.number === other.number) bad += 5;
      if (isle.good === other.good) bad += 1;
    }));
    if (bad < best) [best, isles] = [bad, tried];
  }

  // Harbours at outer edges that share no vertex, spread around the map
  const outer = shuffled(layout.coast.filter((edge) => layout.portFits(edge)), random);
  const taken = new Set<string>();
  const kinds = [...shuffled(GOODS, random), null, null, null, ...(players > 4 ? [null] : [])];
  const docks: Board["docks"] = [];
  const apart = (a: string, b: string) => {
    const [one, two] = [layout.portAnchor(a).center, layout.portAnchor(b).center];
    return Math.hypot(one.x - two.x, one.y - two.y);
  };
  while (docks.length < kinds.length) {
    const free = outer.filter((edge) => !edgeVertices(edge).some((vertex) => taken.has(vertex)));
    if (!free.length) break;
    const room = (edge: string) => Math.min(900, ...docks.map((dock) => apart(edge, dock.edge)));
    const edge = free.reduce((a, b) => (room(b) > room(a) ? b : a));
    docks.push({ edge, good: kinds[docks.length]! });
    for (const vertex of edgeVertices(edge)) taken.add(vertex);
  }
  return { isles, docks };
}
