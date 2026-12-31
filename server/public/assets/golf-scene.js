// Turns a hole from the server into things to look at. Heights and shapes follow server/src/golf/physics.ts.
import { landscape, rounded } from "./golf-scenery.js";
import { dress, GROUND, made, motes, outline, setAir, shared, skyDome, SPAN, SUN } from "./golf-surfaces.js";
import { BONE, RED, SUN as GOLD, TONES } from "./scene-parts.js";
import * as THREE from "./three.module.js";

/**
 * The colours of each course. The lawn and the light rails around it stand out, what moves is the strongest colour,
 * and everything around is calmer. Strong colours are those of the game pictures, see docs/art-direction.md. sky: above and at the horizon, where it is also the colour of the haze.
 */
const THEMES = {
  allotment: {
    sky: [TONES.golf[0], "#d9ead9"], lawn: "#6cc443", slope: "#a3cc3c", rough: "#4c8a33", side: "#bd8c60", rail: "#b67a44", cap: BONE, block: "#c97a50", kicker: "#e6b873",
    machine: RED, bumper: "#f08a2e", sun: "#ffe2ae", light: 4.3, fill: 0.55, flag: RED, shade: "#7a8a52", moss: "#6f8a2c",
    air: { color: "#fff0b8", size: 0.07, count: 420, fall: 0.03 },
  },
  dockside: {
    sky: [TONES.golf[0], "#dcefec"], lawn: "#3fc592", slope: "#6fcf6e", rough: "#22805f", side: "#b88d64", rail: "#a87449", cap: BONE, block: "#e2604a", kicker: "#ead7ae",
    machine: GOLD, bumper: RED, sun: "#ffe6bc", light: 4.3, fill: 0.6, flag: RED, shade: "#4f8f95", moss: "#4f7a45",
    air: { color: "#ffffff", size: 0.045, count: 260, fall: 0 },
  },
  summit: {
    sky: [TONES.golf[0], "#f6ddd2"], lawn: "#45b58b", slope: "#74bd63", rough: "#2b7a66", side: "#a8a3ae", rail: "#a86f38", cap: "#ffdc98", block: "#a79fb2", kicker: "#dcb56c",
    machine: RED, bumper: "#ff9434", sun: "#ffd3a4", light: 3.7, fill: 0.6, flag: RED, shade: "#7f8cc0", moss: "#7c8a5c",
    air: { color: "#ffffff", size: 0.08, count: 700, fall: 0.9 },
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
  normals = [];
  uvs = [];
  ages = []; // How worn, and how much light is kept away
  /** Corners are [position, normal, uv, age]. They are put in the order that shows their front. */
  triangle(a, b, c) {
    const [u, v] = [b, c].map((p) => p[0].map((n, i) => n - a[0][i]));
    const front = (u[1] * v[2] - u[2] * v[1]) * a[1][0] + (u[2] * v[0] - u[0] * v[2]) * a[1][1] + (u[0] * v[1] - u[1] * v[0]) * a[1][2];
    for (const [point, normal, uv, age] of front >= 0 ? [a, b, c] : [a, c, b]) {
      this.points.push(...point);
      this.normals.push(...normal);
      this.uvs.push(...uv);
      this.ages.push(...age);
    }
  }
  quad(a, b, c, d) {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }
  /** A flat shape seen from above. `height` gives the height at each point, and `holes` are shapes cut out of it. */
  top(pts, height, { gx = 0, gz = 0 } = {}, holes = []) {
    const long = Math.hypot(gx, 1, gz);
    const normal = [-gx / long, 1 / long, -gz / long];
    const corner = ([x, z]) => [[x, height(x, z), z], normal, [x / SPAN, z / SPAN], [0, 0]];
    const flat = (line) => line.map(([x, z]) => new THREE.Vector2(x, z));
    const all = [pts, ...holes].flat();
    for (const face of THREE.ShapeUtils.triangulateShape(flat(pts), holes.map(flat))) this.triangle(...face.map((i) => corner(all[i])));
  }
  /** The same for a simple shape, with a border that differs in age. wide: how wide the border is. */
  framed(pts, height, wide, border, floor) {
    const [x0, z0] = [0, 1].map((i) => pts.reduce((sum, p) => sum + p[i], 0) / pts.length);
    const inner = pts.map(([x, z]) => {
      const long = Math.hypot(x - x0, z - z0);
      const k = 1 - Math.min(wide, long / 3) / long;
      return [x0 + (x - x0) * k, z0 + (z - z0) * k];
    });
    this.top(inner, height, floor);
    pts.forEach((p, i) => {
      const n = (i + 1) % pts.length;
      const corner = ([x, z], age) => [[x, height(x, z), z], [0, 1, 0], [x / SPAN, z / SPAN], age];
      this.quad(corner(p, border), corner(pts[n], border), corner(inner[n], [0, 0]), corner(inner[i], [0, 0]));
    });
  }
  mesh(material) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, list, size] of [["position", this.points, 3], ["normal", this.normals, 3], ["uv", this.uvs, 2], ["age", this.ages, 2]]) {
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = mesh.castShadow = true;
    return mesh;
  }
}

