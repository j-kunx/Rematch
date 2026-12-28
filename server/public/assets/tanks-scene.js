import { bust, skinOf } from "./character.js";
import { boomSound, dirtSound, popSound, shotSound, thudSound } from "./tanks-sounds.js";
import { picture, sprite, WEAPONS } from "./tanks-weapons.js";

// Draws the battlefield and plays back what the server says has happened.
// Lengths are the server's: points of the terrain, y counts down. The tank has to look like in server/src/tanks/physics.ts.
const PIVOT = 17;
const BARREL = 24;
const GRAVITY = 300;
const FASTEST = 720;
/** Between two points of a path, in ms. */
const SAMPLE = 1000 / 30;
/** Pixels of the terrain picture for each point. */
const FINE = 2;
const ROCK = 16;

const INK = "#26272b";
const TEAMS = ["#e2513a", "#4a7fe8", "#f2c53d", "#4fb35a"];
/** Used when two people have the same skin. */
const SPARE = ["#ff5a4d", "#3f6fe0", "#2fae5f", "#ffffff", "#8c4fd6", "#e8d44a", "#1fb3b3", "#ff8fc4", "#b0703c", "#9aa0ad", "#c6ef4f", "#ff9d2e"];

const LOOKS = [
  { sky: "#9fd6ee", far: "#86c3dd", near: "#79b48f", sun: "#fff3c2", cloud: "#eaf7fb", top: "#7cc04b", rim: "#5a9a34", soil: "#9a6b43", deep: "#855a37", spot: "#b3825a", rock: "#5d6069", text: INK },
  { sky: "#f7d9a0", far: "#eabf7f", near: "#d99e62", sun: "#fff6dc", cloud: "#fdeccb", top: "#f0c063", rim: "#d79f43", soil: "#cf8d4a", deep: "#b87639", spot: "#e2a765", rock: "#7a5547", text: INK },
  { sky: "#c4dcf2", far: "#a9c6e4", near: "#8fb0d4", sun: "#ffffff", cloud: "#f1f7fd", top: "#ffffff", rim: "#d5e3f1", soil: "#7d8ba6", deep: "#6b7893", spot: "#94a2bc", rock: "#4d566b", text: INK },
  { sky: "#2f3458", far: "#3d4470", near: "#4a4f7d", sun: "#f3eed8", cloud: "#474d7c", top: "#a07fd0", rim: "#7d5fae", soil: "#5b4a78", deep: "#4c3d66", spot: "#6d5a8d", rock: "#292c48", text: "#f6f6f4" },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const mix = (from, to, part) => from + (to - from) * part;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** The same ground as on the server, one byte per point. */
class Ground {
  constructor({ width, height, now }) {
    this.width = width;
    this.height = height;
    this.cells = new Uint8Array(width * height);
    now.forEach((runs, x) => {
      for (let i = 0; i < runs.length; i += 2) for (let y = runs[i]; y < runs[i + 1]; y++) this.cells[y * width + x] = 1;
    });
  }
  solid(x, y) {
    [x, y] = [clamp(Math.round(x), 0, this.width - 1), Math.round(y)];
    return y >= this.height || (y >= 0 && this.cells[y * this.width + x] === 1);
  }
  circle(cx, cy, r, value) {
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(this.height - ROCK - 1, Math.floor(cy + r)); y++) {
      const half = Math.sqrt(r * r - (y - cy) ** 2);
      const [from, to] = [Math.max(0, Math.ceil(cx - half)), Math.min(this.width - 1, Math.floor(cx + half))];
      if (from <= to) this.cells.fill(value, y * this.width + from, y * this.width + to + 1);
    }
  }
  /** The way a tank leans, in radians. */
  lean(x, y) {
    const top = (at) => {
      let row = y - 14;
      while (row < y + 14 && !this.solid(at, row)) row++;
      return row;
    };
    return clamp(Math.atan2(top(x + 11) - top(x - 11), 22), -0.8, 0.8);
  }
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function createScene(canvas) {
  const ctx = canvas.getContext("2d");
  let look = LOOKS[0];
  let ground;
  let land; // The terrain as a picture
  let edges = [0, 0]; // How high the ground is at both ends, to go on beside the field
  let state;
  let film;
  let shake = 0;
  const views = new Map(); // What is shown of each tank. It follows the server's state, but not during a film.
  const bits = []; // Smoke, dirt and numbers
  const sprites = Object.fromEntries(Object.keys(WEAPONS).map((id) => [id, sprite(picture(id), 72)]));
  const faces = new Map();
  /** aim: what to show around your tank while you aim. */
  const scene = { aim: undefined, wide: false, small: false };

  // --- Camera ---
  const camera = { x: 0, scale: 1, to: 0, size: { width: 1, height: 1 }, free: false };
  const fit = () => (ground ? Math.min(camera.size.width / ground.width, camera.size.height / (ground.height * 0.97)) : 1);
  const wanted = () => (scene.small && !scene.wide ? Math.max(fit(), Math.min(0.78, camera.size.height / ground.height)) : fit());
  /** Where the lowest row is on the screen. Tall screens show some rock below. */
  const floor = () => camera.size.height - clamp((camera.size.height - ground.height * camera.scale) * 0.3, 0, 90);
  const toScreen = (x, y) => [(x - camera.x) * camera.scale, floor() + (y - ground.height) * camera.scale];
  const limit = (x) => {
    const seen = camera.size.width / camera.scale;
    return seen >= ground.width ? (ground.width - seen) / 2 : clamp(x, 0, ground.width - seen);
  };
  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width) return;
    camera.size = { width, height };
    const dense = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(width * dense);
    canvas.height = Math.round(height * dense);
    scene.small = width < 800;
    if (ground) Object.assign(camera, { scale: wanted() }, { x: limit(camera.to) });
  }
  new ResizeObserver(resize).observe(canvas);

  // --- Terrain ---
  scene.setField = (field) => {
    ground = new Ground(field);
    look = LOOKS[field.look] ?? LOOKS[0];
    film = undefined;
    bits.length = 0;
    const { width, height, first } = field;
    const plain = document.createElement("canvas");
    [plain.width, plain.height] = [width, height];
    const image = plain.getContext("2d").createImageData(width, height);
    const colors = Object.fromEntries(["top", "rim", "soil", "deep", "spot", "rock"].map((name) => [name, rgb(look[name])]));
    first.forEach((runs, x) => {
      let run = 0;
      for (let y = 0; y < height; y++) {
        if (!ground.cells[y * width + x]) continue;
        while (run < runs.length && y >= runs[run + 1]) run += 2;
        const deep = run < runs.length && y >= runs[run] ? y - runs[run] : undefined;
        const color = y >= height - ROCK ? colors.rock
          : deep === undefined ? colors.spot // Dirt that somebody put there
          : deep < 7 ? colors.top
          : deep < 10 ? colors.rim
          : deep > 70 + 9 * Math.sin(x / 37) + 5 * Math.sin(x / 13) ? colors.deep : colors.soil;
        image.data.set([...color, 255], (y * width + x) * 4);
      }
    });
    plain.getContext("2d").putImageData(image, 0, 0);
    land = document.createElement("canvas");
    [land.width, land.height] = [width * FINE, height * FINE];
    const paint = land.getContext("2d");
    paint.imageSmoothingQuality = "high";
    paint.drawImage(plain, 0, 0, land.width, land.height);
    paint.scale(FINE, FINE);
    // Pebbles, always in the same places
    paint.globalCompositeOperation = "source-atop";
    paint.fillStyle = look.spot;
    for (let i = 0; i < width / 11; i++) {
      const [x, y, size] = [(i * 397.3) % width, (i * 211.7) % height, 2.5 + (i % 4)];
      if (y < first[Math.floor(x)][0] + 20 || y > height - ROCK - 8) continue;
      paint.beginPath();
      paint.ellipse(x, y, size * 1.3, size * 0.8, i, 0, 7);
      paint.fill();
    }
    paint.globalCompositeOperation = "source-over";
    edges = [first[0], first[width - 1]].map((runs) => runs.at(-2));
    resize();
    camera.x = limit(camera.to);
  };
  function dig(x, y, r, value) {
    ground.circle(x, y, r, value);
    const paint = land.getContext("2d");
    const round = (radius) => {
      paint.beginPath();
      paint.arc(x + 0.5, y + 0.5, radius, 0, 7);
    };
    paint.save();
    paint.beginPath();
    paint.rect(0, 0, ground.width, ground.height - ROCK);
    paint.clip();
    if (value) {
      paint.fillStyle = look.spot;
      round(r);
      paint.fill();
    } else {
      // A burnt edge, only where there is ground
      paint.globalCompositeOperation = "source-atop";
      paint.strokeStyle = look.deep;
      paint.lineWidth = 8;
      round(r);
      paint.stroke();
      paint.globalCompositeOperation = "destination-out";
      round(r);
      paint.fill();
    }
    paint.restore();
  }

  // --- State ---
  function colorsOf(tanks, people) {
    const used = new Set();
    return tanks.map(({ team, crew }) => {
      if (team >= 0) return TEAMS[team];
      const person = people.get(crew[0]);
      let color = person && skinOf(person.avatar);
      if (!color || used.has(color)) color = SPARE.find((one) => !used.has(one));
      used.add(color);
      return color;
    });
  }
  const face = (avatar) => {
    const key = String(avatar);
    if (!faces.has(key)) faces.set(key, sprite(bust(avatar), 160));
    return faces.get(key);
  };
  function sync() {
    for (const tank of state.tanks) {
      const view = views.get(tank.id);
      Object.assign(view, { toX: tank.x, toY: tank.y, hp: tank.hp, shield: tank.shield, gone: !tank.hp });
    }
  }
  scene.setState = (next) => {
    const fresh = !state || state.tanks.length !== next.tanks.length;
    const turned = state?.turn !== next.turn || state?.phase !== next.phase;
    state = next;
    if (fresh) views.clear();
    const people = new Map(next.players.map((player) => [player.id, player]));
    const colors = fresh ? colorsOf(next.tanks, people) : [];
    next.tanks.forEach((tank, i) => {
      if (!views.has(tank.id)) views.set(tank.id, { x: tank.x, y: tank.y, angle: tank.angle, bar: tank.hp, color: colors[i], lean: 0 });
      const view = views.get(tank.id);
      const person = people.get(tank.gunner) ?? people.get(tank.crew[0]);
      if (person) Object.assign(view, { name: person.name, face: face(person.avatar) });
      Object.assign(view, { max: tank.max, aim: tank.angle, locked: tank.locked && next.phase === "aim", id: tank.id });
    });
    if (film && next.phase !== "fly") finish();
    if (!film) sync();
    if (turned && !film) camera.free = false;
    if (fresh) for (const view of views.values()) [view.x, view.y] = [view.toX, view.toY];
  };
  scene.moved = ({ tank, x, y, hp }) => {
    const view = views.get(tank);
    if (view && !film) Object.assign(view, { toX: x, toY: y, hp });
  };
  scene.setAngle = (tank, angle) => {
    const view = views.get(tank);
    if (view) view.aim = angle;
  };
  scene.colorOf = (tank) => views.get(tank)?.color;
  /** Where a tank's barrel turns, on the screen. */
  scene.pivot = (tank) => {
    const view = views.get(tank);
    return view && ground && toScreen(view.x, view.y - PIVOT);
  };
  /** Pulling this far is full power. */
  scene.reach = () => Math.min(230, camera.size.width * 0.42, camera.size.height * 0.45);
  scene.pan = (pixels) => {
    camera.free = true;
    camera.x = camera.to = limit(camera.x - pixels / camera.scale);
  };
  scene.canPan = () => ground && camera.size.width / camera.scale < ground.width - 1;
  scene.zoom = () => {
    scene.wide = !scene.wide;
    camera.free = false;
  };
  scene.busy = () => Boolean(film);

  // --- Playing back ---
  scene.play = (data) => {
    if (!ground || !state) return;
    if (film) finish();
    film = { data, start: performance.now(), digs: 0, booms: 0, hits: 0, dead: 0, flown: new Set(), jumped: new Set() };
    camera.free = false;
    scene.aim = undefined;
  };
  function finish() {
    advance(Infinity);
    film = undefined;
    if (state) sync();
  }
  const pointAt = (path, time) => {
    const last = path.length / 2 - 1;
    const at = clamp(time / SAMPLE, 0, last);
    const i = Math.min(last - 1, Math.floor(at));
    if (last < 1) return [path[0], path[1], 0];
    const [x, y, nx, ny] = path.slice(i * 2, i * 2 + 4);
    return [mix(x, nx, at - i), mix(y, ny, at - i), Math.atan2(ny - y, nx - x)];
  };
  /** Does everything that happens up to this moment. */
  function advance(time) {
    const { digs, booms, hits, dead, moves, flights } = film.data;
    const live = Number.isFinite(time);
    for (; film.digs < digs.length && digs[film.digs] <= time; film.digs += 5) {
      const [, x, y, r, value] = digs.slice(film.digs, film.digs + 5);
      dig(x, y, r, value);
      if (!live) continue;
      if (value) {
        dirtSound();
        crumbs(x, y, 14, look.spot);
      } else if (r === 9 && Math.random() < 0.6) crumbs(x, y, 1, look.soil);
    }
    for (const flight of flights) {
      if (film.flown.has(flight) || flight.at > time) continue;
      film.flown.add(flight);
      if (!live) continue;
      if (flight.weapon !== "crumb") shotSound();
      for (let i = 0; i < 4; i++) smoke(flight.path[0], flight.path[1], 5, "#ffffff");
    }
    for (; film.booms < booms.length && booms[film.booms].at <= time; film.booms++) {
      const { x, y, r } = booms[film.booms];
      if (live) blast(x, y, r);
    }
    for (; film.hits < hits.length && hits[film.hits].at <= time; film.hits++) {
      const { tank, damage, hp, shield } = hits[film.hits];
      const view = views.get(tank);
      if (live && shield > (view.shield ?? 0)) popSound();
      if (live && (damage || shield < view.shield)) {
        view.hurt = performance.now();
        bits.push({ kind: "text", text: damage ? `-${damage}` : "Caught", x: view.x, y: view.y - 58, vx: 0, vy: -26, born: performance.now(), life: 1500, color: damage ? "#ffffff" : "#ffe08a" });
      }
      Object.assign(view, { hp, shield });
    }
    for (const move of moves) {
      if (move.at > time) continue;
      const view = views.get(move.tank);
      const length = (move.path.length / 2 - 1) * SAMPLE;
      const [x, y] = pointAt(move.path, live ? time - move.at : length);
      if (live && !film.jumped.has(move)) {
        film.jumped.add(move);
        if (move.jump) {
          popSound();
          for (const [px, py] of [[view.x, view.y - 12], [x, y - 12]]) for (let i = 0; i < 9; i++) smoke(px, py, 14, "#ffffff");
        }
      }
      if (live && time - move.at >= length && time - move.at < length + 40 && move.path.at(-1) - move.path[1] > 25) thudSound();
      Object.assign(view, { x, y, toX: x, toY: y });
    }
    for (; film.dead < dead.length && dead[film.dead].at <= time; film.dead++) {
      const view = views.get(dead[film.dead].tank);
      view.gone = true;
      // The driver is thrown out, and is fine
      if (live) bits.push({ kind: "face", face: view.face, x: view.x, y: view.y - 24, vx: (Math.random() - 0.5) * 120, vy: -330, spin: (Math.random() - 0.5) * 9, born: performance.now(), life: 3500, fall: true });
    }
  }
  const smoke = (x, y, size, color) =>
    bits.push({ kind: "dot", x, y, vx: (Math.random() - 0.5) * size * 6, vy: (Math.random() - 0.7) * size * 5, r: size * (0.6 + Math.random() * 0.6), grow: size, born: performance.now(), life: 350 + Math.random() * 350, color });
  const crumbs = (x, y, count, color) => {
    for (let i = 0; i < count; i++) {
      const [angle, speed] = [-Math.PI * (0.1 + Math.random() * 0.8), 90 + Math.random() * 220];
      bits.push({ kind: "dot", x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 1.5 + Math.random() * 3, grow: 0, born: performance.now(), life: 900 + Math.random() * 500, color, fall: true });
    }
  };
  function blast(x, y, r) {
    boomSound(r);
    if (!calm.matches) shake = Math.max(shake, r / 9);
    bits.push({ kind: "blast", x, y, r, vx: 0, vy: 0, born: performance.now(), life: 260 + r * 4 });
    crumbs(x, y, calm.matches ? 3 : Math.round(r / 4), look.soil);
    for (let i = 0; i < r / 7; i++) smoke(x + (Math.random() - 0.5) * r, y + (Math.random() - 0.5) * r, r / 4, i % 2 ? "#8b8d95" : "#d3d4d8");
  }

  // --- Drawing ---
  const circle = (x, y, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, 7);
    ctx.fill();
  };
  let drift = 0;
  function drawSky() {
    const { width, height } = camera.size;
    ctx.fillStyle = look.sky;
    ctx.fillRect(0, 0, width, height);
    const unit = Math.max(width / 1200, 0.55);
    const base = floor();
    circle(width * 0.8, base - 400 * unit, 38 * unit, look.sun);
    if (look === LOOKS[3]) for (let i = 0; i < 40; i++) circle(((i * 397) % 1000) / 1000 * width, ((i * 251) % 600) / 600 * height * 0.6, 1.2 + (i % 3) * 0.4, "#d9d6f2");
    // The clouds go with the wind
    for (let i = 0; i < 5; i++) {
      const room = width + 260 * unit;
      const x = (((i * room) / 5 + drift * unit * (0.7 + (i % 3) * 0.25)) % room + room) % room - 130 * unit;
      const y = base - (330 + ((i * 83) % 150)) * unit;
      ctx.fillStyle = look.cloud;
      ctx.beginPath();
      for (const [dx, dy, r] of [[-34, 6, 18], [-8, -6, 26], [24, 2, 21], [46, 9, 13]]) {
        ctx.moveTo(x + (dx + r) * unit, y + dy * unit);
        ctx.arc(x + dx * unit, y + dy * unit, r * unit, 0, 7);
      }
      ctx.fill();
    }
    for (const [color, high, wave, slow] of [[look.far, 250, 210, 0.12], [look.near, 175, 150, 0.25]]) {
      const from = camera.x * camera.scale * slow;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width + 12; x += 12) {
        const at = (x + from) / unit / wave;
        ctx.lineTo(x, base - (high + 46 * Math.sin(at) + 24 * Math.sin(at * 2.3 + 1)) * unit);
      }
      ctx.lineTo(width, height);
      ctx.fill();
    }
  }
  function drawLand() {
    const { width, height } = camera.size;
    const [left, top] = toScreen(0, 0);
    const right = left + ground.width * camera.scale;
    // The ground goes on beside and below the field
    edges.forEach((edge, i) => {
      const [x, wide] = i ? [right - 1, width - right + 1] : [0, left + 1];
      if (wide <= 1) return;
      const y = top + edge * camera.scale;
      ctx.fillStyle = look.top;
      ctx.fillRect(x, y, wide, height);
      ctx.fillStyle = look.deep;
      ctx.fillRect(x, y + 7 * camera.scale, wide, height);
    });
    ctx.fillStyle = look.rock;
    ctx.fillRect(0, top + (ground.height - ROCK) * camera.scale + 1, width, height);
    ctx.drawImage(land, left, top, ground.width * camera.scale, ground.height * camera.scale);
  }
  function drawTank(view, now) {
    const color = view.color;
    ctx.save();
    ctx.translate(view.x, view.y);
    // The barrel does not lean, so that the angle is true
    const angle = (view.angle * Math.PI) / 180;
    ctx.lineCap = "round";
    for (const [style, wide] of [[INK, 8.5], [color, 5]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(0, -PIVOT);
      ctx.lineTo(Math.cos(angle) * (BARREL - 2), -PIVOT - Math.sin(angle) * (BARREL - 2));
      ctx.stroke();
    }
    ctx.rotate(view.lean);
    const jolt = now - (view.hurt ?? 0) < 300 && !calm.matches ? Math.sin(now / 18) * 2 : 0;
    if (view.face) ctx.drawImage(view.face, -15 + jolt, -46, 30, 30);
    const part = (d, fill) => {
      const path = new Path2D(d);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.stroke(path);
      ctx.fillStyle = fill;
      ctx.fill(path);
    };
    part("M-12-13q0-9 12-9t12 9z", color);
    part("M-20-9q1-6 7-6h26q6 0 7 6l-2 4h-36z", color);
    ctx.fillStyle = "#0000002e";
    ctx.fillRect(-18, -9, 36, 3);
    part("M-15-8h30a4.500 4.500 0 0 1 0 9h-30a4.500 4.500 0 0 1 0-9z", "#4b4e57");
    for (const x of [-13, -4.5, 4.5, 13]) circle(x, -3.5, 2.7, "#a9acb6");
    if (view.shield) {
      ctx.rotate(-view.lean);
      ctx.drawImage(sprites.umbrella, -34, -78, 68, 60);
    }
    ctx.restore();
  }
  /** Names and health, in pixels so that they stay readable. */
  function drawLabels(now) {
    const shown = [...views.values()].filter(({ gone }) => !gone).sort((a, b) => a.x - b.x);
    const boxes = [];
    ctx.textAlign = "center";
    ctx.font = "700 14px Schibsted, sans-serif";
    for (const view of shown) {
      const [middle, top] = toScreen(view.x, view.y - (view.shield ? 78 : 49));
      // The whole field on a phone has no room for names
      const tiny = camera.scale < 0.4;
      let text = tiny ? "" : view.name ?? "";
      const own = view.id === state.mine?.tank;
      const current = state.phase === "aim" && state.current === view.id;
      while (ctx.measureText(text).width > 104) text = `${text.replace("…", "").slice(0, -1)}…`;
      const half = tiny ? 13 : Math.max(26, ctx.measureText(text).width / 2 + 7) + (view.locked ? 10 : 0);
      // At the edge of the field a label moves inwards. On a small screen it leaves with its tank.
      const x = middle > -20 && middle < camera.size.width + 20 ? clamp(middle, half + 4, camera.size.width - half - 4) : middle;
      const high = tiny ? 11 : 31;
      let y = top - 10;
      for (const box of boxes) if (Math.abs(box.x - x) < box.half + half + 2 && Math.abs(box.y - y) < high + 3) y = box.y - high - 4;
      boxes.push({ x, y, half });
      ctx.fillStyle = "#26272bd9";
      ctx.beginPath();
      ctx.roundRect(x - half, y + 6 - high, half * 2, high, tiny ? 3 : 6);
      ctx.fill();
      if (own || current) {
        ctx.strokeStyle = current ? "#ffd04d" : "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, x - (view.locked ? 9 : 0), y - 10);
      if (view.locked && !tiny) {
        ctx.strokeStyle = "#8ee06a";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x + half - 19, y - 15);
        ctx.lineTo(x + half - 15, y - 11);
        ctx.lineTo(x + half - 8, y - 19);
        ctx.stroke();
      }
      const wide = half * 2 - (tiny ? 6 : 12);
      const part = clamp(view.bar / view.max, 0, 1);
      ctx.fillStyle = "#62656f";
      ctx.fillRect(x - wide / 2, y - 3, wide, 5);
      ctx.fillStyle = part > 0.5 ? "#7ed957" : part > 0.25 ? "#ffd04d" : "#ff6a55";
      ctx.fillRect(x - wide / 2, y - 3, wide * part, 5);
      if (own && !tiny && scene.aim && !calm.matches && now % 1600 < 800) {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(x - 7, y - 40);
        ctx.lineTo(x + 7, y - 40);
        ctx.lineTo(x, y - 31);
        ctx.fill();
      }
    }
  }
  function drawAim() {
    const view = scene.aim && views.get(scene.aim.tank);
    if (!view || view.gone) return;
    const { angle, power, weapon, pulling } = scene.aim;
    if (weapon === "umbrella") return;
    const [x, y] = toScreen(view.x, view.y - PIVOT);
    const turn = (-angle * Math.PI) / 180;
    const reach = scene.reach();
    const length = (reach * power) / 100;
    if (pulling) {
      ctx.fillStyle = "#ffffff26";
      ctx.beginPath();
      ctx.arc(x, y, reach, 0, 7);
      ctx.fill();
    }
    // The longer the wedge, the harder the shot
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    const start = BARREL * camera.scale;
    if (length > start) {
      ctx.fillStyle = "#ffffff59";
      ctx.beginPath();
      ctx.moveTo(start, 0);
      ctx.arc(0, 0, length, -0.09, 0.09);
      ctx.fill();
    }
    ctx.restore();
    // Only how the shot begins. The rest is up to you.
    const speed = weapon === "needle" ? 1000 : (power / 100) * FASTEST;
    const [vx, vy] = [Math.cos(turn) * speed, Math.sin(turn) * speed];
    const wind = weapon === "needle" ? 0 : (state.wind / 100) * state.windForce;
    const pull = weapon === "needle" ? 0 : GRAVITY;
    for (let i = 1; i <= 7; i++) {
      const t = i * 0.055;
      const [px, py] = toScreen(view.x + Math.cos(turn) * BARREL + vx * t + (wind * t * t) / 2, view.y - PIVOT + Math.sin(turn) * BARREL + vy * t + (pull * t * t) / 2);
      circle(px, py, 4.6 - i * 0.3, INK);
      circle(px, py, 3.2 - i * 0.3, "#ffffff");
    }
  }
  function drawFlights(time) {
    for (const flight of film.data.flights) {
      const { weapon, at, until, path } = flight;
      if (time < at || time > until) continue;
      const [x, y, angle] = pointAt(path, time - at);
      const [, top] = toScreen(x, y);
      if (top < -10) {
        // Too high to see: an arrow says where
        const [px] = toScreen(x, y);
        ctx.save();
        ctx.setTransform(canvas.width / camera.size.width, 0, 0, canvas.width / camera.size.width, 0, 0);
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, 6);
        ctx.lineTo(px + 9, 20);
        ctx.lineTo(px - 9, 20);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.restore();
        continue;
      }
      const size = weapon === "fat" ? 34 : weapon === "crumb" ? 14 : 24;
      ctx.save();
      ctx.translate(x, y - (weapon === "bowl" ? 8 : 0));
      const back = Math.abs(angle) > Math.PI / 2;
      // Things with an up side are mirrored, not turned over
      if (weapon === "van" || weapon === "pigeon" || weapon === "mole") {
        ctx.scale(back ? -1 : 1, 1);
        ctx.rotate(back ? Math.PI - angle : angle);
      } else if (["bounce", "bowl", "popcorn", "dirt", "crumb"].includes(weapon)) ctx.rotate(((time - at) / 130) * (back ? -1 : 1));
      else ctx.rotate(angle);
      ctx.drawImage(sprites[weapon], -size / 2, -size / 2, size, size);
      ctx.restore();
      if (weapon !== "crumb" && !calm.matches && Math.random() < 0.35) bits.push({ kind: "dot", x, y, vx: 0, vy: 0, r: 2.6, grow: 0, born: performance.now(), life: 420, color: "#ffffff" });
    }
  }
  function drawBits(now, passed) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const bit = bits[i];
      const age = (now - bit.born) / bit.life;
      if (age >= 1) {
        bits.splice(i, 1);
        continue;
      }
      if (bit.fall) bit.vy += 420 * passed;
      bit.x += bit.vx * passed;
      bit.y += bit.vy * passed;
      if (bit.kind === "dot") circle(bit.x, bit.y, (bit.r + bit.grow * age) * (1 - age ** 3), bit.color);
      else if (bit.kind === "blast") {
        const size = bit.r * Math.min(1, age * 4);
        const out = Math.max(0, (age - 0.35) / 0.65);
        for (const [part, color] of [[1.08, "#ff7a2e"], [0.8, "#ffd04d"], [0.5, "#fffdf0"]]) circle(bit.x, bit.y, size * part * (1 - out), color);
      } else if (bit.kind === "face") {
        ctx.save();
        ctx.translate(bit.x, bit.y);
        ctx.rotate(bit.spin * age * (bit.life / 1000));
        if (bit.face) ctx.drawImage(bit.face, -17, -17, 34, 34);
        ctx.restore();
      } else {
        ctx.globalAlpha = Math.min(1, (1 - age) * 3);
        ctx.font = `${22 / Math.max(0.7, camera.scale)}px Bagel, sans-serif`;
        ctx.textAlign = "center";
        ctx.lineJoin = "round";
        ctx.lineWidth = 5;
        ctx.strokeStyle = INK;
        ctx.strokeText(bit.text, bit.x, bit.y);
        ctx.fillStyle = bit.color;
        ctx.fillText(bit.text, bit.x, bit.y);
        ctx.globalAlpha = 1;
      }
    }
  }
  /** What the camera of a small screen looks at. */
  function subject(time) {
    if (film) {
      const flying = film.data.flights.filter(({ at, until }) => time >= at && time <= until + 500);
      const mine = views.get(state.mine?.tank);
      // Your own shot if there is one, otherwise the one that flies the longest
      const own = mine && flying.find(({ path }) => film.own ? path === film.own : Math.abs(path[0] - mine.x) < 40);
      const shot = own ?? flying.sort((a, b) => b.until - a.until)[0];
      if (own) film.own = own.path;
      if (shot) return pointAt(shot.path, time - shot.at)[0];
      return undefined;
    }
    const view = views.get(state.phase === "aim" ? state.current ?? state.mine?.tank : state.mine?.tank);
    return view && !view.gone ? view.x : undefined;
  }

  let before = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const passed = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (!ground || !state || !canvas.width) return;
    if (film) {
      const time = Math.max(0, now - film.start);
      advance(time);
      if (time > film.data.ms + 250) finish();
    }
    const time = film ? now - film.start : 0;
    const ease = (speed) => 1 - Math.exp(-passed * speed);
    for (const view of views.values()) {
      if (!film) {
        view.x = mix(view.x, view.toX, ease(18));
        view.y = mix(view.y, view.toY, ease(18));
      }
      const turn = ((view.aim - view.angle + 540) % 360) - 180;
      view.angle += turn * (view.id === scene.aim?.tank ? 1 : ease(10));
      view.bar = mix(view.bar, view.hp, ease(6));
      view.lean = mix(view.lean, ground.lean(view.x, Math.round(view.y)), ease(14));
    }
    camera.scale = mix(camera.scale, wanted(), ease(9));
    const at = subject(time);
    if (at !== undefined && !camera.free) camera.to = at - camera.size.width / camera.scale / 2;
    camera.x = limit(mix(camera.x, limit(camera.to), camera.free ? 1 : ease(film ? 6 : 5)));
    if (!calm.matches) drift += (state.wind / 100) * state.windForce * passed * 0.6;
    shake = shake < 0.3 ? 0 : shake * (1 - ease(9));

    const dense = canvas.width / camera.size.width;
    ctx.setTransform(dense, 0, 0, dense, 0, 0);
    drawSky();
    ctx.save();
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawLand();
    ctx.save();
    const [left, top] = toScreen(0, 0);
    ctx.translate(left, top);
    ctx.scale(camera.scale, camera.scale);
    for (const view of views.values()) if (!view.gone) drawTank(view, now);
    if (film) drawFlights(time);
    drawBits(now, passed);
    ctx.restore();
    ctx.restore();
    drawLabels(now);
    drawAim();
  }
  requestAnimationFrame(frame);
  return scene;
}
