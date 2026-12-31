import { BURNING, CRATE, DIRS, FLAME, PILLAR, SKULL, TICK, TILE, WALL } from "./blast-rules.js";
import { bust } from "./character.js";
import { drawing } from "./drawing.js";
import { BONE, BONE_DARK, burst, COAL, COAL_LIGHT, RED, RED_DARK, STEEL, SUN, TONES } from "./scene-parts.js";

// Draws the arena on a canvas. Pictures from other files cannot get onto it,
// so characters are drawn here from the paths of their SVG.

const INK = "#1b1a1f";
const [GROUND, FIRE, DEEP] = TONES.blast;
const SHADE = `${DEEP}59`; // What lies in shadow keeps some of its own colour
const FLOOR = ["#7a9c52", "#84a85b"];
const outline = (svg) => new Path2D(/ d="([^"]+)"/.exec(svg)[1]);
// 100 wide from the middle to the longest tip
const SPARKS = [[outline(burst(100, 9, 0.5, "")), SUN], [outline(burst(58, 8, 0.5, "", 0.3)), RED]];
/** The lit edge of a bomb, for a radius of 70. */
const GLEAM = new Path2D("M-48-22C-42-42-26-52-10-54-4-54-4-46-10-45-24-42-34-34-39-19-42-13-50-15-48-22z");
export const COLORS = ["#ff5a45", "#4d9bff", "#ffd04d", "#4fbf5b", "#a56bff", "#ff9a2e", "#35cfc6", "#ff86c3", "#f4f1e6", "#9c6238", "#c5e63f", "#3f4fb5"];
export const TEAM_COLORS = ["#ff5a45", "#4d9bff", "#ffd04d", "#4fbf5b"];
export const CURSES = ["", "Slow", "Too fast", "Backwards", "Loose bombs", "No bombs", "Tiny flames"];

/** Items on 24 by 24, as [path, fill, line colour, line width]. */
const ITEMS = [
  [],
  [["M10.500 7.500a7 7 0 1 0 .01 0z", INK], ["M14.500 8.500l2.500-3c1-1 2-.5 3 .5", "", "#8a6a3c", 1.800], ["M7 12.500a4 4 0 0 1 2.500-2", "", "#fff", 1.500]],
  [["M12.500 2c.5 4 6 6.500 6 12.500a6.500 6.500 0 0 1-13 0c0-3.500 2.500-4.500 2.500-8 2 .8 3 2 3.200 3.500C12.500 8 12.800 5 12.500 2z", FIRE], ["M12 12c.5 2 3 2.500 3 5a3 3 0 0 1-6 0c0-2 2.500-2.500 3-5z", SUN]],
  [["M5 4h8v8l6 2.500c1.500.6 2 2 2 4H5z", "#3b82dd"], ["M4.500 18.500h17v2.500h-17z", "#20365c"], ["M5 7h8", "", "#fff", 1.800]],
  [["M2.500 4h6v7l5 2.500v4h-11z", "#4fae57"], ["M2 17h12v2.500H2z", "#235c2b"], ["M18.500 11a4 4 0 1 0 .01 0z", INK], ["M16 7.500l1.500-2.500M20 7l.5-3", "", "#8a6a3c", 1.600]],
  [["M7 16v-2C3.500 12 3.500 4.500 10 4h4.500c5 0 7 4 5.500 8-.6 1.800-2 2.500-3 3v1z", RED], ["M6.500 16h11v4h-11z", "#fff"], ["M6.500 16h11v4h-11z", "", RED_DARK, 1.200], ["M9 11.500c2 1 4 .5 4.500-1.500", "", RED_DARK, 1.500]],
  [["M7 8h10v13H7z", COAL_LIGHT], ["M12 8V3M9 3.500q3-2.500 6 0", "", COAL_LIGHT, 1.800], ["M12 10.500a2.500 2.500 0 1 0 .01 0z", RED], ["M9.500 18h5", "", "#fff", 1.600]],
  [["M12 3C7 3 4 6.200 4 10.500c0 2.800 1.300 4.500 3 5.500v4.500h10V16c1.700-1 3-2.700 3-5.500C20 6.200 17 3 12 3z", "#fff"], ["M8.700 9a2.200 2.200 0 1 0 .01 0zM15.300 9a2.200 2.200 0 1 0 .01 0z", INK], ["M10.500 17v3.500M13.500 17v3.500M12 13.500v1.500", "", INK, 1.300]],
];
/** An item as an element, for the page around the arena. */
export const itemPicture = (item) => drawing("0 0 24 24", ITEMS[item].map(([d, fill, line, width]) =>
  `<path d="${d}" fill="${fill || "none"}"${line ? ` stroke="${line}" stroke-width="${width}" stroke-linecap="round"` : ""}/>`).join(""));

