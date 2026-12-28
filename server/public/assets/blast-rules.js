// How people walk, for the server and the page alike. The page moves its own player at once
// and the server decides later, so both have to come to exactly the same result.

/** Length of one step of the game in milliseconds. */
export const TICK = 25;
/** Units per tile. Everything is counted in whole units, so no rounding can differ. */
export const TILE = 200;
/** How long flames burn, in ticks. */
export const FLAME = 20;
/** Nobody, up, right, down, left. */
export const DIRS = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]];
/** What can be on a tile. A burning crate is still in the way. */
export const FLOOR = 0, PILLAR = 1, CRATE = 2, BURNING = 3, WALL = 4;
/** Items, in the order of their pictures. */
export const BOMB = 1, FLAMES = 2, BOOTS = 3, KICK = 4, GLOVE = 5, REMOTE = 6, SKULL = 7;
/** What a skull can do to you. */
export const SLOW = 1, FAST = 2, BACKWARDS = 3, LOOSE = 4, NO_BOMBS = 5, SHORT = 6;

/** Someone this far off the middle of a tile is led around the corner. */
const ASSIST = 24;

export const tileOf = (units) => Math.round(units / TILE) + 0;
export const speedOf = (boots, curse) => (curse === SLOW ? 9 : curse === FAST ? 56 : 20 + boots * 3);
/** The way someone really goes who wants to go `dir`. */
export const wayOf = (dir, curse) => (curse === BACKWARDS && dir ? ((dir + 1) % 4) + 1 : dir);

/**
 * One step. People are always in the middle of a row or a column, or both.
 * `free(column, row)` tells whether someone may enter a tile. The tile they are on never holds them back.
 * `hit` is the tile that was in the way.
 */
export function step(x, y, dir, speed, free) {
  const [dx, dy] = DIRS[dir];
  if (!dx && !dy) return { x, y };
  const sign = dx || dy;
  const open = (a, b) => (dx ? free(a, b) : free(b, a));
  let [along, across] = dx ? [x, y] : [y, x];
  const result = (blocked) => ({
    x: (dx ? along : across) + 0,
    y: (dx ? across : along) + 0,
    ...(blocked && { hit: dx ? blocked : [blocked[1], blocked[0]] }),
  });

  let lane = tileOf(across);
  const next = tileOf(along) + sign;
  const off = across - lane * TILE;
  if (off) {
    // Between two tiles sideways: first to the middle of the one that leads on
    if (!open(next, lane)) {
      const other = lane + Math.sign(off);
      if (Math.abs(off) < ASSIST || !open(next, other) || !open(next - sign, other)) return result();
      lane = other;
    }
    const gap = lane * TILE - across;
    const slide = Math.min(Math.abs(gap), speed);
    across += Math.sign(gap) * slide;
    speed -= slide;
    if (!speed) return result();
  }
  const ahead = ((next - sign) * TILE - along) * sign; // To the middle of the own tile
  if (speed <= ahead || open(next, lane)) {
    along += sign * speed;
    return result();
  }
  along += sign * Math.max(0, ahead);
  return result([next, lane]);
}

/** The tiles in the order in which the walls close, from the top left corner around and inwards. */
export function spiral(w, h) {
  const cells = [];
  for (let ring = 0; ring * 2 < Math.min(w, h); ring++) {
    const [right, bottom] = [w - 1 - ring, h - 1 - ring];
    for (let x = ring; x <= right; x++) cells.push([x, ring]);
    for (let y = ring + 1; y <= bottom; y++) cells.push([right, y]);
    if (bottom > ring) for (let x = right - 1; x >= ring; x--) cells.push([x, bottom]);
    if (right > ring) for (let y = bottom - 1; y > ring; y--) cells.push([ring, y]);
  }
  return cells.filter(([x, y]) => !(x % 2 && y % 2)).map(([x, y]) => y * w + x);
}
