// How balls move. The server runs this for everyone, and browsers only draw the result.
// x goes right, z goes towards the player at the tee, y goes up. Heights are for the bottom of the ball.

export type Vec = [x: number, z: number];
/** A flat piece of ground, level or tilted. Height at a point: y + gx * (x - ox) + gz * (z - oz) */
export type Floor = {
  pts: Vec[]; y: number; gx: number; gz: number; ox: number; oz: number;
  /** Edges without a rail, where balls can fall off. */
  open?: number[];
  /** Raised blocks count as ground too, so that a flying ball can land on them. */
  block?: boolean;
};
export type Zone = { type: "sand" | "ice" | "water"; pts: Vec[] } | { type: "belt"; pts: Vec[]; dir: Vec; force: number } | { type: "spring"; pts: Vec[]; up: number };
export type Mover =
  | { type: "spinner"; at: Vec; y: number; arms: number; length: number; speed: number }
  | { type: "slider"; from: Vec; to: Vec; y: number; half: Vec; period: number; phase: number }
  | { type: "gate"; a: Vec; b: Vec; y: number; period: number; phase: number };
export type Tunnel = { at: Vec; out: Vec; y: number; dir: Vec };
export type Hole = {
  name: string; par: number; tee: Vec; cup: Vec;
  floors: Floor[]; zones?: Zone[]; bumpers?: Vec[]; movers?: Mover[]; tunnels?: Tunnel[];
};
/** Something upright that balls bounce off. `rail`: a border, drawn on the side `out`. Others only stop balls that are on the side `out`. */
export type Wall = { a: Vec; b: Vec; low: number; top: [number, number]; out: Vec; rail: boolean };

export type Ball = {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  grounded: boolean; resting: boolean; holed: boolean;
  /** Where it last lay, to put it back after falling off. */
  safe: [number, number, number];
  still: number; rolling: number;
  tunnel: { until: number; tunnel: Tunnel; speed: number } | undefined;
  feats: Feats;
};
/** What a ball has done since it was last hit, to tell how good the shot was. */
export type Feats = {
  banks: number; bumpers: number; spring: boolean; tunnel: boolean;
  /** Longest time in the air in seconds, and the time of the current flight. */
  air: number; flight: number;
  /** It fell into the cup without touching the ground first. */
  dunk: boolean;
  /** Another ball pushed it. */
  pushed: boolean;
};
const noFeats = (): Feats => ({ banks: 0, bumpers: 0, spring: false, tunnel: false, air: 0, flight: 0, dunk: false, pushed: false });
/** Names for the special things about a ball that went in. */
export function tricksOf(f: Feats, strokes: number): string[] {
  return [
    strokes === 1 && !f.pushed && "Hole in one",
    f.pushed && "Assist",
    f.dunk && "Dunk",
    f.spring && "Spring shot",
    f.tunnel && "Underground",
    f.air > 0.6 / LIFT && "Big air",
    f.bumpers > 1 && "Pinball",
    f.banks > 1 ? `${f.banks} banks` : f.banks === 1 && "Bank shot",
  ].filter((name) => name !== false);
}
export type StepEvent = "cup" | "out" | "splash";

export const RADIUS = 0.2;
export const CUP = 0.56;
export const BUMPER = 1;
export const TUNNEL = 0.85;
/** The pipe where balls come out again: how far behind that place its middle is, and how wide it is. */
const PIPE = { back: 0.95, radius: 0.75 };
export const STEP = 1 / 240;
const RAIL = 0.45;
const ARM = 0.3;
const TALL = 1.7;
const LOST = -0.55;
/** Walls reach down to here, because everything is drawn solid to the ground. */
const SOLID = -10;