const numbers = (text) => text.match(/-?[\d.]+/g).map(Number);
/** Draws the few kinds of SVG elements that characters are made of. */
export function drawSvg(ctx, element) {
  const get = (name) => element.getAttribute(name);
  const n = (name) => Number(get(name));
  ctx.save();
  const turn = get("transform");
  if (turn) {
    const [angle, x, y] = numbers(turn);
    ctx.translate(x, y);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.translate(-x, -y);
  }
  let path;
  if (element.localName === "path") path = new Path2D(get("d"));
  else if (element.localName !== "g") {
    path = new Path2D();
    if (element.localName === "circle") path.arc(n("cx"), n("cy"), n("r"), 0, 7);
    if (element.localName === "ellipse") path.ellipse(n("cx"), n("cy"), n("rx"), n("ry"), 0, 0, 7);
    if (element.localName === "rect") path.roundRect(n("x"), n("y"), n("width"), n("height"), n("rx"));
  }
  if (path && get("fill") !== "none") {
    ctx.fillStyle = get("fill") ?? "#000";
    ctx.fill(path);
  }
  if (path && get("stroke")) {
    Object.assign(ctx, { strokeStyle: get("stroke"), lineWidth: n("stroke-width"), lineCap: "round", lineJoin: "round" });
    ctx.stroke(path);
  }
  for (const child of element.children) drawSvg(ctx, child);
  ctx.restore();
}

/** The parts of a character from the front, or without a face from behind. */
function figure(avatar, back) {
  const parts = [...bust(avatar).children];
  if (!back) return parts;
  // Only body and hair stay the same if the mouth and the eyes change
  const [color, mouth, eyes, hair] = avatar;
  const other = new Set([...bust([color, mouth ? 0 : 1, eyes ? 0 : 1, hair]).children].map((part) => part.outerHTML));
  return parts.filter((part) => other.has(part.outerHTML));
}

const canvas = (width, height) => Object.assign(document.createElement("canvas"), { width, height });

export class Painter {
  /** Rows and columns change places on upright screens, so that the arena fits. */
  flip = false;
  #canvas;
  #ctx;
  #ground;
  #sprites = new Map();
  #size = 0;
  #rim = 1;
  #calm;

  constructor(element, calm) {
    this.#canvas = element;
    this.#ctx = element.getContext("2d");
    this.#calm = calm;
  }

  /** Makes the arena as large as it can be in this room. */
  fit(width, height, w, h, rim) {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const size = (a, b) => Math.floor(Math.min(width / (a + rim * 2), height / (b + rim * 2)) * ratio);
    this.flip = size(h, w) > size(w, h);
    const [a, b] = this.flip ? [h, w] : [w, h];
    this.#size = Math.max(4, size(a, b));
    this.#rim = rim;
    this.#canvas.width = Math.round((a + rim * 2) * this.#size);
    this.#canvas.height = Math.round((b + rim * 2) * this.#size);
    this.#canvas.style.width = `${this.#canvas.width / ratio}px`;
    this.#canvas.style.height = `${this.#canvas.height / ratio}px`;
    this.#sprites.clear();
    this.#ground = undefined;
    this.ratio = ratio;
  }
  /** Has to be called when tiles have changed. */
  changed() {
    this.#ground = undefined;
  }

