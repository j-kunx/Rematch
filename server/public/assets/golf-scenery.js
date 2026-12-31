// The landscape around a hole: hills, plants, buildings and clouds. Nothing here touches a ball.
import { dress, made, SPAN } from "./golf-surfaces.js";
import * as THREE from "./three.module.js";

const TAU = Math.PI * 2;
const { sin, cos, hypot, min, max } = Math;
const step = (a, b, x) => {
  const k = min(1, max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const waves = (x, z) => sin(x * 0.071 + 1.3) * cos(z * 0.083) + 0.5 * sin(x * 0.17 - z * 0.13 + 2) + 0.25 * cos(x * 0.31 + z * 0.37);

// --- Shapes ---
/** A box with rounded edges. */
export function rounded(w, h, d, r = 0.08) {
  r = min(r, w / 2.2, h / 2.2, d / 2.2);
  const [x, y] = [w / 2 - r, h / 2 - r];
  const shape = new THREE.Shape([[-x, -y], [x, -y], [x, y], [-x, y]].map((p) => new THREE.Vector2(...p)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: d - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 3, curveSegments: 3 }).translate(0, 0, r - d / 2);
  geometry.userData.worn = true;
  return geometry;
}
/** Something turned on a lathe, from [radius, height] pairs. */
export const turned = (points, sides = 20) => new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), sides);
/** A soft, lumpy ball for leaves, snow, rocks and clouds. */
function puff(r, seed = 0, lumps = 0.12, detail = 14) {
  const geometry = new THREE.SphereGeometry(r, detail + 4, detail);
  const at = geometry.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i) / r, at.getY(i) / r, at.getZ(i) / r];
    const k = 1 + lumps * (sin(x * 5 + seed) * cos(y * 4.3 + seed * 2) + 0.6 * sin(z * 7 + y * 5 + seed * 3));
    at.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  geometry.computeVertexNormals();
  geometry.userData.of = "leaf";
  return geometry;
}
const post = (r, h, r2 = r, sides = 12) => new THREE.CylinderGeometry(r2, r, h, sides).translate(0, h / 2, 0);
const roof = (w, h, d) => {
  const shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, h]].map((p) => new THREE.Vector2(...p)));
  return new THREE.ExtrudeGeometry(shape, { depth: d - 0.16, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }).translate(0, 0, 0.08 - d / 2);
};

/** What a colour is made of, unless a shape says otherwise. Everything else is painted. */
const OF = {};
for (const [kind, colors] of Object.entries({
  bark: ["#7d5535", "#6d4a3a", "#6b4a33", "#a97a50"],
  planks: ["#a56a3e", "#a9693c", "#b97845", "#8b6348", "#7d5a42", "#c99665", "#8b5a36", "#d3603f", "#7a4630", "#4fb3b0", "#409e9c", "#b36f4b"],
  rock: ["#a89d92", "#bdb1a2", "#958c86", "#8d8398", "#9d93a6", "#b9ab98", "#8794bd", "#7a88b4", "#949fc6", "#5b3a28"],
  stones: ["#a99a8c", "#b9744a"],
  metal: ["#d2973f", "#a8702f", "#e3b158", "#bf8536", "#dba550", "#5b5166", "#35506b"],
  glass: ["#bfe9ea", "#d6f4f1", "#8fdcf5", "#b9ecff", "#8fdcf0"],
  leaf: ["#2f7f68", "#28705c", "#4fae62", "#6cc470", "#7dbb55", "#5fa86a", "#d3ec9e", "#a8dba0", "#5d8f3b", "#6fae4c", "#6a8c3a"],
  sand: ["#f6dca0"],
})) for (const color of colors) OF[color] = kind;
const LOOKS = {
  paint: () => made("paint", { roughness: 0.75 }),
  bark: () => made("bark"),
  planks: () => made("planks", { roughness: 0.95 }),
  rock: (moss) => made("rock", moss ? { is: ["MOSS"], moss } : {}),
  stones: (moss) => made("stones", moss ? { is: ["MOSS"], moss } : {}),
  metal: () => made("metal", { metalness: 0.75 }),
  glass: () => made("ice", { roughness: 0.6, depth: 0.4 }),
  leaf: () => made("leaf"),
  sand: () => made("sand"),
  snow: () => made("snow"),
  glowing: () => new THREE.MeshBasicMaterial(),
  cloud: () => new THREE.MeshStandardMaterial({ roughness: 1, fog: false, emissive: "#8a93a3" }),
};

/** Collects many coloured shapes into one for each surface, which is much faster to draw. */
class Kit {
  lists = {};
  place = new THREE.Matrix4();
  scale = 1; // Of `place`, so that pictures stay equally sharp on all things
  /** `all`: one surface for everything. `moss`: its colour, where it grows on stone. */
  constructor({ all, moss, snowy } = {}) {
    Object.assign(this, { all, moss, snowy });
  }
  add = (geometry, color, x = 0, y = 0, z = 0, { glow = false, spin = 0, shade = 0.3 } = {}) => {
    const of = this.all ?? (glow ? "glowing" : OF[color] ?? (this.snowy && color === "#ffffff" ? "snow" : geometry.userData.of ?? "paint"));
    let flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.userData.worn = geometry.userData.worn;
    if (spin) flat = flat.rotateY(spin);
    flat.translate(x, y, z);
    dress(flat, { scale: this.scale });
    flat.computeBoundingBox();
    const { min: low, max: high } = flat.boundingBox;
    const tall = high.y - low.y || 1;
    const at = flat.attributes.position;
    const base = new THREE.Color(color);
    const colors = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      // Lower parts get less light from the sky, which gives every shape some weight.
      const k = glow ? 1 : 1 - shade + shade * ((at.getY(i) - low.y) / tall);
      colors.set([base.r * k, base.g * k, base.b * k], i * 3);
    }
    flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    flat.applyMatrix4(this.place);
    (this.lists[of] ??= []).push(flat);
  };
  /** Everything added so far, as one geometry for each surface. */
  shapes() {
    return Object.entries(this.lists).map(([name, shapes]) => {
      const geometry = new THREE.BufferGeometry();
      for (const [key, size] of [["position", 3], ["normal", 3], ["color", 3], ["uv", 2], ["age", 2]]) {
        const all = new Float32Array(shapes.reduce((sum, { attributes }) => sum + attributes[key].array.length, 0));
        let at = 0;
        for (const { attributes } of shapes) {
          all.set(attributes[key].array, at);
          at += attributes[key].array.length;
        }
        geometry.setAttribute(key, new THREE.BufferAttribute(all, size));
      }
      return { name, geometry };
    });
  }
  look(name) {
    const material = LOOKS[name](this.moss);
    material.vertexColors = true;
    return material;
  }
  into(group) {
    for (const { name, geometry } of this.shapes()) {
      const mesh = new THREE.Mesh(geometry, this.look(name));
      mesh.castShadow = mesh.receiveShadow = !FLAT.includes(name);
      group.add(mesh);
    }
  }
}
const FLAT = ["glowing", "cloud"]; // Without shadows

