// Turns a hole from the server into things to look at. Heights and shapes follow server/src/golf/physics.ts.
import * as THREE from "./three.module.js";

const GROUND = -0.6;
const THEMES = {
  allotment: {
    sky: ["#3f8fd6", "#d8f0f2"], ground: "#7fa648", lawn: ["#5fb548", "#54a63f"], side: "#7a4c30", rail: "#d9a066", block: "#b9744a", kicker: "#e9bd7c",
    machine: "#e2573f", bumper: "#f08a2c", sun: "#ffedc4", light: 3.2, fill: 1.5, flag: "#e2402a",
  },
  dockside: {
    sky: ["#141c3a", "#d98a6a"], ground: "#1f5873", lawn: ["#3f9a86", "#368c79"], side: "#3b4252", rail: "#e0ab4a", block: "#b34a3a", kicker: "#d8dde6",
    machine: "#f2c230", bumper: "#ff6b57", sun: "#ffc9a0", light: 2.7, fill: 1.5, flag: "#ffd04d",
  },
  summit: {
    sky: ["#3c78cf", "#f6dfe6"], ground: "#ffffff", glow: "#4a5c78", lawn: ["#4fae8c", "#459f7f"], side: "#6d6478", rail: "#c98f3c", block: "#8a7f97", kicker: "#e6c27a",
    machine: "#c4672f", bumper: "#d8483f", sun: "#ffe9d2", light: 2.6, fill: 1.3, flag: "#d8483f",
  },
};

const heightAt = (f, x, z) => f.y + f.gx * (x - f.ox) + f.gz * (z - f.oz);
export function inside(pts, x, z) {
  let odd = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [[ax, az], [bx, bz]] = [pts[i], pts[j]];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
}
/** The highest ground at a point, below a height if there is one. */
export function groundAt(hole, x, z, y = Infinity) {
  let best;
  for (const f of hole.floors) {
    const h = heightAt(f, x, z);
    if (h <= y + 0.15 && (best === undefined || h > best) && inside(f.pts, x, z)) best = h;
  }
  return best;
}

/** Collects triangles that share a material. */
class Mesher {
  points = [];
  uvs = [];
  triangle(a, b, c) {
    for (const p of [a, b, c]) {
      this.points.push(...p);
      this.uvs.push(p[0] / 4, p[2] / 4);
    }
  }
  quad(a, b, c, d) {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }
  /** A flat shape seen from above. `height` gives the height at each point. */
  top(pts, height) {
    const faces = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const face of faces) {
      const [a, b, c] = face.map((i) => [pts[i][0], height(...pts[i]), pts[i][1]]);
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
      up ? this.triangle(a, b, c) : this.triangle(a, c, b);
    }
  }
  mesh(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.points, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = mesh.castShadow = true;
    return mesh;
  }
}

function picture(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
/** Felt with mowing stripes and short fibres. */
const felt = ([a, b]) => picture(512, (c, s) => {
  for (let i = 0; i < 4; i++) {
    c.fillStyle = i % 2 ? b : a;
    c.fillRect(0, (i * s) / 4, s, s / 4);
  }
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = i % 2 ? "#ffffff12" : "#00200012";
    c.fillRect(Math.random() * s, Math.random() * s, 1.5, 3 + Math.random() * 4);
  }
});
const grains = (base, light, dark, count) => picture(256, (c, s) => {
  c.fillStyle = base;
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < count; i++) {
    c.fillStyle = i % 2 ? light : dark;
    c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
  }
});
/** The sky: one colour above, another at the horizon. */
const skyOf = ([high, low]) => {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;
  const c = canvas.getContext("2d");
  const shade = c.createLinearGradient(0, 0, 0, 256);
  shade.addColorStop(0, high);
  shade.addColorStop(0.52, low);
  c.fillStyle = shade;
  c.fillRect(0, 0, 4, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.SphereGeometry(140, 24, 16), new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false }));
};
const chevrons = () => picture(64, (c, s) => {
  c.fillStyle = "#2f3340";
  c.fillRect(0, 0, s, s);
  c.strokeStyle = "#ffd04d";
  c.lineWidth = 10;
  c.beginPath();
  c.moveTo(8, 48);
  c.lineTo(32, 20);
  c.lineTo(56, 48);
  c.stroke();
});

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (r, h, r2 = r, sides = 20) => new THREE.CylinderGeometry(r2, r, h, sides);

