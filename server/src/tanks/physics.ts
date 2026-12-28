import type { Shots } from "./protocol.ts";
import type { Terrain } from "./terrain.ts";
import { BLAST, SHIELD, type Weapon } from "./weapons.ts";

// Everything that moves, in fixed steps. The result is a list of what happens when, which the pages play back.
// Lengths are points of the terrain, y counts down, times are in seconds unless the name says ms.

const STEP = 1 / 60;
/** Every second step goes to the pages. */
const SAMPLE = 2;
const LONGEST = 15;
export const GRAVITY = 300;
/** Speed at full power. */
export const FASTEST = 720;

// The tank: where its barrel turns, how long that is, and how large the body is. The page draws the same.
export const PIVOT = 17;
export const BARREL = 24;
const MIDDLE = 11;
const SIZE = 17;
/** Half the width of the part that stands on the ground. */
const FEET = 6;

/** Falling this far is free. */
const SAFE_FALL = 40;
/** Steeper than this and a tank slides. */
const STEEP = 1.6;
const SLIDE = 100;

export type Body = { id: number; side: number; x: number; y: number; hp: number; shield: number };
export type Shot = { tank: number; weapon: Weapon; angle: number; power: number };

type Track = Shots["flights"][number];
type Ball = {
  weapon: Weapon | "crumb"; owner: Body; track: Track; born: number;
  x: number; y: number; vx: number; vy: number;
  mode: "fly" | "home" | "roll" | "dig";
  bounces: number; slow: number; since: number; carved: number; dug: boolean;
};

const standsAt = (terrain: Terrain, x: number, y: number): boolean => {
  for (let dx = -FEET; dx <= FEET; dx++) if (terrain.solid(x + dx, y)) return true;
  return false;
};
/** Moves a tank sideways by up to one point. False if there is a wall. */
function push(terrain: Terrain, body: Body, dx: number): boolean {
  const x = body.x + dx;
  if (x < SIZE || x > terrain.width - SIZE) return false;
  let y = body.y;
  while (standsAt(terrain, x, y - 1)) if (--y < body.y - 2) return false;
  if (terrain.solid(x, y - 20)) return false;
  body.x = x;
  body.y = y;
  return true;
}
/** Which way a tank slides: -1, 0 or 1. */
function slope(terrain: Terrain, { x, y }: Body): number {
  const fall = terrain.ground(x + 9, y - 24) - terrain.ground(x - 9, y - 24);
  return Math.abs(fall) / 18 > STEEP ? Math.sign(fall) : 0;
}
const fallDamage = (distance: number) => Math.min(40, Math.max(0, Math.round((distance - SAFE_FALL) * 0.22)));

/** Drives a tank for some points. Returns how far it got and the damage if it fell. */
export function drive(terrain: Terrain, body: Body, direction: number, distance: number): { moved: number; damage: number } {
  let [moved, damage] = [0, 0];
  while (moved < distance && push(terrain, body, direction)) {
    moved++;
    const start = body.y;
    while (!standsAt(terrain, body.x, body.y)) body.y++;
    damage += fallDamage(body.y - start);
    if (body.y - start > 6) break;
  }
  return { moved, damage };
}
/** Puts a tank on the ground below it. */
export function settle(terrain: Terrain, body: Body): void {
  while (!standsAt(terrain, body.x, body.y)) body.y++;
}

