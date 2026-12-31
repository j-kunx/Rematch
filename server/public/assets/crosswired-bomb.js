// The bomb in its case, and the manual.
import { contact, felt, metal, paper as oldPaper, worn } from "./crosswired-materials.js";
import { ball, canvasTexture, PAINT, paint, pipe, put, rounded, tube } from "./crosswired-room.js";
import { turned } from "./golf-scenery.js";
import * as THREE from "./three.module.js";

const { PI, sin, cos, min } = Math;
const RUBBER = "#33363d";

// --- Symbols, 48 by 48 ---
// Easy to describe, but some of them look alike. The server knows how many there are (SYMBOLS in server/src/crosswired/bomb.ts).
const ring = (r, x = 24, y = 24) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const star = (points, inner) => `M${Array.from({ length: points * 2 }, (_, i) => {
  const [a, r] = [(i * PI) / points - PI / 2, i % 2 ? inner : 19];
  return `${(24 + r * cos(a)).toFixed(1)} ${(24 + r * sin(a)).toFixed(1)}`;
}).join("L")}z`;
const SYMBOLS = [
  "M32 6A19 19 0 1 0 32 42 23 23 0 0 1 32 6z", // moon
  star(5, 8), star(4, 6), // stars
  `${ring(9)}M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4`, // sun
  "M24 41C2 25 10 9 18 9c4 0 6 4 6 7 0-3 2-7 6-7 8 0 16 16-6 32z", // heart
  `M6 24c8-13 22-13 30 0-8 13-22 13-30 0zM36 24l8-8v16z${ring(1.5, 15, 22)}`, // fish
  "M8 40V22L24 7l16 15v18zM20 40V28h8v12", // house
  "M28 4L12 27h11l-4 17 17-24H25z", // lightning
  `${ring(5, 24, 9)}M24 14v29M14 20h20M8 29c2 9 8 14 16 14s14-5 16-14`, // anchor
  "M24 24c0-4 6-4 6 1s-8 8-12 3-2-15 7-15 15 7 14 15-9 13-17 13", // spiral
  "M4 24C14 9 34 9 44 24 34 39 14 39 4 24zM24 17a7 7 0 1 0 .1 0z", // eye
  "M6 25a18 18 0 0 1 36 0zM24 25v13c0 6-8 6-8 0", // umbrella
  "M9 14h24v16c0 7-4 10-12 10S9 37 9 30zM33 18h4c6 0 6 11 0 11h-4", // cup
  "M24 5L38 24H31L41 37H7L17 24H10zM24 37v7", // tree
];
const PATHS = SYMBOLS.map((d) => new Path2D(d));
function drawSymbol(c, n, x, y, size, color = "#1b1a1f") {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 48, size / 48);
  Object.assign(c, { strokeStyle: color, lineWidth: 3.6, lineCap: "round", lineJoin: "round" });
  c.stroke(PATHS[n]);
  c.restore();
}
const text = (c, words, x, y, size, color = "#1b1a1f", align = "center") => {
  c.font = `${size}px Bagel`;
  Object.assign(c, { textAlign: align, textBaseline: "middle", fillStyle: color });
  c.fillText(words, x, y);
};
const flat = (width, height, draw, w, h) => {
  const { texture } = canvasTexture(width, height, draw);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
};

const lampOf = (color) => paint(PAINT[color], { emissive: PAINT[color], emissiveIntensity: 0.9, roughness: 0.3 });

