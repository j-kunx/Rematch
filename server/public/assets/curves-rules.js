// How snakes move and grow in Curves. The server and the page both use it, so that the page can show
// where everyone is right now. Angles are in radians, and the middle of the arena is 0, 0.

/** One step in milliseconds. */
export const TICK = 1000 / 30;
/** Angles are sent as whole numbers, this many for one radian. */
export const ANGLE = 1000;
/** Positions too, this many for one unit of length. */
export const PLACE = 100;
/** And how much a snake has eaten, this many for one. */
export const MASS = 10;
/** What a snake begins with. */
export const START = 20;
/** Snakes that are smaller than this cannot sprint. */
export const LEAST = 12;
/** How much faster a sprint is. */
export const SPRINT = 1.9;

/** Half the width of a snake. */
export const radiusOf = (mass) => Math.min(3, 0.9 * Math.sqrt(1 + Math.max(0, mass - 10) / 400));
export const lengthOf = (mass) => 8 + 0.55 * Math.max(0, mass - 10) ** 0.8;
/** Radius of the smallest circle that a snake can go. Large ones are clumsy. */
export const curveOf = (mass) => 1.1 + 1.5 * radiusOf(mass);
export const sprints = (one) => Boolean(one.boost) && one.mass > LEAST;

/** Moves a snake by one step towards where it wants to go. `speed` is in units per step. */
export function step(one, speed) {
  const most = speed / curveOf(one.mass);
  const turn = Math.atan2(Math.sin(one.goal - one.angle), Math.cos(one.goal - one.angle));
  one.angle += Math.min(most, Math.max(-most, turn));
  const far = sprints(one) ? speed * SPRINT : speed;
  one.x += Math.cos(one.angle) * far;
  one.y += Math.sin(one.angle) * far;
}

/** The body of a snake that has just appeared, straight behind its head. The head comes last. */
export function layBody({ x, y, angle, mass }) {
  const length = lengthOf(mass);
  const count = Math.ceil(length / 0.5);
  return Array.from({ length: count + 1 }, (_, i) => {
    const back = length * (1 - i / count);
    return { x: x - Math.cos(angle) * back, y: y - Math.sin(angle) * back };
  });
}