/** Fires all shots at once and changes the terrain and the tanks accordingly. */
export function simulate(terrain: Terrain, bodies: Body[], shots: Shot[], wind: number): Shots {
  const result: Shots = { ms: 0, flights: [], moves: [], digs: [], booms: [], hits: [], dead: [] };
  const balls: Ball[] = [];
  const falls = new Map<Body, { from: number; speed: number }>();
  const tracks = new Map<Body, Shots["moves"][number]>();
  const slides = new Map<Body, number>();
  const dying = new Map<Body, { step: number; by: number }>();
  let step = 0;
  const ms = () => Math.round(step * STEP * 1000);
  const alive = () => bodies.filter((body) => body.hp > 0 || dying.has(body));

  const launch = (weapon: Ball["weapon"], owner: Body, x: number, y: number, vx: number, vy: number) => {
    const track: Track = { weapon, at: ms(), until: 0, path: [] };
    result.flights.push(track);
    balls.push({ weapon, owner, track, born: step, x, y, vx, vy, mode: "fly", bounces: 0, slow: 0, since: 0, carved: 0, dug: false });
  };
  const dig = (x: number, y: number, r: number, value: 0 | 1) => {
    // Whole numbers, so that the page digs exactly the same hole
    [x, y] = [Math.round(x), Math.round(y)];
    terrain.circle(x, y, r, value);
    result.digs.push(ms(), x, y, r, value);
  };
  const hurt = (body: Body, amount: number, by: number, fall = false) => {
    amount = Math.round(amount);
    if (amount <= 0 || body.hp <= 0) return;
    const caught = fall ? 0 : Math.min(body.shield, amount);
    body.shield -= caught;
    const damage = Math.min(body.hp, amount - caught);
    body.hp -= damage;
    result.hits.push({ at: ms(), tank: body.id, damage, hp: body.hp, shield: body.shield, by });
    if (body.hp <= 0) dying.set(body, { step: step + 36, by });
  };
  const boom = (x: number, y: number, kind: keyof typeof BLAST, by: number) => {
    const [radius, damage] = BLAST[kind];
    dig(x, y, radius, 0);
    result.booms.push({ at: ms(), x: Math.round(x), y: Math.round(y), r: radius });
    for (const body of alive()) {
      const distance = Math.max(0, Math.hypot(body.x - x, body.y - MIDDLE - y) - SIZE + 2);
      // Your own shots hurt you only half as much
      if (distance < radius) hurt(body, damage * (1 - 0.7 * (distance / radius)) * (body.id === by ? 0.5 : 1), by);
    }
  };
  const track = (body: Body, jump = false) => {
    if (!tracks.has(body) || jump) {
      const move = { tank: body.id, at: ms(), path: [Math.round(body.x), Math.round(body.y)], jump };
      tracks.set(body, move);
      result.moves.push(move);
    }
  };

  /** What a shot does where it ends. */
  const end = (ball: Ball) => {
    balls.splice(balls.indexOf(ball), 1);
    ball.track.path.push(Math.round(ball.x), Math.round(ball.y));
    ball.track.until = ms();
  };
  const finish = (ball: Ball) => {
    end(ball);
    const { x, y, weapon, owner } = ball;
    if (weapon === "dirt") {
      dig(x, y, BLAST.dirt[0], 1);
      // Tanks keep a small hollow, but have to dig themselves out
      for (const body of alive()) if (Math.hypot(body.x - x, body.y - y) < BLAST.dirt[0] + SIZE) dig(body.x, body.y - 16, 16, 0);
    } else if (weapon === "van") {
      if (!alive().includes(owner)) return;
      owner.x = Math.min(terrain.width - SIZE, Math.max(SIZE, Math.round(x)));
      owner.y = Math.round(y);
      falls.delete(owner);
      dig(owner.x, owner.y - 16, 16, 0);
      track(owner, true);
    } else {
      boom(x, y, weapon, owner.id);
      if (weapon !== "popcorn") return;
      for (let i = 0; i < 6; i++) {
        const angle = ((50 + i * 16) * Math.PI) / 180;
        const speed = 190 + (i % 3) * 45;
        launch("crumb", owner, x, y - 3, Math.cos(angle) * speed, -Math.sin(angle) * speed);
      }
    }
  };
  const touched = (ball: Ball) => alive().some((body) =>
    // At first it is still in its own barrel
    (body !== ball.owner || step - ball.born > 25) && Math.hypot(ball.x - body.x, ball.y - body.y + MIDDLE) < SIZE + (ball.mode === "roll" ? 5 : 0));

  const bounce = (ball: Ball) => {
    let [nx, ny] = [0, 0];
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) if (terrain.solid(ball.x + dx, ball.y + dy)) [nx, ny] = [nx - dx, ny - dy];
    const length = Math.hypot(nx, ny) || 1;
    [nx, ny] = [nx / length, ny / length];
    const into = Math.min(0, ball.vx * nx + ball.vy * ny);
    ball.vx = (ball.vx - 2 * into * nx) * 0.76;
    ball.vy = (ball.vy - 2 * into * ny) * 0.76;
    ball.bounces++;
  };
  const land = (ball: Ball) => {
    if (ball.weapon === "bounce" && ball.bounces < 4) bounce(ball);
    else if (ball.weapon === "bowl") {
      ball.mode = "roll";
      ball.since = step;
      ball.vx *= 0.8;
      ball.y = Math.round(ball.y);
    } else if (ball.weapon === "mole" && !ball.dug) {
      const speed = Math.hypot(ball.vx, ball.vy) || 1;
      ball.vx *= 170 / speed;
      ball.vy *= 170 / speed;
      ball.mode = "dig";
      ball.since = step;
    } else finish(ball);
  };

  const fly = (ball: Ball) => {
    if (ball.weapon === "pigeon" && (ball.vy > 0 || step - ball.born > 60)) ball.mode = "home";
    if (ball.mode === "home") {
      const [target] = alive().filter((body) => body.side !== ball.owner.side)
        .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
      const now = Math.atan2(ball.vy, ball.vx);
      let turn = target ? Math.atan2(target.y - MIDDLE - ball.y, target.x - ball.x) - now : 0;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const angle = now + Math.max(-2.4 * STEP, Math.min(2.4 * STEP, turn));
      const speed = Math.hypot(ball.vx, ball.vy);
      const next = speed + (300 - speed) * 0.05;
      [ball.vx, ball.vy] = [Math.cos(angle) * next, Math.sin(angle) * next];
      if (step - ball.born > 60 * 7) return finish(ball);
    } else if (ball.weapon !== "needle") {
      ball.vx += wind * STEP;
      ball.vy += GRAVITY * STEP;
    }
    const parts = Math.max(1, Math.ceil((Math.hypot(ball.vx, ball.vy) * STEP) / 2));
    for (let i = 0; i < parts; i++) {
      const [x, y] = [ball.x + (ball.vx * STEP) / parts, ball.y + (ball.vy * STEP) / parts];
      if (terrain.solid(x, y)) return land(ball);
      [ball.x, ball.y] = [x, y];
      if (touched(ball)) return finish(ball);
    }
    if (ball.x < -80 || ball.x > terrain.width + 80) end(ball);
  };
  /** y is the point where the ball touches the ground. */
  const roll = (ball: Ball) => {
    const lean = (terrain.ground(ball.x + 6, ball.y - 14) - terrain.ground(ball.x - 6, ball.y - 14)) / 12;
    ball.vx = (ball.vx + Math.max(-1.5, Math.min(1.5, lean)) * GRAVITY * 0.8 * STEP) * (1 - 0.55 * STEP);
    ball.slow = Math.abs(ball.vx) < 14 ? ball.slow + 1 : 0;
    if (ball.slow > 20 || step - ball.since > 60 * 5) return finish(ball);
    const parts = Math.max(1, Math.ceil(Math.abs(ball.vx) * STEP));
    for (let i = 0; i < parts; i++) {
      const x = ball.x + (ball.vx * STEP) / parts;
      let y = ball.y;
      while (terrain.solid(x, y - 1) && y > ball.y - 4) y--;
      if (terrain.solid(x, y - 1)) {
        if (++ball.bounces > 2) return finish(ball);
        ball.vx *= -0.45;
        return;
      }
      let drop = 0;
      while (!terrain.solid(x, y) && drop < 5) [y, drop] = [y + 1, drop + 1];
      [ball.x, ball.y] = [x, y];
      if (touched(ball)) return finish(ball);
      if (drop === 5) {
        ball.mode = "fly";
        ball.vy = 60;
        return;
      }
    }
    if (ball.x < -20 || ball.x > terrain.width + 20) end(ball);
  };
  const burrow = (ball: Ball) => {
    ball.x += ball.vx * STEP;
    ball.y += ball.vy * STEP;
    if ((step - ball.since) % 2 === 0) dig(ball.x, ball.y, 9, 0);
    if (touched(ball) || step - ball.since > 80 || ball.y > terrain.height - 26) return finish(ball);
    if (ball.x < 0 || ball.x > terrain.width) return end(ball);
    if (step - ball.since > 4 && !terrain.solid(ball.x + ball.vx * 0.07, ball.y + ball.vy * 0.07)) {
      // The last bit of wall
      dig(ball.x + ball.vx * 0.05, ball.y + ball.vy * 0.05, 9, 0);
      ball.mode = "fly";
      ball.dug = true;
      ball.vx *= 1.4;
      ball.vy *= 1.4;
    }
  };

  const move = (body: Body): boolean => {
    if (!standsAt(terrain, body.x, body.y)) {
      track(body);
      const fall = falls.get(body) ?? { from: body.y, speed: 0 };
      falls.set(body, fall);
      fall.speed += GRAVITY * 1.4 * STEP;
      for (let left = Math.max(1, Math.round(fall.speed * STEP)); left > 0 && !standsAt(terrain, body.x, body.y); left--) body.y++;
      return true;
    }
    const fall = falls.get(body);
    if (fall) {
      falls.delete(body);
      hurt(body, fallDamage(body.y - fall.from), -1, true);
    }
    const slid = slides.get(body) ?? 0;
    const way = slid < 180 ? slope(terrain, body) : 0;
    if (!way) return false;
    track(body);
    slides.set(body, slid + 1);
    let gone = false;
    for (let i = 0; i < Math.round(SLIDE * STEP) && push(terrain, body, way); i++) gone = true;
    return gone;
  };

  for (const { tank, weapon, angle, power } of shots) {
    const owner = bodies.find((body) => body.id === tank);
    if (!owner || owner.hp <= 0) continue;
    if (weapon === "umbrella") {
      owner.shield = SHIELD;
      result.hits.push({ at: 0, tank, damage: 0, hp: owner.hp, shield: owner.shield, by: tank });
      continue;
    }
    for (const spread of weapon === "triple" ? [-5, 0, 5] : [0]) {
      const turned = ((angle + spread) * Math.PI) / 180;
      const [dx, dy] = [Math.cos(turned), -Math.sin(turned)];
      // A barrel that sticks in the ground fires where the ground begins
      let out = 0;
      while (out < BARREL && !terrain.solid(owner.x + dx * (out + 1), owner.y - PIVOT + dy * (out + 1))) out++;
      const speed = weapon === "needle" ? 1000 : (power / 100) * FASTEST;
      launch(weapon, owner, owner.x + dx * out, owner.y - PIVOT + dy * out, dx * speed, dy * speed);
    }
  }

  for (; step < LONGEST / STEP; step++) {
    if (step % SAMPLE === 0) for (const ball of balls) ball.track.path.push(Math.round(ball.x), Math.round(ball.y));
    // Shots of the same step hit at the same time, so nobody is safe because of the order
    for (const ball of [...balls]) ({ fly, home: fly, roll, dig: burrow })[ball.mode](ball);
    for (const [body, { step: when, by }] of [...dying]) {
      if (step < when) continue;
      dying.delete(body);
      result.dead.push({ at: ms(), tank: body.id, by });
      boom(body.x, body.y - MIDDLE, "wreck", by);
    }
    let moving = false;
    for (const body of alive()) {
      const goes = move(body);
      moving ||= goes;
      const path = tracks.get(body);
      if (path && (!goes || (step % SAMPLE === 0))) path.path.push(Math.round(body.x), Math.round(body.y));
      if (!goes) tracks.delete(body);
    }
    if (!balls.length && !dying.size && !moving) break;
  }
  // Only if something went on for too long
  for (const ball of [...balls]) end(ball);
  for (const [body, { by }] of dying) result.dead.push({ at: ms(), tank: body.id, by });
  for (const body of bodies) if (body.hp > 0) settle(terrain, body);
  result.ms = ms();
  return result;
}