/** The things of each course. They are made once, in a few variants, and then drawn in many places. */
const stocks = new Map();
function stockOf(course) {
  if (stocks.has(course)) return stocks.get(course);
  const set = SETS[course];
  const looks = new Map();
  const things = new Map();
  let seed = 11;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const make = (name, count, scale, draw) => {
    if (things.has(name)) return;
    things.set(name, Array.from({ length: count }, () => {
      const kit = new Kit(name === "cloud" ? { all: "cloud" } : { moss: set.peaks ? undefined : set.moss, snowy: set.peaks });
      kit.scale = scale;
      draw(kit.add, random);
      return kit.shapes().map(({ name: of, geometry }) => {
        geometry.userData.kept = true;
        if (!looks.has(of)) looks.set(of, kit.look(of));
        return { geometry, material: looks.get(of), flat: FLAT.includes(of) };
      });
    }));
  };
  for (const name of set.marks) make(name, 1, 1.7, set.kit[name]);
  for (const name of set.tall) make(name, 3, 1.5, set.kit[name]);
  for (const name of set.low) make(name, 2, 1.05, set.kit[name]);
  make("cloud", 3, 1, (add, r) => {
    for (let n = 0; n < 5; n++) add(puff(3 + r() * 2.4, r() * 9, 0.06, 10), "#ffffff", (n - 2) * 3.4, (n % 2) * 1.6, r() * 2, { shade: 0.12 });
  });
  stocks.set(course, things);
  return things;
}

/** Distances to the hole, worked out once on a grid and then read from it. */
class Field {
  constructor([x, z, w, d], size, far) {
    Object.assign(this, { x, z, w, d, size });
    this.data = new Float32Array(size * size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) this.data[j * size + i] = far(x + (i / (size - 1)) * w, z + (j / (size - 1)) * d);
  }
  covers = (x, z) => x >= this.x && z >= this.z && x <= this.x + this.w && z <= this.z + this.d;
  at = (x, z) => {
    const { size, data } = this;
    const [u, v] = [((x - this.x) / this.w) * (size - 1), ((z - this.z) / this.d) * (size - 1)];
    const [i, j] = [min(size - 2, max(0, Math.floor(u))), min(size - 2, max(0, Math.floor(v)))];
    const [a, b] = [u - i, v - j];
    const n = j * size + i;
    return (data[n] * (1 - a) + data[n + 1] * a) * (1 - b) + (data[n + size] * (1 - a) + data[n + size + 1] * a) * b;
  };
}

/** Marks on the ground, as a picture: puddles, moss, shade below things, and how near the hole is. */
class Spots {
  constructor([x0, z0, x1, z1], far, around = 46, size = 256) {
    this.size = size;
    this.box = [x0 - around, z0 - around, x1 - x0 + around * 2, z1 - z0 + around * 2];
    this.data = new Uint8Array(size * size * 4);
    const [x, z, w, d] = this.box;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      this.data[(j * size + i) * 4 + 3] = 255 * max(0, 1 - far(x + ((i + 0.5) / size) * w, z + ((j + 0.5) / size) * d) / 7);
    }
  }
  /** channel: 0 puddle, 1 moss, 2 shade */
  add(channel, x, z, r, strength = 1) {
    const { size, data, box } = this;
    const [u, v] = [((x - box[0]) / box[2]) * size, ((z - box[1]) / box[3]) * size];
    const [ru, rv] = [(r / box[2]) * size, (r / box[3]) * size];
    for (let j = max(0, Math.floor(v - rv)); j < min(size, v + rv); j++) for (let i = max(0, Math.floor(u - ru)); i < min(size, u + ru); i++) {
      const k = 1 - hypot((i + 0.5 - u) / ru, (j + 0.5 - v) / rv);
      const at = (j * size + i) * 4 + channel;
      if (k > 0) data[at] = max(data[at], 255 * strength * k * (2 - k));
    }
  }
  uniforms() {
    const mask = new THREE.DataTexture(this.data, this.size, this.size);
    mask.magFilter = mask.minFilter = THREE.LinearFilter;
    mask.needsUpdate = true;
    return { mask: { value: mask }, maskBox: { value: new THREE.Vector4(...this.box) } };
  }
}

// --- Things to see. Each gets `add` and random numbers, and stands on y = 0. ---
const pick = (r, list) => list[Math.floor(r() * list.length)];

