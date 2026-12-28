// Turns a hole from the server into things to look at. Heights and shapes follow server/src/golf/physics.ts.
import { landscape, rounded, turned } from "./golf-scenery.js";
import * as THREE from "./three.module.js";

const GROUND = -0.6;
const THEMES = {
  allotment: {
    sky: ["#3d9be0", "#cfeefb"], lawn: ["#63bd45", "#57b03c"], rough: "#3f8f35", side: ["#b98a62", "#94683f"], rail: "#c98a50", cap: "#fff6e2", block: "#d0815a", kicker: "#f0c27c",
    machine: "#e8583f", bumper: "#f5913a", sun: "#fff0c8", light: 2.9, fill: 1.1, flag: "#f0442e", shade: "#7d9a5a",
  },
  dockside: {
    sky: ["#2f95dc", "#d8f4f6"], lawn: ["#3fbb8f", "#35ad83"], rough: "#268768", side: ["#a87b58", "#855c3e"], rail: "#b97f50", cap: "#fffaf0", block: "#ee6a52", kicker: "#f4e3bd",
    machine: "#ffb52e", bumper: "#ff6b57", sun: "#fff2d6", light: 2.9, fill: 1.15, flag: "#ff5a45", shade: "#5aa0a8",
  },
  summit: {
    sky: ["#4a7fd4", "#ffdfd6"], lawn: ["#4cb893", "#41aa86"], rough: "#2f8570", side: ["#a79db3", "#857a93"], rail: "#b9803a", cap: "#ffe2a0", block: "#9c8fb0", kicker: "#e8c67e",
    machine: "#d0702f", bumper: "#e2503f", sun: "#ffe0c0", light: 2.5, fill: 1, flag: "#e2503f", shade: "#8a93c0",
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
  /** The same, with a picture that runs along the edge from a to b. `from` and `to`: where the picture begins and ends across it. */
  strip(a, b, c, d, from, to) {
    this.points.push(...a, ...b, ...c, ...a, ...c, ...d);
    const along = Math.hypot(b[0] - a[0], b[2] - a[2]) / 4;
    this.uvs.push(0, from, along, from, along, to, 0, from, along, to, 0, to);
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
/** Boards with grain and gaps, as a grey picture that takes on any colour. */
const boards = (rows) => picture(256, (c, s) => {
  for (let i = 0; i < rows; i++) {
    const [y, h] = [(i * s) / rows, s / rows];
    c.fillStyle = `hsl(0 0% ${88 + (i % 3) * 5}%)`;
    c.fillRect(0, y, s, h);
    for (let n = 0; n < 14; n++) {
      c.fillStyle = n % 2 ? "#ffffff30" : "#00000014";
      c.fillRect(Math.random() * s, y + Math.random() * h, 40 + Math.random() * 120, 1.5);
    }
    c.fillStyle = "#00000050";
    if (rows > 1) c.fillRect(0, y, s, 2.5);
    c.fillRect((i * 97) % s, y, 2.5, h);
  }
});
/** Rows of rounded stones, also in grey. */
const stones = () => picture(256, (c, s) => {
  c.fillStyle = "#9a9a9a";
  c.fillRect(0, 0, s, s);
  for (let row = 0; row < 4; row++) for (let i = -1; i < 4; i++) {
    c.fillStyle = `hsl(0 0% ${84 + ((row * 5 + i * 3 + 9) % 4) * 5}%)`;
    c.beginPath();
    c.roundRect(i * 64 + (row % 2) * 32 + 3, row * 64 + 3, 58, 58, 12);
    c.fill();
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
  return new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false }));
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

const BIG = 1.8; // How much larger obstacles and scenery are than drawn
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (r, h, r2 = r, sides = 20) => new THREE.CylinderGeometry(r2, r, h, sides);

export class Course {
  constructor(scene, renderer) {
    this.scene = scene;
    this.light3d = new THREE.PMREMGenerator(renderer);
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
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
    const parts = { lawn: new Mesher(), slope: new Mesher(), side: new Mesher(), rail: new Mesher(), cap: new Mesher(), rough: new Mesher(), block: new Mesher(), kicker: new Mesher() };
    for (const floor of hole.floors) {
      const height = (x, z) => heightAt(floor, x, z);
      // A jump stands on other ground, so its edge would flicker without a little distance.
      const loose = floor.open?.length === 4;
      const top = floor.block ? parts.block : loose || (floor.open?.length === 1 && (floor.gx || floor.gz)) ? parts.kicker : floor.gx || floor.gz ? parts.slope : parts.lawn;
      const side = floor.block ? parts.block : loose ? parts.kicker : parts.side;
      top.top(floor.pts, (x, z) => height(x, z) + (loose ? 0.01 : 0));
      floor.pts.forEach(([ax, az], i) => {
        const [bx, bz] = floor.pts[(i + 1) % floor.pts.length];
        const tall = (height(ax, az) - GROUND) / 4;
        side.strip([ax, height(ax, az), az], [bx, height(bx, bz), bz], [bx, GROUND, bz], [ax, GROUND, az], tall, 0);
      });
    }
    const W = 0.36;
    // From the inside over a rounded top to the outside: how far out, and how far below the top
    const arch = Array.from({ length: 9 }, (_, i) => [W / 2 - (Math.cos((i / 8) * Math.PI) * (W + 0.06)) / 2, 0.13 - Math.sin((i / 8) * Math.PI) * 0.15]);
    const shape = [[0, 0.62], [0, 0.13], ...arch, [W, 0.13], [W, 0.75]];
    for (const { a, b, top, out, rail } of walls) {
      if (!rail) continue;
      const spot = (p, h, [away, down]) => [p[0] + out[0] * away, h - down, p[1] + out[1] * away];
      for (let i = 1; i < shape.length; i++) {
        // The rounded top is painted.
        const wood = i === 1 || i === shape.length - 1;
        (wood ? parts.rail : parts.cap).strip(spot(a, top[0], shape[i - 1]), spot(b, top[1], shape[i - 1]), spot(b, top[1], shape[i]), spot(a, top[0], shape[i]), 0, wood ? 1 : 0.05);
      }
      // Longer grass along the rail
      const edge = (p, h, away) => [p[0] - out[0] * away, h - 0.45 + 0.012, p[1] - out[1] * away];
      parts.rough.quad(edge(a, top[0], 0), edge(b, top[1], 0), edge(b, top[1], 0.55), edge(a, top[0], 0.55));
    }
    for (const [name, mesher] of Object.entries(parts)) {
      if (!mesher.points.length) continue;
      const looks = {
        lawn: () => ({ map: felt(theme.lawn), roughness: 0.95 }),
        // Slopes are lighter, so that they stand out from above.
        slope: () => ({ map: felt(theme.lawn), roughness: 0.95, color: "#fff6c9" }),
        rough: () => ({ color: theme.rough, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }),
        side: () => ({ map: course === "summit" ? stones() : boards(4), color: theme.side[0], roughness: 0.9 }),
        rail: () => ({ map: boards(1), color: theme.rail, roughness: 0.7 }),
        cap: () => ({ color: theme.cap, roughness: 0.45 }),
        block: () => ({ map: course === "summit" ? stones() : boards(3), color: theme.block, roughness: 0.75 }),
        kicker: () => ({ map: boards(3), color: theme.kicker, roughness: 0.7 }),
      };
      group.add(mesher.mesh(new THREE.MeshStandardMaterial({ ...looks[name](), side: THREE.DoubleSide })));
    }
    // Round posts close the gaps between rails.
    const ends = new Map();
    for (const { a, b, top, out, rail } of walls) {
      if (rail) for (const [p, h] of [[a, top[0]], [b, top[1]]]) ends.set(p.map((n) => n.toFixed(2)).join(), [p[0] + out[0] * 0.16, h, p[1] + out[1] * 0.16]);
    }
    const posts = new THREE.InstancedMesh(turned([[0.27, -0.45], [0.27, 0.36], [0.33, 0.4], [0.31, 0.5], [0.18, 0.6], [0, 0.63]], 18), paint(theme.cap, { roughness: 0.45 }), ends.size);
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
        water: { map: grains("#3b9bd8", "#8fd4f5", "#3188c4", 260), roughness: 0.2, transparent: true, opacity: 0.78 },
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
          const ring = new THREE.Mesh(tube(r * BIG, 0.02 + (0.5 - r) * 0.1), paint(color));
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
    disc(0.65, "#ffffff", hole.cup, 0.014);
    disc(0.55, "#111214", hole.cup, 0.02);
    const cupY = groundAt(hole, ...hole.cup) ?? 0;
    const pole = new THREE.Mesh(tube(0.05, 4), paint("#f6f6f4"));
    pole.position.set(hole.cup[0], cupY + 2, hole.cup[1]);
    pole.castShadow = true;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05, 8, 1).translate(0.85, 0, 0), paint(theme.flag, { side: THREE.DoubleSide }));
    cloth.position.set(hole.cup[0], cupY + 3.45, hole.cup[1]);
    cloth.castShadow = true;
    this.flag = cloth;
    group.add(pole, cloth);

    // --- Obstacles ---
    for (const [x, z] of hole.bumpers ?? []) {
      const h = groundAt(hole, x, z) ?? 0;
      const bumper = new THREE.Group();
      const body = new THREE.Mesh(turned([[0.56, 0], [0.56, 0.12], [0.42, 0.2], [0.42, 0.42], [0.54, 0.48], [0.52, 0.62], [0.36, 0.76], [0, 0.82]], 32), paint(theme.bumper, { roughness: 0.4 }));
      const cap = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.075, 10, 32).rotateX(Math.PI / 2), paint(theme.cap, { roughness: 0.45 }));
      cap.position.y = 0.31;
      bumper.add(body, cap);
      bumper.traverse((o) => (o.castShadow = true));
      bumper.position.set(x, h, z);
      bumper.scale.setScalar(BIG);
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
        add(turned([[0.85, 0], [0.8, 0.25], [0.55, 0.35], [0.5, 1.5], [0.68, 1.6], [0.6, 1.85], [0.3, 2.1], [0, 2.15]], 28), theme.cap, 0, 0, 0);
        for (let i = 0; i < m.arms; i++) {
          const angle = (i * 2 * Math.PI) / m.arms;
          add(rounded(m.length, 0.62, 0.58, 0.14), theme.machine, (Math.cos(angle) * m.length) / 2, 0.45, (Math.sin(angle) * m.length) / 2).rotation.y = -angle;
          for (const k of [0.45, 0.72]) add(rounded(m.length * 0.1, 0.66, 0.62, 0.1), theme.cap, Math.cos(angle) * m.length * k, 0.45, Math.sin(angle) * m.length * k).rotation.y = -angle;
          add(new THREE.SphereGeometry(0.4, 18, 12), theme.cap, Math.cos(angle) * m.length, 0.45, Math.sin(angle) * m.length);
        }
        thing.position.set(m.at[0], m.y, m.at[1]);
      } else if (m.type === "slider") {
        const [hx, hz] = m.half;
        add(rounded(hx * 2, 1.6, hz * 2, 0.16), theme.machine, 0, 0.8, 0);
        for (const y of [0.35, 1.25]) add(rounded(hx * 2 + 0.1, 0.22, hz * 2 + 0.1, 0.08), theme.cap, 0, y, 0);
        thing.position.y = m.y;
      } else {
        const length = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]);
        add(rounded(length, 1.6, 0.4, 0.1), theme.machine, 0, 0.8, 0);
        for (const x of [-0.3, 0, 0.3]) add(rounded(length * 0.12, 1.66, 0.46, 0.06), theme.cap, x * length, 0.8, 0);
        thing.position.set((m.a[0] + m.b[0]) / 2, m.y, (m.a[1] + m.b[1]) / 2);
        thing.rotation.y = -Math.atan2(m.b[1] - m.a[1], m.b[0] - m.a[0]);
      }
      group.add(thing);
      this.movers.push({ m, thing });
    }
    const pairs = ["#8a5cd6", "#e8833a", "#2fa39a"];
    (hole.tunnels ?? []).forEach((tunnel, i) => {
      const color = pairs[i % 3];
      const y = groundAt(hole, ...tunnel.at) ?? 0;
      disc(0.84, "#111214", tunnel.at, 0.02);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.1, 10, 40).rotateX(Math.PI / 2).scale(1, 0.5, 1), paint(color, { roughness: 0.4 }));
      rim.position.set(tunnel.at[0], y + 0.02, tunnel.at[1]);
      // A pipe that lies on the ground, with a thick lip and a dark inside
      const pipe = new THREE.Group();
      const part = (geometry, look) => pipe.add(new THREE.Mesh(geometry, look));
      part(new THREE.CylinderGeometry(0.72, 0.72, 1.3, 32).rotateX(Math.PI / 2), paint(color, { roughness: 0.4 }));
      part(new THREE.TorusGeometry(0.66, 0.14, 12, 36).translate(0, 0, 0.65), paint(theme.cap, { roughness: 0.45 }));
      part(new THREE.CircleGeometry(0.62, 32).translate(0, 0, 0.67), new THREE.MeshBasicMaterial({ color: "#111214" }));
      part(new THREE.SphereGeometry(0.72, 28, 12, 0, Math.PI).rotateY(Math.PI).scale(1, 1, 0.45).translate(0, 0, -0.65), paint(color, { roughness: 0.4 }));
      pipe.traverse((o) => (o.castShadow = o.receiveShadow = true));
      pipe.position.set(tunnel.out[0] - tunnel.dir[0] * 0.95, tunnel.y + 0.6, tunnel.out[1] - tunnel.dir[1] * 0.95);
      pipe.rotation.y = Math.atan2(tunnel.dir[0], tunnel.dir[1]);
      group.add(rim, pipe);
    });

    // --- Around the hole ---
    const all = hole.floors.flatMap((f) => f.pts);
    const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
    const [z0, z1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
    this.center = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    this.size = Math.max(x1 - x0, z1 - z0);
    if (course === "dockside") {
      const map = picture(256, (c, s) => {
        c.fillStyle = "#35b3c9";
        c.fillRect(0, 0, s, s);
        c.lineCap = "round";
        for (let i = 0; i < 34; i++) {
          const [x, y] = [Math.random() * s, Math.random() * s];
          c.strokeStyle = i % 3 ? "#5fd0dc90" : "#d6f8f6a0";
          c.lineWidth = 2 + Math.random() * 2;
          for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
            c.beginPath();
            c.arc(x + dx, y + dy, 9 + (i % 5) * 3, 0.3, 2.1);
            c.stroke();
          }
        }
      });
      map.repeat.set(110, 110);
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), paint("#ffffff", { map, roughness: 0.22, transparent: true, opacity: 0.92 }));
      sea.position.set(this.center.x, GROUND, this.center.z);
      sea.receiveShadow = true;
      group.add(sea);
      this.belts.push({ map, speed: 0.05 });
    }

    let seed = index * 97 + ({ dockside: 5000, summit: 900 }[course] ?? 13);
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const far = (x, z) => {
      if (groundAt(hole, x, z) !== undefined) return 0;
      let least = Infinity;
      for (const { a, b } of walls) {
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const k = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
        least = Math.min(least, Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k));
      }
      return least;
    };
    group.add(landscape({ course, bounds: [x0, z0, x1, z1], ground: GROUND, far, random }));

    // --- Light ---
    const sky = skyOf(theme.sky);
    sky.position.copy(this.center);
    group.add(sky);
    this.scene.fog = new THREE.Fog(theme.sky[1], 90 + this.size * 1.2, 330 + this.size * 2.4);
    this.sun.color.set(theme.sun);
    this.sun.intensity = theme.light;
    this.fill.color.set("#eef6ff");
    this.fill.groundColor.set(theme.shade);
    // The sky also lights everything softly and shows in smooth surfaces.
    this.around?.dispose();
    const dome = new THREE.Scene();
    const small = skyOf(theme.sky);
    small.scale.setScalar(0.05);
    dome.add(small);
    this.around = this.light3d.fromScene(dome, 0.04);
    small.geometry.dispose();
    small.material.map.dispose();
    small.material.dispose();
    this.scene.environment = this.around.texture;
    this.scene.environmentIntensity = 0.45;
    this.fill.intensity = theme.fill;
    this.reach = undefined;
    this.scene.add(group);
  }

  /** Shadows are only drawn around one place, because holes are too long to draw them well everywhere at once. */
  light(at, far) {
    const reach = far ? this.size / 2 + 12 : 34;
    if (reach !== this.reach) {
      this.reach = reach;
      Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 260 });
      this.sun.shadow.camera.updateProjectionMatrix();
    }
    // Whole steps keep the edges of shadows from trembling.
    this.sun.target.position.set(Math.round(at.x / 4) * 4, 0, Math.round(at.z / 4) * 4);
    this.sun.position.copy(this.sun.target.position).add(new THREE.Vector3(48, 104, 36));
  }

  /** A ball at (x, z) suddenly changed its way. The thing it touched moves for a moment. */
  touch(x, z) {
    for (const thing of [...this.bumpers, ...this.springs]) if (Math.hypot(thing.at[0] - x, thing.at[1] - z) < 2.4) thing.kick = 1;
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
        const goal = (((t / m.period + m.phase) % 1) + 1) % 1 < 0.5 ? m.y : m.y - 1.65;
        thing.position.y += (goal - thing.position.y) * Math.min(1, passed * 14);
      }
    }
    for (const { map, speed } of this.belts) map.offset.y = (-t * speed) % 1;
    for (const thing of [...this.bumpers, ...this.springs]) {
      thing.kick = Math.max(0, thing.kick - passed * 4);
      if (thing.y === undefined) thing.mesh.scale.setScalar(BIG * (1 + thing.kick * 0.18));
      else thing.mesh.position.y = thing.y + thing.kick * 0.5;
    }
    const cloth = this.flag.geometry.attributes.position;
    for (let i = 0; i < cloth.count; i++) cloth.setZ(i, Math.sin(cloth.getX(i) * 5 - performance.now() / 180) * 0.09 * cloth.getX(i));
    cloth.needsUpdate = true;
  }
}
