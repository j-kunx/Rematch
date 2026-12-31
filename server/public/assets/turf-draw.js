// Draws the floor, the land, the trails and the players of Turf. Lengths are in cells.
import { drawSvg } from "./blast-draw.js";
import { bust } from "./character.js";

/** How far the side of the land can be seen below it. */
const DEPTH = 0.62;
/** A tile of the floor, and a light and a dark stripe of the land. */
const TILE = 5;
const STRIPES = 6;

/** Mixes a colour with white (above 0) or black (below). */
export const mix = (color, shade) => {
  const to = shade > 0 ? 255 : 0;
  return `rgb(${[1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) * (1 - Math.abs(shade)) + to * Math.abs(shade)))})`;
};

/** Screen pixels for one cell, a whole number. Pictures are painted in the size in which they are shown. */
let fine = 32;
const pictures = new Map();
export function setDetail(pixels) {
  if (pixels === fine) return;
  fine = pixels;
  pictures.clear();
}
/** A picture this many cells wide that is painted once. */
function picture(key, width, paint) {
  if (!pictures.has(key)) {
    const size = Math.ceil(width * fine);
    const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
    const ctx = canvas.getContext("2d");
    ctx.scale(size / width, size / width);
    paint(ctx);
    pictures.set(key, canvas);
  }
  return pictures.get(key);
}
/** The same as a pattern that repeats. */
function pattern(ctx, key, width, paint) {
  const name = `pattern ${key}`;
  if (!pictures.has(name)) {
    const canvas = picture(key, width, paint);
    const fill = ctx.createPattern(canvas, "repeat");
    fill.setTransform(new DOMMatrix().scale(width / canvas.width));
    pictures.set(name, fill);
  }
  return pictures.get(name);
}
const circle = (ctx, x, y, radius) => {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 7);
};

// --- Floor ---
const tiles = (ctx) => pattern(ctx, "floor", TILE, (paint) => {
  paint.fillStyle = "#17181c";
  paint.fillRect(0, 0, TILE, TILE);
  const fill = paint.createLinearGradient(0, 0, 0, TILE);
  fill.addColorStop(0, "#30333c");
  fill.addColorStop(1, "#272930");
  paint.fillStyle = fill;
  paint.beginPath();
  paint.roundRect(0.09, 0.09, TILE - 0.18, TILE - 0.18, 0.55);
  paint.fill();
});
function drawFloor(ctx, radius) {
  circle(ctx, 0, 0, radius);
  ctx.fillStyle = tiles(ctx);
  ctx.fill();
  // A little darker towards the edge
  const shade = ctx.createRadialGradient(0, 0, radius - 2.5, 0, 0, radius);
  shade.addColorStop(0, "#0b0c0e00");
  shade.addColorStop(1, "#0b0c0e80");
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 7);
  ctx.arc(0, 0, radius - 2.5, 7, 0, true);
  ctx.fillStyle = shade;
  ctx.fill();
}
/** The end of the world. People slide along it, so it does not look dangerous. */
function drawEdge(ctx, radius) {
  circle(ctx, 0, 0, radius + 0.3);
  ctx.strokeStyle = "#6f7482";
  ctx.lineWidth = 0.6;
  ctx.stroke();
  circle(ctx, 0, 0, radius + 0.12);
  ctx.strokeStyle = "#e4e7ee";
  ctx.lineWidth = 0.24;
  ctx.stroke();
}