// How the ball feels is given in metres for a ball with a radius of 0.07 m, and made larger to fit the balls here.
const SCALE = RADIUS / 0.07;
const GRAVITY = 30 * SCALE;
/** Speed of the hardest putt. It rolls for 7.4 seconds on level grass. The speed grows evenly with the power. */
export const MAX_SHOT = 24.8 * SCALE;
const MIN_SHOT = 0.3 * SCALE;
const MAX_SPEED = 32 * SCALE;
/**
 * What slows a rolling ball. drag: share of the speed lost each second, so hard shots start fast and then roll out gently.
 * hold: speed lost each second at any speed, which brings the ball to a stop.
 */
type Ground = { drag: number; hold: number; grip: number; bounce: number };
const GRASS: Ground = { drag: 0.5, hold: 0.3 * SCALE, grip: 0.105, bounce: 0.405 };
const SAND: Ground = { drag: 8, hold: 0.3 * SCALE, grip: 0.3, bounce: 0.15 };
const ICE: Ground = { drag: 0.08, hold: 0.05 * SCALE, grip: 0, bounce: 0.65 };
const AIR_DRAG = 0.1;
/** The last bit of a roll is shorter, so that nobody has to wait for a creeping ball. */
const CREEP = 0.35 * SCALE;
const CREEP_HOLD = 0.5 * SCALE;
/** A rolling ball gains less speed on a slope than a sliding one, because it also has to turn. */
const ROLLING = 5 / 7;
const WOOD_BOUNCE = 0.8;
const BALL_BOUNCE = 0.8;
/** Slower landings do not bounce. */
const LEAST_BOUNCE = 0.2 * SCALE;
/** Holes were laid out for a gravity of 14. This keeps the height and reach of springs. */
const LIFT = Math.sqrt(GRAVITY / 14);
const BELT = 5;
/** The fastest ball that drops in when it crosses the middle of the cup. Nearer the rim it has to be slower. */
const CUP_SPEED = 26;
const TUNNEL_TIME = 0.45;
const MAX_ROLL = 25;

export const heightAt = (f: Floor, x: number, z: number) => f.y + f.gx * (x - f.ox) + f.gz * (z - f.oz);

export function inside(pts: Vec[], x: number, z: number): boolean {
  let odd = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[i]!;
    const [bx, bz] = pts[j]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
}

/** Puts rails along every edge that does not lead to another floor, and faces on ledges. */
export function buildWalls(floors: Floor[]): Wall[] {
  const walls: Wall[] = [];
  for (const floor of floors) {
    const area = floor.pts.reduce((sum, [x, z], i) => {
      const [nx, nz] = floor.pts[(i + 1) % floor.pts.length]!;
      return sum + x * nz - nx * z;
    }, 0);
    floor.pts.forEach((a, edge) => {
      const b = floor.pts[(edge + 1) % floor.pts.length]!;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ux = (b[0] - a[0]) / length;
      const uz = (b[1] - a[1]) / length;
      const out: Vec = area > 0 ? [uz, -ux] : [-uz, ux];
      const at = (d: number): Vec => [a[0] + ux * d, a[1] + uz * d];
      const add = (from: number, to: number, height: (p: Vec) => number, rail: boolean, side = out) => {
        const [p, q] = [at(from), at(to)];
        walls.push({ a: p, b: q, low: SOLID, top: [height(p), height(q)], out: side, rail });
      };
      if (floor.block) return add(0, length, () => floor.y, false);

      // The parts of this edge that touch another floor
      const shared: { from: number; to: number; other: Floor }[] = [];
      for (const other of floors) {
        if (other === floor || other.block) continue;
        other.pts.forEach((c, i) => {
          const d = other.pts[(i + 1) % other.pts.length]!;
          const off = (p: Vec) => Math.abs((p[0] - a[0]) * uz - (p[1] - a[1]) * ux);
          if (off(c) > 1e-3 || off(d) > 1e-3) return;
          const along = [c, d].map((p) => (p[0] - a[0]) * ux + (p[1] - a[1]) * uz).sort((m, n) => m - n);
          const from = Math.max(0, along[0]!);
          const to = Math.min(length, along[1]!);
          if (to - from > 1e-3) shared.push({ from, to, other });
        });
      }
      shared.sort((m, n) => m.from - n.from);
      const own = (p: Vec) => heightAt(floor, ...p);
      const rail = (from: number, to: number) => {
        if (to - from < 1e-3) return;
        const open = floor.open?.includes(edge);
        add(from, to, (p) => own(p) + (open ? 0 : RAIL), !open);
      };
      let done = 0;
      for (const { from, to, other } of shared) {
        rail(done, from);
        done = Math.max(done, to);
        const above = Math.max(...[at(from), at(to)].map((p) => heightAt(other, ...p) - own(p)));
        if (above > 0.06) add(from, to, (p) => heightAt(other, ...p), false, [-out[0], -out[1]]);
      }
      rail(done, length);
    });
  }
  return walls;
}

