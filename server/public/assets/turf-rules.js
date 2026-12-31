// How players move over the land in Turf. The server and the page both use it, so that the page can show
// where everyone is right now. Lengths are in cells, angles in radians, and the middle of the land is 0, 0.

/** One step in milliseconds. */
export const TICK = 1000 / 30;
/** Radius of the smallest circle that someone can walk. */
export const CURVE = 2.4;
/** Angles are sent as whole numbers, this many for one radian. */
export const ANGLE = 1000;
/** Positions too, this many for one cell. */
export const PLACE = 100;
/** What a cell holds: 0 is nobody's, 1 to 250 a side, and OUTSIDE is beyond the edge. */
export const OUTSIDE = 255;

/** Cells in one row of the land. There is always a rim of cells outside. */
export const widthOf = (radius) => 2 * Math.ceil(radius) + 4;
/** The cell at a place. */
export const cellAt = (radius, x, y) => {
  const width = widthOf(radius);
  return Math.floor(y + width / 2) * width + Math.floor(x + width / 2);
};
/** Land that belongs to nobody yet. */
export function emptyLand(radius) {
  const width = widthOf(radius);
  const land = new Uint8Array(width * width);
  for (let i = 0; i < land.length; i++) {
    const x = (i % width) + 0.5 - width / 2;
    const y = Math.floor(i / width) + 0.5 - width / 2;
    if (Math.hypot(x, y) > radius) land[i] = OUTSIDE;
  }
  return land;
}

/** Moves someone by one step towards where they want to go. Along the edge they slide. */
export function step(one, speed, radius) {
  const most = speed / CURVE;
  const turn = Math.atan2(Math.sin(one.goal - one.angle), Math.cos(one.goal - one.angle));
  one.angle += Math.min(most, Math.max(-most, turn));
  one.x += Math.cos(one.angle) * speed;
  one.y += Math.sin(one.angle) * speed;
  const far = Math.hypot(one.x, one.y) / (radius - 0.5);
  if (far > 1) {
    one.x /= far;
    one.y /= far;
  }
}

/** Packs cells as [side, cells left out, cells] again and again. `cells` have to be in order. */
export function pack(land, cells) {
  const runs = [];
  let end = 0;
  for (const cell of cells) {
    if (runs.length && cell === end && land[cell] === runs.at(-3)) runs[runs.length - 1] += 1;
    else runs.push(land[cell], cell - end, 1);
    end = cell + 1;
  }
  return runs;
}
/** Calls `each` with every packed cell and its side. */
export function unpack(runs, each) {
  let at = 0;
  for (let i = 0; i < runs.length; i += 3) {
    at += runs[i + 1];
    for (const end = at + runs[i + 2]; at < end; at++) each(at, runs[i]);
  }
}
