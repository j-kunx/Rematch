// The landscape around a hole: hills, plants, buildings and clouds. Nothing here touches a ball.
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
  return new THREE.ExtrudeGeometry(shape, { depth: d - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 3, curveSegments: 3 }).translate(0, 0, r - d / 2);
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
  return geometry;
}
const post = (r, h, r2 = r, sides = 12) => new THREE.CylinderGeometry(r2, r, h, sides).translate(0, h / 2, 0);
const roof = (w, h, d) => {
  const shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, h]].map((p) => new THREE.Vector2(...p)));
  return new THREE.ExtrudeGeometry(shape, { depth: d - 0.16, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }).translate(0, 0, 0.08 - d / 2);
};

/** Collects many coloured shapes into one, which is much faster to draw. */
class Kit {
  lists = { plain: [[], [], []], glowing: [[], [], []] };
  place = new THREE.Matrix4();
  add = (geometry, color, x = 0, y = 0, z = 0, { glow = false, spin = 0, shade = 0.3 } = {}) => {
    let flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (spin) flat = flat.rotateY(spin);
    flat.translate(x, y, z);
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
    flat.applyMatrix4(this.place);
    const [points, normals, paints] = this.lists[glow ? "glowing" : "plain"];
    points.push(flat.attributes.position.array);
    normals.push(flat.attributes.normal.array);
    paints.push(colors);
  };
  into(group) {
    for (const [name, lists] of Object.entries(this.lists)) {
      if (!lists[0].length) continue;
      const geometry = new THREE.BufferGeometry();
      ["position", "normal", "color"].forEach((key, n) => {
        const all = new Float32Array(lists[n].reduce((sum, list) => sum + list.length, 0));
        let at = 0;
        for (const list of lists[n]) {
          all.set(list, at);
          at += list.length;
        }
        geometry.setAttribute(key, new THREE.BufferAttribute(all, 3));
      });
      const mesh = new THREE.Mesh(geometry, name === "plain" ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }) : new THREE.MeshBasicMaterial({ vertexColors: true }));
      mesh.castShadow = mesh.receiveShadow = name === "plain";
      group.add(mesh);
    }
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
    land: ["#86bf4e", "#74ad45", "#5f9a4a"], height: 9, tufts: ["#5fa53f", "#79bb4b", "#94cc5c"], flowers: ["#ffffff", "#ffd04d", "#ff8fb0", "#b18be8"],
  },
  dockside: {
    marks: ["lighthouse", "crane", "boathouse"], tall: ["sailboat", "palms", "containers", "palms"], low: ["buoy", "posts", "rocks", "buoy"], kit: harbour,
    land: ["#f6dca0", "#8cc665", "#5fa75a"], height: 12, water: true,
  },
  summit: {
    marks: ["clock", "chalet", "gear"], tall: ["fir", "fir", "fir", "boulders"], low: ["gear", "crystals", "boulders", "lantern", "fir"], kit: mountain,
    land: ["#f7faff", "#eaf1fb", "#d3e0f2"], height: 16, peaks: true,
  },
};

/** Builds everything around a hole. `far(x, z)`: distance to the nearest rail or ground of the hole. */
export function landscape({ course, bounds: [x0, z0, x1, z1], ground, far, random: r }) {
  const set = SETS[course];
  const group = new THREE.Group();
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const size = max(x1 - x0, z1 - z0);
  const wide = size + 300;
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
    const d = far(x, z);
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
  const floor = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  floor.receiveShadow = true;
  group.add(floor);

  // --- Things ---
  const kit = new Kit();
  const placed = [];
  const put = (name, x, z, scale, room) => {
    const d = far(x, z);
    if (placed.some(([px, pz, other]) => hypot(px - x, pz - z) < room + other)) return false;
    placed.push([x, z, room]);
    const y = set.water ? max(ground, rise(x, z, d)) : rise(x, z, d);
    kit.place.makeRotationY(set.marks.includes(name) ? Math.atan2(cx - x, cz - z) : r() * TAU).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y - 0.08, z);
    set.kit[name](kit.add, r);
    return true;
  };
  const spot = (margin) => [x0 - margin + r() * (x1 - x0 + margin * 2), z0 - margin + r() * (z1 - z0 + margin * 2)];
  const many = (names, count, margin, least, most, scale, room) => {
    for (let i = 0, done = 0; i < count * 14 && done < count; i++) {
      const [x, z] = spot(margin);
      const d = far(x, z);
      if (d >= least && d <= most && put(names[done % names.length], x, z, scale * (0.85 + r() * 0.35), room)) done += 1;
    }
  };
  // Behind the tee stands nothing tall, because the camera is there.
  many(set.marks, 3 + Math.floor(size / 60), 26, 13, 24, 1.7, 7);
  many(set.low, 16 + Math.floor(size / 4), 9, 3.6, 8.5, 1.05, 2.2);
  many(set.tall, 34 + Math.floor(size / 3), 48, 14, 50, 1.5, 3.6);
  if (!set.water) many(set.tall.slice(0, 2), 60, 95, 45, 100, 1.9, 3.4);
  if (set.peaks) {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + r() * 0.2;
      const away = size / 2 + 110 + r() * 45;
      const [h, w] = [45 + r() * 50, 32 + r() * 18];
      kit.place.makeRotationY(r() * 6).setPosition(cx + cos(a) * away, ground - 2, cz + sin(a) * away);
      kit.add(new THREE.ConeGeometry(w, h, 7, 1).translate(0, h / 2, 0), pick(r, ["#8794bd", "#7a88b4", "#949fc6"]), 0, 0, 0, { shade: 0.15 });
      kit.add(new THREE.ConeGeometry(w * 0.47, h * 0.46, 7, 1).translate(0, h * 0.78, 0), "#ffffff", 0, 0, 0, { shade: 0.1 });
    }
  }
  kit.into(group);

  // --- Clouds ---
  const sky = new Kit();
  for (let i = 0; i < 12; i++) {
    const a = r() * TAU;
    const away = size / 2 + 70 + r() * 110;
    sky.place.makeScale(2.2, 1.3, 1.6).setPosition(cx + cos(a) * away, 42 + r() * 30, cz + sin(a) * away);
    for (let n = 0; n < 5; n++) sky.add(puff(3 + r() * 2.4, r() * 9, 0.06, 10), "#ffffff", (n - 2) * 3.4, (n % 2) * 1.6, r() * 2, { shade: 0.12 });
  }
  const clouds = new THREE.Group();
  sky.into(clouds);
  clouds.traverse((o) => {
    o.castShadow = o.receiveShadow = false;
    if (o.material) Object.assign(o.material, { fog: false }), o.material.emissive?.set("#8a93a3");
  });
  group.add(clouds);

  // --- Grass and flowers ---
  const scatter = (geometry, tones, count, least, most) => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 1 }), count);
    const place = new THREE.Matrix4();
    let n = 0;
    for (let i = 0; i < count * 6 && n < count; i++) {
      const [x, z] = spot(most);
      const d = far(x, z);
      if (d < least || d > most) continue;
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
    scatter(tuft, set.tufts, 2600, 0.7, 26);
    group.children.at(-1).material.side = THREE.DoubleSide;
    scatter(new THREE.SphereGeometry(0.13, 7, 5).scale(1, 0.6, 1).translate(0, 0.34, 0), set.flowers, 700, 0.9, 20);
  }
  return group;
}