/** Arrows on a ribbed rubber belt. One picture covers one unit. */
const chevrons = () => {
  const size = 128; // As sharp as all other surfaces
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  for (let y = 0; y < size; y += 8) {
    c.fillStyle = y % 16 ? "#2b303c" : "#363c4a";
    c.fillRect(0, y, size, 8);
  }
  c.strokeStyle = "#f2bd3e";
  c.lineWidth = 18;
  c.beginPath();
  c.moveTo(18, 94);
  c.lineTo(64, 42);
  c.lineTo(110, 94);
  c.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
};

const BIG = 1.8; // How much larger obstacles and scenery are than drawn
const tube = (r, h, sides = 20) => new THREE.CylinderGeometry(r, r, h, sides);
/** Something turned on a lathe, from [radius, height] pairs from bottom to top. It is closed at both ends, and its edges are worn. */
function lathe(points, sides = 32) {
  const line = [...points];
  if (line[0][0]) line.unshift([0, line[0][1]]);
  if (line.at(-1)[0]) line.push([0, line.at(-1)[1]]);
  const [profile, worn] = [[], []];
  line.forEach((here, i) => {
    const near = [line[i - 1], line[i + 1]].map((other) => {
      if (!other) return;
      const long = Math.hypot(other[0] - here[0], other[1] - here[1]);
      const k = Math.min(0.03, long / 3) / long;
      return { at: here.map((n, axis) => n + (other[axis] - n) * k), way: here.map((n, axis) => (other[axis] - n) / long) };
    });
    // Points close to a sharp edge keep the sides next to it smooth.
    const sharp = near[0] && near[1] && here[0] > 0 && near[0].way[0] * near[1].way[0] + near[0].way[1] * near[1].way[1] > -0.85;
    for (const [point, age] of sharp ? [[near[0].at, 0], [here, 0.8], [near[1].at, 0]] : [[here, 0]]) {
      profile.push(new THREE.Vector2(...point));
      worn.push(age);
    }
  });
  const geometry = new THREE.LatheGeometry(profile, sides);
  geometry.setAttribute("age", new THREE.Float32BufferAttribute(Array.from({ length: (sides + 1) * worn.length }, (_, i) => [worn[i % worn.length], 0]).flat(), 2));
  return geometry;
}
/** Shapes that look the same on every hole are only made once. */
const known = new Map();
function always(name, make, scale) {
  if (!known.has(name)) {
    const geometry = dress(make(), { scale });
    geometry.userData.kept = true;
    known.set(name, geometry);
  }
  return known.get(name);
}
/** A mesh with a picture that fits, shadows and a dark outline. */
function solid(geometry, material, scale = 1) {
  const mesh = new THREE.Mesh(geometry.userData.kept ? geometry : dress(geometry, { scale }), material);
  mesh.castShadow = mesh.receiveShadow = true;
  outline(mesh);
  return mesh;
}