/** Where a moving obstacle is at a time. `v`: how fast it moves there. */
export function sliderAt(m: Extract<Mover, { type: "slider" }>, t: number) {
  const w = (2 * Math.PI) / m.period;
  const k = 0.5 - 0.5 * Math.cos(w * t + m.phase);
  const dk = 0.5 * w * Math.sin(w * t + m.phase);
  const [dx, dz] = [m.to[0] - m.from[0], m.to[1] - m.from[1]];
  return { x: m.from[0] + dx * k, z: m.from[1] + dz * k, vx: dx * dk, vz: dz * dk };
}
/** Gates are shut for the first half of each period. */
export const gateShut = (m: Extract<Mover, { type: "gate" }>, t: number) => (t / m.period + m.phase) % 1 < 0.5;

export const newBall = (x: number, y: number, z: number): Ball => ({
  x, y, z, vx: 0, vy: 0, vz: 0, grounded: true, resting: true, holed: false, safe: [x, y, z], still: 0, rolling: 0, tunnel: undefined, feats: noFeats(),
});

export class World {
  readonly hole: Hole;
  readonly walls: Wall[];

  constructor(hole: Hole) {
    this.hole = hole;
    this.walls = buildWalls(hole.floors);
  }

  /** The highest ground at or below a height. */
  ground(x: number, z: number, y = Infinity): { floor: Floor; h: number } | undefined {
    let best: { floor: Floor; h: number } | undefined;
    for (const floor of this.hole.floors) {
      const h = heightAt(floor, x, z);
      if (h <= y + 0.15 && (!best || h > best.h) && inside(floor.pts, x, z)) best = { floor, h };
    }
    return best;
  }

  tee(): Ball {
    const [x, z] = this.hole.tee;
    return newBall(x, this.ground(x, z)!.h, z);
  }

  shoot(ball: Ball, angle: number, power: number): void {
    const speed = MIN_SHOT + (MAX_SHOT - MIN_SHOT) * power;
    ball.vx = Math.cos(angle) * speed;
    ball.vz = Math.sin(angle) * speed;
    ball.vy = 0;
    ball.feats = noFeats();
    this.wake(ball);
  }

  wake(ball: Ball): void {
    if (ball.resting) ball.rolling = 0;
    ball.resting = false;
    ball.still = 0;
  }

  /** Puts a ball back to where it last lay. */
  reset(ball: Ball): void {
    const [x, y, z] = ball.safe;
    Object.assign(ball, newBall(x, y, z));
  }

  step(ball: Ball, t: number): StepEvent | undefined {
    if (ball.holed) return;
    if (ball.tunnel) {
      const { until, tunnel, speed } = ball.tunnel;
      if (t < until) return;
      Object.assign(ball, { tunnel: undefined, x: tunnel.out[0], y: tunnel.y, z: tunnel.out[1], vx: tunnel.dir[0] * speed, vy: 0, vz: tunnel.dir[1] * speed, grounded: true });
      return;
    }
    this.#movers(ball, t);
    if (ball.resting) return;
    // Fast balls take smaller steps, so that they cannot pass through anything.
    const parts = Math.max(1, Math.ceil((Math.hypot(ball.vx, ball.vy, ball.vz) * STEP) / (RADIUS * 0.4)));
    for (let i = 0; i < parts && !ball.resting && !ball.tunnel; i++) {
      const event = this.#move(ball, t, STEP / parts);
      if (event) return event;
    }
  }

