// The characters from character.js as 3D figures. Their hands float next to them.
import { skinOf } from "./character.js";
import { GESTURES, Hand, handTurn, LASTS, SHAPE, turnBy } from "./crosswired-hands.js";
import { canvasTexture, felt, fringe } from "./crosswired-materials.js";
import { ball, paint, pipe, put, rounded, tube } from "./crosswired-room.js";
import { turned } from "./golf-scenery.js";
import * as THREE from "./three.module.js";

const { PI, sin, cos, sqrt, max, min, asin, random } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const INK = "#1b1a1f";

// --- Figures ---
const HEIGHT = 1.08;
/** Numbers from the drawings, 200 wide with the feet at 198, become places on the body. */
const X = (x) => ((x - 100) / 150) * HEIGHT;
const Y = (y) => ((198 - y) / 150) * HEIGHT;
const PROFILE = [[0, 0], [0.5, 0], [0.53, 0.05], [0.5, 0.13], [0.435, 0.24], [0.395, 0.4], [0.39, 0.56], [0.385, 0.7], [0.35, 0.82], [0.27, 0.92], [0.15, 0.985], [0, 1]].map(([r, y]) => [r * HEIGHT * 0.86, y * HEIGHT]);
function radiusAt(y) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [[r0, y0], [r1, y1]] = [PROFILE[i - 1], PROFILE[i]];
    if (y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return 0;
}
/** A point on the front of the body. */
const front = (x, y, out = 0) => V(x, y, sqrt(max(0, radiusAt(y) ** 2 - x * x)) + out);

