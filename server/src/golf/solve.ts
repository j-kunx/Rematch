import { STEP, World, type Ball, type Hole } from "./physics.ts";

/** Random numbers that are the same every time. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tries random shots from every spot a ball can reach, stroke by stroke, until one goes in.
 * `reached`: for each stroke, how many different spots it was tried from.
 */
export function solve(hole: Hole, shots: number, most: number): { strokes: number | undefined; reached: number[] } {
  const world = new World(hole);
  const random = seeded(7);
  const seen = new Set<string>();
  let spots: Ball[] = [world.tee()];
  const reached: number[] = [];
  for (let strokes = 1; strokes <= most; strokes++) {
    reached.push(spots.length);
    const next: Ball[] = [];
    for (const spot of spots) {
      for (let i = 0; i < shots; i++) {
        const ball = structuredClone(spot);
        let t = random() * 20;
        world.shoot(ball, random() * 2 * Math.PI, random(), strokes === 1 && i % 3 === 0);
        let event;
        while (!ball.resting && !event) event = world.step(ball, (t += STEP));
        if (event === "cup") return { strokes, reached };
        const cell = `${Math.round(ball.x)},${Math.round(ball.z)},${Math.round(ball.y)}`;
        if (event || seen.has(cell)) continue;
        seen.add(cell);
        next.push(ball);
      }
    }
    spots = next;
  }
  return { strokes: undefined, reached };
}

export type Shot = { angle: number; power: number; chip: boolean; t: number };
/** Plays one shot from the tee. Returns the ball if it went in. */
export function ace(hole: Hole, { angle, power, chip, t }: Shot, world = new World(hole)): Ball | undefined {
  const ball = world.tee();
  world.shoot(ball, angle, power, chip);
  let event;
  while (!ball.resting && !event) event = world.step(ball, (t += STEP));
  return event === "cup" ? ball : undefined;
}
/** Looks for different ways to get a hole in one. */
export function findAces(hole: Hole, chip: boolean, tries: number): { shot: Shot; ball: Ball }[] {
  const world = new World(hole);
  const random = seeded(chip ? 11 : 5);
  const found: { shot: Shot; ball: Ball }[] = [];
  const round = (n: number) => Math.round(n * 1000) / 1000;
  for (let i = 0; i < tries; i++) {
    const shot = { angle: round(random() * 2 * Math.PI), power: round(0.25 + random() * 0.75), chip, t: round(random() * 12) };
    const ball = ace(hole, shot, world);
    if (ball) found.push({ shot, ball });
  }
  return found;
}