// --- Land ---
/** Mown in stripes, like a lawn. */
const lawn = (ctx, color) => pattern(ctx, `lawn ${color}`, STRIPES, (paint) => {
  paint.fillStyle = color;
  paint.fillRect(0, 0, STRIPES, STRIPES);
  paint.fillStyle = mix(color, -0.07);
  const half = STRIPES / 2;
  for (const x of [-STRIPES, 0, STRIPES]) {
    paint.beginPath();
    paint.moveTo(x, STRIPES);
    paint.lineTo(x + STRIPES, 0);
    paint.lineTo(x + STRIPES + half, 0);
    paint.lineTo(x + half, STRIPES);
    paint.fill();
  }
});
/** The land in a part of the arena. */
function drawLand(ctx, shapes, colorOf, [left, top, right, bottom]) {
  const all = [...shapes].filter(([, { box }]) => box[2] > left - 1 && box[0] < right + 1 && box[3] > top - 2 && box[1] < bottom + 1)
    .map(([side, { path }]) => [path, colorOf(side)]);
  const below = (down, fill) => {
    ctx.save();
    ctx.translate(0, down);
    for (const [path, color] of all) {
      ctx.fillStyle = fill(color);
      ctx.fill(path);
    }
    ctx.restore();
  };
  below(DEPTH + 0.55, () => "#0000004d");
  below(DEPTH, (color) => mix(color, -0.52));
  below(DEPTH / 2, (color) => mix(color, -0.44));
  for (const [path, color] of all) {
    ctx.fillStyle = lawn(ctx, color);
    ctx.fill(path);
    // A light rim. It also hides the hairline between neighbours.
    ctx.strokeStyle = mix(color, 0.38);
    ctx.lineWidth = 0.17;
    ctx.stroke(path);
  }
}

/** Cells in one piece of the ground. */
const PIECE = 8;
/** Most changed pieces that are painted again in one frame. The others follow in the next one. */
const REPAINTS = 20;
/**
 * The floor and the land. Painting them takes long, moving finished pictures does not. So they are painted in square
 * pieces, exactly as large as they are shown, and only again when something in them changes.
 */
export class Ground {
  #radius;
  #colorOf;
  #pieces = new Map();
  #detail = 0;
  #frame = 0;
  /** All of it in one picture, for the end. */
  #whole;

  constructor(radius, colorOf) {
    this.#radius = radius;
    this.#colorOf = colorOf;
  }

  /** The land in this box is different now. */
  change([left, top, right, bottom]) {
    this.#whole = undefined;
    for (const piece of this.#pieces.values()) {
      const { x, y } = piece;
      if (x < right && x + PIECE > left && y < bottom + 2 && y + PIECE > top) piece.stale = true;
    }
  }

  #paint(canvas, scale, box, shapes) {
    const ctx = canvas.getContext("2d");
    const radius = this.#radius;
    const [left, top, right, bottom] = box;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const far = Math.hypot(Math.max(-left, right), Math.max(-top, bottom));
    const near = Math.hypot(Math.max(0, left, -right), Math.max(0, top, -bottom));
    if (near > radius + 1) return;
    ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    ctx.lineJoin = "round";
    const inside = far < radius - 2.5;
    ctx.save();
    if (inside) {
      ctx.fillStyle = tiles(ctx);
      ctx.fillRect(left, top, right - left, bottom - top);
    } else {
      drawFloor(ctx, radius);
      circle(ctx, 0, 0, radius);
      ctx.clip();
    }
    drawLand(ctx, shapes, this.#colorOf, box);
    ctx.restore();
    if (!inside) drawEdge(ctx, radius);
  }