/** A bomb. `view` is "seen" with colours for Deaf, "felt" without for Blind, or "shut" for those who see neither. */
export class Bomb {
  constructor(view) {
    this.view = view;
    this.group = new THREE.Group();
    /** What Blind can touch: meshes with { part, what, n, touch }. */
    this.targets = [];
    const shell = metal("#7d8a94");
    const inner = paint("#1d2024", { roughness: 0.95 });
    const brass = metal("#d39a3a");
    const box = (parent, w, h, d, r, material, x, y, z) => put(parent, worn(rounded(w, h, d, r)), material, x, y, z);
    const [W, D] = [1.24, 0.8];
    box(this.group, W, 0.05, D, 0.014, shell, 0, 0.03, 0);
    put(this.group, rounded(W - 0.08, 0.02, D - 0.08, 0.006), inner, 0, 0.06, 0);
    for (const s of [-1, 1]) {
      box(this.group, W, 0.13, 0.045, 0.012, shell, 0, 0.07, (s * D) / 2);
      box(this.group, 0.045, 0.13, D, 0.012, shell, (s * W) / 2, 0.07, 0);
      box(this.group, 0.1, 0.07, 0.03, 0.008, brass, s * 0.42, 0.07, D / 2 + 0.03);
      // Brass corners
      for (const z of [-1, 1]) box(this.group, 0.075, 0.137, 0.075, 0.014, brass, s * (W / 2 - 0.008), 0.07, z * (D / 2 - 0.008));
    }
    put(this.group, pipe([[-0.13, 0.07, D / 2 + 0.02], [-0.11, 0.07, D / 2 + 0.09], [0.11, 0.07, D / 2 + 0.09], [0.13, 0.07, D / 2 + 0.02]], 0.016), RUBBER);

    // The lid with the clock, dynamite and loose wires
    const lid = (this.lid = new THREE.Group());
    lid.position.set(0, 0.12, -D / 2);
    lid.rotation.x = -0.3;
    box(lid, W, 0.52, 0.05, 0.014, shell, 0, 0.26, -0.02);
    for (const s of [-1, 1]) box(lid, 0.08, 0.08, 0.058, 0.014, brass, s * (W / 2 - 0.036), 0.484, -0.02);
    put(lid, rounded(W - 0.1, 0.42, 0.02, 0.01), inner, 0, 0.26, 0.01);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) put(lid, tube(0.032, 0.34, 0.032, 14), "#e5402a", s * (0.38 + i * 0.066), 0.26, 0.045);
      for (const y of [0.17, 0.35]) put(lid, rounded(0.22, 0.03, 0.08, 0.01), RUBBER, s * 0.446, y, 0.045);
      ["red", "yellow", "blue", "green"].forEach((color, i) => put(lid, pipe([[s * 0.3, 0.34 - i * 0.05, 0.03], [s * (0.33 + i * 0.012), 0.42 + i * 0.012, 0.09], [s * 0.42, 0.43, 0.06], [s * (0.36 + i * 0.05), 0.4, 0.05]], 0.009), view === "felt" ? RUBBER : PAINT[color]));
    }
    put(lid, worn(rounded(0.58, 0.32, 0.07, 0.014)), metal("#8b969f"), 0, 0.27, 0.035);
    const screen = (this.screen = canvasTexture(512, 256));
    const glass = put(lid, new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ map: screen.texture }), 0, 0.27, 0.072);
    glass.castShadow = false;
    this.group.add(lid);
    if (view !== "felt") {
      const rivets = [];
      for (let i = 0; i < 11; i++) {
        const x = (i / 10 - 0.5) * (W - 0.24);
        rivets.push([lid, x, 0.496, 0.004], [lid, x, 0.024, 0.004], [lid, x, 0.47, -0.046], [lid, x, 0.05, -0.046]);
        if (i % 2 === 0 && Math.abs(Math.abs(x) - 0.42) > 0.07) rivets.push([this.group, x, 0.036, D / 2 + 0.022]);
      }
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
        rivets.push([lid, s * (W / 2 - 0.022), 0.08 + i * 0.056, 0.004], [this.group, (s * W) / 2 + s * 0.022, 0.07, (i / 6 - 0.5) * (D - 0.24)]);
      }
      for (const parent of [lid, this.group]) {
        const mine = rivets.filter(([owner]) => owner === parent);
        const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0085, 10, 7), paint("#b9c2c8", { metalness: 0.85, roughness: 0.32 }), mine.length);
        mine.forEach(([, x, y, z], i) => heads.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z)));
        heads.userData.plain = true;
        parent.add(heads);
      }
      contact(this.group, W + 0.06, D + 0.06, 0, 0, 0, { kind: "box", dark: 0.95 });
      contact(this.group, W - 0.05, D - 0.05, 0, 0.0705, 0, { kind: "hollow", dark: 0.9 });
    }

    this.modules = new THREE.Group();
    this.group.add(this.modules);
    this.parts = [];
    this.setClock();
  }

  /** The clock in the lid. Only Deaf gets to see it. */
  setClock(shown, strikes = 0, late = false) {
    const now = `${shown} ${strikes} ${late}`;
    if (now === this.clockShown) return;
    this.clockShown = now;
    const { brush: c, texture } = this.screen;
    c.fillStyle = shown ? (late ? "#ff6b4a" : "#7df29a") : "#16211b";
    c.fillRect(0, 0, 512, 256);
    if (shown) {
      text(c, shown, 256, 112, 170, "#0d1f14");
      for (let i = 0; i < 3; i++) text(c, "×", 176 + i * 80, 218, 74, i < strikes ? "#c41a08" : "#00000026");
    }
    texture.needsUpdate = true;
  }

  /** Puts the parts into the case. */
  build(parts) {
    this.modules.clear();
    this.targets = [];
    const rows = parts.length > 2 ? 2 : 1;
    const columns = Math.ceil(parts.length / rows);
    const scale = min(1.16 / columns / 0.375, 0.72 / rows / 0.32, 1.45);
    this.parts = parts.map((part, i) => {
      const group = new THREE.Group();
      const row = Math.floor(i / columns);
      const inRow = min(columns, parts.length - row * columns);
      group.position.set(((i % columns) - (inRow - 1) / 2) * (1.16 / columns), 0.075, (row - (rows - 1) / 2) * 0.355);
      group.scale.setScalar(scale);
      put(group, worn(rounded(0.36, 0.035, 0.305, 0.008), 0.8), metal("#6f7c87"), 0, 0.01, 0);
      if (this.view !== "felt") {
        contact(group, 0.36, 0.305, 0, -0.003, 0, { kind: "box", dark: 0.9 });
        for (const [x, z] of [[0.168, -0.14], [-0.168, 0.14], [0.168, 0.14]]) put(group, tube(0.006, 0.004, 0.005, 10), "#c3cbd0", x, 0.0295, z);
      }
      const done = put(group, ball(0.011, 12), paint("#30363c"), -0.163, 0.03, -0.136);
      this.modules.add(group);
      const kit = { group, i, part, set: this.#make[part.kind](group, part, i), done };
      return kit;
    });
  }

  update(parts) {
    if (this.parts.length !== parts.length || parts.some((part, i) => part.kind !== this.parts[i].part.kind)) this.build(parts);
    parts.forEach((part, i) => {
      const kit = this.parts[i];
      kit.part = part;
      kit.set(part);
      if (!part.solved || kit.solved) return;
      kit.solved = true;
      kit.done.material = paint("#5dff7e", { emissive: "#2bff5e", emissiveIntensity: 1.6 });
      this.onSolved?.(kit.group);
    });
  }

  #target(parent, geometry, x, y, z, data) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    mesh.position.set(x, y, z);
    mesh.visible = false;
    mesh.userData = { ...data, plain: true };
    parent.add(mesh);
    this.targets.push(mesh);
    return mesh;
  }
  /** Small dots that only fingers find. */
  #bumps(parent, x, z) {
    const dots = [];
    return (n) => {
      if (this.view !== "felt" || !n || dots.length) return;
      for (let i = 0; i < n; i++) {
        const dot = put(parent, ball(0.0085, 10), new THREE.MeshBasicMaterial({ color: "#ffd04d" }), x + (i - (n - 1) / 2) * 0.022, 0.034, z);
        dot.userData.plain = true;
        dots.push(dot);
      }
    };
  }
  #setButton(group, i, x, z) {
    const button = put(group, tube(0.027, 0.026, 0.025, 20), "#ff8a2b", x, 0.038, z);
    put(group, new THREE.TorusGeometry(0.03, 0.006, 8, 24).rotateX(PI / 2), "#e9e4d6", x, 0.029, z);
    this.#target(group, new THREE.BoxGeometry(0.07, 0.05, 0.07), x, 0.045, z, { part: i, what: "set", n: 0, mesh: button, name: "button" });
    return button;
  }
  /** On a post, so that nothing hides it from the side. */
  #lamp(group, x, z, color) {
    put(group, tube(0.026, 0.05, 0.022), "#c9d2d6", x, 0.05, z);
    put(group, ball(0.027), this.view === "seen" ? lampOf(color) : RUBBER, x, 0.086, z);
  }

  #make = {
    cables: (group, part, i) => {
      const count = part.cut.length;
      for (const z of [-0.105, 0.105]) put(group, rounded(0.25, 0.025, 0.03, 0.008), "#c9d2d6", -0.035, 0.036, z);
      const cables = part.cut.map((_, n) => {
        const x = -0.035 + (n - (count - 1) / 2) * 0.048;
        const material = this.view === "seen" ? paint(PAINT[part.colors[n]], { roughness: 0.35 }) : paint(RUBBER);
        const whole = put(group, pipe([[x, 0.045, -0.1], [x + 0.006, 0.064, -0.05], [x - 0.006, 0.066, 0.04], [x, 0.045, 0.1]], 0.0105, 6, 16), material);
        const ends = new THREE.Group();
        put(ends, pipe([[x, 0.045, -0.1], [x + 0.004, 0.08, -0.07], [x + 0.012, 0.075, -0.035]], 0.0105, 6, 8), material);
        put(ends, pipe([[x, 0.045, 0.1], [x - 0.004, 0.078, 0.075], [x - 0.012, 0.06, 0.04]], 0.0105, 6, 8), material);
        group.add(ends);
        this.#target(group, new THREE.BoxGeometry(0.044, 0.06, 0.19), x, 0.06, 0, { part: i, what: "cut", n, mesh: whole, name: "cable", hold: true });
        return { whole, ends };
      });
      if (this.view !== "felt") this.#lamp(group, 0.142, -0.105, part.lamp);
      else this.#lamp(group, 0.142, -0.105);
      return ({ cut }) => cables.forEach(({ whole, ends }, n) => {
        whole.visible = !cut[n];
        ends.visible = cut[n];
      });
    },
    levers: (group, part, i) => {
      const levers = part.up.map((_, n) => {
        const x = -0.135 + n * 0.066;
        put(group, rounded(0.03, 0.01, 0.15, 0.004), "#22262b", x, 0.03, -0.03);
        const lever = new THREE.Group();
        const color = this.view === "seen" ? PAINT[part.colors[n]] : RUBBER;
        const stick = put(lever, tube(0.008, 0.075, 0.008, 10), "#c9d2d6", 0, 0.037, 0);
        put(lever, ball(0.0215), color, 0, 0.082, 0);
        lever.position.set(x, 0.028, -0.03);
        group.add(lever);
        const data = { part: i, what: "flip", n, mesh: stick, name: "lever", touch: true };
        this.#target(group, new THREE.BoxGeometry(0.06, 0.09, 0.2), x, 0.065, -0.03, data);
        put(group, rounded(0.052, 0.008, 0.035, 0.003), "#e9e4d6", x, 0.03, 0.105);
        this.#target(group, new THREE.BoxGeometry(0.06, 0.03, 0.06), x, 0.035, 0.105, { ...data, what: undefined, name: "plate" });
        return { lever, bumps: this.#bumps(group, x, 0.105) };
      });
      this.#setButton(group, i, 0.143, 0.09);
      this.goals ??= new Map();
      return ({ up, bumps }) => levers.forEach((one, n) => {
        one.goal = up[n] ? -0.75 : 0.75;
        this.goals.set(one.lever, { axis: "x", to: one.goal });
        one.bumps(bumps?.[n]);
      });
    },
    dial: (group, part, i) => {
      const [x, z] = [-0.05, -0.02];
      if (this.view === "seen") {
        const face = flat(256, 256, (c) => {
          c.fillStyle = "#e9e4d6";
          c.beginPath();
          c.arc(128, 128, 126, 0, PI * 2);
          c.fill();
          for (let n = 1; n <= 5; n++) {
            const a = (n - 3) * 0.95;
            text(c, String(n), 128 + sin(a) * 95, 128 - cos(a) * 95, 64);
          }
        }, 0.25, 0.25);
        face.position.set(x, 0.0295, z);
        group.add(face);
      } else put(group, tube(0.125, 0.004, 0.125, 32), "#e9e4d6", x, 0.028, z);
      const knob = new THREE.Group();
      put(knob, turned([[0, 0], [0.056, 0], [0.054, 0.012], [0.046, 0.02], [0, 0.022]], 28), "#d8573a");
      if (this.view === "seen") {
        put(knob, rounded(0.018, 0.012, 0.07, 0.004), "#1b1a1f", 0, 0.026, -0.018);
        put(knob, new THREE.ConeGeometry(0.02, 0.028, 4).rotateX(-PI / 2), "#1b1a1f", 0, 0.026, -0.062);
      }
      knob.position.set(x, 0.03, z);
      group.add(knob);
      for (const s of [-1, 1]) {
        const arrow = put(group, new THREE.CylinderGeometry(0.026, 0.026, 0.018, 3).rotateY((s * PI) / 2 + PI), "#3f8fd0", x + s * 0.075, 0.037, 0.122);
        arrow.scale.z = 0.75;
        this.#target(group, new THREE.BoxGeometry(0.075, 0.03, 0.06), x + s * 0.075, 0.038, 0.122, { part: i, what: "turn", n: s, mesh: arrow, name: s < 0 ? "turn left" : "turn right" });
      }
      const plate = put(group, rounded(0.08, 0.008, 0.045, 0.003), "#e9e4d6", 0.132, 0.03, 0.005);
      this.#target(group, new THREE.BoxGeometry(0.09, 0.03, 0.055), 0.132, 0.035, 0.005, { part: i, n: 0, mesh: plate, name: "plate", touch: true });
      const bumps = this.#bumps(group, 0.132, 0.005);
      this.#lamp(group, 0.142, -0.105, part.lamp);
      this.#setButton(group, i, 0.132, 0.095);
      this.goals ??= new Map();
      let turned3d = 0;
      this.spin ??= [];
      this.spin[i] = (n) => {
        if (this.view === "seen") return;
        turned3d -= n * 0.95;
        this.goals.set(knob, { axis: "y", to: turned3d });
      };
      return ({ at, bumps: n }) => {
        if (at) this.goals.set(knob, { axis: "y", to: (3 - at) * 0.95 });
        bumps(n);
      };
    },
    keypad: (group, part, i) => {
      const keys = part.pressed.map((_, n) => {
        const [x, z] = [(n % 2 ? 1 : -1) * 0.066, (n < 2 ? -1 : 1) * 0.066];
        const key = new THREE.Group();
        const cap = put(key, rounded(0.115, 0.03, 0.115, 0.012), "#fff6df");
        if (this.view === "seen") {
          const face = flat(128, 128, (c) => drawSymbol(c, part.symbols[n], 64, 64, 104), 0.098, 0.098);
          face.position.y = 0.0165;
          key.add(face);
        }
        key.position.set(x, 0.044, z);
        group.add(key);
        this.#target(group, new THREE.BoxGeometry(0.12, 0.05, 0.12), x, 0.05, z, { part: i, what: "press", n, mesh: cap, name: "key" });
        return { key, cap };
      });
      return ({ pressed }) => keys.forEach(({ key, cap }, n) => {
        key.position.y = pressed[n] ? 0.03 : 0.044;
        if (this.view === "seen") cap.material.color.set(pressed[n] ? "#a8d8a0" : "#fff6df");
      });
    },
    valve: (group, part, i) => {
      put(group, tube(0.092, 0.03, 0.088, 32), "#c9d2d6", -0.075, 0.035, 0);
      let needle;
      if (this.view === "seen") {
        const face = flat(256, 256, (c) => {
          for (const [from, to, color] of [[-2.3, 0.6, "#8fd694"], [0.6, 1.5, "#ffd91c"], [1.5, 2.3, "#f0432e"]]) {
            c.strokeStyle = color;
            c.lineWidth = 34;
            c.beginPath();
            c.arc(128, 128, 96, from - PI / 2, to - PI / 2);
            c.stroke();
          }
          text(c, "PUMP!", 128, 205, 36, "#c41a08");
        }, 0.165, 0.165);
        face.position.set(-0.075, 0.052, 0);
        needle = put(group, rounded(0.008, 0.006, 0.07, 0.002).translate(0, 0, -0.028), "#1b1a1f", -0.075, 0.058, 0);
        group.add(face);
      }
      put(group, pipe([[0.01, 0.035, 0], [0.04, 0.05, 0.01], [0.06, 0.045, 0.02]], 0.012), RUBBER);
      const bulb = put(group, ball(0.052), paint("#8a3fd1", { roughness: 0.4 }), 0.1, 0.065, 0.02);
      this.#target(group, new THREE.BoxGeometry(0.13, 0.1, 0.13), 0.1, 0.065, 0.02, { part: i, what: "pump", n: 0, mesh: bulb, name: "rubber bulb" });
      let since = 0;
      this.valves ??= [];
      this.valves[i] = { bulb, squeeze: 0, tick: (now) => needle && (needle.rotation.y = 2.3 - min(1, (now - since) / this.lasts) * 4.6) };
      return ({ age, lasts }) => {
        if (lasts === undefined) return;
        this.lasts = lasts;
        since = performance.now() - age;
      };
    },
  };

  /** Shows that something was used, before the server answers. */
  use({ part, what, n }) {
    if (what === "turn") this.spin?.[part]?.(n);
    if (what === "pump") this.valves[part].squeeze = 1;
  }

  tick(dt) {
    const ease = 1 - Math.exp(-14 * dt);
    for (const [object, { axis, to }] of this.goals ?? []) object.rotation[axis] += (to - object.rotation[axis]) * ease;
    for (const valve of this.valves ?? []) if (valve) {
      valve.tick(performance.now());
      valve.squeeze *= Math.exp(-7 * dt);
      valve.bulb.scale.set(1 + valve.squeeze * 0.2, 1 - valve.squeeze * 0.45, 1 + valve.squeeze * 0.2);
    }
  }
}