const garden = {
  oak(add, r) {
    add(turned([[0.75, 0], [0.42, 0.7], [0.34, 2], [0.5, 3.1]], 10), "#7d5535");
    const greens = pick(r, [["#4f9a3c", "#62ad48", "#7cc25a"], ["#5b9b35", "#74b344", "#93c95a"], ["#3f8a4a", "#55a058", "#74b96b"]]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + r();
      add(puff(1.35 + r() * 0.35, r() * 9), greens[i % 2], cos(a) * 1.25, 3.4 + (i % 2) * 0.5, sin(a) * 1.25, { shade: 0.45 });
    }
    add(puff(1.75, r() * 9), greens[2], 0, 4.9, 0, { shade: 0.4 });
  },
  poplar(add, r) {
    add(post(0.24, 1.4, 0.18), "#7d5535");
    add(puff(1, r() * 9, 0.08).scale(1, 3.1, 1), pick(r, ["#5a9f45", "#6cae4d"]), 0, 4, 0, { shade: 0.5 });
  },
  blossom(add, r) {
    add(turned([[0.5, 0], [0.26, 0.6], [0.24, 1.8], [0.36, 2.5]], 10), "#6d4a3a");
    for (let i = 0; i < 5; i++) add(puff(1.05 + r() * 0.3, r() * 9), i % 2 ? "#ffc2d4" : "#ff9fbd", cos(i * 1.25) * 1.05, 2.9 + (i % 3) * 0.45, sin(i * 1.25) * 1.05, { shade: 0.35 });
  },
  cottage(add) {
    add(rounded(5, 2.8, 4, 0.12), "#fbf0d9", 0, 1.4, 0);
    add(rounded(5.3, 0.6, 4.3, 0.12), "#a99a8c", 0, 0.3, 0);
    add(roof(6, 2.3, 5), "#d3603f", 0, 2.75, 0);
    add(rounded(0.8, 1.9, 0.8, 0.06), "#b9744a", 1.5, 4.4, -0.8);
    add(rounded(1.05, 1.9, 0.2), "#3f8f86", 0, 1.1, 2.02);
    for (const x of [-1.6, 1.6]) {
      add(rounded(1.15, 1.05, 0.16), "#ffffff", x, 1.65, 2.02);
      add(rounded(0.9, 0.8, 0.1, 0.03), "#ffe39a", x, 1.65, 2.1, { glow: true });
      add(rounded(1.2, 0.3, 0.35), "#8b5a36", x, 1, 2.2);
      for (let i = -2; i < 3; i++) add(puff(0.17, i), i % 2 ? "#ff6f91" : "#ffd04d", x + i * 0.22, 1.25, 2.25);
    }
    // Rain runs from the roof into a barrel. Its tap drips, which makes a puddle in front of it.
    add(post(0.07, 1.5, 0.07, 8), "#5b5166", 2.95, 1.35, 1.75);
    add(turned([[0.42, 0], [0.52, 0.65], [0.42, 1.3], [0, 1.3]], 16), "#8b5a36", 2.95, 0, 1.75);
    for (const y of [0.25, 1]) add(new THREE.CylinderGeometry(0.51, 0.51, 0.09, 16), "#5b5166", 2.95, y, 1.75);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8).rotateX(Math.PI / 2), "#5b5166", 2.95, 0.42, 2.35);
  },
  greenhouse(add) {
    add(rounded(4.4, 0.6, 3), "#b9744a", 0, 0.3, 0);
    add(rounded(4.1, 1.7, 2.7, 0.05), "#bfe9ea", 0, 1.4, 0, { shade: 0.15 });
    add(roof(4.4, 1.2, 2.95), "#d6f4f1", 0, 2.2, 0, { shade: 0.1 });
    for (const x of [-2.05, -1.02, 0, 1.02, 2.05]) for (const z of [-1.36, 1.36]) add(rounded(0.13, 1.8, 0.13, 0.03), "#ffffff", x, 1.4, z);
    add(rounded(4.4, 0.13, 3, 0.04), "#ffffff", 0, 2.25, 0);
  },
  mill(add) {
    add(turned([[1.75, 0], [1.75, 0.5], [1.5, 0.55], [1.02, 5], [0, 5]], 10), "#fbf0d9");
    add(turned([[1.82, 0], [1.82, 0.5], [0, 0.5]], 10), "#a99a8c");
    add(turned([[1.35, 0], [1.3, 0.2], [0.75, 1.2], [0, 1.65]], 16), "#3f7f8c", 0, 4.95, 0);
    add(rounded(0.9, 1.6, 0.25), "#d3603f", 0, 0.9, 1.55);
    add(new THREE.CylinderGeometry(0.22, 0.22, 1, 12).rotateX(Math.PI / 2), "#7d5535", 0, 4.6, 1.25);
    for (let i = 0; i < 4; i++) {
      const turn = i * (TAU / 4) + 0.35;
      add(rounded(0.14, 3.3, 0.14, 0.04).translate(0, 1.65, 0).rotateZ(turn), "#7d5535", 0, 4.6, 1.7);
      add(rounded(0.85, 2.5, 0.08, 0.03).translate(0.46, 1.95, 0).rotateZ(turn), i % 2 ? "#ffd267" : "#fffaf0", 0, 4.6, 1.72);
    }
  },
  pumpkins(add, r) {
    for (const [x, z, size] of [[0, 0, 0.8 + r() * 0.3], [1.15, 0.5, 0.5]]) {
      for (let i = 0; i < 8; i++) add(new THREE.SphereGeometry(size * 0.55, 12, 10).scale(1, 1.15, 1), i % 2 ? "#f08a2c" : "#f79d3d", x + cos((i / 8) * TAU) * size * 0.5, size * 0.58, z + sin((i / 8) * TAU) * size * 0.5);
      add(post(0.1, 0.4, 0.06, 7), "#6a8c3a", x, size * 1.1, z);
    }
  },
  veg(add) {
    add(rounded(3.6, 0.5, 2.2, 0.1), "#a56a3e", 0, 0.25, 0);
    add(rounded(3.3, 0.16, 1.9, 0.05), "#5b3a28", 0, 0.5, 0);
    for (let i = 0; i < 8; i++) {
      const [x, z] = [(i % 4) * 0.82 - 1.23, i < 4 ? -0.5 : 0.5];
      for (let n = 0; n < 5; n++) add(new THREE.SphereGeometry(0.24, 8, 6).scale(1, 0.55, 0.75).rotateZ(0.7).translate(0.2, 0, 0).rotateY(n * 1.257), i < 4 ? "#7dbb55" : "#5fa86a", x, 0.68, z);
      add(new THREE.SphereGeometry(0.19, 10, 8), i < 4 ? "#d3ec9e" : "#a8dba0", x, 0.76, z);
    }
  },
  sunflowers(add, r) {
    for (let i = 0; i < 5; i++) {
      const [x, z, h] = [(i - 2) * 0.62, (r() - 0.5) * 0.7, 2 + r() * 1.1];
      add(post(0.06, h, 0.05, 6), "#5d8f3b", x, 0, z);
      add(new THREE.SphereGeometry(0.28, 8, 6).scale(1.4, 0.25, 0.7), "#6fae4c", x + 0.3, h * 0.55, z);
      for (let n = 0; n < 10; n++) add(new THREE.SphereGeometry(0.15, 7, 5).scale(1.7, 0.75, 0.4).translate(0.42, 0, 0).rotateZ((n / 10) * TAU), "#ffc52e", x, h, z + 0.1);
      add(new THREE.SphereGeometry(0.28, 12, 8).scale(1, 1, 0.5), "#6b4226", x, h, z + 0.14);
    }
  },
  fence(add) {
    for (const y of [0.45, 0.95]) add(rounded(4.6, 0.16, 0.1, 0.04), "#fffaf0", 0, y, 0);
    for (let i = 0; i < 8; i++) add(rounded(0.32, 1.3, 0.14, 0.06), "#fffaf0", i * 0.6 - 2.1, 0.68, 0.08);
  },
  bush(add, r) {
    const color = pick(r, ["#5da548", "#4f9650", "#79b64e"]);
    for (const [x, s] of [[-0.6, 0.65], [0.1, 0.9], [0.8, 0.6]]) add(puff(s, r() * 9), color, x, s * 0.7, r() * 0.3, { shade: 0.45 });
    if (r() > 0.4) for (let i = 0; i < 9; i++) add(new THREE.SphereGeometry(0.1, 6, 5), pick(r, ["#ff6f91", "#ffffff", "#ffd04d"]), r() * 1.7 - 0.8, 0.8 + r() * 0.6, 0.5 + r() * 0.35);
  },
};
const harbour = {
  lighthouse(add) {
    for (let i = 0; i < 5; i++) add(turned([[2 - i * 0.24, 0], [1.76 - i * 0.24, 1.9], [0, 1.9]], 24), i % 2 ? "#ee5a4a" : "#fffaf0", 0, 1 + i * 1.9, 0, { shade: 0.12 });
    add(puff(3, 2, 0.14).scale(1.25, 0.5, 1.25), "#b9ab98", 0, 0.4, 0);
    add(turned([[1.35, 0], [1.35, 0.25], [0, 0.25]], 24), "#35506b", 0, 10.5, 0);
    add(new THREE.CylinderGeometry(0.62, 0.62, 1.3, 16), "#fff0a8", 0, 11.4, 0, { glow: true });
    for (let i = 0; i < 6; i++) add(post(0.05, 1.4, 0.05, 6), "#35506b", cos(i * 1.047) * 0.8, 10.7, sin(i * 1.047) * 0.8);
    add(turned([[1.05, 0], [0.7, 0.55], [0, 0.95]], 24), "#ee5a4a", 0, 12.05, 0);
  },
  sailboat(add, r) {
    const color = pick(r, ["#ee5a4a", "#2f9fb0", "#ffb03a"]);
    add(new THREE.SphereGeometry(1, 20, 10, 0, TAU, Math.PI / 2, Math.PI / 2).scale(2.5, 1.25, 0.95), color, 0, 0.95, 0);
    add(new THREE.CylinderGeometry(1, 1, 0.16, 24).scale(2.55, 1, 1), "#fffaf0", 0, 0.98, 0);
    add(post(0.08, 5), "#a56a3e", 0.1, 1, 0);
    const sail = (points) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(...p))), { depth: 0.05, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
    add(sail([[0, 0], [-2, 0.1], [0, 4]]), "#fffaf0", 0, 1.7, 0, { shade: 0.12 });
    add(sail([[0.3, 0.1], [1.9, 0], [0.3, 3.2]]), color, 0, 1.7, 0, { shade: 0.12 });
  },
  crane(add) {
    for (const x of [-1.6, 1.6]) for (const z of [-1.2, 1.2]) add(rounded(0.4, 6, 0.4), "#ffb03a", x, 3, z);
    for (const y of [1.2, 3.4, 5.8]) for (const z of [-1.2, 1.2]) add(rounded(3.6, 0.34, 0.34), "#ffb03a", 0, y, z);
    add(rounded(9.5, 0.55, 0.8), "#ffc55e", 1.6, 6.5, 0);
    add(rounded(1.7, 1.4, 1.7, 0.15), "#fffaf0", -0.6, 5.9, 0);
    add(rounded(1.2, 0.6, 1.75, 0.05), "#8fdcf0", -0.35, 6, 0);
    add(post(0.05, 2.6, 0.05, 6), "#35506b", 5, 3.8, 0);
    add(rounded(2, 1.1, 1.2, 0.05), "#2f9fb0", 5, 3.3, 0);
  },
  containers(add, r) {
    const colors = ["#ee5a4a", "#2f9fb0", "#ffb03a", "#74b85c", "#f4efe2"];
    for (const [x, y, z] of [[0, 0, 0], [0.4, 1.9, 0.1], ...(r() > 0.5 ? [[0, 0, 2.2]] : [])]) {
      const color = pick(r, colors);
      add(rounded(4.8, 1.8, 1.9, 0.06), color, x, y + 0.9, z);
      for (let i = 0; i < 12; i++) add(rounded(0.16, 1.4, 2, 0.04), color, x - 2.1 + i * 0.38, y + 0.9, z, { shade: 0.42 });
    }
  },
  boathouse(add) {
    for (const x of [-1.8, 1.8]) for (const z of [-1.3, 1.3]) add(post(0.18, 1.6), "#7d5a42", x, -0.4, z);
    add(rounded(5, 0.3, 4), "#c99665", 0, 1.2, 0);
    add(rounded(3.6, 2.1, 2.7), "#4fb3b0", 0, 2.35, 0);
    for (let i = -4; i < 5; i++) add(rounded(0.08, 2.05, 2.76, 0.02), "#409e9c", i * 0.4, 2.35, 0);
    add(roof(4.4, 1.5, 3.4), "#fffaf0", 0, 3.35, 0);
    add(rounded(0.9, 1.5, 0.15), "#ee5a4a", -0.7, 2.1, 1.38);
    add(rounded(0.9, 0.8, 0.15), "#ffe39a", 0.8, 2.5, 1.38, { glow: true });
  },
  palms(add, r) {
    add(puff(2.6, r() * 9, 0.1).scale(1, 0.32, 1), "#f6dca0", 0, 0.1, 0);
    for (const [x, lean] of [[-0.5, -0.12], [0.6, 0.2]]) {
      const h = 3.6 + r() * 1.2;
      add(new THREE.CylinderGeometry(0.15, 0.28, h, 8).translate(0, h / 2, 0).rotateZ(-lean), "#a97a50", x, 0.5, 0);
      const [tx, ty] = [x + sin(lean) * h, 0.5 + cos(lean) * h];
      for (let i = 0; i < 8; i++) add(new THREE.SphereGeometry(1, 10, 6).scale(1.15, 0.1, 0.3).translate(1, 0, 0).rotateZ(-0.35).rotateY(i * 0.785), i % 2 ? "#4fae62" : "#6cc470", tx, ty, 0);
      for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.17, 8, 6), "#7d5535", tx + cos(i * 2) * 0.24, ty - 0.2, sin(i * 2) * 0.24);
    }
  },
  buoy(add) {
    add(turned([[0, 0], [0.75, 0.05], [0.85, 0.3], [0.7, 0.55], [0.3, 1.7], [0, 1.7]], 20), "#ee5a4a");
    add(turned([[0.66, 0], [0.5, 0.42], [0, 0.42]], 20), "#fffaf0", 0, 0.72, 0, { shade: 0 });
    add(new THREE.SphereGeometry(0.22, 12, 8), "#fff0a8", 0, 1.9, 0, { glow: true });
  },
  posts(add, r) {
    for (const [x, z] of [[0, 0], [0.7, 0.25], [0.25, 0.7]]) {
      const h = 1.3 + r() * 0.9;
      add(post(0.27, h), "#8b6348", x, -0.3, z);
      add(post(0.29, 0.2), "#fffaf0", x, h - 0.45, z);
    }
    add(new THREE.TorusGeometry(0.72, 0.09, 8, 20).rotateX(Math.PI / 2), "#e9cf95", 0.3, 0.6, 0.3);
  },
  rocks(add, r) {
    for (let i = 0; i < 4; i++) add(puff(0.5 + r() * 0.6, r() * 9, 0.16, 9).scale(1.2, 0.8, 1), pick(r, ["#a89d92", "#bdb1a2", "#958c86"]), r() * 2 - 1, 0.1, r() * 2 - 1);
    add(puff(0.5, 3).scale(1.2, 0.4, 1), "#7cbb62", 0.1, 0.75, 0);
  },
};
const mountain = {
  fir(add, r) {
    const k = 0.9 + r() * 0.5;
    add(post(0.28, 0.9, 0.22), "#6b4a33");
    for (let i = 0; i < 4; i++) {
      const w = (1.75 - i * 0.38) * k;
      const y = (0.7 + i * 1.02) * k;
      add(turned([[w * 0.35, 0.1], [w, 0], [w * 0.86, 0.22], [w * 0.4, 0.95 * k], [0.05, 1.6 * k]], 14), i % 2 ? "#2f7f68" : "#28705c", 0, y, 0, { shade: 0.5 });
      add(turned([[w * 0.8, 0.3], [w * 0.68, 0.46], [w * 0.36, 1.04 * k], [0, 1.68 * k]], 14), "#ffffff", 0, y, 0, { shade: 0.1 });
    }
  },
  chalet(add) {
    add(rounded(4.8, 1.2, 3.8, 0.12), "#8d8398", 0, 0.6, 0);
    add(rounded(4.5, 2, 3.5, 0.1), "#a9693c", 0, 2.1, 0);
    for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.2, 0.2, 4.8, 10).rotateZ(Math.PI / 2), "#b97845", 0, 1.35 + i * 0.4, 1.72);
    add(roof(6.2, 2.1, 4.8), "#7a4630", 0, 2.95, 0);
    add(roof(6.3, 2.1, 4.9).scale(0.97, 1, 1), "#ffffff", 0, 3.2, 0, { shade: 0.08 });
    add(rounded(0.7, 1.7, 0.7), "#8d8398", 1.4, 4.7, 0);
    add(rounded(0.95, 1.7, 0.2), "#3f6f7d", 0, 1.6, 1.98);
    for (const x of [-1.45, 1.45]) add(rounded(0.95, 0.85, 0.2), "#ffd98a", x, 2.1, 1.95, { glow: true });
  },
  clock(add) {
    add(rounded(2.8, 1, 2.8, 0.12), "#8d8398", 0, 0.5, 0);
    add(rounded(2.3, 6.4, 2.3, 0.1), "#b36f4b", 0, 3.6, 0);
    for (const y of [1.2, 4.3, 6.8]) add(rounded(2.7, 0.3, 2.7, 0.08), "#dba550", 0, y, 0);
    for (const spin of [0, TAU / 4, TAU / 2, -TAU / 4]) {
      add(new THREE.CylinderGeometry(0.92, 0.92, 0.18, 28).rotateX(Math.PI / 2).translate(0, 0, 1.2), "#dba550", 0, 5.6, 0, { spin });
      add(new THREE.CylinderGeometry(0.76, 0.76, 0.2, 28).rotateX(Math.PI / 2).translate(0, 0, 1.23), "#fff6d8", 0, 5.6, 0, { spin, glow: true });
      add(rounded(0.1, 0.62, 0.06, 0.02).translate(0, 0.26, 1.36), "#35304a", 0, 5.6, 0, { spin });
      add(rounded(0.46, 0.1, 0.06, 0.02).translate(0.18, 0, 1.36), "#35304a", 0, 5.6, 0, { spin });
    }
    add(turned([[1.9, 0], [1.75, 0.2], [0.5, 1.9], [0.08, 2.9], [0, 2.9]], 4).rotateY(Math.PI / 4), "#3f7f8c", 0, 6.9, 0);
    add(new THREE.SphereGeometry(0.2, 12, 8), "#dba550", 0, 9.9, 0);
  },
  gear(add, r) {
    const size = 1.5 + r() * 1.1;
    const lean = 0.15 + r() * 0.2;
    const up = size * 0.75;
    const part = (geometry, color) => add(geometry.rotateX(-lean), color, 0, up, 0);
    part(new THREE.TorusGeometry(size, 0.27, 12, 40), "#d2973f");
    part(new THREE.CylinderGeometry(0.42, 0.42, 0.6, 20).rotateX(Math.PI / 2), "#a8702f");
    for (let i = 0; i < 14; i++) part(rounded(0.42, 0.46, 0.46, 0.08).translate(0, size + 0.3, 0).rotateZ((i / 14) * TAU), "#e3b158");
    for (let i = 0; i < 5; i++) part(rounded(0.24, size, 0.2, 0.06).translate(0, size / 2, 0).rotateZ((i / 5) * TAU), "#bf8536");
    add(puff(size * 0.9, 4, 0.08).scale(1.4, 0.35, 0.8), "#ffffff", 0, 0, 0, { shade: 0.1 });
  },
  crystals(add, r) {
    for (let i = 0; i < 5; i++) {
      const h = 1 + r() * 1.7;
      add(turned([[0.32, 0], [0.38, h * 0.7], [0, h]], 6).rotateZ((r() - 0.5) * 0.6), i % 2 ? "#8fdcf5" : "#b9ecff", (r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.2, { shade: 0.4 });
    }
    add(puff(1.1, 5).scale(1.2, 0.3, 1), "#ffffff", 0, 0, 0, { shade: 0.1 });
  },
  boulders(add, r) {
    for (const [x, z, s] of [[0, 0, 1 + r() * 0.5], [1.3, 0.4, 0.6]]) {
      add(puff(s, r() * 9, 0.14, 9).scale(1.2, 0.85, 1), pick(r, ["#8d8398", "#9d93a6"]), x, s * 0.35, z);
      add(puff(s * 0.86, r() * 9, 0.08).scale(1.15, 0.42, 0.95), "#ffffff", x, s * 0.92, z, { shade: 0.1 });
    }
  },
  lantern(add) {
    add(post(0.3, 0.3), "#5b5166");
    add(post(0.1, 2.7), "#5b5166");
    add(rounded(0.62, 0.75, 0.62, 0.08), "#ffd98a", 0, 3, 0, { glow: true });
    add(turned([[0.56, 0], [0.12, 0.4], [0, 0.42]], 4).rotateY(Math.PI / 4), "#5b5166", 0, 3.35, 0);
  },
};