  /**
   * Draws what is on the screen. All numbers are in the canvas's pixels: `scale` for one cell, and where the middle
   * of the arena is. With `all`, everything will be on the screen soon, at the scale `last`.
   */
  draw(ctx, shapes, scale, middleX, middleY, all, last) {
    if (this.#detail !== fine) {
      this.#pieces.clear();
      this.#whole = undefined;
      this.#detail = fine;
    }
    this.#frame += 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (all) {
      const half = this.#radius + 1;
      if (!this.#whole) {
        const size = Math.ceil(half * 2 * last);
        this.#whole = Object.assign(document.createElement("canvas"), { width: size, height: size });
        this.#paint(this.#whole, size / half / 2, [-half, -half, half, half], shapes);
      }
      ctx.drawImage(this.#whole, middleX - half * scale, middleY - half * scale, half * 2 * scale, half * 2 * scale);
      // The pieces from before are sharper until everything is as small as in that picture.
      if (scale < last * 1.1) return;
    }
    const { width, height } = ctx.canvas;
    const size = PIECE * scale;
    const from = (middle) => Math.floor(-middle / size);
    const to = (middle, length) => Math.ceil((length - middle) / size);
    let repaints = REPAINTS;
    for (let row = from(middleY); row < to(middleY, height); row++) {
      for (let column = from(middleX); column < to(middleX, width); column++) {
        const [x, y] = [column * PIECE, row * PIECE];
        const key = `${column} ${row}`;
        let piece = this.#pieces.get(key);
        if (all && (!piece || piece.stale)) continue;
        if (!piece) {
          if (Math.hypot(Math.max(0, x, -x - PIECE), Math.max(0, y, -y - PIECE)) > this.#radius + 1) continue;
          const canvas = this.#spare() ?? Object.assign(document.createElement("canvas"), { width: PIECE * fine, height: PIECE * fine });
          piece = { x, y, canvas, stale: false };
          this.#pieces.set(key, piece);
          this.#paint(canvas, fine, [x, y, x + PIECE, y + PIECE], shapes);
        } else if (piece.stale && repaints > 0) {
          repaints -= 1;
          piece.stale = false;
          this.#paint(piece.canvas, fine, [x, y, x + PIECE, y + PIECE], shapes);
        }
        piece.used = this.#frame;
        ctx.drawImage(piece.canvas, middleX + x * scale, middleY + y * scale, size, size);
      }
    }
  }
  /** The canvas of a piece that was not on the screen for a while, if there are many. */
  #spare() {
    if (this.#pieces.size < 40) return;
    let [oldest, used] = [undefined, this.#frame - 30];
    for (const [key, piece] of this.#pieces) if ((piece.used ?? 0) < used) [oldest, used] = [key, piece.used];
    if (oldest === undefined) return;
    const { canvas } = this.#pieces.get(oldest);
    this.#pieces.delete(oldest);
    return canvas;
  }
}

/** Land that someone just got lights up. `age` goes from 0 to 1. */
export function drawFlash(ctx, { path }, color, age, strength) {
  const left = (1 - age) ** 2;
  ctx.save();
  ctx.globalAlpha = left * strength;
  ctx.fillStyle = "#fff";
  ctx.fill(path);
  ctx.strokeStyle = mix(color, 0.7);
  ctx.lineWidth = 0.3 + 1.6 * age;
  ctx.stroke(path);
  ctx.restore();
}

// --- People ---
/** A trail is made of short straight pieces that overlap a little. `seen` tells whether a box is on the screen. */
export function drawTrail(ctx, points, color, seen) {
  if (points.length < 2) return;
  const strips = []; // x, y, angle and length
  let [endX, endY, base, least, most] = [NaN, NaN, 0, 0, 0];
  // Parts that lie on one line become one strip, as every seam shows a little
  const add = (x, y, toX, toY) => {
    const strip = strips.at(-1);
    const joins = x === endX && y === endY;
    [endX, endY] = [toX, toY];
    if (joins) {
      const [far, angle] = [Math.hypot(toX - strip[0], toY - strip[1]), Math.atan2(toY - strip[1], toX - strip[0])];
      const off = Math.atan2(Math.sin(angle - base), Math.cos(angle - base));
      if (far > strip[3] && off >= least && off <= most) {
        [strip[2], strip[3]] = [angle, far];
        [least, most] = [Math.max(least, off - 0.012 / far), Math.min(most, off + 0.012 / far)];
        return;
      }
    }
    const length = Math.hypot(toX - x, toY - y);
    if (length === 0) return;
    base = Math.atan2(toY - y, toX - x);
    [least, most] = [-0.012 / length, 0.012 / length];
    strips.push([x, y, base, length]);
  };
  for (let i = 1; i < points.length; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    if (!seen(Math.min(a.x, b.x) - 3, Math.min(a.y, b.y) - 3, Math.max(a.x, b.x) + 3, Math.max(a.y, b.y) + 3)) continue;
    // From the middle of one part to the middle of the next, in a curve
    const [fromX, fromY] = i > 1 ? [(a.x + b.x) / 2, (a.y + b.y) / 2] : [a.x, a.y];
    const [toX, toY] = c ? [(b.x + c.x) / 2, (b.y + c.y) / 2] : [b.x, b.y];
    const turn = c ? Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x) : 0;
    const count = Math.max(1, Math.ceil(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) / 0.1));
    let [x, y] = [fromX, fromY];
    for (let n = 1; n <= count; n++) {
      const t = n / count;
      const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      const [nextX, nextY] = [p * fromX + q * b.x + r * toX, p * fromY + q * b.y + r * toY];
      add(x, y, nextX, nextY);
      [x, y] = [nextX, nextY];
    }
  }
  const glow = picture(`glow ${color}`, 3.2, (paint) => {
    const fill = paint.createRadialGradient(1.6, 1.6, 0.6, 1.6, 1.6, 1.6);
    fill.addColorStop(0, `${color}38`);
    fill.addColorStop(1, `${color}00`);
    circle(paint, 1.6, 1.6, 1.6);
    paint.fillStyle = fill;
    paint.fill();
  });
  let next = 0; // How far it is to the next light
  for (const [x, y, angle, length] of strips) {
    for (; next < length; next += 0.55) ctx.drawImage(glow, x + Math.cos(angle) * next - 1.6, y + Math.sin(angle) * next - 1.6, 3.2, 3.2);
    next -= length;
  }
  // A dark rim, its colour, and a light middle
  for (const [width, shade] of [[1.6, -0.3], [1.24, 0.12], [0.36, 0.36]]) {
    const size = width + 0.1;
    const strip = picture(`strip ${color} ${width}`, size, (paint) => {
      paint.fillStyle = mix(color, shade);
      paint.fillRect(0, 0.05, size, width);
    });
    const joint = picture(`joint ${color} ${width}`, size, (paint) => {
      circle(paint, size / 2, size / 2, width / 2);
      paint.fillStyle = mix(color, shade);
      paint.fill();
    });
    let before;
    for (const [x, y, angle, length] of strips) {
      // Round at the start and in sharp corners
      if (before === undefined || Math.cos(angle - before) < 0.97) ctx.drawImage(joint, x - size / 2, y - size / 2, size, size);
      before = angle;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.drawImage(strip, 0, 0, strip.width / 2, strip.height, -0.06, -size / 2, length + 0.12, size);
      ctx.restore();
    }
  }
}

/** `angle` is where they are heading. */
export function drawHead(ctx, { x, y, avatar, color, angle, mine, grown }) {
  const shadow = picture("shadow", 4, (paint) => {
    const fill = paint.createRadialGradient(2, 2, 0.6, 2, 2, 1.9);
    fill.addColorStop(0, "#0009");
    fill.addColorStop(1, "#0000");
    circle(paint, 2, 2, 2);
    paint.fillStyle = fill;
    paint.fill();
  });
  const rim = mine ? "#fff" : mix(color, 0.45);
  const seat = picture(`seat ${color} ${mine}`, 3.4, (paint) => {
    const fill = paint.createRadialGradient(1.45, 1.2, 0.1, 1.7, 1.7, 1.5);
    fill.addColorStop(0, mix(color, -0.12));
    fill.addColorStop(1, mix(color, -0.55));
    circle(paint, 1.7, 1.7, 1.42);
    paint.fillStyle = fill;
    paint.fill();
    paint.strokeStyle = rim;
    paint.lineWidth = 0.24;
    paint.stroke();
  });
  const face = picture(`face ${avatar}`, 3.3, (paint) => {
    paint.scale(3.3 / 200, 3.3 / 200);
    for (const part of bust(avatar).children) drawSvg(paint, part);
  });
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(grown, grown);
  ctx.drawImage(shadow, -2, -0.75, 4, 3);
  // A small tip shows the way
  ctx.save();
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(2.3, 0);
  ctx.lineTo(1.5, -0.6);
  ctx.lineTo(1.5, 0.6);
  ctx.closePath();
  ctx.fillStyle = ctx.strokeStyle = rim;
  ctx.lineWidth = 0.18;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.drawImage(seat, -1.7, -1.7, 3.4, 3.4);
  ctx.drawImage(face, -1.65, -2.2, 3.3, 3.3);
  ctx.restore();
}

/** Something round that flies away after someone was caught. */
export function drawBit(ctx, { x, y, color, size }, left) {
  circle(ctx, x, y, size * left);
  ctx.fillStyle = color;
  ctx.fill();
  circle(ctx, x - size * left * 0.25, y - size * left * 0.3, size * left * 0.4);
  ctx.fillStyle = mix(color, 0.55);
  ctx.fill();
}