// --- The manual ---
const [PW, PH] = [640, 860];
const SHOW = { red: "#f0432e", yellow: "#ffd91c", green: "#3fb950", blue: "#2f7ff0" };
const light = (c, x, y, color, r = 34) => {
  c.fillStyle = SHOW[color];
  c.beginPath();
  c.arc(x, y, r, 0, PI * 2);
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = "#1b1a1f";
  c.stroke();
  c.fillStyle = "#ffffffa0";
  c.beginPath();
  c.arc(x - r * 0.3, y - r * 0.35, r * 0.24, 0, PI * 2);
  c.fill();
};
const dots = (c, x, y, n, r = 9) => {
  c.fillStyle = "#1b1a1f";
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.arc(x + (i - (n - 1) / 2) * r * 2.9, y, r, 0, PI * 2);
    c.fill();
  }
};
const cable = (c, x, y, h, color, width = 15) => {
  for (const [w, paintIt] of [[width + 9, "#1b1a1f"], [width, color]]) {
    c.strokeStyle = paintIt;
    c.lineWidth = w;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x, y - h / 2);
    c.bezierCurveTo(x + 9, y - h / 6, x - 9, y + h / 6, x, y + h / 2);
    c.stroke();
  }
};
const arrow = (c, x, y, up, size = 44) => {
  const s = up ? -1 : 1;
  c.fillStyle = "#1b1a1f";
  c.beginPath();
  c.moveTo(x, y + s * size);
  c.lineTo(x + size * 0.85, y);
  c.lineTo(x + size * 0.36, y);
  c.lineTo(x + size * 0.36, y - s * size * 0.8);
  c.lineTo(x - size * 0.36, y - s * size * 0.8);
  c.lineTo(x - size * 0.36, y);
  c.lineTo(x - size * 0.85, y);
  c.fill();
};
/** A table with lines. `cell(row, column, x, y)` draws what is inside; row and column 0 are the headings. */
function grid(c, rows, columns, top, bottom, cell) {
  const [left, right] = [50, PW - 50];
  const [w, h] = [(right - left) / columns, (bottom - top) / rows];
  c.fillStyle = "#b98a4a45";
  c.fillRect(left, top, right - left, h);
  c.fillRect(left, top, w, bottom - top);
  c.strokeStyle = "#1b1a1f";
  c.lineWidth = 5;
  for (let i = 0; i <= rows; i++) c.strokeRect(left, top, right - left, i * h);
  for (let i = 0; i <= columns; i++) c.strokeRect(left, top, i * w, bottom - top);
  for (let r = 0; r < rows; r++) for (let k = 0; k < columns; k++) cell(r, k, left + (k + 0.5) * w, top + (r + 0.5) * h);
}
const lines = (c, words, y, size = 40) => words.forEach((one, i) => text(c, one, PW / 2, y + i * size * 1.25, size));