const ball = (r, detail = 2) => new THREE.IcosahedronGeometry(r, detail);
/** Things that stand around the hole. Each returns a list of [geometry, colour, x, y, z, glows]. */
const SCENERY = {
  allotment: [
    (r) => { // Rows of cabbages in a raised bed
      const parts = [[box(3.4, 0.4, 2.2), "#9a6238", 0, 0.2, 0], [box(3.1, 0.1, 1.9), "#4e3323", 0, 0.4, 0]];
      for (let i = 0; i < 8; i++) {
        const [x, z] = [(i % 4) * 0.75 - 1.12, i < 4 ? -0.45 : 0.45];
        parts.push([ball(0.3 + r() * 0.06).scale(1.15, 0.6, 1.15), "#6fa653", x, 0.52, z], [ball(0.2), "#b5d98a", x, 0.66, z]);
      }
      return parts;
    },
    (r) => { // An apple tree
      const parts = [[tube(0.2, 1.7, 0.12, 9), "#76502f", 0, 0.85, 0]];
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + r();
        parts.push([ball(0.72 + r() * 0.25), ["#4c9440", "#5aa54b", "#6bb457"][i % 3], Math.cos(a) * 0.62, 2 + (i % 3) * 0.42, Math.sin(a) * 0.62]);
        parts.push([ball(0.1, 1), "#e2402a", Math.cos(a) * 1.28, 1.8 + (i % 3) * 0.4, Math.sin(a) * 1.28]);
      }
      return parts;
    },
    () => [[-0.55, 0.42], [0.5, 0.55]].flatMap(([x, size]) => [ // Pumpkins with ribs
      ...[0, 1, 2, 3, 4, 5].map((i) => [ball(size * 0.62).scale(1, 0.95, 1), i % 2 ? "#ee8a2a" : "#f39a3c", x + Math.cos(i * 1.047) * size * 0.45, size * 0.55, Math.sin(i * 1.047) * size * 0.45]),
      [tube(0.07, 0.28, 0.04, 6), "#5b7a35", x, size * 1.2, 0]]),
    (r) => [-0.8, 0, 0.8].flatMap((x) => { // Sunflowers
      const h = 1.7 + r() * 0.8;
      return [[tube(0.05, h, 0.04, 6), "#5d8f3b", x, h / 2, 0], [tube(0.42, 0.06, 0.42, 14).rotateX(Math.PI / 2), "#ffc52e", x, h, 0.05], [tube(0.2, 0.1, 0.18, 14).rotateX(Math.PI / 2), "#6b4226", x, h, 0.09],
        [ball(0.22, 1).scale(1.3, 0.25, 0.7), "#6fae4c", x + 0.2, h * 0.5, 0]];
    }),
    () => [ // A garden shed
      [box(2.4, 1.8, 2), "#5f9aa6", 0, 0.9, 0], ...[-0.9, -0.45, 0, 0.45, 0.9].map((x) => [box(0.05, 1.8, 2.04), "#4e8490", x, 0.9, 0]),
      [box(1.65, 0.14, 2.5).rotateZ(0.6), "#94473a", -0.62, 2.2, 0], [box(1.65, 0.14, 2.5).rotateZ(-0.6), "#a55344", 0.62, 2.2, 0],
      [box(0.75, 1.3, 0.08), "#f0e2c4", 0, 0.65, 1.02], [ball(0.06, 1), "#d9a441", 0.25, 0.65, 1.1], [box(0.5, 0.45, 0.08), "#ffe9a8", 0.8, 1.15, 1.02, true]],
    () => [ // A watering can and pots
      [tube(0.38, 0.7, 0.34), "#4aa3a0", 0, 0.35, 0], [tube(0.05, 0.9, 0.05, 8).rotateZ(-0.9), "#4aa3a0", 0.6, 0.5, 0], [new THREE.TorusGeometry(0.3, 0.05, 8, 18), "#3b8886", -0.35, 0.55, 0],
      [tube(0.22, 0.4, 0.32), "#c9693f", -0.2, 0.2, 0.95], [ball(0.34), "#79b35c", -0.2, 0.6, 0.95], [ball(0.12, 1), "#ff7fa8", -0.05, 0.88, 1.05], [ball(0.12, 1), "#ffd04d", -0.35, 0.84, 1.1]],
  ],
  dockside: [
    (r) => { // Shipping containers
      const colors = ["#c4503f", "#2f8aa3", "#dc9836", "#66904f"];
      const crate = (x, y) => {
        const color = colors[Math.floor(r() * colors.length)];
        return [[box(4.2, 1.6, 1.7), color, x, y, 0], ...Array.from({ length: 13 }, (_, i) => [box(0.12, 1.5, 1.8), color, x - 1.92 + i * 0.32, y, 0]), [box(4.3, 0.1, 1.84), "#39404f", x, y + 0.8, 0]];
      };
      return [...crate(0, 0.85), ...(r() > 0.5 ? crate(0.5, 2.55) : [])];
    },
    () => [[tube(0.3, 0.3, 0.2, 10), "#2d3342", 0, 0.15, 0], [tube(0.09, 4.2, 0.07), "#39404f", 0, 2.1, 0], [box(0.9, 0.12, 0.3), "#39404f", 0.35, 4.2, 0], [ball(0.2), "#ffdf94", 0.6, 4.03, 0, true]],
    () => [-0.9, 0.9].flatMap((x) => [ // Mooring posts with a rope
      [tube(0.32, 0.8, 0.26), "#4a5162", x, 0.4, 0], [tube(0.42, 0.18), "#5a6378", x, 0.85, 0], [new THREE.TorusGeometry(0.36, 0.07, 8, 18).rotateX(Math.PI / 2), "#d9bd86", x, 0.55, 0]]),
    () => [ // A buoy
      [tube(0.75, 0.4, 0.75, 20), "#e2543c", 0, 0.1, 0], [tube(0.62, 0.5, 0.42), "#f4f1e6", 0, 0.5, 0], [tube(0.42, 0.5, 0.24), "#e2543c", 0, 1, 0], [tube(0.05, 0.5), "#39404f", 0, 1.45, 0], [ball(0.17), "#ffcf5c", 0, 1.75, 0, true]],
    () => [[box(1.1, 1, 1.1), "#a77d4c", 0, 0.5, 0], ...[-0.42, 0.42].map((y) => [box(1.18, 0.14, 1.18), "#c79a62", 0, 0.5 + y, 0]), [box(0.8, 0.8, 0.8).rotateY(0.4), "#b98a57", 0.1, 1.45, 0], [tube(0.4, 1, 0.4, 16), "#8a5a36", 1.1, 0.5, 0.2], [tube(0.43, 0.08, 0.43, 16), "#39404f", 1.1, 0.72, 0.2], [tube(0.43, 0.08, 0.43, 16), "#39404f", 1.1, 0.28, 0.2]],
    () => [ // A small tug boat
      [box(3, 0.7, 1.4), "#2f7f97", 0, 0.25, 0], [tube(0.7, 0.7, 0.7, 3).scale(1.2, 1, 1).rotateY(Math.PI / 2), "#2f7f97", 1.75, 0.25, 0], [box(3.1, 0.14, 1.5), "#f4f1e6", 0, 0.65, 0],
      [box(1.1, 0.9, 1), "#f4f1e6", -0.4, 1.15, 0], [box(1.3, 0.12, 1.2), "#c4503f", -0.4, 1.65, 0], [box(0.06, 0.36, 0.7), "#ffe6a3", 0.16, 1.25, 0, true], [tube(0.17, 0.8), "#39404f", -0.7, 2.05, 0]],
  ],
  summit: [
    (r) => { // A fir with snow on its branches
      const parts = [[tube(0.16, 0.7, 0.14, 8), "#6b4a33", 0, 0.35, 0]];
      const tall = 0.9 + r() * 0.4;
      for (let i = 0; i < 4; i++) {
        const [w, y] = [1.15 - i * 0.25, (0.95 + i * 0.62) * tall];
        parts.push([tube(w, 0.95, 0.08, 9), i % 2 ? "#2f7562" : "#296955", 0, y, 0], [tube(w * 0.68, 0.5, 0.05, 9), "#f6faff", 0, y + 0.26, 0]);
      }
      return parts;
    },
    (r) => { // A brass cogwheel, half buried
      const size = 0.9 + r() * 0.6;
      const parts = [[new THREE.TorusGeometry(size, 0.16, 10, 28), "#c98f3c", 0, size * 0.7, 0], [tube(0.2, 0.34).rotateX(Math.PI / 2), "#8c5a2b", 0, size * 0.7, 0]];
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        parts.push([box(0.24, 0.26, 0.26).rotateZ(a), "#dba550", Math.cos(a) * (size + 0.2), size * 0.7 + Math.sin(a) * (size + 0.2), 0]);
        if (i < 3) parts.push([box(size * 2, 0.12, 0.12).rotateZ(a * 2), "#a8702f", 0, size * 0.7, 0]);
      }
      return parts;
    },
    (r) => [[ball(0.8 + r() * 0.4, 1).scale(1.3, 0.8, 1), "#81788f", 0, 0.35, 0], [ball(0.55, 1), "#958ba3", 0.9, 0.25, 0.3], [ball(0.75, 2).scale(1.2, 0.35, 0.9), "#f6faff", 0, 0.95, 0]],
    () => [-0.5, 0, 0.55].flatMap((x, i) => [[tube(0.24, 1.1 + (i % 2) * 0.8, 0.16, 6), "#8fdcf5", x, 0.55 + (i % 2) * 0.4, i * 0.2 - 0.2], [tube(0.16, 0.36, 0, 6), "#d2f4ff", x, 1.28 + (i % 2) * 0.8, i * 0.2 - 0.2]]),
    () => [ // A small clock tower
      [box(1.5, 3.2, 1.5), "#9b6a4a", 0, 1.6, 0], [box(1.75, 0.18, 1.75), "#c98f3c", 0, 2.1, 0], [box(1.75, 0.18, 1.75), "#c98f3c", 0, 3.2, 0], [tube(1.35, 1.5, 0.05, 4).rotateY(Math.PI / 4), "#3f6f7d", 0, 4.03, 0],
      [tube(0.52, 0.08).rotateX(Math.PI / 2), "#fff3d0", 0, 2.65, 0.77, true], [box(0.07, 0.4, 0.05), "#2f3340", 0, 2.8, 0.84], [box(0.28, 0.07, 0.05), "#2f3340", 0.12, 2.65, 0.84], [box(0.6, 1, 0.08), "#5a3a28", 0, 0.5, 0.76]],
    () => [[tube(0.07, 1.9), "#4b4454", 0, 0.95, 0], [box(0.36, 0.44, 0.36), "#ffdc8a", 0, 2.05, 0, true], [tube(0.34, 0.22, 0.04, 4).rotateY(Math.PI / 4), "#4b4454", 0, 2.38, 0]],
  ],
};

