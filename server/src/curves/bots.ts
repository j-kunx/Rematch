import { radiusOf, step } from "../../public/assets/curves-rules.js";
import type Arena from "./arena.ts";
import type { Food, Point, Snake } from "./arena.ts";

export const NAMES = [
  "Noodle", "Sir Hiss", "Wiggles", "Spaghetti", "Slinky", "Zigzag", "Pretzel", "Ramen", "Shoelace", "Monty", "Lasso", "Wormy", "Garden Hose", "Licorice", "Squiggle",
];
/** How many ticks they look ahead. */
const SIGHT = 36;
/** Ways they think about, compared to where they are heading. */
const WAYS = [0, 0.35, -0.35, 0.75, -0.75, 1.25, -1.25, 1.9, -1.9, 2.7, -2.7];

const between = (from: number, to: number) => Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));

/** The food that is worth the way. */
function meal(arena: Arena, snake: Snake): Point | undefined {
  let best: Food | undefined;
  let most = 0;
  for (const food of arena.near(snake, 14)) {
    const way = Math.hypot(food.x - snake.x, food.y - snake.y);
    // Whatever is behind takes a long way around
    const score = food.worth / (way + 3 + 4 * between(snake.angle, Math.atan2(food.y - snake.y, food.x - snake.x)));
    if (score > most) [best, most] = [food, score];
  }
  return best;
}

/** How many ticks a snake can go on if it steers this way, before it runs into something. */
function room(arena: Arena, snake: Snake, others: Snake[], goal: number): number {
  const radius = radiusOf(snake.mass);
  const { x, y, angle, mass } = snake;
  const one = { x, y, angle, goal, mass, boost: false };
  for (let tick = 1; tick <= SIGHT; tick++) {
    step(one, arena.speed);
    if (tick % 2) continue;
    if (Math.hypot(one.x, one.y) > arena.radius - radius - 0.6) return tick;
    for (const other of others) {
      const enough = radiusOf(other.mass) + radius + 0.3;
      if (arena.distance(other, one, enough) < enough) return tick;
      // Where their head will be by then, if they go on straight
      const far = other.awake ? tick * arena.speed : 0;
      if (Math.hypot(other.x + Math.cos(other.angle) * far - one.x, other.y + Math.sin(other.angle) * far - one.y) < enough + 0.8) return tick;
    }
  }
  return SIGHT;
}

/** Decides where one of the computer's snakes goes next. `courage` from 0 to 1 is how eagerly it cuts others off. */
export function think(arena: Arena, snake: Snake, courage: number): void {
  const near = SIGHT * arena.speed + 6;
  const others = arena.living().filter((other) => other.side !== snake.side && arena.distance(other, snake, near) < near);
  const food = meal(arena, snake);
  let goal = food ? Math.atan2(food.y - snake.y, food.x - snake.x) : Math.atan2(-snake.y, -snake.x);
  let boost = false;
  // Someone smaller next to it: get in front of their head
  const prey = others.find((other) => snake.mass > 45 && other.mass < snake.mass * 1.5 && Math.hypot(other.x - snake.x, other.y - snake.y) < 6 + 6 * courage);
  if (prey && courage > 0.4) {
    const [x, y] = [prey.x + Math.cos(prey.angle) * 7, prey.y + Math.sin(prey.angle) * 7];
    goal = Math.atan2(y - snake.y, x - snake.x);
    boost = true;
  }
  let best = -Infinity;
  let sprint = false;
  let choice = goal;
  for (const angle of [goal, ...WAYS.map((way) => snake.angle + way)]) {
    const free = room(arena, snake, others, angle);
    // Once something is in the way, they stick to the side they have chosen
    const score = free - between(goal, angle) * 4 - between(snake.goal, angle) * 2;
    if (score > best) [best, choice, sprint] = [score, angle, boost && angle === goal && free === SIGHT];
    if (angle === goal && free === SIGHT) break;
  }
  Object.assign(snake, { goal: Math.atan2(Math.sin(choice), Math.cos(choice)), boost: sprint, awake: true });
}