/**
 * What grows where. marks: one of each, close enough to be seen. tall: woods further away. low: things along the rails.
 * land: colours of the ground from near to far. height: how high the hills get.
 */
const SETS = {
  allotment: {
    marks: ["mill", "cottage", "greenhouse"], tall: ["oak", "oak", "poplar", "blossom"], low: ["veg", "pumpkins", "sunflowers", "fence", "bush", "bush"], kit: garden,
    land: ["#8fae52", "#7a9f4a", "#5f8c50"], height: 9, made: "meadow", moss: "#6f8a2c", pond: true, pool: "#567f92", tufts: ["#6f9c3d", "#86ad48", "#a3bf5c"], flowers: ["#ffffff", "#ffd04d", "#ff8fb0", "#b18be8"],
  },
  dockside: {
    marks: ["lighthouse", "crane", "boathouse"], tall: ["sailboat", "palms", "containers", "palms"], low: ["buoy", "posts", "rocks", "buoy"], kit: harbour,
    land: ["#f3d9a0", "#87b565", "#5b9a62"], height: 12, water: true, made: "meadow", moss: "#5d7f3a", pool: "#567f92",
  },
  summit: {
    marks: ["clock", "chalet", "gear"], tall: ["fir", "fir", "fir", "boulders"], low: ["gear", "crystals", "boulders", "lantern", "fir"], kit: mountain,
    land: ["#f4f8ff", "#e6eefb", "#cfdcf0"], height: 16, peaks: true, made: "snow", moss: "#a4a9ad", pond: true, pool: "#6fa6cc",
  },
};