/** A raised rim that follows the body around an opening. */
function rim(x, y, w, h, thick, out = 0) {
  const points = Array.from({ length: 28 }, (_, i) => front(x + cos((i * PI) / 14) * w, y + sin((i * PI) / 14) * h, out));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 56, thick, 10, true);
}
/** A dent in the body: a patch that follows it, darker towards the top where the rim shades it. */
function opening(x, y, w, h, color) {
  const geometry = new THREE.RingGeometry(0, 1, 40, 9); // Many rings, to bend with the body
  const { position } = geometry.attributes;
  const colors = [];
  const [deep, lit] = [new THREE.Color(color).multiplyScalar(0.35), new THREE.Color(color)];
  for (let i = 0; i < position.count; i++) {
    const [px, py] = [position.getX(i), position.getY(i)];
    const at = front(x + px * w, y + py * h, 0.004);
    position.setXYZ(i, at.x, at.y, at.z);
    colors.push(...deep.clone().lerp(lit, 0.5 - py * 0.5).toArray());
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
/** Painted on a ball: a round spot of `wide` radians that looks to +z. */
const spot = (r, wide) => new THREE.SphereGeometry(r, 28, 8, 0, 2 * PI, 0, wide).rotateX(PI / 2);

/** Eyes as in the drawings: x, y, size, where the pupil looks, and its size. */
const EYES = [
  [[76, 88, 22, -8, 7], [124, 86, 22, 7, -8]],
  [[100, 84, 31, 3, 4, 14]],
  [[66, 92, 16, 3, 3], [100, 74, 18, 0, 4], [134, 92, 16, -3, 3]],
  [[27, 52, 19, 6, 4], [173, 52, 19, -8, -3]],
  [[78, 86, 29, 7, 5, 12], [128, 94, 11, -2, 2, 5]],
  [[76, 90, 20, 0, 7, 8], [124, 90, 20, 0, 7, 8]],
  [[76, 88, 21, 0, 0, 12], [124, 88, 21, 0, 0, 12]],
  [[54, 88, 9, 0, 0, 8], [146, 88, 9, 0, 0, 8]],
  [[82, 90, 14, 2, 3], [116, 90, 14, -2, 3], [60, 78, 9, 2, 1], [138, 78, 9, -2, 1], [88, 65, 8, 1, 2], [111, 65, 8, -1, 2]],
  [[78, 94, 17, 5, 2], [122, 94, 17, -5, 2]],
  [[74, 88, 23, 11, 2, 7], [126, 88, 23, -11, 2, 7]],
  [[76, 88, 20, 0, 0, 7], [124, 88, 20, 0, 0, 7]],
];
const SECOND = ["#ff7fb6", "#ffd04d", "#a8ec5c", "#6fb7ff", "#6fe0c8", "#ff9a5c", "#fff0c9", "#ff7d6b", "#c9f04f", "#ffc3dc"];

/** What they have on their head, in the order of character.js. `top` is the top of the head. */
const HATS = [
  (g, c, skin) => [[-0.13, 0.26], [0.14, 0.28]].forEach(([x, y]) => {
    put(g, pipe([[x * 0.5, -0.03, 0], [x * 0.7, y * 0.6, 0], [x * 1.6, y, 0]], 0.018), skin);
    put(g, ball(0.05), c, x * 1.6, y, 0);
  }),
  (g) => {
    put(g, ball(0.27), "#fffdf7", 0, -0.03, 0).scale.set(1, 0.28, 0.9);
    put(g, ball(0.17), "#fffdf7", 0.17, -0.07, 0.1).scale.set(1, 0.3, 1);
    put(g, ball(0.1), "#ffb71f", 0, 0.03, 0.02).scale.y = 0.75;
  },
  (g) => {
    put(g, rounded(0.5, 0.04, 0.5, 0.015), "#ff6a2b", 0, -0.01, 0);
    put(g, tube(0.17, 0.34, 0.035, 24), "#ff6a2b", 0, 0.17, 0);
    put(g, tube(0.133, 0.09, 0.098, 24), "#ffffff", 0, 0.17, 0);
  },
  (g) => {
    put(g, pipe([[0, -0.03, 0], [-0.015, 0.1, 0], [0, 0.22, 0]], 0.016), "#3f9b46");
    for (const s of [-1, 1]) {
      const leaf = put(g, ball(0.12), "#62c95a", s * 0.12, 0.26, 0);
      leaf.scale.set(1, 0.18, 0.5);
      leaf.rotation.z = s * 0.45;
    }
  },
  (g, c) => put(g, pipe([[0, -0.03, 0], [-0.06, 0.1, 0], [-0.17, 0.2, 0], [-0.08, 0.31, 0], [-0.02, 0.22, 0], [-0.1, 0.18, 0]], 0.016, 8, 40), c),
  (g) => [[0, 0.36, 0.13], [-0.13, 0.24, 0.1], [0.13, 0.27, 0.1]].forEach(([x, h, r]) => {
    put(g, new THREE.ConeGeometry(r, h, 14), paint("#ff7a2b", { emissive: "#ff4a10", emissiveIntensity: 0.6 }), x, h / 2 - 0.06, 0);
    put(g, new THREE.ConeGeometry(r * 0.6, h * 0.62, 12), paint("#ffd43b", { emissive: "#ffb000", emissiveIntensity: 0.7 }), x, h / 3 - 0.06, r * 0.55);
  }),
  (g) => {
    for (let i = 0; i < 16; i++) {
      const a = (i * PI) / 8;
      put(g, pipe([[0, 0.05, 0], [cos(a) * 0.22, 0.02, sin(a) * 0.2], [cos(a) * 0.34, -0.14, sin(a) * 0.3], [cos(a + 0.2) * 0.33, -0.26 - (i % 3) * 0.05, sin(a + 0.2) * 0.31]], 0.025), i % 2 ? "#ffe08a" : "#f2bf45");
    }
    put(g, ball(0.09), "#b5533a", 0, 0.12, 0);
  },
  (g) => [-1, 1].forEach((s) => put(g, pipe([[s * 0.2, -0.12, 0], [s * 0.34, 0, 0], [s * 0.36, 0.2, 0]], 0.045), "#fff0c9")),
  (g) => {
    put(g, ball(0.2), "#5b9dff", 0, 0.08, 0).scale.set(1.5, 0.6, 0.6);
    put(g, new THREE.ConeGeometry(0.13, 0.18, 3).rotateZ(PI / 2), "#5b9dff", 0.36, 0.1, 0).scale.z = 0.3;
    put(g, new THREE.ConeGeometry(0.08, 0.12, 3), "#3b77d6", 0, 0.23, 0).scale.z = 0.3;
    put(g, ball(0.02, 8), INK, -0.2, 0.11, 0.09);
  },
  (g) => {
    put(g, new THREE.SphereGeometry(0.3, 28, 12, 0, PI * 2, 0, PI / 2), "#ef4b4b", 0, -0.14, 0).scale.y = 0.85;
    put(g, tube(0.012, 0.12, 0.012, 8), "#8b909c", 0, 0.16, 0);
    const blades = new THREE.Group();
    for (const s of [-1, 1]) put(blades, ball(0.1), "#5bc8ff", s * 0.1, 0, 0).scale.set(1, 0.12, 0.35);
    blades.position.y = 0.23;
    g.add(blades);
    return (t) => (blades.rotation.y = t * 7);
  },
  (g, c) => {
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4;
      const r = 0.06 + 0.19 * sqrt(i / 22);
      const spike = put(g, new THREE.ConeGeometry(0.065, 0.24, 8), c, cos(a) * r, 0.05 - r * 0.45, sin(a) * r);
      spike.rotation.set(sin(a) * r * 4, 0, -cos(a) * r * 4);
    }
  },
  (g) => {
    put(g, tube(0.07, 0.16, 0.03, 10), "#ffdf4d", 0, 0.08, 0);
    put(g, tube(0.032, 0.04, 0.03, 10), "#7a5b2a", 0, 0.17, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i * PI * 2) / 5 + 0.3;
      put(g, pipe([[0, 0.02, 0], [cos(a) * 0.2, -0.01, sin(a) * 0.2], [cos(a) * 0.36, -0.2, sin(a) * 0.33]], 0.05), "#ffdf4d");
    }
  },
  (g, c) => {
    const hat = new THREE.Group();
    put(hat, tube(0.15, 0.025, 0.15, 24), "#4a4358");
    put(hat, tube(0.09, 0.19, 0.1, 24), "#4a4358", 0, 0.1, 0);
    put(hat, tube(0.093, 0.045, 0.094, 24), c, 0, 0.045, 0);
    hat.position.set(0.12, 0, 0.02);
    hat.rotation.z = -0.25;
    g.add(hat);
  },
  (g) => {
    const strip = put(g, new THREE.CapsuleGeometry(0.045, 0.2, 6, 12).rotateZ(PI / 2), "#ffd9b8", 0.08, -0.1, 0.22);
    strip.scale.z = 0.25;
    strip.rotation.set(-0.75, 0, -0.3);
  },
];