  #move(ball: Ball, t: number, dt: number): StepEvent | undefined {
    let slower = AIR_DRAG * Math.hypot(ball.vx, ball.vz);

    if (ball.grounded) {
      const here = this.ground(ball.x, ball.z, ball.y);
      const zone = this.hole.zones?.find((z) => inside(z.pts, ball.x, ball.z));
      if (zone?.type === "water") return "splash";
      if (zone?.type === "spring") {
        ball.vy = zone.up * LIFT;
        ball.grounded = false;
        ball.feats.spring = true;
      } else if (here) {
        const { gx, gz } = here.floor;
        const pull = (-GRAVITY * (zone?.type === "ice" ? 1 : ROLLING) * dt) / (1 + gx * gx + gz * gz);
        ball.vx += gx * pull;
        ball.vz += gz * pull;
      }
      if (zone?.type === "belt") {
        ball.vx += zone.dir[0] * zone.force * BELT * dt;
        ball.vz += zone.dir[1] * zone.force * BELT * dt;
      }
      if (ball.grounded) {
        const on = zone?.type === "sand" ? SAND : zone?.type === "ice" ? ICE : GRASS;
        const speed = Math.hypot(ball.vx, ball.vz);
        const level = !here?.floor.gx && !here?.floor.gz;
        slower = on.drag * speed + (level && on !== ICE && speed < CREEP ? Math.max(on.hold, CREEP_HOLD) : on.hold);
      }
    }
    const speed = Math.hypot(ball.vx, ball.vz);
    const keep = speed ? Math.min(MAX_SPEED, Math.max(0, speed - slower * dt)) / speed : 0;
    ball.vx *= keep;
    ball.vz *= keep;
    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;
    ball.vy -= GRAVITY * dt;
    ball.y += ball.vy * dt;

    this.#collide(ball);
    const below = this.ground(ball.x, ball.z, ball.y + (ball.grounded ? 0.1 : 0));
    if (below && ball.y <= below.h + (ball.grounded ? 0.012 : 0)) {
      const along = ball.vx * below.floor.gx + ball.vz * below.floor.gz;
      const hit = ball.vy - along;
      ball.y = below.h;
      if (!ball.grounded && hit < -LEAST_BOUNCE) {
        const type = this.hole.zones?.find((z) => inside(z.pts, ball.x, ball.z))?.type;
        const { grip, bounce } = type === "ice" ? ICE : type === "sand" ? SAND : GRASS;
        ball.vy = along - hit * bounce;
        // The harder it lands, the more the ground holds on to it. It never takes more than what makes the ball roll.
        const speed = Math.hypot(ball.vx, ball.vz) || 1;
        const kept = 1 - Math.min(2 / 7, (-hit * (1 + bounce) * grip) / speed);
        ball.vx *= kept;
        ball.vz *= kept;
      } else {
        ball.vy = along;
        ball.grounded = true;
      }
    } else ball.grounded = false;
    if (ball.y < LOST) return "out";
    if (ball.grounded) ball.feats.flight = 0;
    else {
      ball.feats.flight += dt;
      ball.feats.air = Math.max(ball.feats.air, ball.feats.flight);
      if (below && this.#dunk(ball, below.h)) return "cup";
    }

    if (ball.grounded) {
      const speed = Math.hypot(ball.vx, ball.vz);
      if (this.#cup(ball, speed, dt)) return "cup";
      for (const tunnel of this.hole.tunnels ?? []) {
        if (Math.hypot(ball.x - tunnel.at[0], ball.z - tunnel.at[1]) > TUNNEL) continue;
        ball.feats.tunnel = true;
        // It is at the other end at once, but stays hidden for a moment. The camera uses that time to get there.
        Object.assign(ball, {
          tunnel: { until: t + TUNNEL_TIME, tunnel, speed: Math.min(26, Math.max(11, speed * 0.8)) },
          x: tunnel.out[0], y: tunnel.y, z: tunnel.out[1], vx: 0, vy: 0, vz: 0,
        });
        return;
      }
      ball.still = speed < 0.02 ? ball.still + dt : 0;
      if (ball.still > 0.12) {
        Object.assign(ball, { vx: 0, vy: 0, vz: 0, resting: true, safe: [ball.x, ball.y, ball.z] });
        return;
      }
    }
    ball.rolling += dt;
    if (ball.rolling > MAX_ROLL) return "out"; // Caught in a machine
  }

  #sink(ball: Ball): true {
    Object.assign(ball, { x: this.hole.cup[0], z: this.hole.cup[1], vx: 0, vy: 0, vz: 0, holed: true, resting: true });
    return true;
  }

