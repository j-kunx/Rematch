// Turns a hole from the server into things to look at. Heights and shapes follow server/src/golf/physics.ts.
import * as THREE from "./three.module.js";

const GROUND = -0.6;
const THEMES = {
  allotment: {
    sky: "#a9d8ee", ground: "#6b8f3c", lawn: ["#74c258", "#69b54e"], side: "#8a5a36", rail: "#c98d55", block: "#a5663a", kicker: "#e0b073",
    machine: "#e2573f", bumper: "#f08a2c", sun: "#fff3d6", light: 2.6, fill: 1.5, flag: "#e2402a",
  },
  dockside: {
    sky: "#1d2942", ground: "#1c3a55", lawn: ["#3f8a80", "#387d74"], side: "#3b4252", rail: "#d9a441", block: "#b34a3a", kicker: "#d8dde6",
    machine: "#f2c230", bumper: "#ff6b57", sun: "#bcd0ff", light: 2, fill: 1.5, flag: "#ffd04d",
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
const checks = ([a, b]) => picture(128, (c, s) => {
  c.fillStyle = a;
  c.fillRect(0, 0, s, s);
  c.fillStyle = b;
  c.fillRect(0, 0, s / 2, s / 2);
  c.fillRect(s / 2, s / 2, s / 2, s / 2);
});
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

/** Things that stand around the hole. Each returns a list of [geometry, colour, x, y, z]. */
const SCENERY = {
  allotment: [
    (r) => { // A cabbage patch
      const parts = [[box(3, 0.16, 2), "#5a3d28", 0, 0.08, 0]];
      for (let i = 0; i < 6; i++) parts.push([new THREE.IcosahedronGeometry(0.28 + r() * 0.12, 0), i % 2 ? "#8fc46a" : "#79b35c", (i % 3) - 1, 0.32, i < 3 ? -0.5 : 0.5]);
      return parts;
    },
    (r) => [[tube(0.09, 2.2), "#7a5132", 0, 1.1, 0], [new THREE.IcosahedronGeometry(1.1 + r() * 0.5, 1), "#4f8f3f", 0, 2.7, 0], [new THREE.IcosahedronGeometry(0.7, 1), "#5ea04a", 0.7, 2.1, 0.3]],
    () => [[new THREE.SphereGeometry(0.5, 12, 8).scale(1, 0.75, 1), "#ee8a2a", 0, 0.36, 0], [tube(0.05, 0.25), "#5b7a35", 0, 0.8, 0], [new THREE.SphereGeometry(0.32, 12, 8).scale(1, 0.75, 1), "#f09c3f", 0.8, 0.24, 0.3]],
    () => [-1, 0, 1].flatMap((x) => [[tube(0.6, 2.2, 0.05, 5), "#6fae4c", x * 1.3, 1.1, 0], [tube(0.04, 2.6), "#c9a26b", x * 1.3, 1.3, 0]]),
    () => [[box(2.4, 1.8, 2), "#5f8aa0", 0, 0.9, 0], [tube(1.75, 0.9, 0.02, 4).rotateY(Math.PI / 4), "#7b3f33", 0, 2.25, 0], [box(0.7, 1.2, 0.06), "#e9dcc0", 0, 0.6, 1.02]],
  ],
  dockside: [
    (r) => { // Shipping containers
      const colors = ["#b8493a", "#2f7f97", "#d08a2f", "#5d7f4a"];
      const pick = () => colors[Math.floor(r() * colors.length)];
      return [[box(4.2, 1.7, 1.8), pick(), 0, 0.85, 0], ...(r() > 0.5 ? [[box(4.2, 1.7, 1.8), pick(), 0.5, 2.55, 0]] : [])];
    },
    () => [[tube(0.09, 4.2), "#39404f", 0, 2.1, 0], [box(0.9, 0.12, 0.3), "#39404f", 0.35, 4.2, 0], [box(0.5, 0.08, 0.24), "#ffe6a3", 0.5, 4.1, 0, true]],
    () => [[tube(0.35, 0.8, 0.28), "#4a5162", 0, 0.4, 0], [tube(0.45, 0.16), "#4a5162", 0, 0.85, 0]],
    (r) => [[tube(0.6, 0.5, 0.6, 14), "#e2543c", 0, 0.1, 0], [tube(0.5, 0.9, 0.12), "#f4f1e6", 0, 0.75, 0], [new THREE.SphereGeometry(0.14 + r() * 0.03, 10, 8), "#ffcf5c", 0, 1.3, 0, true]],
    () => [[box(1.1, 1, 1.1), "#9a7345", 0, 0.5, 0], [box(0.8, 0.8, 0.8), "#ad8452", 0.1, 1.4, 0]],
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
    const paint = (color, more) => new THREE.MeshLambertMaterial({ color, ...more });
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
      const [ox, oz] = [out[0] * W, out[1] * W];
      const corner = (p, h, off) => [p[0] + (off ? ox : 0), h, p[1] + (off ? oz : 0)];
      const [ia, ib, oa, ob] = [corner(a, top[0]), corner(b, top[1]), corner(a, top[0], true), corner(b, top[1], true)];
      const low = ([x, h, z]) => [x, h - 0.6, z];
      parts.rail.quad(ia, ib, ob, oa);
      parts.rail.quad(ia, ib, low(ib), low(ia));
      parts.rail.quad(oa, ob, low(ob), low(oa));
      parts.rail.quad(ia, oa, low(oa), low(ia));
      parts.rail.quad(ib, ob, low(ob), low(ib));
    }
    for (const [name, mesher] of Object.entries(parts)) {
      if (!mesher.points.length) continue;
      // Slopes are darker, so that they stand out from above.
      const look = name === "lawn" || name === "slope" ? { map: checks(theme.lawn), color: name === "lawn" ? "#ffffff" : "#c4cfae" } : { color: theme[name] };
      group.add(mesher.mesh(new THREE.MeshLambertMaterial({ ...look, side: THREE.DoubleSide })));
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
        sand: { color: "#ecd28f" }, ice: { color: "#d5f1ff", transparent: true, opacity: 0.8 }, water: { color: "#3b93d8" },
        belt: { map: chevrons() }, spring: { color: "#ff4fa0" },
      };
      const mesh = flat.mesh(new THREE.MeshLambertMaterial({ ...looks[zone.type], polygonOffset: true, polygonOffsetFactor: -2 }));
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
    disc(0.5, course === "dockside" ? "#2b5f59" : "#4d9238", hole.tee, 0.012);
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
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), paint(theme.ground));
    plane.position.set(this.center.x, GROUND, this.center.z);
    plane.receiveShadow = true;
    group.add(plane);

    let seed = index * 97 + (course === "dockside" ? 5000 : 13);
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
      for (const [geometry, color, px, py, pz, glows] of SCENERY[course][Math.floor(random() * 5)](random)) {
        const mesh = new THREE.Mesh(geometry, glows ? new THREE.MeshBasicMaterial({ color }) : paint(color, { flatShading: true }));
        mesh.position.set(px, py, pz);
        mesh.castShadow = mesh.receiveShadow = true;
        thing.add(mesh);
      }
      thing.position.set(x, GROUND, z);
      thing.rotation.y = random() * Math.PI * 2;
      group.add(thing);
    }

    // --- Light ---
    this.scene.background = new THREE.Color(theme.sky);
    this.scene.fog = new THREE.Fog(theme.sky, 45, 110);
    this.sun.color.set(theme.sun);
    this.sun.intensity = theme.light;
    this.fill.color.set("#ffffff");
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