/** Each kind of part has a left page that explains it and a right page with the table. */
const PAGES = {
  cables: (rows) => [(c) => {
    text(c, "CABLES", PW / 2, 90, 88, "#d8392b");
    ["#c8c0ad", "#c8c0ad", "#c8c0ad"].forEach((color, i) => cable(c, 230 + i * 70, 300, 210, color, 22));
    light(c, 470, 250, "yellow", 40);
    lines(c, ["How many cables?", "What colour is the lamp?", "", "The table shows the colour", "of the cable to cut."], 500);
  }, (c) => {
    grid(c, 5, 4, 60, PH - 60, (r, k, x, y) => {
      if (!r && k) [...Array(k + 2)].forEach((_, i) => cable(c, x + (i - (k + 1) / 2) * 23, y, 80, "#c8c0ad", 9));
      if (r && !k) light(c, x, y, rows[r - 1].lamp);
      if (r && k) cable(c, x, y, 90, SHOW[rows[r - 1].cut[k - 1]], 26);
    });
  }],
  levers: (rows) => [(c) => {
    text(c, "LEVERS", PW / 2, 90, 88, "#d8392b");
    [true, false, true, false].forEach((up, i) => {
      const x = 170 + i * 100;
      c.strokeStyle = "#1b1a1f";
      c.lineWidth = 12;
      c.beginPath();
      c.moveTo(x, 270);
      c.lineTo(x, up ? 200 : 340);
      c.stroke();
      c.fillStyle = "#c8c0ad";
      c.beginPath();
      c.arc(x, up ? 190 : 350, 28, 0, PI * 2);
      c.fill();
      c.lineWidth = 6;
      c.stroke();
      dots(c, x, 410, 1 + (i % 2), 8);
    });
    lines(c, ["What colour is the lever?", "One bump or two?", "", "Put all four up or down,", "then press the button."], 520);
  }, (c) => {
    grid(c, 5, 3, 60, PH - 60, (r, k, x, y) => {
      if (!r && k) dots(c, x, y, k, 15);
      if (r && !k) light(c, x, y, rows[r - 1].color);
      if (r && k) arrow(c, x, y, rows[r - 1].up[k - 1]);
    });
  }],
  dial: (rows) => [(c) => {
    text(c, "DIAL", PW / 2, 90, 88, "#d8392b");
    c.lineWidth = 7;
    c.strokeStyle = "#1b1a1f";
    c.beginPath();
    c.arc(PW / 2, 290, 78, 0, PI * 2);
    c.stroke();
    for (let n = 1; n <= 5; n++) text(c, String(n), PW / 2 + sin((n - 3) * 0.95) * 118, 290 - cos((n - 3) * 0.95) * 118, 46);
    c.lineWidth = 16;
    c.beginPath();
    c.moveTo(PW / 2, 290);
    c.lineTo(PW / 2, 232);
    c.stroke();
    lines(c, ["What colour is the lamp?", "How many bumps", "are on the plate?", "", "Turn it to the number,", "then press the button."], 480);
  }, (c) => {
    grid(c, 5, 4, 60, PH - 60, (r, k, x, y) => {
      if (!r && k) dots(c, x, y, k, 13);
      if (r && !k) light(c, x, y, rows[r - 1].lamp);
      if (r && k) text(c, String(rows[r - 1].to[k - 1]), x, y + 4, 92);
    });
  }],
  keypad: (symbols) => [(c) => {
    text(c, "KEYPAD", PW / 2, 90, 88, "#d8392b");
    for (let i = 0; i < 4; i++) {
      c.lineWidth = 7;
      c.strokeStyle = "#1b1a1f";
      c.beginPath();
      c.roundRect(200 + (i % 2) * 125, 170 + Math.floor(i / 2) * 125, 112, 112, 18);
      c.stroke();
    }
    lines(c, ["Four of these are", "on the keys.", "", "Press them in this order.", "Start at the top left."], 510);
  }, (c) => {
    symbols.forEach((n, i) => {
      const [x, y] = [180 + (i % 2) * 280, 150 + Math.floor(i / 2) * 187];
      drawSymbol(c, n, x + 26, y, 128);
      text(c, `${i + 1}.`, x - 84, y, 46, "#d8392b");
    });
  }],
};

