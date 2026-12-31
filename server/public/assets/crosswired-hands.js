// The gloves of Crosswired. A glove is one smooth skin around bones, so there are no seams where fingers bend.
import { felt } from "./crosswired-materials.js";
import * as THREE from "./three.module.js";

const { PI, sin, cos, sqrt, abs, max, min, exp } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const SHAPE = { point: 0, up: 6, down: 7, fist: 8, rude: 9, cup: 10, grip: 11, flat: 12 };
/** How far index to little finger are bent, 0 is straight and 1 closed. Then where the thumb is, and how far the fingers spread. */
const SHAPES = [
  [[0, 1, 1, 1], "fold", 0], // pointing
  [[0, 1, 1, 1], "fold", 0], [[0, 0, 1, 1], "fold", 9], [[0, 0, 0, 1], "fold", 9], [[0, 0, 0, 0], "fold", 8], [[0, 0, 0, 0], "out", 8], // 1 to 5
  [[1, 1, 1, 1], "up", 0], [[1, 1, 1, 1], "up", 0],
  [[1, 1, 1, 1], "fold", 0],
  [[1, 0, 1, 1], "fold", 0],
  [[0.42, 0.38, 0.4, 0.45], "out", 5],
  [[0.06, 0.06, 0.06, 0.06], "grip", 2],
  [[0.08, 0.05, 0.05, 0.08], "side", 2],
];
/** Turns of the thumb: aside, towards the palm, at its joint aside and towards the palm. Then how far it moves in and down. */
const THUMBS = {
  out: [0.95, 0, -0.15, 0, 0, 0],
  up: [1.45, 0, -0.1, 0, 0, 0],
  side: [0.3, -0.1, 0, 0, 0, 0],
  fold: [-0.45, -0.45, -0.95, 0, 0.012, -0.022],
  grip: [0.1, -1.35, 0, 1.4, 0.004, -0.02],
};
const R = 0.0139;
/** From index to little finger: where it starts, and how long its first part is. */
const FINGERS = [[-0.036, -0.036, 0.037], [-0.012, -0.041, 0.041], [0.012, -0.04, 0.038], [0.036, -0.033, 0.031]];
const THUMB = { at: V(-0.042, -0.002, 0.012), long: 0.031, r: 0.0158, bind: 0.95 };
const BIND_SPREAD = 9;
/** From the middle of the palm to the tip of the index finger, while pointing. */
export const TIP = V(FINGERS[0][0], 0, FINGERS[0][1] - FINGERS[0][2] * 1.85 - R * 1.04);

/** The bones while the hand lies open. */
const BONES = [
  { at: THUMB.at, turn: THUMB.bind, long: THUMB.long, r: THUMB.r },
  ...FINGERS.map(([x, z, long]) => ({ at: V(x, 0, z), turn: -x * BIND_SPREAD, long, r: R })),
].map((bone) => ({ ...bone, ahead: V(-sin(bone.turn), 0, -cos(bone.turn)) }));

const melt = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - (h * h * k) / 4;
};
/** A rounded stick that gets a bit thicker towards its end */
const capsule = (x, y, z, a, d, long, r) => {
  const [px, py, pz] = [x - a.x, y - a.y, z - a.z];
  const t = max(0, min(long, px * d.x + py * d.y + pz * d.z));
  return sqrt((px - d.x * t) ** 2 + (py - d.y * t) ** 2 + (pz - d.z * t) ** 2) - r * (0.94 + (0.1 * t) / long);
};
const MOUND = V(-0.018, -0.006, 0.03);
const TO_THUMB = THUMB.at.clone().sub(MOUND);
const MOUND_LONG = TO_THUMB.length();
TO_THUMB.normalize();
/** How far a place is from the skin. Everything melts together, except the fingers with each other. */
function skin(x, y, z) {
  // The palm is a cushion, a bit wider at the knuckles.
  const [a, b, c] = [0.0535 - z * 0.09, 0.033, 0.054];
  const away = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
  let d = away < 0.01 ? -b : (away * (away - 1)) / sqrt((x / a ** 2) ** 2 + (y / b ** 2) ** 2 + (z / c ** 2) ** 2);
  d = melt(d, capsule(x, y, z, MOUND, TO_THUMB, MOUND_LONG, 0.02), 0.022);
  // The rolled end of the glove, closed and round
  const around = sqrt((x / 1.12) ** 2 + y * y) - 0.021;
  d = melt(d, sqrt(max(0, around) ** 2 + (z - 0.05) ** 2) - 0.0145, 0.014);
  let fingers = 1;
  for (const { at, ahead, long, r } of BONES) fingers = min(fingers, capsule(x, y, z, at, ahead, long * 1.85, r));
  return melt(d, fingers, 0.019);
}
const slope = (x, y, z) => {
  const e = 0.0006;
  return V(skin(x + e, y, z) - skin(x - e, y, z), skin(x, y + e, z) - skin(x, y - e, z), skin(x, y, z + e) - skin(x, y, z - e)).normalize();
};