export class Figure {
  constructor(avatar, role) {
    const [color, mouth, eyes, hair] = avatar;
    this.role = role;
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.skin = felt(skinOf(avatar));
    this.edge = felt(new THREE.Color(skinOf(avatar)).multiplyScalar(0.58));
    const curve = new THREE.SplineCurve(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)));
    const shape = curve.getPoints(48).map((p) => [max(0, p.x), p.y]);
    put(this.body, turned(shape, 40), this.skin);

    this.pupils = [];
    const eyeball = paint("#f4ecdc", { roughness: 0.42 });
    const black = paint(INK, { roughness: 0.3 });
    const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    if (role !== "blind") for (const [x, y, r, px, py, pr = r * 0.45] of EYES[eyes]) {
      const size = (r / 150) * HEIGHT;
      const stalk = eyes === 3;
      const at = stalk ? V(X(x) * 0.8, Y(y) + 0.03, 0.12) : front(X(x), Y(y), -size * 0.35);
      if (stalk) put(this.body, pipe([[X(x) * 0.42, Y(96), 0.1], [X(x) * 0.7, Y(80), 0.1], at.toArray()], 0.03), this.skin);
      const eye = put(this.body, ball(size, 32), eyeball, ...at);
      const pupil = new THREE.Group();
      put(pupil, spot(size * 1.008, asin(min(0.82, (pr / r) * 1.15))), black).castShadow = false;
      const shine = put(pupil, spot(size * 1.016, 0.1), white);
      shine.rotation.set(-0.34, -0.3, 0);
      shine.castShadow = false;
      eye.add(pupil);
      // The lid is half a ball that turns down over the eye.
      const lid = put(eye, new THREE.SphereGeometry(size * 1.05, 30, 12, 0, 2 * PI, 0, PI / 2), this.skin);
      if (!stalk) put(this.body, rim(X(x), Y(y), size * 0.97, size * 0.97, size * 0.1), this.edge);
      this.pupils.push({ pupil, lid, size, px: px / r, py: -py / r, side: x < 100 ? -1 : 1 });
    }

    // Mouth
    const lip = front(0, Y(136), -0.012);
    this.mouth = new THREE.Group();
    this.mouth.position.copy(lip);
    this.body.add(this.mouth);
    if (role !== "mute") {
      if (mouth === 3) {
        for (const [y, h] of [[0.02, 0.4], [-0.02, 0.3]]) put(this.mouth, ball(0.17), "#ff9a2e", 0, y, 0.05).scale.set(1.1, h * 0.7, 0.9);
      } else {
        const wide = [0.24, 0.17, 0.2, 0, 0.2, 0.17, 0.07, 0.18, 0.2, 0.22, 0.13, 0.13][mouth];
        const [y0, high] = [Y(136), wide * (mouth === 11 ? 1.1 : 0.55)];
        const inside = put(this.mouth, opening(0, y0, wide, high, mouth === 5 ? "#8d1734" : "#5a1d2c").translate(...lip.clone().negate()), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
        inside.castShadow = false;
        // Lips for the one with lips, for everyone else a soft rim
        put(this.mouth, rim(0, y0, wide, high, mouth === 5 ? 0.036 : 0.0155, 0.002).translate(...lip.clone().negate()), mouth === 5 ? felt("#d8324f") : this.edge);
        /** Places something in the mouth, on the curve of the body. */
        const inMouth = (geometry, material, x, y, out) => {
          const at = front(x, y0 + y, out).sub(lip);
          const mesh = put(this.mouth, geometry, material, ...at);
          mesh.rotation.y = asin(max(-1, min(1, x / radiusAt(y0))));
          return mesh;
        };
        const tongue = paint("#d9486b", { roughness: 0.55 });
        inMouth(ball(wide * 0.56), tongue, 0, -high * 0.5, 0).scale.set(1, (high / wide) * 0.72, 0.2);
        if (mouth === 2) inMouth(new THREE.CapsuleGeometry(0.05, 0.13, 6, 14), tongue, 0.02, -0.14, 0.012).scale.z = 0.4;
        const teeth = { 0: [-0.12, -0.03, 0.06, 0.13], 1: [-0.035, 0.035], 8: [-0.1, 0.1], 9: [-0.13, -0.065, 0, 0.065, 0.13] }[mouth] ?? [-0.03, 0.03];
        const enamel = paint("#f3e9d2", { roughness: 0.35 });
        for (const x of teeth) {
          const tall = mouth === 1 ? 0.1 : 0.06;
          const roof = high * sqrt(max(0, 1 - (x / wide) ** 2));
          inMouth(rounded(0.055, tall, 0.022, 0.008), enamel, x, mouth === 8 ? -roof + tall * 0.45 : roof - tall * 0.45, 0.01);
        }
        if (mouth === 10) for (const s of [-1, 1]) put(this.mouth, ball(0.11), felt(SECOND[color]), s * 0.1, 0.07, 0.03).scale.set(1.2, 0.45, 0.4);
      }
    }

    const hat = new THREE.Group();
    hat.position.y = HEIGHT - 0.02;
    this.body.add(hat);
    const spin = HATS[hair](hat, SECOND[color], this.skin);
    this.spin = typeof spin === "function" ? spin : undefined;

    // What keeps them from seeing, hearing or talking
    if (role === "blind") {
      const [y, r] = [Y(88), radiusAt(Y(88)) + 0.004];
      const cloth = felt("#c22f24", { side: THREE.DoubleSide });
      put(this.body, turned([[r, -0.1], [r + 0.022, -0.09], [r + 0.026, 0], [r + 0.022, 0.09], [r, 0.1]], 40), cloth, 0, y, 0);
      put(this.body, ball(0.055), cloth, 0, y, -r - 0.02);
      for (const s of [-1, 1]) {
        const tail = put(this.body, rounded(0.09, 0.3, 0.015, 0.005), cloth, s * 0.07, y - 0.16, -r - 0.05);
        tail.rotation.z = s * 0.35;
      }
    }
    if (role === "deaf") {
      const y = Y(90);
      const r = radiusAt(y) + 0.03;
      const band = put(this.body, new THREE.TorusGeometry(r, 0.028, 10, 36, PI), "#26282e", 0, y + 0.02, -0.02);
      band.scale.y = (HEIGHT - y + 0.03) / r;
      for (const s of [-1, 1]) {
        put(this.body, tube(0.125, 0.09, 0.125, 26).rotateZ(PI / 2), paint("#ffc62b", { roughness: 0.35 }), s * r, y, -0.02);
        put(this.body, tube(0.075, 0.1, 0.075, 22).rotateZ(PI / 2), "#26282e", s * (r + 0.005), y, -0.02);
      }
    }
    if (role === "mute") for (const turn of [0.5, -0.5]) {
      const tape = put(this.body, rounded(0.36, 0.1, 0.012, 0.004), paint("#dfe3e8", { roughness: 0.45 }), 0, Y(134), radiusAt(Y(134)) + 0.012);
      tape.rotation.z = turn;
    }

    this.tilt = 0;
    this.grin = [1, 1];
    this.phase = random() * 9; // So that they do not all breathe together
    this.blink = 1 + random() * 3;
    this.speeds = [V(0, 0, 0), V(0, 0, 0)];
    this.hands = [new Hand(), new Hand()];
    this.hands[0].group.scale.set(-1, 1, 1); // The left one
    this.reset();
  }

  /** `scene` holds the hands, because these move by themselves. */
  enter(scene, seat) {
    this.seat = seat;
    this.group.position.set(seat.x, 0.47, seat.z);
    this.group.rotation.y = seat.turn;
    scene.add(this.group, ...this.hands.map((hand) => hand.group));
    this.group.updateMatrixWorld();
    this.rest = [-1, 1].map((s) => this.group.localToWorld(V(s * -0.36, 0.38, 0.42)));
    this.hands.forEach((hand, i) => hand.group.position.copy(this.rest[i]));
    this.idle = { at: this.rest[1].clone(), turn: handTurn(SHAPE.fist, this.facing(0.3, -0.5)), shape: SHAPE.fist };
    this.hand = this.idle;
  }
  leave() {
    this.group.removeFromParent();
    this.group.traverse((one) => one.geometry?.dispose());
    for (const hand of this.hands) hand.leave(); // All gloves share one geometry
  }
  reset() {
    this.gesture = undefined;
    this.look = { yaw: 0, pitch: 0 };
    this.lean = { yaw: 0, pitch: 0 };
    this.bump = this.squash = this.squashSpeed = this.shut = 0;
    this.talk = 0;
    this.mood = "idle";
  }
  /** The direction of a look, in the room. */
  facing(yaw, pitch) {
    const turn = (this.seat?.turn ?? 0) + yaw;
    return V(sin(turn) * cos(pitch), sin(pitch), cos(turn) * cos(pitch));
  }
  char() {
    for (const cloth of [this.skin, this.edge]) for (const color of [cloth.color, cloth.sheenColor]) color.lerp(new THREE.Color("#17161a"), 0.88);
  }
  uncharr(avatar) {
    this.skin.color.set(skinOf(avatar));
    this.edge.color.set(skinOf(avatar)).multiplyScalar(0.58);
    for (const cloth of [this.skin, this.edge]) fringe(cloth);
  }
  /** Plays one of GESTURES. */
  show(n) {
    this.gesture = { ...GESTURES[n], t: 0 };
    this.squashSpeed += 1.6;
    if (this.mark) this.mark.visible = false;
    if (!GESTURES[n].mark) return;
    this.mark ??= question(this.group);
    this.mark.visible = true;
  }
  hit() {
    this.bump = 1;
    this.squashSpeed -= 4.5;
    this.blink = 0;
  }

  /** Where a hand is during a gesture. */
  #sign(i, { hands, t }) {
    const pose = hands(t, i ? -1 : 1);
    if (!pose) return;
    const [shape, at, fingers, thumb] = pose;
    const turn = turnBy(V(...fingers), V(...thumb), !i).premultiply(this.group.quaternion);
    return { shape, turn, at: this.group.localToWorld(V(...at)) };
  }

  /** Springs a hand to where it should be. It lifts a little on long ways, so that it moves in an arc. */
  #move(i, goal, turn, shape, dt, size = 1) {
    const hand = this.hands[i];
    const { group } = hand;
    const speed = this.speeds[i];
    if (shape !== hand.shape) this.squashSpeed += 0.9; // A sign is given with the whole body
    hand.shape = shape;
    const way = goal.clone().sub(group.position);
    way.y += min(0.12, max(0, way.length() - 0.12) * 0.35);
    speed.addScaledVector(way, 210 * dt).multiplyScalar(Math.exp(-23 * dt));
    group.position.addScaledVector(speed, dt);
    if (shape !== SHAPE.grip) {
      this.solids?.push(group.position, 0.05 * size);
      // Not into their own body either
      const own = this.group.worldToLocal(group.position.clone());
      const far = Math.hypot(own.x, own.z);
      if (!this.gesture && own.y < 1.25 && far < 0.46) {
        own.x *= 0.46 / max(far, 0.01);
        own.z *= 0.46 / max(far, 0.01);
        group.position.copy(this.group.localToWorld(own));
      }
    }
    group.scale.multiplyScalar(1 + (size / group.scale.y - 1) * (1 - Math.exp(-12 * dt)));
    group.quaternion.slerp(turn, 1 - Math.exp(-15 * dt));
  }

  tick(t, dt) {
    const ease = 1 - Math.exp(-12 * dt);
    const [yaw, me] = [this.lean.yaw, t + this.phase];
    this.lean.yaw += (this.look.yaw - this.lean.yaw) * ease;
    this.lean.pitch += (this.look.pitch - this.lean.pitch) * ease;
    const swing = max(-0.12, min(0.12, ((this.lean.yaw - yaw) / max(dt, 0.001)) * -0.035));
    this.bump *= Math.exp(-4 * dt);
    if (this.gesture && (this.gesture.t += dt) > LASTS) {
      this.gesture = undefined;
      if (this.mark) this.mark.visible = false;
    }
    const { gesture } = this;
    const mimic = gesture ?? {};

    // Breathing, and a springy body that keeps its volume: what gets lower gets wider.
    const joy = this.mood === "joy" ? Math.abs(sin(me * 6)) : 0;
    const rest = this.mood === "joy" ? joy * 0.16 - 0.1 : this.mood === "sad" ? -0.07 : 0;
    this.squashSpeed += ((rest - this.squash) * 190 - this.squashSpeed * 9) * dt;
    this.squash = max(-0.3, min(0.3, this.squash + this.squashSpeed * dt));
    const tall = 1 + this.squash + sin(me * 1.9) * 0.02 + this.talk * 0.03;
    const wide = 1 / sqrt(tall);
    this.body.position.y = joy * 0.13;
    this.body.scale.set(wide, tall, wide);
    this.body.rotation.set(
      -this.lean.pitch * 0.42 + (this.mood === "sad" ? 0.2 : 0) + sin(me * 1.9 - 0.6) * 0.012,
      this.lean.yaw * 0.75,
      sin(t * 30) * this.bump * 0.16 + sin(me * 0.83) * 0.022 + swing + (this.tilt += ((mimic.tilt ?? 0) - this.tilt) * ease),
    );

    // Eyes
    this.blink -= dt;
    if (this.blink < -0.14) this.blink = random() < 0.2 ? 0.1 : 1.8 + random() * 4;
    const shut = this.blink < 0 ? 1 : this.mood === "sad" ? 0.25 : 0;
    this.shut += (shut - this.shut) * (1 - Math.exp(-38 * dt));
    for (const { pupil, lid, px, py, side } of this.pupils) {
      const [x, y] = (mimic.eyes?.(gesture.t, side) ?? [px * 0.6 + this.lean.yaw * 0.35, py * 0.6 + this.lean.pitch * 0.5]).map((n) => max(-0.55, min(0.55, n)));
      pupil.rotation.set(-asin(y), asin(x), 0);
      const half = typeof mimic.lid === "function" ? mimic.lid(side) : mimic.lid ?? 0;
      lid.rotation.x += (-1.15 + max(this.shut, half) * 2.45 - lid.rotation.x) * (1 - Math.exp(-30 * dt));
    }
    this.grin = this.grin.map((n, i) => n + ((mimic.mouth?.[i] ?? 1) - n) * ease);
    this.mouth.scale.y = this.grin[1] + joy * 0.3 + this.bump * 0.6 + this.talk * 0.75;
    this.mouth.scale.x = this.grin[0] - this.talk * 0.12;
    this.spin?.(t);

    // Hands
    this.group.updateMatrixWorld();
    if (this.mood === "joy" || this.mood === "sad") {
      const glad = this.mood === "joy";
      this.hands.forEach((_, i) => {
        const s = i ? -1 : 1;
        const goal = this.group.localToWorld(glad ? V(s * (0.52 + sin(me * 9) * 0.06), 1.2 + joy * 0.13, 0.12) : V(s * 0.4, 0.2, 0.42));
        const shape = glad ? 5 : 8;
        this.#move(i, goal, turnOf(i, shape, this.facing(0, glad ? 0 : -0.6)), shape, dt, 1.15);
      });
    } else {
      // Signs are bigger, so that they can be read from across the table.
      const { at, turn, shape } = (gesture && this.#sign(1, gesture)) ?? this.hand;
      this.#move(1, at, turn, shape, dt, shape && shape !== SHAPE.fist ? 1.45 : 1.1);
      const sign = gesture && this.#sign(0, gesture);
      if (sign) this.#move(0, sign.at, sign.turn, sign.shape, dt, 1.45);
      else if (this.holds) this.#move(0, this.holds.at, this.holds.turn, SHAPE.grip, dt);
      else this.#move(0, this.rest[0].clone().add(V(0, sin(me * 1.9) * 0.014, 0)), turnOf(0, SHAPE.fist, this.facing(-0.3, -0.5)), SHAPE.fist, dt, 1.1);
    }
    for (const hand of this.hands) hand.tick(dt);
    if (this.mark?.visible) this.mark.position.y = 1.32 + sin(me * 4) * 0.03;
  }
}
/** For the left hand, the thumb has to point the other way. */
function turnOf(i, shape, look) {
  if (i) return handTurn(shape, look);
  const flat = V(look.x, 0, look.z).normalize();
  return shape === SHAPE.fist ? turnBy(look, V(-flat.z, 0, flat.x), true) : turnBy(V(0, 1, 0), V(-flat.z, 0, flat.x), true);
}
/** A question mark over the head */
function question(parent) {
  const { texture } = canvasTexture(128, 128, (c) => {
    c.font = "112px Bagel";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 14;
    c.lineJoin = "round";
    c.strokeStyle = "#14323c";
    c.strokeText("?", 64, 68);
    c.fillStyle = "#ffd91c";
    c.fillText("?", 64, 68);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
  sprite.scale.setScalar(0.3);
  sprite.position.set(0.3, 1.32, 0);
  sprite.layers.set(1); // Blind does not see it
  parent.add(sprite);
  return sprite;
}