  #dunk(ball: Ball, h: number): boolean {
    if (ball.vy > 0 || ball.y - h > 0.25 || Math.hypot(ball.vx, ball.vz) > 10 * LIFT) return false;
    if (Math.hypot(this.hole.cup[0] - ball.x, this.hole.cup[1] - ball.z) > CUP * 0.8) return false;
    ball.feats.dunk = ball.feats.flight > 0.3 / LIFT;
    return this.#sink(ball);
  }

  #cup(ball: Ball, speed: number, dt: number): boolean {
    const dx = this.hole.cup[0] - ball.x;
    const dz = this.hole.cup[1] - ball.z;
    const d = Math.hypot(dx, dz);
    if (d > CUP) return false;
    if (speed < CUP_SPEED * (1 - 0.6 * (d / CUP) ** 2)) return this.#sink(ball);
    // The rim bends the way of a ball that is too fast.
    ball.vx += (dx / (d || 1)) * 180 * dt;
    ball.vz += (dz / (d || 1)) * 180 * dt;
    return false;
  }

  /** Pushes a ball out of something at (cx, cz) that moves with (mx, mz). */
  #bounce(ball: Ball, cx: number, cz: number, reach: number, bounce: number, mx = 0, mz = 0, least = 0): number {
    const dx = ball.x - cx;
    const dz = ball.z - cz;
    const d = Math.hypot(dx, dz);
    if (d >= reach || d === 0) return 0;
    const [nx, nz] = [dx / d, dz / d];
    ball.x = cx + nx * reach;
    ball.z = cz + nz * reach;
    const toward = (ball.vx - mx) * nx + (ball.vz - mz) * nz;
    if (toward >= 0) return 0;
    const push = Math.max(-toward * bounce, least) - toward;
    ball.vx += nx * push;
    ball.vz += nz * push;
    if (push > 0.05) this.wake(ball);
    return push;
  }

  #segment(ball: Ball, a: Vec, b: Vec, reach: number, bounce: number, motion?: (x: number, z: number) => Vec): void {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const k = Math.min(1, Math.max(0, ((ball.x - a[0]) * dx + (ball.z - a[1]) * dz) / (dx * dx + dz * dz)));
    const [x, z] = [a[0] + dx * k, a[1] + dz * k];
    this.#bounce(ball, x, z, reach, bounce, ...(motion?.(x, z) ?? []));
  }

  #collide(ball: Ball): void {
    for (const { a, b, low, top, out, rail } of this.walls) {
      if (ball.x < Math.min(a[0], b[0]) - RADIUS || ball.x > Math.max(a[0], b[0]) + RADIUS) continue;
      if (ball.z < Math.min(a[1], b[1]) - RADIUS || ball.z > Math.max(a[1], b[1]) + RADIUS) continue;
      if (!rail && (ball.x - a[0]) * out[0] + (ball.z - a[1]) * out[1] < 0) continue;
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const k = Math.min(1, Math.max(0, ((ball.x - a[0]) * dx + (ball.z - a[1]) * dz) / (dx * dx + dz * dz)));
      if (ball.y > top[0] + (top[1] - top[0]) * k - 0.04 || ball.y + 2 * RADIUS < low) continue;
      if (this.#bounce(ball, a[0] + dx * k, a[1] + dz * k, RADIUS, WOOD_BOUNCE) > 4) ball.feats.banks += 1;
    }
    for (const { out, dir, y } of this.hole.tunnels ?? []) {
      if (ball.y < y + 1.5) this.#bounce(ball, out[0] - dir[0] * PIPE.back, out[1] - dir[1] * PIPE.back, PIPE.radius + RADIUS, 0.6);
    }
    for (const [x, z] of this.hole.bumpers ?? []) {
      const h = this.ground(x, z)?.h ?? 0;
      if (ball.y < h + 1.1 && ball.y > h - 0.5 && this.#bounce(ball, x, z, BUMPER + RADIUS, 1, 0, 0, 6 * LIFT)) ball.feats.bumpers += 1;
    }
  }

  #movers(ball: Ball, t: number): void {
    for (const m of this.hole.movers ?? []) {
      if (ball.y > m.y + TALL || ball.y < m.y - 0.5) continue;
      if (m.type === "spinner") {
        if (Math.hypot(ball.x - m.at[0], ball.z - m.at[1]) > m.length + 0.5) continue;
        for (let i = 0; i < m.arms; i++) {
          const angle = m.speed * t + (i * 2 * Math.PI) / m.arms;
          const end: Vec = [m.at[0] + Math.cos(angle) * m.length, m.at[1] + Math.sin(angle) * m.length];
          this.#segment(ball, m.at, end, RADIUS + ARM, WOOD_BOUNCE, (x, z) => [-(z - m.at[1]) * m.speed, (x - m.at[0]) * m.speed]);
        }
      } else if (m.type === "gate") {
        if (gateShut(m, t)) this.#segment(ball, m.a, m.b, RADIUS + 0.2, WOOD_BOUNCE);
      } else {
        const s = sliderAt(m, t);
        const [hx, hz] = m.half;
        const [dx, dz] = [ball.x - s.x, ball.z - s.z];
        if (Math.abs(dx) >= hx + RADIUS || Math.abs(dz) >= hz + RADIUS) continue;
        if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
          // Inside: leave through the nearest side
          if (hx - Math.abs(dx) < hz - Math.abs(dz)) ball.x = s.x + Math.sign(dx || 1) * (hx + 0.001);
          else ball.z = s.z + Math.sign(dz || 1) * (hz + 0.001);
        }
        const cx = s.x + Math.min(hx, Math.max(-hx, ball.x - s.x));
        const cz = s.z + Math.min(hz, Math.max(-hz, ball.z - s.z));
        this.#bounce(ball, cx, cz, RADIUS, WOOD_BOUNCE, s.vx, s.vz);
      }
    }
  }

  /** Two balls that hit each other. */
  knock(a: Ball, b: Ball): boolean {
    if (a.holed || b.holed || a.tunnel || b.tunnel || Math.abs(a.y - b.y) > 2 * RADIUS) return false;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const d = Math.hypot(dx, dz);
    if (d >= 2 * RADIUS || d === 0) return false;
    const [nx, nz] = [dx / d, dz / d];
    const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (closing <= 0) return false;
    const push = (closing * (1 + BALL_BOUNCE)) / 2;
    for (const ball of [a, b]) if (ball.resting) ball.feats = { ...noFeats(), pushed: true };
    a.vx -= nx * push;
    a.vz -= nz * push;
    b.vx += nx * push;
    b.vz += nz * push;
    this.wake(a);
    this.wake(b);
    return true;
  }
}