/** Builds everything around a hole. `far(x, z)`: distance to the nearest rail or ground of the hole. Its userData has the marks on the ground. */
export function landscape({ course, bounds: [x0, z0, x1, z1], ground, far, random: r }) {
  const set = SETS[course];
  const group = new THREE.Group();
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const size = max(x1 - x0, z1 - z0);
  const wide = size + 300;
  const near = new Field([x0 - 52, z0 - 52, x1 - x0 + 104, z1 - z0 + 104], 144, far);
  const rest = new Field([cx - wide / 2, cz - wide / 2, wide, wide], 64, far);
  /** Good enough for everything that does not stand right beside a rail */
  const about = (x, z) => (near.covers(x, z) ? near : rest).at(x, z);
  const offset = r() * 100;

  // --- Land ---
  const rise = (x, z, d) => {
    const hill = (waves(x + offset, z) + 1.35) / 2.6;
    if (set.water) return ground - 2.5 + step(46, 92, d) * (3.5 + hill * set.height);
    return ground + step(9, 34, d) * hill * 1.6 + step(26, 110, d) * hill * set.height;
  };
  const land = new THREE.PlaneGeometry(wide, wide, 150, 150).rotateX(-Math.PI / 2).translate(cx, 0, cz);
  const at = land.attributes.position;
  const colors = new Float32Array(at.count * 3);
  const shades = set.land.map((color) => new THREE.Color(color));
  const color = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    const d = about(x, z);
    const y = rise(x, z, d);
    at.setY(i, y);
    const patch = waves(x * 2.3 + 7, z * 2.3 + offset) * 0.09;
    const k = set.water ? step(ground + 0.6, ground + 2.4, y) + step(ground + 4, ground + 11, y) : step(8, 40, d) * 0.8 + step(50, 130, d) + patch * 3;
    color.copy(shades[k < 1 ? 0 : 1]).lerp(shades[k < 1 ? 1 : 2], min(1, max(0, k < 1 ? k : k - 1)));
    // The ground is a little darker right beside the hole.
    color.multiplyScalar((1 + patch * (set.peaks ? 0.25 : 1)) * (0.8 + 0.2 * step(0, 3.5, d)));
    colors.set([color.r, color.g, color.b], i * 3);
  }
  land.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  land.computeVertexNormals();
  const uv = land.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / SPAN, at.getZ(i) / SPAN);
  const spots = new Spots([x0, z0, x1, z1], about);

  // --- Things ---
  const kit = new Kit({ moss: set.peaks ? undefined : set.moss, snowy: set.peaks });
  const placed = [];
  const water = []; // Nothing grows here.
  const stock = stockOf(course);
  const stands = new Map();
  const stand = (name, place) => {
    const variants = stock.get(name);
    const variant = variants[Math.floor(r() * variants.length)];
    stands.set(variant, [...(stands.get(variant) ?? []), place.clone()]);
  };
  const put = (name, x, z, scale, room) => {
    if (placed.some(([px, pz, other]) => hypot(px - x, pz - z) < room + other)) return false;
    placed.push([x, z, room]);
    const y = set.water ? max(ground, rise(x, z, about(x, z))) : rise(x, z, about(x, z));
    spots.add(2, x, z, room * (set.marks.includes(name) ? 0.8 : 1));
    const place = kit.place.makeRotationY(set.marks.includes(name) ? Math.atan2(cx - x, cz - z) : r() * TAU).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y - 0.08, z);
    if (name === "cottage") {
      const drip = new THREE.Vector3(3, 0, 3.05).applyMatrix4(place);
      spots.add(0, drip.x, drip.z, 2.6);
      water.push([drip.x, drip.z, 2.4]);
    }
    stand(name, place);
    return true;
  };
  /** A pond with stones around it and reeds on one side. In the mountains it is frozen. There is one for each hole, on level ground. */
  const pond = () => {
    for (let i = 0; i < 400; i++) {
      const [x, z] = spot(10);
      const size = 2.5 + r() * 0.7;
      const d = far(x, z);
      if (d < size + 2.2 || d > 9) continue;
      placed.push([x, z, size + 1]);
      water.push([x, z, size * 1.35]);
      spots.add(0, x, z, size * 1.75, 0.3);
      const [a, b] = [r() * TAU, r() * TAU];
      const edge = (turn) => size * (1 + 0.13 * sin(2 * turn + a) + 0.07 * sin(3 * turn + b));
      const count = 48;
      const line = Array.from({ length: count }, (_, n) => [cos((n / count) * TAU), sin((n / count) * TAU), edge((n / count) * TAU)]);
      const y = max(...line.map(([u, v, away]) => rise(x + u * away, z + v * away, about(x + u * away, z + v * away)))) + 0.05;
      // From the middle to the edge, which lies in the shade of the bank
      const [points, uvs, ages, index] = [[], [], [], []];
      for (const [k, shade] of [[0, 0], [0.8, 0], [1, 1]]) for (const [u, v, away] of line) {
        const [px, pz] = [x + u * away * k, z + v * away * k];
        points.push(px, y, pz);
        uvs.push(px / SPAN, pz / SPAN);
        ages.push(0, shade);
      }
      for (const ring of [0, count]) for (let n = 0; n < count; n++) {
        const next = (n + 1) % count;
        index.push(ring + n, ring + next, ring + count + n, ring + next, ring + count + next, ring + count + n);
      }
      const sheet = new THREE.BufferGeometry();
      sheet.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      sheet.setAttribute("normal", new THREE.Float32BufferAttribute(points.map((_, n) => (n % 3 === 1 ? 1 : 0)), 3));
      sheet.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      sheet.setAttribute("age", new THREE.Float32BufferAttribute(ages, 2));
      sheet.setIndex(index);
      const surface = new THREE.Mesh(sheet, set.peaks ? made("ice", { color: "#9fd6f2", roughness: 0.8, side: THREE.DoubleSide }) : made("water", { is: ["WATER", "CALM"], color: "#2f7584", roughness: 0.1, side: THREE.DoubleSide }));
      surface.receiveShadow = true;
      group.add(surface);

      kit.scale = 1;
      kit.place.makeTranslation(x, y, z);
      for (let turn = 0; turn < TAU - 0.1;) {
        const s = 0.32 + r() * 0.22;
        const away = edge(turn) + 0.1;
        kit.add(puff(s, r() * 9, 0.14, 9).scale(1.25, 0.75, 1).rotateY(r() * TAU), pick(r, set.peaks ? ["#8d8398", "#9d93a6"] : ["#a89d92", "#bdb1a2", "#958c86"]), cos(turn) * away, 0, sin(turn) * away);
        if (set.peaks) kit.add(puff(s * 0.9, r() * 9, 0.08, 9).scale(1.2, 0.4, 1), "#ffffff", cos(turn) * away, s * 0.55, sin(turn) * away, { shade: 0.1 });
        turn += (s * 1.75) / away;
      }
      if (!set.peaks) {
        const side = r() * TAU;
        for (let n = 0; n < 16; n++) {
          const turn = side + (r() - 0.5) * 1.3;
          const away = edge(turn) + 0.5 + r() * 0.45;
          const h = 1.1 + r() * 0.9;
          kit.add(post(0.035, h, 0.02, 5), "#5d8f3b", cos(turn) * away, -0.1, sin(turn) * away);
          if (n % 2) kit.add(post(0.075, 0.34, 0.07, 7), "#7d5535", cos(turn) * away, h - 0.25, sin(turn) * away);
        }
        for (let n = 0; n < 5; n++) {
          const turn = side + 2 + n * 0.75;
          const away = size * (0.35 + r() * 0.3);
          kit.add(new THREE.CylinderGeometry(0.34, 0.3, 0.05, 14, 1, false, 0.3, TAU - 0.5), "#5fa86a", cos(turn) * away, 0.03, sin(turn) * away);
          if (n % 2) for (let leaf = 0; leaf < 6; leaf++) kit.add(new THREE.SphereGeometry(0.12, 7, 5).scale(1, 0.45, 0.55).rotateZ(0.6).translate(0.11, 0, 0).rotateY(leaf * 1.047), "#ffb6cf", cos(turn) * away, 0.13, sin(turn) * away);
        }
      }
      return;
    }
  };
  const spot = (margin) => [x0 - margin + r() * (x1 - x0 + margin * 2), z0 - margin + r() * (z1 - z0 + margin * 2)];
  const many = (names, count, margin, least, most, scale, room) => {
    for (let i = 0, done = 0; i < count * 14 && done < count; i++) {
      const [x, z] = spot(margin);
      const d = about(x, z);
      if (d >= least && d <= most && put(names[done % names.length], x, z, scale * (0.85 + r() * 0.35), room)) done += 1;
    }
  };
  if (set.pond) pond();
  // Behind the tee stands nothing tall, because the camera is there.
  many(set.marks, 3 + Math.floor(size / 60), 26, 13, 24, 1.7, 7);
  many(set.low, 16 + Math.floor(size / 4), 9, 3.6, 8.5, 1.05, 2.2);
  many(set.tall, 34 + Math.floor(size / 3), 48, 14, 50, 1.5, 3.6);
  if (!set.water) many(set.tall.slice(0, 2), 60, 95, 45, 100, 1.9, 3.4);
  if (set.peaks) {
    kit.scale = 0.25; // Far away
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + r() * 0.2;
      const away = size / 2 + 110 + r() * 45;
      const [h, w] = [45 + r() * 50, 32 + r() * 18];
      kit.place.makeRotationY(r() * 6).setPosition(cx + cos(a) * away, ground - 2, cz + sin(a) * away);
      kit.add(new THREE.ConeGeometry(w, h, 7, 1).translate(0, h / 2, 0), pick(r, ["#8794bd", "#7a88b4", "#949fc6"]), 0, 0, 0, { shade: 0.15 });
      kit.add(new THREE.ConeGeometry(w * 0.47, h * 0.46, 7, 1).translate(0, h * 0.78, 0), "#ffffff", 0, 0, 0, { shade: 0.1 });
    }
  }
  // --- Clouds ---
  for (let i = 0; i < 12; i++) {
    const a = r() * TAU;
    const away = size / 2 + 70 + r() * 110;
    stand("cloud", new THREE.Matrix4().makeScale(2.2, 1.3, 1.6).setPosition(cx + cos(a) * away, 42 + r() * 30, cz + sin(a) * away));
  }
  kit.into(group);
  for (const [variant, places] of stands) for (const { geometry, material, flat } of variant) {
    const mesh = new THREE.InstancedMesh(geometry, material, places.length);
    places.forEach((place, i) => mesh.setMatrixAt(i, place));
    mesh.castShadow = mesh.receiveShadow = !flat;
    group.add(mesh);
  }

  // --- Moss ---
  const mark = (channel, count, least, most, small, large) => {
    for (let i = 0, done = 0; i < count * 14 && done < count; i++) {
      const [x, z] = spot(most);
      const d = about(x, z);
      if (d < least || d > most) continue;
      const size = small + r() * (large - small);
      // Two blobs that overlap look less like a circle.
      spots.add(channel, x, z, size);
      spots.add(channel, x + (r() - 0.5) * size * 1.6, z + (r() - 0.5) * size * 1.6, size * (0.5 + r() * 0.4));
      done += 1;
    }
  };
  if (set.tufts) mark(1, 20 + Math.round(size / 2), 0.2, 16, 0.9, 2.6);
  group.userData.spots = spots.uniforms();
  const floor = new THREE.Mesh(land, made(set.made, { is: ["MASK"], moss: set.moss, pool: set.pool, uniforms: group.userData.spots, vertexColors: true }));
  floor.receiveShadow = true;
  group.add(floor);

  // --- Grass and flowers ---
  const scatter = (geometry, tones, count, least, most) => {
    const mesh = new THREE.InstancedMesh(geometry, made("paint", { is: ["SWAY"], vertexColors: Boolean(geometry.attributes.color), side: THREE.DoubleSide }), count);
    const place = new THREE.Matrix4();
    let n = 0;
    for (let i = 0; i < count * 6 && n < count; i++) {
      const [x, z] = spot(most);
      let d = about(x, z);
      if (d < 2.5) d = far(x, z);
      if (d < least || d > most || water.some(([wx, wz, room]) => hypot(wx - x, wz - z) < room)) continue;
      const s = 0.7 + r() * 0.8;
      place.makeRotationY(r() * TAU).scale(new THREE.Vector3(s, s, s)).setPosition(x, rise(x, z, d) - 0.03, z);
      mesh.setMatrixAt(n, place);
      mesh.setColorAt(n++, color.set(pick(r, tones)));
    }
    mesh.count = n;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  if (set.tufts) {
    const blades = [];
    for (let i = 0; i < 5; i++) {
      const [a, lean] = [(i / 5) * TAU, 0.24];
      const [x, z] = [cos(a), sin(a)];
      blades.push(x * 0.08 - z * 0.07, 0, z * 0.08 + x * 0.07, x * (0.08 + lean), 0.55 + (i % 2) * 0.2, z * (0.08 + lean), x * 0.08 + z * 0.07, 0, z * 0.08 - x * 0.07);
    }
    const tuft = new THREE.BufferGeometry();
    tuft.setAttribute("position", new THREE.Float32BufferAttribute(blades, 3));
    // Lit like the ground they grow from
    tuft.setAttribute("normal", new THREE.Float32BufferAttribute(blades.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    // Dark at the root, light at the tip
    tuft.setAttribute("color", new THREE.Float32BufferAttribute(blades.map((_, i) => (Math.floor(i / 3) % 3 === 1 ? 1.15 : 0.45)), 3));
    tuft.setAttribute("uv", new THREE.Float32BufferAttribute(blades.flatMap((_, i) => (i % 3 ? [] : [blades[i] / SPAN, blades[i + 1] / SPAN])), 2));
    scatter(tuft, set.tufts, 3600, 0.6, 24);
    scatter(new THREE.SphereGeometry(0.13, 7, 5).scale(1, 0.6, 1).translate(0, 0.34, 0), set.flowers, 700, 0.9, 20);
  }
  return group;
}
