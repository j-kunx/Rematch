// The submarine around the bomb. Everything in Crosswired is measured in metres. Blind sits at +z, Mute at -z, Deaf at the sides.
import { rounded as smooth, turned } from "./golf-scenery.js";
import { beam, canvasTexture, ceramic, contact, metal, paint, plates, worn } from "./crosswired-materials.js";
import { TONES } from "./scene-parts.js";
import * as THREE from "./three.module.js";

/** Blue like the banner of the game: ground, lighter and deep */
export const [GROUND, LIGHTER, DEEP] = TONES.crosswired;

export { canvasTexture, paint };

export const PAINT = { red: "#f0432e", yellow: "#ffd91c", green: "#3fb950", blue: "#2f7ff0", white: "#fdfaf0" };
export const TABLE = 0.76;
const { PI, sin, cos } = Math;

/** A mesh with a place, that throws and takes shadows. */
export function put(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, typeof material === "string" ? paint(material) : material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
/** `userData.lines` is the simpler shape that Blind sees the edges of. */
export const ball = (r, detail = 20) => Object.assign(new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7)), { userData: { lines: () => new THREE.SphereGeometry(r, 8, 4) } });
export const rounded = (w, h, d, r) => Object.assign(smooth(w, h, d, r), { userData: { lines: () => new THREE.BoxGeometry(w, h, d) } });
export const tube = (r, h, r2 = r, sides = 20) => new THREE.CylinderGeometry(r2, r, h, sides);
export const pipe = (points, r, sides = 8, steps = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), steps, r, sides);
function planks(base, count) {
  const { texture } = canvasTexture(512, 512, (c) => {
    for (let i = 0; i < count; i++) {
      const [y, h] = [(i * 512) / count, 512 / count];
      c.fillStyle = base;
      c.fillRect(0, y, 512, h);
      c.fillStyle = `rgb(0 0 0 / ${0.03 + ((i * 7) % 5) * 0.03})`;
      c.fillRect(0, y, 512, h);
      for (let n = 0; n < 16; n++) {
        c.fillStyle = n % 2 ? "#ffffff12" : "#00000018";
        c.fillRect(Math.random() * 512, y + Math.random() * h, 60 + Math.random() * 200, 2);
      }
      c.fillStyle = "#00000066";
      c.fillRect(0, y, 512, 4);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function duck(scale = 1) {
  const group = new THREE.Group();
  const yellow = paint("#ffd02e", { roughness: 0.35 });
  put(group, ball(0.06), yellow, 0, 0.045, 0).scale.set(1, 0.75, 1.25);
  put(group, ball(0.04), yellow, 0, 0.115, 0.035);
  put(group, ball(0.02, 10), paint("#ff8a1f"), 0, 0.108, 0.078).scale.set(1.2, 0.5, 1);
  put(group, new THREE.ConeGeometry(0.025, 0.05, 10).rotateX(-1), yellow, 0, 0.075, -0.07);
  for (const x of [-0.02, 0.02]) put(group, ball(0.007, 8), "#1b1a1f", x, 0.127, 0.067);
  group.scale.setScalar(scale);
  return group;
}

const poster = (width, height, draw) => {
  const { texture } = canvasTexture(width, height, draw);
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 });
};
const write = (c, text, x, y, size, color) => {
  c.font = `${size}px Bagel`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(text, x, y);
};

/** Builds the room. `tick` moves what lives in it. */
export function buildRoom() {
  const room = new THREE.Group();
  const moving = [];
  const dark = paint(GROUND, { roughness: 0.65 });
  const brass = paint("#d99b35", { roughness: 0.34, metalness: 0.85 });
  const wood = paint("#b5703c", { roughness: 0.65 });

  // --- Hull ---
  const LENGTH = 7.2;
  const hull = put(room, new THREE.CylinderGeometry(2.55, 2.55, LENGTH, 40, 1, true).rotateZ(PI / 2), paint(LIGHTER, { side: THREE.BackSide, roughness: 0.7, map: plates(), bumpMap: plates(), bumpScale: 1.5 }), 0, 1.05, 0);
  hull.castShadow = false;
  const floor = planks("#8a5733", 9);
  floor.repeat.set(2.4, 1.6);
  put(room, new THREE.PlaneGeometry(LENGTH, 5).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: floor, roughness: 0.85 }));
  for (const x of [-2.7, -0.95, 0.95, 2.7]) put(room, new THREE.TorusGeometry(2.5, 0.075, 8, 48).rotateY(PI / 2), dark, x, 1.05, 0);
  for (const side of [-1, 1]) {
    const wall = put(room, new THREE.CircleGeometry(2.55, 40), paint(GROUND, { roughness: 0.75 }), (side * LENGTH) / 2, 1.05, 0);
    wall.rotation.y = (-side * PI) / 2;
    // A round door with a wheel
    const door = put(room, tube(0.85, 0.12, 0.85, 36).rotateZ(PI / 2), "#d8573a", side * 3.52, 1.15, 0);
    put(door, new THREE.TorusGeometry(0.87, 0.07, 10, 40).rotateY(PI / 2), brass);
    const wheel = new THREE.Group();
    put(wheel, new THREE.TorusGeometry(0.26, 0.032, 10, 30).rotateY(PI / 2), brass);
    for (let i = 0; i < 3; i++) put(wheel, tube(0.02, 0.5, 0.02, 8), brass).rotation.x = (i * PI) / 3;
    wheel.position.x = -side * 0.14;
    door.add(wheel);
  }

  // --- Portholes with fish ---
  const water = canvasTexture(128, 128, (c) => {
    const shade = c.createLinearGradient(0, 0, 0, 128);
    shade.addColorStop(0, "#7fe3f2");
    shade.addColorStop(1, "#1277b8");
    c.fillStyle = shade;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#ffffff22";
    for (let i = 0; i < 4; i++) c.fillRect(i * 38 - 10, 0, 12, 128);
  }).texture;
  const fishColors = ["#ff8a3d", "#ffd23d", "#ff5f8f", "#b18cff", "#8df0a8", "#ff6b4a"];
  [[-1.85, -1], [0, -1], [1.85, -1], [-1.85, 1], [0, 1], [1.85, 1]].forEach(([x, side], i) => {
    const hole = new THREE.Group();
    const glass = put(hole, new THREE.CircleGeometry(0.4, 36), new THREE.MeshBasicMaterial({ map: water }));
    glass.castShadow = glass.receiveShadow = false;
    put(hole, new THREE.TorusGeometry(0.43, 0.065, 12, 40), brass);
    for (let n = 0; n < 8; n++) put(hole, ball(0.022, 8), brass, 0.43 * cos((n * PI) / 4), 0.43 * sin((n * PI) / 4), 0.06);
    const fish = new THREE.Group();
    const skin = new THREE.MeshBasicMaterial({ color: fishColors[i] });
    const body = put(fish, ball(0.09, 14), skin);
    body.scale.set(1.35, 0.8, 0.12);
    const tail = put(fish, new THREE.ConeGeometry(0.06, 0.09, 3).rotateZ(-PI / 2), skin, -0.14, 0, 0);
    tail.scale.z = 0.15;
    put(fish, ball(0.016, 8), new THREE.MeshBasicMaterial({ color: "#1b1a1f" }), 0.07, 0.02, 0.012);
    for (const mesh of fish.children) mesh.castShadow = mesh.receiveShadow = false;
    fish.position.z = 0.02;
    hole.add(fish);
    moving.push((t) => {
      const at = t * 0.5 + i * 1.7;
      const near = cos(at);
      fish.position.set(sin(at) * 0.3, sin(at * 2.3) * 0.08, 0.02);
      // Turns around at the rim
      fish.scale.set(Math.sign(near) * Math.min(1, Math.abs(near) * 2.5 + 0.05), Math.min(1, Math.abs(near) * 2 + 0.2), 1);
    });
    const angle = 0.32;
    hole.position.set(x, 1.05 + sin(angle) * 2.47, side * cos(angle) * 2.47);
    hole.lookAt(x, 1.05, 0);
    room.add(hole);
  });

  // The sea shines in.
  for (const [x, side] of [[-1.85, -1], [0, -1], [1.85, -1], [-1.85, 1], [0, 1], [1.85, 1]]) {
    const shaft = beam(0.4, 0.75, 2, "#3fe0e6", 0.13);
    shaft.position.set(x, 1.8, side * 2.3);
    shaft.rotation.x = side * 1.15;
    room.add(shaft);
  }

  // --- Pipes, a periscope and a lamp ---
  for (const [y, z, r, color] of [[3.05, -1.35, 0.07, "#d8573a"], [2.75, -1.75, 0.05, "#e9b949"], [3.05, 1.35, 0.06, "#7fb8a4"], [0.5, -2.36, 0.08, "#7fb8a4"]]) {
    put(room, tube(r, LENGTH, r, 14).rotateZ(PI / 2), paint(color, { roughness: 0.45 }), 0, y, z);
    for (const x of [-1.6, 0.35, 2.1]) put(room, tube(r * 1.35, 0.1, r * 1.35, 14).rotateZ(PI / 2), brass, x, y, z);
  }
  const scope = new THREE.Group();
  put(scope, tube(0.1, 2.4, 0.1, 18), paint("#c9d2d6", { metalness: 0.85, roughness: 0.3 }), 0, 1.2, 0);
  put(scope, worn(rounded(0.34, 0.24, 0.24, 0.05), 0.5), metal("#d9a63e"));
  for (const side of [-1, 1]) put(scope, tube(0.028, 0.3, 0.028, 12).rotateZ(PI / 2), "#33383d", side * 0.28, -0.04, 0);
  scope.position.set(2.05, 1.55, -0.7);
  room.add(scope);

  // One warm lamp makes a pool of light on the bomb and the manuals. Around it, only the sea.
  const lamp = new THREE.Group();
  put(lamp, tube(0.012, 1, 0.012, 6), "#17191b", 0, 0.62, 0);
  const enamel = paint("#1f5a4c", { side: THREE.DoubleSide, roughness: 0.28, metalness: 0.2 });
  const shade = put(lamp, turned([[0.05, 0.17], [0.075, 0.15], [0.09, 0.09], [0.22, 0.02], [0.33, -0.1], [0.345, -0.105]], 40), enamel);
  const lining = put(lamp, turned([[0.05, 0.1], [0.2, 0.01], [0.325, -0.105]], 40), new THREE.MeshBasicMaterial({ color: "#ffd28a", side: THREE.BackSide }));
  put(lamp, new THREE.TorusGeometry(0.34, 0.012, 8, 44).rotateX(PI / 2), brass, 0, -0.105, 0);
  const bulb = put(lamp, ball(0.07), new THREE.MeshBasicMaterial({ color: "#fff6da" }), 0, -0.05, 0);
  shade.castShadow = lining.castShadow = bulb.castShadow = false;
  lamp.add(beam(0.32, 1.15, 1.85, "#ffc678", 0.16));
  lamp.position.set(0, 2.62, -0.12);
  room.add(lamp);
  const light = new THREE.SpotLight("#ffecd2", 52, 7, 0.68, 0.75, 1.5);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.radius = 2.5;
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.02;
  light.shadow.camera.near = 0.4;
  room.add(light, light.target, new THREE.HemisphereLight("#a9c4f0", "#33366a", 0.72));
  // What the bright table throws back at the faces around it
  const bounce = new THREE.PointLight("#ffbf8a", 2.6, 4, 1.4);
  bounce.position.set(0, 1.25, 0);
  room.add(bounce);
  // Low and from behind, so that it only catches the edges of whoever sits in front of a porthole
  for (const [x, z, strength] of [[-1.2, -4, 1.05], [1.2, 4, 1.05]]) {
    const rim = new THREE.DirectionalLight("#58dce2", strength);
    rim.position.set(x, 1.5, z);
    room.add(rim);
  }
  moving.push((t) => {
    lamp.rotation.z = sin(t * 1.1) * 0.022;
    lamp.rotation.x = sin(t * 0.8) * 0.016;
    light.position.set(sin(lamp.rotation.z) * 0.1, 2.58, -0.12);
    light.target.position.set(lamp.rotation.z * 1.9, 0.75, -0.12 - lamp.rotation.x * 1.9);
  });

  // --- Table and stools ---
  const table = new THREE.Group();
  const top = put(table, tube(1.13, 0.07, 1.16, 48), new THREE.MeshStandardMaterial({ map: planks("#c98548", 7), roughness: 0.6 }), 0, TABLE - 0.035, 0);
  top.scale.z = 0.86;
  const rim = put(table, new THREE.TorusGeometry(1.14, 0.045, 10, 56).rotateX(PI / 2), brass, 0, TABLE - 0.03, 0);
  rim.scale.z = 0.86;
  put(table, turned([[0.42, 0], [0.4, 0.05], [0.13, 0.12], [0.11, 0.55], [0.3, 0.7]], 28), dark);
  room.add(table);
  contact(room, 1.1, 1.1, 0, 0, 0, { dark: 0.85 });
  contact(room, LENGTH, 4.6, 0, 0, 0, { kind: "hollow", dark: 0.9 });

  // The mugs are there to be pointed at.
  const mugs = [];
  const clay = paint("#c9a27c", { roughness: 0.95 });
  const coffee = paint("#2a1409", { roughness: 0.12 });
  for (const [i, color] of ["red", "yellow", "green", "blue"].entries()) for (const s of [-1, 1]) {
    const mug = new THREE.Group();
    const enamel = ceramic(PAINT[color]);
    put(mug, turned([[0.038, 0.004], [0.043, 0.006], [0.0475, 0.014], [0.048, 0.05], [0.0465, 0.092], [0.0475, 0.1], [0.0455, 0.1035], [0.042, 0.1], [0.041, 0.09], [0.041, 0.02], [0, 0.018]], 36), enamel);
    // The potter held it here, so the foot has no glaze
    put(mug, turned([[0, 0], [0.037, 0], [0.039, 0.005]], 30), clay);
    put(mug, new THREE.CircleGeometry(0.041, 28).rotateX(-PI / 2), coffee, 0, 0.074, 0);
    // The handle ends inside the wall, so that nothing of it shows in the mug.
    put(mug, pipe([[0.0445, 0.08], [0.06, 0.0825], [0.079, 0.073], [0.0845, 0.054], [0.079, 0.035], [0.06, 0.0255], [0.0445, 0.028]].map(([x, y]) => [-s * x, y, 0]), 0.0075, 12, 36), enamel);
    contact(mug, 0.1, 0.1, 0, 0, 0, { dark: 0.9 });
    mug.position.set(s * [0.75, 0.83, 0.88, 0.91][i], TABLE, -0.6 + i * 0.15);
    room.add(mug);
    mugs.push(mug);
  }

  // --- Clutter ---
  const crate = (x, y, z, size, turn, text) => {
    const group = new THREE.Group();
    put(group, rounded(size, size * 0.8, size, 0.02), wood, 0, size * 0.4, 0);
    for (const h of [0.12, 0.68]) put(group, rounded(size * 1.05, size * 0.12, size * 1.05, 0.015), "#8d5229", 0, size * h, 0);
    if (text) {
      const label = poster(256, 128, (c) => {
        c.fillStyle = "#fff1cf";
        c.fillRect(0, 0, 256, 128);
        write(c, text, 128, 68, 62, "#d8392b");
      });
      put(group, new THREE.PlaneGeometry(size * 0.7, size * 0.35), label, 0, size * 0.4, size * 0.505);
    }
    group.position.set(x, y, z);
    group.rotation.y = turn;
    contact(group, size * 1.05, size * 1.05, 0, 0, 0, { kind: "box", dark: 0.8 });
    room.add(group);
  };
  crate(-2.5, 0, -1.25, 0.62, 0.7, "TNT");
  crate(-2.45, 0.5, -1.2, 0.46, 1.0, "DUCKS");
  crate(-2.75, 0, 0.9, 0.6, 1.9, "SOAP");
  crate(2.55, 0, 1.3, 0.66, -2.2, "SOUP");
  for (const [x, y, z, turn] of [[-2.42, 0.87, -1.1, 0.8], [-2.55, 0.87, -1.28, 1.6], [-2.7, 0.48, 0.85, 1.8], [2.4, 0.53, 1.15, -2], [2.62, 0.53, 1.35, -1.4], [1.7, 0, -1.6, -0.6]]) {
    const one = duck(1.5);
    one.position.set(x, y, z);
    one.rotation.y = turn;
    contact(one, 0.12, 0.15, 0, 0, 0, { dark: 0.8 });
    room.add(one);
  }
  const barrel = put(room, turned([[0, 0], [0.26, 0], [0.31, 0.2], [0.33, 0.4], [0.31, 0.6], [0.26, 0.8], [0, 0.8]], 28), "#d8392b", 2.75, 0, -1.35);
  for (const y of [0.16, 0.62]) put(barrel, new THREE.TorusGeometry(0.31, 0.02, 8, 32).rotateX(PI / 2), "#33383d", 0, y, 0);
  contact(room, 0.62, 0.62, 2.75, 0, -1.35, { dark: 0.85 });
  contact(room, 0.24, 0.24, 1.35, 0, -1.95, { dark: 0.85 });
  // Dynamite, tied together
  for (let i = 0; i < 7; i++) {
    const [x, z] = i ? [cos((i * PI) / 3) * 0.075, sin((i * PI) / 3) * 0.075] : [0, 0];
    put(room, tube(0.036, 0.36, 0.036, 12), "#e5402a", 1.35 + x, 0.18, -1.95 + z);
    put(room, tube(0.005, 0.08, 0.005, 5), "#e8d3a8", 1.35 + x, 0.4, -1.95 + z);
  }
  // Life rings
  for (const [x, z, face] of [[-3.38, -1.35, PI / 2], [3.38, 1.35, -PI / 2]]) {
    const ring = new THREE.Group();
    for (let i = 0; i < 8; i++) put(ring, new THREE.TorusGeometry(0.24, 0.07, 12, 8, PI / 4), i % 2 ? "#fdfaf0" : "#f0432e").rotation.z = (i * PI) / 4;
    ring.position.set(x, 1.7, z);
    ring.rotation.y = face;
    room.add(ring);
  }
  const sign = put(room, new THREE.PlaneGeometry(1.15, 0.5), poster(512, 224, (c) => {
    c.fillStyle = "#ffc62b";
    c.fillRect(0, 0, 512, 224);
    c.strokeStyle = "#1b1a1f";
    c.lineWidth = 14;
    c.strokeRect(14, 14, 484, 196);
    write(c, "NO BOMBS", 256, 84, 82, "#1b1a1f");
    write(c, "BELOW DECK", 256, 160, 56, "#d8392b");
  }), -0.93, 2.35, -2.08);
  sign.lookAt(-0.93, 1.05, 0);
  const days = put(room, new THREE.PlaneGeometry(0.75, 0.6), poster(384, 304, (c) => {
    c.fillStyle = "#fdfaf0";
    c.fillRect(0, 0, 384, 304);
    write(c, "DAYS WITHOUT", 192, 48, 40, "#1b1a1f");
    write(c, "AN EXPLOSION", 192, 92, 40, "#1b1a1f");
    write(c, "0", 192, 204, 170, "#d8392b");
  }), 0.95, 2.3, 2.12);
  days.lookAt(0.95, 1.05, 0);
  // Bunting
  const flags = [PAINT.red, PAINT.white, PAINT.yellow, PAINT.white, "#ff8fc4", PAINT.white, "#8de0ff"];
  for (const s of [-1, 1]) for (let i = 0; i < 13; i++) {
    const x = -2.5 + i * 0.42;
    const flag = put(room, new THREE.ConeGeometry(0.1, 0.2, 3).rotateX(PI), paint(flags[i % flags.length], { side: THREE.DoubleSide }), x, 2.86 + 0.02 * (i % 6 - 3) ** 2, s * 0.95);
    flag.scale.z = 0.12;
  }

  return { room, solid: [table, ...mugs], tick: (t) => moving.forEach((move) => move(t)) };
}