export class Course {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    setAir();
    renderer.shadowMap.enabled = true;
    // Bright spots roll off softly, while colours stay strong.
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    this.light3d = new THREE.PMREMGenerator(renderer);
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true;
    const sharp = matchMedia("(pointer: coarse)").matches ? 2048 : 3072;
    this.sun.shadow.mapSize.set(sharp, sharp);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.07;
    shared.sway.value = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1;
    this.fill = new THREE.HemisphereLight();
    scene.add(this.sun, this.sun.target, this.fill);
  }

  /** Materials are not disposed of on purpose: their shaders would go with them, and every hole would have to compile them again. */
  clear() {
    this.group?.traverse((object) => {
      if (!object.geometry?.userData.kept) object.geometry?.dispose();
      if (object.isInstancedMesh) object.dispose();
      const { map, userData } = object.material ?? {};
      if (map && !map.userData.kept) map.dispose();
      userData?.uniforms?.mask?.value.dispose();
    });
    this.group?.removeFromParent();
  }

  build({ course, hole, walls, index }) {
    this.clear();
    const theme = THEMES[course];
    const group = (this.group = new THREE.Group());
    const paint = (color, more) => made("paint", { color, roughness: 0.62, ...more });
    this.hole = hole;
    this.movers = [];
    this.belts = [];
    this.springs = [];
    this.bumpers = [];

    // --- Ground ---
    const parts = { lawn: new Mesher(), slope: new Mesher(), side: new Mesher(), rail: new Mesher(), cap: new Mesher(), rough: new Mesher(), block: new Mesher(), kicker: new Mesher() };
    const partOf = (floor) => {
      if (floor.block) return "block";
      if (floor.open?.length === 4 || (floor.open?.length === 1 && (floor.gx || floor.gz))) return "kicker";
      return floor.gx || floor.gz ? "slope" : "lawn";
    };
    // Real holes, cut out of the ground. The cut is hidden below the rim.
    const pits = [{ at: hole.cup, r: 0.55 }, ...(hole.tunnels ?? []).map(({ at }) => ({ at, r: 0.84 }))];
    for (const pit of pits) pit.line = Array.from({ length: 40 }, (_, i) => [pit.at[0] + Math.cos((i / 20) * Math.PI) * (pit.r + 0.05), pit.at[1] + Math.sin((i / 20) * Math.PI) * (pit.r + 0.05)]);
    for (const floor of hole.floors) {
      const height = (x, z) => heightAt(floor, x, z);
      // A jump stands on other ground, so its edge would flicker without a little distance.
      const loose = floor.open?.length === 4;
      const top = parts[partOf(floor)];
      const side = floor.block ? parts.block : loose ? parts.kicker : parts.side;
      const above = (x, z) => height(x, z) + (loose ? 0.01 : 0);
      if (top === parts.block || top === parts.kicker) top.framed(floor.pts, above, 0.1, [0.9, 0], floor);
      else top.top(floor.pts, above, floor, pits.filter(({ line }) => line.every((p) => inside(floor.pts, ...p))).map(({ line }) => line));
      floor.pts.forEach(([ax, az], i) => {
        const [bx, bz] = floor.pts[(i + 1) % floor.pts.length];
        const long = Math.hypot(bx - ax, bz - az);
        // Away from the middle of the floor
        const middle = [0, 1].map((n) => floor.pts.reduce((sum, p) => sum + p[n], 0) / floor.pts.length);
        const turn = (ax - middle[0]) * (bz - az) - (az - middle[1]) * (bx - ax) > 0 ? 1 : -1;
        const normal = [((bz - az) / long) * turn, 0, ((ax - bx) / long) * turn];
        const corner = (x, z, along, y) => [[x, y, z], normal, [along / SPAN, y / SPAN], [0, 0]];
        const [ya, yb] = [height(ax, az), height(bx, bz)];
        // The upper edge is worn.
        const lip = side === parts.side ? 0 : 0.07;
        const used = (point) => [...point.slice(0, 3), [lip ? 0.9 : 0, 0]];
        if (lip) side.quad(used(corner(ax, az, 0, ya)), used(corner(bx, bz, long, yb)), corner(bx, bz, long, yb - lip), corner(ax, az, 0, ya - lip));
        side.quad(corner(ax, az, 0, ya - lip), corner(bx, bz, long, yb - lip), corner(bx, bz, long, GROUND), corner(ax, az, 0, GROUND));
      });
    }
    const W = 0.36;
    // The outline of a rail from the inside over a rounded top to the outside: how far out, how far below the top, how worn, how shaded
    const arch = Array.from({ length: 9 }, (_, i) => [W / 2 - (Math.cos((i / 8) * Math.PI) * (W + 0.06)) / 2, 0.13 - Math.sin((i / 8) * Math.PI) * 0.15, i % 8 ? 0 : 0.9, 0]);
    const wood = [[0, 0.62, 0, 1], [0, 0.45, 0, 0.8], [0, 0.32, 0, 0.15], [0, 0.2, 0, 0.1], [0, 0.13, 0.2, 0.9]];
    const shell = [[W, 0.13, 0.2, 0.9], [W, 0.2, 0, 0.1], [W, 0.68, 0, 0], [W, 0.75, 1, 0.2], [0, 0.75, 0, 1]];
    const joints = new Map();
    const spotOf = (p, h) => [...p, h].map((n) => n.toFixed(2)).join();
    for (const wall of walls) if (wall.rail) for (const [p, h] of [[wall.a, wall.top[0]], [wall.b, wall.top[1]]]) joints.set(spotOf(p, h), [...(joints.get(spotOf(p, h)) ?? []), wall]);
    /** Two rails that meet are cut at the same slant, so that they close around the corner. Returns nothing where a rail just ends. */
    const slant = (wall, p, h) => {
      const others = joints.get(spotOf(p, h)).filter((other) => other !== wall);
      if (others.length !== 1) return;
      const share = 1 + wall.out[0] * others[0].out[0] + wall.out[1] * others[0].out[1];
      return share > 0.25 ? [0, 1].map((i) => (wall.out[i] + others[0].out[i]) / share) : undefined;
    };
    // Grass grows along a rail only where the ground beside it is grass.
    const grassy = (x, z) => {
      const floor = hole.floors.filter((f) => inside(f.pts, x, z)).sort((a, b) => heightAt(b, x, z) - heightAt(a, x, z))[0];
      return floor && ["lawn", "slope"].includes(partOf(floor)) && !hole.zones?.some((zone) => inside(zone.pts, x, z));
    };
    const lines = [[parts.rail, wood], [parts.cap, [[0, 0.13, 0, 0.6], ...arch, [W, 0.13, 0, 0.6]]], [parts.rail, shell]].map(([mesher, line]) => {
      const flats = line.slice(1).map(([away, down], i) => {
        const [x, y] = [away - line[i][0], down - line[i][1]];
        const long = Math.hypot(x, y);
        return { long, normal: [y / long, -x / long] };
      });
      let across = 0;
      return { mesher, rows: line.map((point, i) => {
        across += flats[i - 1]?.long ?? 0;
        // Rounded where two parts meet at a wide angle
        const share = (one, other) => (other && one.normal[0] * other.normal[0] + one.normal[1] * other.normal[1] > 0.6 ? [0, 1].map((n) => one.normal[n] + other.normal[n]) : one.normal);
        return { point, across, before: flats[i - 1] && share(flats[i - 1], flats[i]), after: flats[i] && share(flats[i], flats[i - 1]) };
      }) };
    });
    for (const wall of walls) {
      const { a, b, top, out, rail } = wall;
      if (!rail) continue;
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const slants = [slant(wall, a, top[0]), slant(wall, b, top[1])];
      const corner = (p, h, along, { point: [away, down, worn, shade], across }, [nx, ny]) => {
        const size = Math.hypot(nx, ny);
        const side = slants[p === a ? 0 : 1] ?? out;
        return [[p[0] + side[0] * away, h - down, p[1] + side[1] * away], [(out[0] * nx) / size, ny / size, (out[1] * nx) / size], [along / SPAN, across / SPAN + 0.0625], [worn, shade]];
      };
      for (const { mesher, rows } of lines) for (let i = 1; i < rows.length; i++) {
        const [from, to] = [rows[i - 1], rows[i]];
        const [n, m] = [from.after, to.before].map(([x, y]) => [x, -y]);
        mesher.quad(corner(a, top[0], 0, from, n), corner(b, top[1], long, from, n), corner(b, top[1], long, to, m), corner(a, top[0], 0, to, m));
      }
      // Longer grass along the rail, which also grounds it
      const slope = (top[1] - top[0]) / long;
      const lift = Math.hypot(1, slope);
      const up = [(-slope * (b[0] - a[0])) / long / lift, 1 / lift, (-slope * (b[1] - a[1])) / long / lift];
      const steps = Math.ceil(long / 0.3);
      const edge = (k, away) => {
        const [x, z] = [0, 1].map((i) => a[i] + (b[i] - a[i]) * k - out[i] * away);
        return [[x, top[0] + (top[1] - top[0]) * k - 0.45 + 0.012, z], up, [x / SPAN, z / SPAN], [0, away ? 0 : 1]];
      };
      for (let i = 0, from; i <= steps; i++) {
        const middle = [0, 1].map((n) => a[n] + ((b[n] - a[n]) * (i + 0.5)) / steps - out[n] * 0.35);
        const grass = i < steps && grassy(...middle);
        if (grass) from ??= i;
        else if (from !== undefined) {
          const [k, n] = [from / steps, i / steps];
          parts.rough.quad(edge(k, 0), edge(n, 0), edge(n, 0.75), edge(k, 0.75));
          from = undefined;
        }
      }
      // A rail that just ends is closed there.
      [[a, top[0], -1], [b, top[1], 1]].forEach(([p, h, way], end) => {
        if (slants[end]) return;
        const normal = [((b[0] - a[0]) / long) * way, 0, ((b[1] - a[1]) / long) * way];
        const at = ([away, down]) => [[p[0] + out[0] * away, h - down, p[1] + out[1] * away], normal, [away / SPAN, down / SPAN + 0.0625], [0, 0.3]];
        const dome = [[-0.03, 0.13], ...arch, [W + 0.03, 0.13]];
        for (let i = 1; i < dome.length; i++) parts.cap.triangle(at([W / 2, 0.13]), at(dome[i - 1]), at(dome[i]));
        parts.rail.quad(at([0, 0.13]), at([W, 0.13]), at([W, 0.75]), at([0, 0.75]));
      });
    }
    const masonry = course === "summit" ? "stones" : "planks";
    const footing = { is: course === "dockside" ? ["GROUNDED", "TIDE", "MOSS"] : ["GROUNDED", "MOSS"], moss: theme.moss };
    for (const [name, mesher] of Object.entries(parts)) {
      if (!mesher.points.length) continue;
      const look = {
        lawn: () => made("turf", { is: ["STRIPES"], color: theme.lawn }),
        // Slopes are lighter, so that they stand out from above.
        slope: () => made("turf", { is: ["STRIPES"], color: theme.slope }),
        rough: () => made("meadow", { is: ["FRINGE"], color: theme.rough, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
        side: () => made(masonry, { ...footing, color: theme.side }),
        rail: () => made("planks", { color: theme.rail, roughness: 0.9 }),
        cap: () => paint(theme.cap, { roughness: 0.55 }),
        block: () => made(masonry, { color: theme.block, roughness: 0.9 }),
        kicker: () => made("planks", { color: theme.kicker, roughness: 0.9 }),
      }[name]();
      look.side = THREE.DoubleSide;
      const mesh = mesher.mesh(look);
      if (name === "rough") mesh.castShadow = false;
      group.add(mesh);
    }
    // Round posts stand where rails meet or end. They reach down to the ground.
    const ends = new Map();
    for (const wall of walls) {
      if (wall.rail) for (const [p, h] of [[wall.a, wall.top[0]], [wall.b, wall.top[1]]]) {
        const side = slant(wall, p, h) ?? wall.out;
        const old = ends.get(spotOf(p, h).split(",").slice(0, 2).join());
        if (!old || old[1] < h) ends.set(spotOf(p, h).split(",").slice(0, 2).join(), [p[0] + side[0] * 0.2, h, p[1] + side[1] * 0.2]);
      }
    }
    const stands = new Map();
    for (const [x, h, z] of ends.values()) stands.set(h.toFixed(2), [...(stands.get(h.toFixed(2)) ?? []), new THREE.Matrix4().makeTranslation(x, h - 0.29, z)]);
    const postLook = paint(theme.cap, { roughness: 0.55 });
    for (const [h, places] of stands) {
      const shape = always(`post ${h}`, () => lathe([[0.27, GROUND + 0.29 - h - 0.1], [0.27, 0.36], [0.33, 0.4], [0.31, 0.5], [0.18, 0.6], [0, 0.63]], 20));
      const posts = new THREE.InstancedMesh(shape, postLook, places.length);
      places.forEach((place, i) => posts.setMatrixAt(i, place));
      posts.castShadow = posts.receiveShadow = true;
      group.add(posts);
    }

    // --- Special ground ---
    for (const zone of hole.zones ?? []) {
      const middle = [0, 1].map((i) => zone.pts.reduce((sum, p) => sum + p[i], 0) / zone.pts.length);
      const h = groundAt(hole, ...middle) ?? 0;
      // It lies on the ground, also on a slope.
      const under = hole.floors.find((f) => inside(f.pts, ...middle) && heightAt(f, ...middle) === h);
      const { gx = 0, gz = 0 } = under ?? {};
      const flat = new Mesher();
      const up = (zone.type === "spring" ? 0.025 : 0.015);
      // Darker along the edge, as if set into the lawn
      flat.framed(zone.pts, (x, z) => h + up + gx * (x - middle[0]) + gz * (z - middle[1]), 0.4, [0, 1], under);
      const more = { polygonOffset: true, polygonOffsetFactor: -2 };
      const mesh = flat.mesh({
        sand: () => made("sand", { color: "#efd08a", ...more }),
        ice: () => made("ice", { color: "#8fd2f6", transparent: true, opacity: 0.84, ...more }),
        water: () => made("water", { is: ["WATER"], color: "#2585bd", roughness: 0.16, transparent: true, opacity: 0.88, ...more }),
        belt: () => new THREE.MeshStandardMaterial({ map: chevrons(), roughness: 0.7, ...more }),
        spring: () => paint("#e63f8c", more),
      }[zone.type]());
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
          const ring = solid(tube(r * BIG, 0.08 + (0.5 - r) * 0.3, 40), paint(color));
          ring.position.set(middle[0], h + 0.04, middle[1]);
          ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-gx, 1, -gz).normalize());
          group.add(ring);
          this.springs.push({ mesh: ring, at: middle, y: ring.position.y, kick: 0 });
        }
      }
    }

    // --- Tee and cup ---
    const disc = (geometry, material, [x, z], up) => {
      const mesh = new THREE.Mesh(geometry.rotateX(-Math.PI / 2), Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -3 }));
      mesh.position.set(x, (groundAt(hole, x, z) ?? 0) + up, z);
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    /** The inside of a hole in the ground: a wall that gets darker further down, a bottom, and a raised rim. */
    const pit = (r, [x, z], deep, color, end, rim) => {
      const shades = (geometry) => {
        const at = geometry.attributes.position;
        const colors = Array.from({ length: at.count }, (_, i) => Array(3).fill(end + (1 - end) * Math.max(0, 1 + at.getY(i) / deep) ** 1.6));
        geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors.flat(), 3));
        return geometry;
      };
      const look = paint(color, { vertexColors: true, side: THREE.DoubleSide });
      const wall = new THREE.Mesh(shades(new THREE.CylinderGeometry(r, r, deep, 40, 5, true).translate(0, -deep / 2, 0)), look);
      const bottom = new THREE.Mesh(shades(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2).translate(0, -deep, 0)), look);
      const all = new THREE.Group();
      all.add(wall, bottom, rim);
      for (const mesh of all.children) mesh.receiveShadow = true;
      all.position.set(x, groundAt(hole, x, z) ?? 0, z);
      group.add(all);
    };
    disc(new THREE.CircleGeometry(0.5, 40), made("turf", { color: theme.rough }), hole.tee, 0.012);
    disc(new THREE.RingGeometry(0.5, 0.56, 40), paint(theme.cap), hole.tee, 0.013);
    const cupRim = new THREE.Mesh(always("cup rim", () => new THREE.TorusGeometry(0.6, 0.06, 10, 48).rotateX(Math.PI / 2).scale(1, 0.45, 1)), paint("#ffffff"));
    cupRim.position.y = 0.012;
    pit(0.55, hole.cup, 0.5, "#f3efe2", 0.1, cupRim);
    const cupY = groundAt(hole, ...hole.cup) ?? 0;
    const pole = solid(always("pole", () => tube(0.05, 4.5)), paint("#f6f6f4")); // From the bottom of the cup
    pole.position.set(hole.cup[0], cupY + 1.75, hole.cup[1]);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05, 8, 1).translate(0.85, 0, 0), paint(theme.flag, { side: THREE.DoubleSide, roughness: 1 }));
    cloth.position.set(hole.cup[0], cupY + 3.45, hole.cup[1]);
    cloth.castShadow = true;
    this.flag = cloth;
    group.add(pole, cloth);

    // --- Obstacles ---
    for (const [x, z] of hole.bumpers ?? []) {
      const h = groundAt(hole, x, z) ?? 0;
      const bumper = new THREE.Group();
      const body = solid(always("bumper", () => lathe([[0.56, 0], [0.56, 0.12], [0.42, 0.2], [0.42, 0.42], [0.54, 0.48], [0.52, 0.62], [0.36, 0.76], [0, 0.82]]), BIG), paint(theme.bumper, { roughness: 0.45 }));
      const cap = solid(always("bumper band", () => new THREE.TorusGeometry(0.49, 0.075, 12, 40).rotateX(Math.PI / 2), BIG), paint(theme.cap, { roughness: 0.55 }));
      cap.position.y = 0.31;
      bumper.add(body, cap);
      bumper.position.set(x, h, z);
      bumper.scale.setScalar(BIG);
      group.add(bumper);
      this.bumpers.push({ mesh: bumper, at: [x, z], kick: 0 });
    }
    for (const m of hole.movers ?? []) {
      const thing = new THREE.Group();
      const add = (geometry, color, x, y, z) => {
        const mesh = solid(geometry, paint(color));
        mesh.position.set(x, y, z);
        thing.add(mesh);
        return mesh;
      };
      if (m.type === "spinner") {
        add(always("hub", () => lathe([[0.85, 0], [0.8, 0.25], [0.55, 0.35], [0.5, 1.5], [0.68, 1.6], [0.6, 1.85], [0.3, 2.1], [0, 2.15]])), theme.cap, 0, 0, 0);
        for (let i = 0; i < m.arms; i++) {
          const angle = (i * 2 * Math.PI) / m.arms;
          add(rounded(m.length, 0.62, 0.58, 0.14), theme.machine, (Math.cos(angle) * m.length) / 2, 0.45, (Math.sin(angle) * m.length) / 2).rotation.y = -angle;
          for (const k of [0.45, 0.72]) add(rounded(m.length * 0.1, 0.66, 0.62, 0.1), theme.cap, Math.cos(angle) * m.length * k, 0.45, Math.sin(angle) * m.length * k).rotation.y = -angle;
          add(always("knob", () => new THREE.SphereGeometry(0.4, 18, 12)), theme.cap, Math.cos(angle) * m.length, 0.45, Math.sin(angle) * m.length);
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
      const rim = solid(always("tunnel rim", () => new THREE.TorusGeometry(0.92, 0.1, 12, 48).rotateX(Math.PI / 2).scale(1, 0.5, 1)), paint(color, { roughness: 0.45 }));
      rim.position.y = 0.045;
      pit(0.84, tunnel.at, 0.55, color, 0.01, rim);
      // A pipe that rests on a block, just above the grass, with a thick lip and a dark inside. All of it is one closed shape.
      const pipe = new THREE.Group();
      pipe.add(
        solid(always("pipe", () => lathe([[0, -0.98], [0.3, -0.94], [0.55, -0.82], [0.72, -0.62], [0.72, 0.5], [0.8, 0.54], [0.82, 0.7], [0.76, 0.8], [0.62, 0.8], [0.6, 0.66], [0, 0.66]], 36).rotateX(Math.PI / 2)), paint(color, { roughness: 0.45 })),
        new THREE.Mesh(new THREE.CircleGeometry(0.61, 36).translate(0, 0, 0.67), new THREE.MeshBasicMaterial({ color: "#0b0c10" })));
      const block = solid(always("pipe block", () => rounded(1.15, 0.42, 0.85, 0.06)), made("planks", { color: theme.rail }));
      block.position.set(0, -0.64, -0.12);
      pipe.add(block);
      pipe.position.set(tunnel.out[0] - tunnel.dir[0] * 0.95, tunnel.y + 0.85, tunnel.out[1] - tunnel.dir[1] * 0.95);
      pipe.rotation.y = Math.atan2(tunnel.dir[0], tunnel.dir[1]);
      group.add(pipe);
    });

    // --- Around the hole ---
    const all = hole.floors.flatMap((f) => f.pts);
    const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
    const [z0, z1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
    this.center = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    this.size = Math.max(x1 - x0, z1 - z0);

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
    const land = landscape({ course, bounds: [x0, z0, x1, z1], ground: GROUND, far, random });
    group.add(land);
    if (course === "dockside") {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2),
        made("water", { is: ["WATER", "FOAM"], uniforms: land.userData.spots, color: "#1f93b0", roughness: 0.2, transparent: true, opacity: 0.94 }));
      sea.position.set(this.center.x, GROUND, this.center.z);
      sea.receiveShadow = true;
      group.add(sea);
    }

    // --- Light ---
    const sky = skyDome(theme.sky);
    this.sky = sky;
    group.add(sky, motes(theme.air));
    this.scene.fog = new THREE.Fog(theme.sky[1], 30 + this.size * 0.5, 230 + this.size * 1.4);
    this.sun.color.set(theme.sun);
    this.sun.intensity = theme.light;
    // Shade is cool, light is warm.
    this.fill.color.set("#e2ebff");
    this.fill.groundColor.set(theme.shade);
    // The sky also lights everything softly and shows in smooth surfaces.
    this.skies ??= new Map();
    if (!this.skies.has(course)) {
      const dome = new THREE.Scene();
      const small = skyDome(theme.sky, { sun: false });
      small.scale.setScalar(0.05);
      dome.add(small);
      this.skies.set(course, this.light3d.fromScene(dome, 0.04).texture);
      small.geometry.dispose();
      small.material.dispose();
    }
    this.scene.environment = this.skies.get(course);
    this.scene.environmentIntensity = 0.6;
    this.fill.intensity = theme.fill;
    this.reach = undefined;
    this.scene.add(group);
  }

  /** Shadows are only drawn around one place, because holes are too long to draw them well everywhere at once. yaw: where the camera looks. */
  light(at, far, yaw = 0) {
    const reach = far ? this.size / 2 + 26 : 38;
    const { camera, mapSize } = this.sun.shadow;
    if (reach !== this.reach) {
      this.reach = reach;
      Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 420 });
      camera.updateProjectionMatrix();
      // The soft edge is equally wide in both views.
      this.sun.shadow.radius = Math.min(6, Math.max(1.6, (0.13 * mapSize.x) / (reach * 2)));
    }
    // More of what lies ahead than of what lies behind
    const { target } = this.sun;
    const ahead = far ? 0 : 18;
    target.position.set(at.x + Math.cos(yaw) * ahead, 0, at.z + Math.sin(yaw) * ahead);
    // Whole pixels of the shadow map keep the edges of shadows from trembling.
    const pixel = (reach * 2) / mapSize.x;
    const right = new THREE.Vector3(0, 1, 0).cross(SUN).normalize();
    const up = SUN.clone().cross(right);
    for (const axis of [right, up]) {
      const along = target.position.dot(axis);
      target.position.addScaledVector(axis, Math.round(along / pixel) * pixel - along);
    }
    this.sun.position.copy(target.position).addScaledVector(SUN, 200);
  }

  /** A ball at (x, z) suddenly changed its way. The thing it touched moves for a moment. */
  touch(x, z) {
    for (const thing of [...this.bumpers, ...this.springs]) if (Math.hypot(thing.at[0] - x, thing.at[1] - z) < 2.4) thing.kick = 1;
  }

  /** Puts everything that moves in its place. */
  animate(t, passed, camera) {
    if (!this.hole) return;
    shared.time.value = (performance.now() / 1000) % 3600;
    shared.pixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / this.renderer.domElement.clientHeight;
    this.sky.position.copy(camera.position);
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
    this.flag.geometry.computeVertexNormals();
  }
}