/** Wraps a net around the bones once. All gloves share it. */
let shared;
function gloveGeometry() {
  if (shared) return shared;
  const step = 0.0034;
  const low = [-0.112, -0.04, -0.142];
  const count = [0.196, 0.08, 0.215].map((size) => Math.ceil(size / step) + 1);
  const [nx, ny, nz] = count;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const field = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field[at(i, j, k)] = skin(low[0] + i * step, low[1] + j * step, low[2] + k * step);
  const names = new Int32Array(field.length).fill(-1);
  const [position, normal, uv, pulls, index] = [[], [], [], [], []];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const corners = Array.from({ length: 8 }, (_, n) => field[at(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2))]);
    const inside = corners.filter((d) => d < 0).length;
    if (!inside || inside === 8) continue;
    const p = V(0, 0, 0);
    let cuts = 0;
    for (const [a, b] of EDGES) if (corners[a] < 0 !== corners[b] < 0) {
      const t = corners[a] / (corners[a] - corners[b]);
      for (const [axis, bit] of [["x", 0], ["y", 1], ["z", 2]]) p[axis] += ((a >> bit) & 1) * (1 - t) + ((b >> bit) & 1) * t;
      cuts++;
    }
    p.divideScalar(cuts).add(V(i, j, k)).multiplyScalar(step).add(V(...low));
    p.addScaledVector(slope(p.x, p.y, p.z), -skin(p.x, p.y, p.z)); // Exactly onto the skin
    const n = slope(p.x, p.y, p.z);
    names[at(i, j, k)] = position.length / 3;
    position.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    uv.push(p.x / 0.13 + p.y / 0.2, p.z / 0.2 + p.y / 0.2);
    const { which, first, second } = pull(p);
    const own = new Float32Array(JOINTS);
    own[0] = 1 - first;
    own[1 + which * 2] = first - second;
    own[2 + which * 2] = second;
    pulls.push(own);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = field[at(i, j, k)] < 0;
    const quad = (a, b, c, d) => (here ? index.push(a, b, c, a, c, d) : index.push(a, c, b, a, d, c));
    if (here !== field[at(i + 1, j, k)] < 0) quad(names[at(i, j - 1, k - 1)], names[at(i, j, k - 1)], names[at(i, j, k)], names[at(i, j - 1, k)]);
    if (here !== field[at(i, j + 1, k)] < 0) quad(names[at(i - 1, j, k - 1)], names[at(i - 1, j, k)], names[at(i, j, k)], names[at(i, j, k - 1)]);
    if (here !== field[at(i, j, k + 1)] < 0) quad(names[at(i - 1, j - 1, k)], names[at(i, j - 1, k)], names[at(i, j, k)], names[at(i - 1, j, k)]);
  }
  const { bones, weights } = relax(pulls, index);
  shared = new THREE.BufferGeometry();
  for (const [name, values, size] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2], ["skinWeight", weights, 4]]) shared.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  shared.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(bones, 4));
  shared.setIndex(index);
  return shared;
}
/** The palm, and two for each finger */
const JOINTS = 11;
/** Evens out how much each bone pulls between neighbours, so that the skin stretches between fingers and never tears. */
function relax(pulls, index) {
  const beside = pulls.map(() => new Set());
  for (let i = 0; i < index.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    beside[index[i + a]].add(index[i + b]);
    beside[index[i + b]].add(index[i + a]);
  }
  for (let round = 0; round < 7; round++) {
    const before = pulls;
    pulls = before.map((own, i) => {
      const sum = new Float32Array(JOINTS);
      for (const other of beside[i]) for (let j = 0; j < JOINTS; j++) sum[j] += before[other][j];
      return sum.map((n, j) => own[j] * 0.35 + (n / beside[i].size) * 0.65);
    });
  }
  const [bones, weights] = [[], []];
  for (const own of pulls) {
    const strongest = [...own.keys()].sort((a, b) => own[b] - own[a]).slice(0, 4);
    const all = strongest.reduce((sum, j) => sum + own[j], 0);
    bones.push(...strongest);
    weights.push(...strongest.map((j) => own[j] / all));
  }
  return { bones, weights };
}
const soft = (n, a, b) => {
  const t = max(0, min(1, (n - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Which finger moves a place on the skin, and how much its two parts do. */
function pull(p) {
  let best = { off: 9, next: 9 };
  BONES.forEach(({ at, ahead, long, r }, which) => {
    const way = p.clone().sub(at);
    const along = way.dot(ahead);
    const off = way.addScaledVector(ahead, -max(0, along)).length() / r;
    best = off < best.off ? { which, off, along, long, r, next: best.off } : { ...best, next: min(best.next, off) };
  });
  const { which, off, along, long, r } = best;
  // Half way between two fingers, the skin belongs to the palm.
  const near = (1 - soft(off, 1.15, 1.8)) * soft(best.next - off, 0, 0.4);
  return { which, first: soft(along, -r * 0.8, r * 1.1) * near, second: soft(along, long - r * 0.85, long + r * 0.85) * near };
}

/** A right hand. Fingers point to -z, the back of the hand to +y, the thumb to -x. */
export class Hand {
  constructor() {
    this.group = new THREE.Group();
    const palm = new THREE.Bone();
    const list = [palm];
    this.fingers = BONES.map(({ at, turn, long }) => {
      const base = new THREE.Bone();
      const joint = new THREE.Bone();
      base.position.copy(at);
      base.rotation.y = turn;
      joint.position.z = -long;
      base.add(joint);
      palm.add(base);
      list.push(base, joint);
      return { base, joint, curl: 0, spread: 0 };
    });
    this.mesh = new THREE.SkinnedMesh(gloveGeometry(), felt("#f6efe0", { sheen: 0.5 }));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.add(palm);
    this.group.add(this.mesh);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.thumb = [...THUMBS.fold];
    this.shape = 0;
    this.tick(1);
  }
  tick(dt) {
    const speed = 1 - exp(-16 * dt);
    const [curls, thumb, spread] = SHAPES[this.shape];
    this.fingers.forEach((finger, i) => {
      if (!i) return;
      finger.curl += (curls[i - 1] - finger.curl) * speed;
      finger.spread += (spread - finger.spread) * speed;
      finger.base.rotation.set(-finger.curl * 1.5, -FINGERS[i - 1][0] * finger.spread, 0);
      finger.joint.rotation.x = -finger.curl * 1.65;
    });
    this.thumb = this.thumb.map((n, i) => n + (THUMBS[thumb][i] - n) * speed);
    const [y, x, jointY, jointX, inwards, down] = this.thumb;
    const { base, joint } = this.fingers[0];
    base.rotation.set(x, y, 0);
    joint.rotation.set(jointX, jointY, 0);
    base.position.copy(THUMB.at).add(V(inwards, down, 0));
  }
  leave() {
    this.group.removeFromParent();
    this.mesh.skeleton.dispose();
  }
}

/** Turns a hand so that its fingers and its thumb point somewhere. Left hands are mirrored right ones. */
export function turnBy(fingers, thumb, left = false) {
  const z = fingers.clone().normalize().negate();
  const x = thumb.clone().multiplyScalar(left ? 1 : -1);
  x.addScaledVector(z, -x.dot(z)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
}
/** How a hand is turned: pointing along a line, or held up so that others can read it. */
export function handTurn(shape, look) {
  const flat = V(look.x, 0, look.z).normalize();
  const right = V(-flat.z, 0, flat.x);
  if (shape === SHAPE.point || shape === SHAPE.fist) return turnBy(look, V(flat.z, 0, -flat.x));
  // Thumbs are seen from the side, with the knuckles towards the others.
  if (shape === SHAPE.up || shape === SHAPE.down) return turnBy(flat, V(0, shape === SHAPE.up ? 1 : -1, 0));
  return turnBy(V(0, 1, 0), right.negate()); // The palm towards the others
}

// --- What hands must not go through ---
/** Boxes around everything solid. */
export class Solids {
  #boxes = [];
  read(objects, skip = []) {
    this.#boxes = [];
    for (const object of objects) object.traverse((mesh) => {
      if (!mesh.isMesh || mesh.isInstancedMesh || mesh.userData.plain || skip.includes(mesh)) return;
      for (let one = mesh; one; one = one.parent) if (!one.visible) return;
      mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox;
      const center = box.getCenter(V(0, 0, 0)).applyMatrix4(mesh.matrixWorld);
      this.#boxes.push({ box, center, to: mesh.matrixWorld.clone(), from: mesh.matrixWorld.clone().invert(), r: (box.getSize(V(0, 0, 0)).length() / 2) * mesh.matrixWorld.getMaxScaleOnAxis() });
    });
  }
  /** The closest place on a box, and how far away it is. Less than 0 is inside. */
  #closest({ box, to, from }, p) {
    const local = p.clone().applyMatrix4(from);
    const near = local.clone().clamp(box.min, box.max);
    if (near.distanceToSquared(local) > 1e-12) {
      near.applyMatrix4(to);
      return { near, far: near.distanceTo(p) };
    }
    let best = 9;
    for (const axis of ["x", "y", "z"]) for (const side of ["min", "max"]) {
      const depth = abs(box[side][axis] - local[axis]);
      if (depth >= best) continue;
      best = depth;
      near.copy(local)[axis] = box[side][axis];
    }
    near.applyMatrix4(to);
    return { near, far: -near.distanceTo(p) };
  }
  /** How much room there is around a ball. Less than 0 means that it is in something. */
  room(p, r) {
    let least = 9;
    for (const one of this.#boxes) if (p.distanceTo(one.center) < one.r + r) least = min(least, this.#closest(one, p).far - r);
    return least;
  }
  /** Pushes a ball out of everything. */
  push(p, r) {
    for (let i = 0; i < 4; i++) {
      let moved = false;
      for (const one of this.#boxes) {
        if (p.distanceTo(one.center) >= one.r + r) continue;
        const { near, far } = this.#closest(one, p);
        if (far >= r - 1e-4) continue;
        const out = far < 0 ? near.clone().sub(p) : p.clone().sub(near);
        if (out.lengthSq() < 1e-10) out.set(0, 1, 0);
        p.copy(near).addScaledVector(out.normalize(), r);
        moved = true;
      }
      if (!moved) break;
    }
    return p;
  }
}

// --- Gestures ---
/**
 * What the wheel offers. Places are in metres in front of a person who looks along +z, with their left hand at +x.
 * `hands` gives [shape, place, where the fingers point, where the thumb points] for the left (s = 1) or right hand (s = -1).
 */
const UP = [0, 1, 0];
const wiggle = (t, speed, by) => sin(t * speed) * by;
export const GESTURES = [
  { name: "Hello", hands: (t, s) => s < 0 && [5, [-0.53, 0.93, 0.24], [wiggle(t, 9, 0.45), 1, 0.05], [1, 0, 0]], lid: 0, mouth: [1.08, 1.25] },
  { name: "Quiet", hands: (_, s) => s < 0 && [1, [-0.035, 0.42, 0.49], UP, [-1, 0, 0.25]], lid: 0.42, mouth: [0.55, 0.6] },
  { name: "Rude", hands: (t, s) => [SHAPE.rude, [s * 0.31, 0.72 + wiggle(t + s, 8, 0.045), 0.48], UP, [s, 0, 0]], lid: 0.55, mouth: [1.15, 1.3] },
  { name: "Huh?", hands: (t, s) => s < 0 && [SHAPE.cup, [-0.42 + wiggle(t, 13, 0.018), 1.0, 0.16], [0.85, 0.4 + wiggle(t, 13, 0.2), 0], [0, 0, 1]], lid: (s) => (s > 0 ? 0.55 : 0), eyes: () => [0.3, 0.5], tilt: 0.16, mouth: [0.8, 0.6], mark: true },
  { name: "Bad", hands: (t, s) => [SHAPE.down, [s * 0.4, 0.5 - abs(sin(t * 5)) * 0.06, 0.47], [-s * 0.3, 0, 1], [0, -1, 0]], lid: 0.62, eyes: () => [0, -0.35], mouth: [0.85, 0.5] },
  { name: "Good", hands: (t, s) => [SHAPE.up, [s * 0.4, 0.5 + abs(sin(t * 5)) * 0.07, 0.47], [-s * 0.3, 0, 1], UP], lid: 0.25, mouth: [1.2, 1.2] },
  { name: "Crazy", hands: (t, s) => s < 0 && [1, [-0.56, 0.88 + sin(t * 11) * 0.035, 0.12 + cos(t * 11) * 0.035], [1, 0.25 + sin(t * 11) * 0.22, cos(t * 11) * 0.22], UP], lid: 0, eyes: (t, s) => [cos(t * 9 * s) * 0.5, sin(t * 9 * s) * 0.5], tilt: -0.14, mouth: [1.1, 1.25] },
  { name: "Oops", hands: (_, s) => [SHAPE.flat, [s * 0.13, 0.43 + (s > 0 ? 0.02 : 0), s > 0 ? 0.47 : 0.43], [-s, 0.35, 0.05], [0, 1, 0]], lid: 0, eyes: () => [0, 0.1], mouth: [0.7, 0.7] },
];
/** Seconds */
export const LASTS = 2.8;