/** The book. Its back and rings are there for everyone, what is inside only for Mute. */
export class Book {
  constructor() {
    this.group = new THREE.Group();
    const cover = felt("#c98f2c", { sheen: 0.35 });
    const paper = paint("#e8d8b4", { roughness: 1 });
    this.pages = [-1, 1].map((s) => {
      const half = new THREE.Group();
      put(half, rounded(0.27, 0.36, 0.012, 0.005), cover, s * 0.138, 0, -0.008);
      put(half, rounded(0.25, 0.335, 0.012, 0.004), paper, s * 0.134, 0, 0.002);
      const print = canvasTexture(PW, PH);
      const page = put(half, new THREE.PlaneGeometry(0.245, 0.329), new THREE.MeshStandardMaterial({ map: print.texture, roughness: 1, emissive: "#fff3dd", emissiveMap: print.texture, emissiveIntensity: 0.3 }), s * 0.134, 0, 0.0092);
      page.castShadow = page.receiveShadow = false; // The shadow of the lid would change the colours in the tables.
      page.userData.turn = s;
      half.rotation.y = -s * 0.14;
      this.group.add(half);
      const back = canvasTexture(256, 340, (c) => {
        c.fillStyle = "#cf9634";
        c.fillRect(0, 0, 256, 340);
        for (let i = 0; i < 1600; i++) {
          c.fillStyle = i % 2 ? "#ffffff14" : "#3a1c0018";
          c.fillRect(Math.random() * 256, Math.random() * 340, i % 3 ? 5 : 1, i % 3 ? 1 : 5);
        }
        // Rubbed white along the edges
        c.strokeStyle = "#fbe6b8";
        for (let i = 0; i < 26; i++) {
          c.globalAlpha = Math.random() * 0.7;
          c.lineWidth = 1 + Math.random() * 4;
          const [at, long] = [Math.random() * 300, 10 + Math.random() * 40];
          c.beginPath();
          c.moveTo(i % 2 ? at : i % 4 ? 2 : 254, i % 2 ? (i % 3 ? 2 : 338) : at);
          c.lineTo(i % 2 ? at + long : i % 4 ? 2 : 254, i % 2 ? (i % 3 ? 2 : 338) : at + long);
          c.stroke();
        }
        c.globalAlpha = 1;
        if (s < 0) {
          text(c, "BOMB", 128, 120, 74, "#7a3b12");
          text(c, "MANUAL", 128, 190, 56, "#7a3b12");
        } else {
          c.fillStyle = "#26262d";
          c.beginPath();
          c.arc(128, 180, 62, 0, PI * 2);
          c.fill();
          c.strokeStyle = "#7a3b12";
          c.lineWidth = 9;
          c.beginPath();
          c.moveTo(160, 122);
          c.quadraticCurveTo(180, 80, 212, 96);
          c.stroke();
        }
      });
      put(half, new THREE.PlaneGeometry(0.25, 0.335).rotateY(PI), new THREE.MeshStandardMaterial({ map: back.texture, roughness: 0.6 }), s * 0.138, 0, -0.0145);
      return { ...print, page };
    });
    // One wire winds through all the holes.
    const TURNS = 17;
    const wire = Array.from({ length: TURNS * 12 + 1 }, (_, i) => {
      const a = (i / 12) * 2 * PI;
      return [cos(a) * 0.0165, (i / (TURNS * 12) - 0.5) * 0.315, sin(a) * 0.0135 + 0.004];
    });
    put(this.group, pipe(wire, 0.0021, 6, TURNS * 14), paint("#dfe6ea", { metalness: 1, roughness: 0.16 }));
    this.index = 0;
    this.print();
  }
  load(manual) {
    this.spreads = Object.entries(manual ?? {}).map(([kind, rows]) => PAGES[kind](rows));
    this.index = 0;
    this.print();
  }
  turn(by) {
    const count = this.spreads?.length ?? 0;
    if (count < 2) return;
    this.index = (this.index + by + count) % count;
    this.print();
  }
  print() {
    this.pages.forEach(({ brush, texture }, i) => {
      brush.drawImage(oldPaper(), 0, 0);
      // The holes for the wire, and the shade in the fold
      const fold = i ? 0 : PW;
      const shade = brush.createLinearGradient(fold, 0, i ? 90 : PW - 90, 0);
      shade.addColorStop(0, "rgb(60 32 8 / 0.5)");
      shade.addColorStop(1, "rgb(60 32 8 / 0)");
      brush.fillStyle = shade;
      brush.fillRect(0, 0, PW, PH);
      brush.fillStyle = "#2a1a0d";
      for (let n = 0; n < 17; n++) brush.fillRect(i ? 12 : PW - 26, 32 + n * 48.4, 14, 20);
      this.spreads?.[this.index]?.[i](brush);
      if (this.spreads?.length > 1) text(brush, i ? "next page ›" : "‹ page before", i ? PW - 40 : 40, PH - 26, 28, "#9b8a63", i ? "right" : "left");
      texture.needsUpdate = true;
    });
  }
}