  /** The middle of a tile, or of a place between tiles, on the canvas. */
  #place(column, row) {
    const [a, b] = this.flip ? [row, column] : [column, row];
    return [(a + this.#rim + 0.5) * this.#size, (b + this.#rim + 0.5) * this.#size];
  }

  #block(ctx, x, y, top, front, inset = 0.03) {
    const s = this.#size;
    const [left, up, side] = [x - s * (0.5 - inset), y - s * (0.5 - inset), s * (1 - inset * 2)];
    ctx.fillStyle = front;
    ctx.beginPath();
    ctx.roundRect(left, up, side, side, s * 0.1);
    ctx.fill();
    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.roundRect(left, up, side, side * 0.8, s * 0.1);
    ctx.fill();
    return [left, up, side];
  }
  #crate(ctx, x, y) {
    const s = this.#size;
    const [left, up, side] = this.#block(ctx, x, y, "#c98a4b", "#6e3f1a", 0.04);
    const [a, b, wide, high] = [left + side * 0.14, up + side * 0.13, side * 0.72, side * 0.54];
    ctx.fillStyle = "#9a5f2d";
    ctx.fillRect(a, b, wide, high);
    ctx.save();
    ctx.beginPath();
    ctx.rect(a, b, wide, high);
    ctx.clip();
    ctx.strokeStyle = "#e6ae6c";
    ctx.lineWidth = side * 0.15;
    ctx.beginPath();
    ctx.moveTo(a, b + high);
    ctx.lineTo(a + wide, b);
    ctx.stroke();
    ctx.restore();
  }

  /** Everything that seldom changes: the floor, pillars, crates and walls. */
  #paintGround({ w, h, cells }) {
    const ground = canvas(this.#canvas.width, this.#canvas.height);
    const ctx = ground.getContext("2d");
    const s = this.#size;
    ctx.fillStyle = GROUND;
    ctx.beginPath();
    ctx.roundRect(0, 0, ground.width, ground.height, s * 0.25);
    ctx.fill();
    ctx.fillStyle = DEEP;
    const edge = this.#rim * s - s * 0.1;
    ctx.beginPath();
    ctx.roundRect(edge, edge, ground.width - edge * 2, ground.height - edge * 2, s * 0.1);
    ctx.fill();
    for (let row = 0; row < h; row++) {
      for (let column = 0; column < w; column++) {
        const [x, y] = this.#place(column, row);
        const cell = cells[row * w + column];
        ctx.fillStyle = FLOOR[(row + column) % 2];
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
        if (cell === PILLAR) this.#block(ctx, x, y, STEEL, "#666b7a");
        if (cell === WALL) this.#block(ctx, x, y, "#8a2410", DEEP);
        if (cell === CRATE || cell === BURNING) this.#crate(ctx, x, y);
      }
    }
    return ground;
  }

  /** A character in a shirt of its player's colour. Kept, because drawing it takes long. */
  #sprite(avatar, color, back) {
    const key = `${avatar}|${color}|${back}`;
    let sprite = this.#sprites.get(key);
    if (sprite) return sprite;
    const width = Math.ceil(this.#size * 1.2);
    sprite = canvas(width, Math.ceil(width * 1.05));
    const ctx = sprite.getContext("2d");
    ctx.scale(width / 200, width / 200);
    ctx.translate(0, 10);
    const [body, shade, ...rest] = figure(avatar, back);
    drawSvg(ctx, body);
    drawSvg(ctx, shade);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = color;
    ctx.fillRect(0, 166, 200, 40);
    ctx.globalCompositeOperation = "source-over";
    for (const part of rest) drawSvg(ctx, part);
    this.#sprites.set(key, sprite);
    return sprite;
  }

  #item(ctx, item, x, y, size) {
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 24, size / 24);
    for (const [d, fill, line, width] of ITEMS[item]) {
      const path = new Path2D(d);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill(path);
      }
      if (line) {
        Object.assign(ctx, { strokeStyle: line, lineWidth: width, lineCap: "round" });
        ctx.stroke(path);
      }
    }
    ctx.restore();
  }

  #bomb(ctx, bomb, now) {
    const s = this.#size;
    const flying = bomb.flight ? Math.min(1, (now - bomb.flight.at) / bomb.flight.lasts) : 1;
    let [column, row] = [bomb.x / TILE, bomb.y / TILE];
    let lift = 0;
    if (flying < 1) {
      const [tx, ty] = this.#place(column, row);
      ctx.strokeStyle = `${DEEP}99`;
      ctx.lineWidth = s * 0.06;
      ctx.beginPath();
      ctx.arc(tx, ty, s * 0.32, 0, 7);
      ctx.stroke();
      column = bomb.flight.x / TILE + (column - bomb.flight.x / TILE) * flying;
      row = bomb.flight.y / TILE + (row - bomb.flight.y / TILE) * flying;
      lift = Math.sin(flying * Math.PI) * s * 1.1;
    }
    const [x, ground] = this.#place(column, row);
    const y = ground - lift;
    const left = bomb.goesOff - now;
    const beat = this.#calm ? 0 : Math.sin(now / (left < 700 ? 45 : 110)) * 0.03;
    const r = s * (0.35 + beat);
    ctx.fillStyle = SHADE;
    ctx.beginPath();
    ctx.ellipse(x, ground + s * 0.3, s * 0.32, s * 0.12, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = left < 500 ? RED_DARK : COAL;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
    ctx.fillStyle = bomb.color;
    ctx.beginPath();
    ctx.roundRect(x - s * 0.12, y - r - s * 0.05, s * 0.24, s * 0.14, s * 0.03);
    ctx.fill();
    this.#shape(ctx, GLEAM, SUN, x, y, r / 70);
    ctx.lineCap = "round";
    ctx.lineWidth = s * 0.055;
    if (bomb.remote) {
      ctx.fillStyle = Math.floor(now / 300) % 2 ? RED : RED_DARK;
      ctx.beginPath();
      ctx.arc(x, y - r - s * 0.1, s * 0.09, 0, 7);
      ctx.fill();
      return;
    }
    const burnt = Math.max(0, Math.min(1, left / 2500));
    const [ex, ey] = [x + s * (0.06 + 0.14 * burnt), y - r - s * (0.06 + 0.1 * burnt)];
    ctx.strokeStyle = "#e8d3a8";
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    const size = s * (this.#calm ? 0.16 : 0.15 + 0.03 * Math.sin(now / 30));
    for (const [path, color] of SPARKS) this.#shape(ctx, path, color, ex, ey, size / 100);
  }
  #shape(ctx, path, color, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  }

  /** All explosions of one layer after the other, so that they run into each other. */
  #flames(ctx, blasts, now) {
    const s = this.#size;
    for (const [color, wide] of [[FIRE, 0.84], [SUN, 0.56], [BONE, 0.26]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const { x, y, reach, at } of blasts) {
        const age = (now - at) / (FLAME * TICK);
        if (age >= 1) continue;
        const swell = Math.min(1, 0.45 + age * 6) * (age > 0.7 ? 1 - ((age - 0.7) / 0.3) * 0.75 : 1);
        const flicker = (n) => (this.#calm ? 1 : 1 + 0.09 * Math.sin(now / 28 + n * 2.1));
        const [cx, cy] = this.#place(x, y);
        const half = (s * wide * swell) / 2;
        ctx.moveTo(cx + half * 1.2, cy);
        ctx.arc(cx, cy, half * 1.2, 0, 7);
        reach.forEach((tiles, i) => {
          if (!tiles) return;
          const [ex, ey] = this.#place(x + DIRS[i + 1][0] * tiles, y + DIRS[i + 1][1] * tiles);
          const thin = half * 0.82;
          if (ex === cx) ctx.rect(cx - thin, Math.min(cy, ey), thin * 2, Math.abs(ey - cy));
          else ctx.rect(Math.min(cx, ex), cy - thin, Math.abs(ex - cx), thin * 2);
          for (let n = 1; n <= tiles; n++) {
            const [fx, fy] = this.#place(x + DIRS[i + 1][0] * n, y + DIRS[i + 1][1] * n);
            const r = half * flicker(n + i) * (n === tiles ? 1.08 : 1);
            ctx.moveTo(fx + r, fy);
            ctx.arc(fx, fy, r, 0, 7);
          }
        });
      }
      ctx.fill();
    }
  }

  #person(ctx, actor, now, names) {
    const s = this.#size;
    const [x, y] = this.#place(actor.x / TILE, actor.y / TILE);
    const gone = actor.outAt ? Math.min(1, (now - actor.outAt) / 700) : 0;
    const scale = actor.life === 2 ? 0.8 : 1;
    const step = actor.moving && !this.#calm ? Math.sin(now / 55) : 0;
    const face = this.flip ? [0, 4, 3, 2, 1][actor.face] : actor.face;
    const [dx, dy] = DIRS[face];
    ctx.save();
    ctx.translate(x, y + s * 0.3);
    if (gone) {
      ctx.globalAlpha = 1 - gone;
      ctx.translate(0, -gone * s * 0.7);
      ctx.rotate(this.#calm ? 0 : gone * 2.5);
    }
    ctx.scale(scale, scale);
    ctx.fillStyle = SHADE;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.1, s * 0.42, s * 0.14, 0, 0, 7);
    ctx.fill();
    // Two shoes, pointing where they go
    ctx.fillStyle = INK;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * s * 0.17 + dx * s * 0.07, s * 0.08 + dy * s * 0.03 + Math.min(0, side * step) * s * 0.1, s * 0.15, s * 0.09, 0, 0, 7);
      ctx.fill();
    }
    ctx.translate(0, -Math.abs(step) * s * 0.05);
    ctx.rotate(dx * 0.07 + step * 0.045);
    const sprite = this.#sprite(actor.avatar, actor.color, face === 1);
    ctx.drawImage(sprite, -sprite.width / 2, s * 0.08 - sprite.height);
    ctx.restore();
    if (gone) return;

    const top = y - s * 0.98 * scale;
    if (actor.curse) {
      const [cx, cy, r] = [x + s * 0.42, y - s * 0.55, s * 0.24];
      ctx.fillStyle = "#6a3fa8";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 7);
      ctx.fill();
      this.#item(ctx, SKULL, cx, cy, r * 1.5);
    }
    if (actor.you && names) {
      const hop = this.#calm ? 0 : Math.abs(Math.sin(now / 220)) * s * 0.15;
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = INK;
      ctx.lineWidth = s * 0.06;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(x - s * 0.2, top - s * 0.28 - hop);
      ctx.lineTo(x + s * 0.2, top - s * 0.28 - hop);
      ctx.lineTo(x, top - hop);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    }
    if (names || s / this.ratio >= 38) this.#label(ctx, actor.name, x, y + s * 0.58, Math.max(10 * this.ratio, s * 0.2), actor.you ? SUN : "#fff");
  }
  #label(ctx, text, x, y, size, color) {
    ctx.font = `700 ${size}px Schibsted, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1b1a1fd9";
    ctx.lineWidth = size * 0.28;
    const short = text.length > 12 ? `${text.slice(0, 11)}…` : text;
    const half = ctx.measureText(short).width / 2 + size * 0.2;
    x = Math.max(half, Math.min(this.#canvas.width - half, x));
    ctx.strokeText(short, x, y);
    ctx.fillStyle = color;
    ctx.fillText(short, x, y);
  }

  /** `scene`: { w, h, cells, items, bombs, blasts, actors, falling, notes, names } */
  draw(scene, now) {
    const ctx = this.#ctx;
    const s = this.#size;
    this.#ground ??= this.#paintGround(scene);
    ctx.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
    ctx.drawImage(this.#ground, 0, 0);
    const middle = (cell) => this.#place(cell % scene.w, Math.floor(cell / scene.w));

    // Where the next walls come down
    for (const { cell, soon } of scene.falling) {
      const [x, y] = middle(cell);
      const side = s * (0.45 + 0.5 * soon);
      ctx.fillStyle = `${DEEP}99`;
      ctx.fillRect(x - side / 2, y - side / 2, side, side);
    }
    scene.items.forEach((item, cell) => {
      if (!item) return;
      const [x, y] = middle(cell);
      const side = s * 0.74;
      ctx.fillStyle = item === SKULL ? "#3d2068" : BONE_DARK;
      ctx.beginPath();
      ctx.roundRect(x - side / 2, y - side / 2 + s * 0.06, side, side, s * 0.14);
      ctx.fill();
      ctx.fillStyle = item === SKULL ? "#6a3fa8" : BONE;
      ctx.beginPath();
      ctx.roundRect(x - side / 2, y - side / 2, side, side, s * 0.14);
      ctx.fill();
      this.#item(ctx, item, x, y, side * 0.88);
    });
    scene.cells.forEach((cell, at) => {
      if (cell !== BURNING) return;
      const [x, y] = middle(at);
      ctx.fillStyle = `${FIRE}b3`;
      ctx.beginPath();
      ctx.roundRect(x - s * 0.46, y - s * 0.46, s * 0.92, s * 0.92, s * 0.1);
      ctx.fill();
    });
    for (const bomb of scene.bombs) if (!bomb.flight) this.#bomb(ctx, bomb, now);
    this.#flames(ctx, scene.blasts, now);
    const height = (actor) => (this.flip ? actor.x : actor.y);
    for (const actor of scene.actors.toSorted((a, b) => height(a) - height(b))) this.#person(ctx, actor, now, scene.names);
    for (const bomb of scene.bombs) if (bomb.flight) this.#bomb(ctx, bomb, now);
    for (const { x, y, text, at } of scene.notes) {
      const age = Math.min(1, (now - at) / 1100);
      const [a, b] = this.#place(x / TILE, y / TILE);
      ctx.globalAlpha = 1 - age ** 3;
      this.#label(ctx, text, a, b - s * (1.1 + age * 0.5), Math.max(12 * this.ratio, s * 0.26), "#fff");
      ctx.globalAlpha = 1;
    }
  }
}