export const stool = () => {
  const group = new THREE.Group();
  put(group, turned([[0, 0.4], [0.27, 0.4], [0.3, 0.44], [0.27, 0.49], [0, 0.5]], 28), "#d8573a");
  put(group, tube(0.045, 0.4, 0.045, 12), paint("#c9d2d6", { metalness: 0.8, roughness: 0.3 }), 0, 0.2, 0);
  contact(group, 0.62, 0.62, 0, 0, 0, { dark: 0.8 });
  put(group, turned([[0.25, 0], [0.24, 0.03], [0.05, 0.07]], 24), paint("#c9d2d6", { metalness: 0.5, roughness: 0.3 }));
  return group;
};

/** Turns everything into black shapes with white edges, which is how Blind knows the world. */
export function outline(group, color = 0xffffff, strength = 0.75) {
  const black = new THREE.MeshBasicMaterial({ color: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: THREE.DoubleSide });
  const meshes = [];
  group.traverse((object) => object.isMesh && !object.userData.plain && meshes.push(object));
  for (const mesh of meshes) {
    mesh.material = black;
    mesh.castShadow = mesh.receiveShadow = false;
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry.userData.lines?.() ?? mesh.geometry, 25), new THREE.LineBasicMaterial({ color, transparent: strength < 1, opacity: strength }));
    lines.raycast = () => {};
    mesh.add(lines);
    mesh.userData.lines = lines;
  }
  return group;
}