export class Course {
  constructor(scene) {
    this.scene = scene;
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.fill = new THREE.HemisphereLight();
    scene.add(this.sun, this.sun.target, this.fill);
  }

  clear() {
    this.group?.traverse((object) => {
      object.geometry?.dispose();
      object.material?.map?.dispose();
      object.material?.dispose();
    });
    this.group?.removeFromParent();
  }

  build({ course, hole, walls, index }) {
    this.clear();
    const theme = THEMES[course];
    const group = (this.group = new THREE.Group());
    const paint = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.68, ...more });
    this.hole = hole;
    this.movers = [];
    this.belts = [];
    this.springs = [];
    this.bumpers = [];

    // --- Ground ---
    const parts = { lawn: new Mesher(), slope: new Mesher(), side: new Mesher(), rail: new Mesher(), block: new Mesher(), kicker: new Mesher() };
    for (const floor of hole.floors) {
      const height = (x, z) => heightAt(floor, x, z);
      // A jump stands on other ground, so its edge would flicker without a little distance.
      const loose = floor.open?.length === 4;
      const top = floor.block ? parts.block : loose || floor.open?.length === 1 ? parts.kicker : floor.gx || floor.gz ? parts.slope : parts.lawn;
      const side = floor.block ? parts.block : loose ? parts.kicker : parts.side;
      top.top(floor.pts, (x, z) => height(x, z) + (loose ? 0.01 : 0));
      floor.pts.forEach(([ax, az], i) => {
        const [bx, bz] = floor.pts[(i + 1) % floor.pts.length];
        side.quad([ax, height(ax, az), az], [bx, height(bx, bz), bz], [bx, GROUND, bz], [ax, GROUND, az]);
      });
    }
    const W = 0.24;
    for (const { a, b, top, out, rail } of walls) {
      if (!rail) continue;
      // From the inside over a rounded top to the outside: how far out, and how far below the top
      const shape = [[0, 0.6], [0, 0.07], [0.02, 0.025], [0.07, 0], [W - 0.07, 0], [W - 0.02, 0.025], [W, 0.07], [W, 0.6]];
      const spot = (p, h, [away, down]) => [p[0] + out[0] * away, h - down, p[1] + out[1] * away];
      for (let i = 1; i < shape.length; i++) {
        parts.rail.quad(spot(a, top[0], shape[i - 1]), spot(b, top[1], shape[i - 1]), spot(b, top[1], shape[i]), spot(a, top[0], shape[i]));
      }
    }
    for (const [name, mesher] of Object.entries(parts)) {
      if (!mesher.points.length) continue;
      // Slopes are darker, so that they stand out from above.
      const look = name === "lawn" || name === "slope" ? { map: felt(theme.lawn), roughness: 0.95, color: name === "lawn" ? "#ffffff" : "#d3dcc0" } : { color: theme[name] };
      group.add(mesher.mesh(new THREE.MeshStandardMaterial({ roughness: 0.6, ...look, side: THREE.DoubleSide })));
    }
    // Round posts close the gaps between rails.
    const ends = new Map();
    for (const { a, b, top, out, rail } of walls) {
      if (rail) for (const [p, h] of [[a, top[0]], [b, top[1]]]) ends.set(p.map((n) => n.toFixed(2)).join(), [p[0] + out[0] * 0.1, h, p[1] + out[1] * 0.1]);
    }
    const posts = new THREE.InstancedMesh(tube(0.19, 0.66, 0.19, 10), paint(theme.rail), ends.size);
    [...ends.values()].forEach(([x, h, z], i) => posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, h - 0.29, z)));
    posts.castShadow = posts.receiveShadow = true;
    group.add(posts);

    // --- Special ground ---
    for (const zone of hole.zones ?? []) {
      const middle = [0, 1].map((i) => zone.pts.reduce((sum, p) => sum + p[i], 0) / zone.pts.length);
      const h = groundAt(hole, ...middle) ?? 0;
      const flat = new Mesher();
      flat.top(zone.pts, () => h + (zone.type === "spring" ? 0.025 : 0.015));
      const looks = {
        sand: { map: grains("#ecd28f", "#fff0bd", "#c9a662", 5000), roughness: 1 }, ice: { color: "#cdeeff", transparent: true, opacity: 0.82, roughness: 0.08 },
        water: { map: grains("#3b9bd8", "#8fd4f5", "#3188c4", 260), roughness: 0.1 },
        belt: { map: chevrons() }, spring: { color: "#ff4fa0" },
      };
      const mesh = flat.mesh(new THREE.MeshStandardMaterial({ roughness: 0.6, ...looks[zone.type], polygonOffset: true, polygonOffsetFactor: -2 }));
      mesh.castShadow = false;
      group.add(mesh);
      if (zone.type === "belt") {
        // The arrows run along the belt.
        const uv = mesh.geometry.attributes.uv;
        const at = mesh.geometry.attributes.position;
        const [dx, dz] = zone.dir;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, -at.getX(i) * dz + at.getZ(i) * dx, at.getX(i) * dx + at.getZ(i) * dz);
        this.belts.push({ map: mesh.material.map, speed: zone.force / 6 });
      }
      if (zone.type === "water") this.belts.push({ map: mesh.material.map, speed: 0.08 });
      if (zone.type === "spring") {
        for (const [r, color] of [[0.44, "#fff6df"], [0.28, "#ff4fa0"]]) {
          const ring = new THREE.Mesh(tube(r, 0.02 + (0.5 - r) * 0.1), paint(color));
          ring.position.set(middle[0], h + 0.04, middle[1]);
          group.add(ring);
          this.springs.push({ mesh: ring, at: middle, y: ring.position.y, kick: 0 });
        }
      }
    }

    // --- Tee and cup ---
    const disc = (r, color, [x, z], up) => {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -3 }));
      mesh.position.set(x, (groundAt(hole, x, z) ?? 0) + up, z);
      group.add(mesh);
      return mesh;
    };
    disc(0.5, { dockside: "#2b5f59", summit: "#2f7f6c" }[course] ?? "#4d9238", hole.tee, 0.012);
    disc(0.48, "#f6f6f4", hole.cup, 0.014);
    disc(0.41, "#111214", hole.cup, 0.02);
    const cupY = groundAt(hole, ...hole.cup) ?? 0;
    const pole = new THREE.Mesh(tube(0.035, 2.4), paint("#f6f6f4"));
    pole.position.set(hole.cup[0], cupY + 1.2, hole.cup[1]);
    pole.castShadow = true;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6, 8, 1).translate(0.475, 0, 0), paint(theme.flag, { side: THREE.DoubleSide }));
    cloth.position.set(hole.cup[0], cupY + 2.05, hole.cup[1]);
    cloth.castShadow = true;
    this.flag = cloth;
    group.add(pole, cloth);

    // --- Obstacles ---
    for (const [x, z] of hole.bumpers ?? []) {
      const h = groundAt(hole, x, z) ?? 0;
      const bumper = new THREE.Group();
      const body = new THREE.Mesh(tube(0.55, 0.55, 0.5, 28), paint(theme.bumper));
      body.position.y = 0.275;
      const cap = new THREE.Mesh(tube(0.36, 0.08, 0.32, 28), paint("#fff6df"));
      cap.position.y = 0.58;
      bumper.add(body, cap);
      bumper.traverse((o) => (o.castShadow = true));
      bumper.position.set(x, h, z);
      group.add(bumper);
      this.bumpers.push({ mesh: bumper, at: [x, z], kick: 0 });
    }
    for (const m of hole.movers ?? []) {
      const thing = new THREE.Group();
      const add = (geometry, color, x, y, z) => {
        const mesh = new THREE.Mesh(geometry, paint(color));
        mesh.position.set(x, y, z);
        mesh.castShadow = mesh.receiveShadow = true;
        thing.add(mesh);
        return mesh;
      };
      if (m.type === "spinner") {
        add(tube(0.3, 0.95), "#fff6df", 0, 0.47, 0);
        for (let i = 0; i < m.arms; i++) {
          const angle = (i * 2 * Math.PI) / m.arms;
          add(box(m.length, 0.34, 0.32), theme.machine, (Math.cos(angle) * m.length) / 2, 0.3, (Math.sin(angle) * m.length) / 2).rotation.y = -angle;
          add(tube(0.17, 0.36), "#fff6df", Math.cos(angle) * m.length, 0.3, Math.sin(angle) * m.length);
        }
        thing.position.set(m.at[0], m.y, m.at[1]);
      } else if (m.type === "slider") {
        const [hx, hz] = m.half;
        add(box(hx * 2, 0.9, hz * 2), theme.machine, 0, 0.45, 0);
        add(box(hx * 2 + 0.04, 0.2, hz * 2 + 0.04), "#2f3340", 0, 0.5, 0);
        thing.position.y = m.y;
      } else {
        const length = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]);
        add(box(length, 0.9, 0.24), theme.machine, 0, 0.45, 0);
        for (const x of [-0.3, 0, 0.3]) add(box(length * 0.12, 0.92, 0.26), "#2f3340", x * length, 0.45, 0);
        thing.position.set((m.a[0] + m.b[0]) / 2, m.y, (m.a[1] + m.b[1]) / 2);
        thing.rotation.y = -Math.atan2(m.b[1] - m.a[1], m.b[0] - m.a[0]);
      }
      group.add(thing);
      this.movers.push({ m, thing });
    }
    const pairs = ["#8a5cd6", "#e8833a", "#2fa39a"];
    (hole.tunnels ?? []).forEach((tunnel, i) => {
      disc(0.55, pairs[i % 3], tunnel.at, 0.016);
      disc(0.42, "#111214", tunnel.at, 0.022);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 20, 1, true).rotateX(Math.PI / 2), paint(pairs[i % 3], { side: THREE.DoubleSide }));
      pipe.position.set(tunnel.out[0] - tunnel.dir[0] * 0.1, tunnel.y + 0.3, tunnel.out[1] - tunnel.dir[1] * 0.1);
      pipe.rotation.y = Math.atan2(tunnel.dir[0], tunnel.dir[1]);
      pipe.castShadow = true;
      group.add(pipe);
    });

    // --- Around the hole ---
    const all = hole.floors.flatMap((f) => f.pts);
    const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
    const [z0, z1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
    this.center = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    this.size = Math.max(x1 - x0, z1 - z0);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), paint(course === "dockside" ? "#ffffff" : theme.ground, course === "dockside" ? { map: grains(theme.ground, "#3b7f9c", "#184a63", 420), roughness: 0.25 } : { roughness: 1, emissive: theme.glow ?? "#000000" }));
    if (plane.material.map) {
      plane.material.map.repeat.set(24, 24);
      this.belts.push({ map: plane.material.map, speed: 0.05 });
    }
    plane.position.set(this.center.x, GROUND, this.center.z);
    plane.receiveShadow = true;
    group.add(plane);

    let seed = index * 97 + ({ dockside: 5000, summit: 900 }[course] ?? 13);
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const near = (x, z) => walls.some(({ a, b }) => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const k = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k) < 3.4;
    });
    const placed = [];
    for (let i = 0; i < 260 && placed.length < 46; i++) {
      const [x, z] = [x0 - 13 + random() * (x1 - x0 + 26), z0 - 13 + random() * (z1 - z0 + 26)];
      if (near(x, z) || groundAt(hole, x, z) !== undefined || placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 3.6)) continue;
      placed.push([x, z]);
      const thing = new THREE.Group();
      for (const [geometry, color, px, py, pz, glows] of SCENERY[course][Math.floor(random() * SCENERY[course].length)](random)) {
        const mesh = new THREE.Mesh(geometry, glows ? new THREE.MeshBasicMaterial({ color }) : paint(color));
        mesh.position.set(px, py, pz);
        mesh.castShadow = mesh.receiveShadow = true;
        thing.add(mesh);
      }
      thing.position.set(x, GROUND, z);
      thing.rotation.y = random() * Math.PI * 2;
      group.add(thing);
    }

    // --- Light ---
    const sky = skyOf(theme.sky);
    sky.position.copy(this.center);
    group.add(sky);
    this.scene.fog = new THREE.Fog(theme.sky[1], 45, 125);
    this.sun.color.set(theme.sun);
    this.sun.intensity = theme.light;
    this.fill.color.set(course === "dockside" ? "#b9c8ff" : "#ffffff");
    this.fill.groundColor.set(theme.ground);
    this.fill.intensity = theme.fill;
    this.sun.target.position.copy(this.center);
    this.sun.position.copy(this.center).add(new THREE.Vector3(12, 26, 9));
    const reach = this.size / 2 + 8;
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 80 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.scene.add(group);
  }

  /** A ball at (x, z) suddenly changed its way. The thing it touched moves for a moment. */
  touch(x, z) {
    for (const thing of [...this.bumpers, ...this.springs]) if (Math.hypot(thing.at[0] - x, thing.at[1] - z) < 1.3) thing.kick = 1;
  }

  /** Puts everything that moves in its place. */
  animate(t, passed) {
    if (!this.hole) return;
    for (const { m, thing } of this.movers) {
      if (m.type === "spinner") thing.rotation.y = -m.speed * t;
      else if (m.type === "slider") {
        const k = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / m.period + m.phase);
        thing.position.x = m.from[0] + (m.to[0] - m.from[0]) * k;
        thing.position.z = m.from[1] + (m.to[1] - m.from[1]) * k;
      } else {
        const goal = (((t / m.period + m.phase) % 1) + 1) % 1 < 0.5 ? m.y : m.y - 0.95;
        thing.position.y += (goal - thing.position.y) * Math.min(1, passed * 14);
      }
    }
    for (const { map, speed } of this.belts) map.offset.y = (-t * speed) % 1;
    for (const thing of [...this.bumpers, ...this.springs]) {
      thing.kick = Math.max(0, thing.kick - passed * 4);
      if (thing.y === undefined) thing.mesh.scale.setScalar(1 + thing.kick * 0.18);
      else thing.mesh.position.y = thing.y + thing.kick * 0.5;
    }
    const cloth = this.flag.geometry.attributes.position;
    for (let i = 0; i < cloth.count; i++) cloth.setZ(i, Math.sin(cloth.getX(i) * 5 - performance.now() / 180) * 0.09 * cloth.getX(i));
    cloth.needsUpdate = true;
  }
}
