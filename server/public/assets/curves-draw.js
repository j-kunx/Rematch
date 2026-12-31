// Draws the snakes, the food and the floor of Curves. Lengths are in units of the arena.
import { lengthOf, radiusOf } from "./curves-rules.js";

/** Mixes a colour with white (above 0) or black (below). */
export const mix = (color, shade) => {
  const to = shade > 0 ? 255 : 0;
  return `rgb(${[1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) * (1 - Math.abs(shade)) + to * Math.abs(shade)))})`;
};
const clear = (color) => `${color}00`;

const SIZE = 96;
const sprites = new Map();
/** A round picture that is painted once and then only copied. */
function sprite(key, paint) {
  if (!sprites.has(key)) {
    const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
    const ctx = canvas.getContext("2d");
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.scale(SIZE / 2, SIZE / 2);
    paint(ctx);
    sprites.set(key, canvas);
  }
  return sprites.get(key);
}
const disc = (ctx, radius, fill) => {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 7);
  ctx.fillStyle = fill;
  ctx.fill();
};
/** One piece of a body. */
const ball = (color, light) => sprite(`ball ${color} ${light}`, (ctx) => {
  const fill = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
  fill.addColorStop(0, mix(color, light ? 0.4 : 0.12));
  fill.addColorStop(0.6, mix(color, light ? 0.15 : -0.08));
  fill.addColorStop(1, mix(color, light ? -0.3 : -0.45));
  disc(ctx, 0.98, fill);
});
const glow = (color) => sprite(`glow ${color}`, (ctx) => {
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fill.addColorStop(0, color);
  fill.addColorStop(1, clear(color));
  disc(ctx, 1, fill);
});
const crumb = (color) => sprite(`crumb ${color}`, (ctx) => {
  const halo = ctx.createRadialGradient(0, 0, 0.2, 0, 0, 1);
  halo.addColorStop(0, `${color}99`);
  halo.addColorStop(1, clear(color));
  disc(ctx, 1, halo);
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.45);
  fill.addColorStop(0, "#fff");
  fill.addColorStop(0.5, mix(color, 0.35));
  fill.addColorStop(1, color);
  disc(ctx, 0.45, fill);
});
const put = (ctx, picture, x, y, radius) => ctx.drawImage(picture, x - radius, y - radius, radius * 2, radius * 2);

/**
 * Places along a body, from the head to its end, always the same way apart.
 * `way` is where the head goes until now, and `body` where it was before. In both the newest is last.
 */
export function placesOf(way, body, mass) {
  const gap = radiusOf(mass) * 0.42;
  const length = lengthOf(mass);
  const places = [way.at(-1)];
  let from = way.at(-1);
  let done = 0;
  let next = gap;
  for (let i = way.length + body.length - 2; i >= 0 && next <= length; i--) {
    const to = i >= body.length ? way[i - body.length] : body[i];
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    for (; next <= done + far && next <= length; next += gap) {
      const part = (next - done) / far;
      places.push({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part });
    }
    done += far;
    from = to;
  }
  return places;
}

/** `seen(x, y, margin)` tells whether a place is on the screen. */
export function drawSnake(ctx, { places, mass, color, angle, goal, sprint, now, grown }, seen) {
  const radius = radiusOf(mass) * grown;
  const count = places.length;
  // Thin at the end
  const wide = (i) => radius * Math.min(1, 0.45 + (count - i) * 0.07);
  if (sprint) {
    ctx.globalCompositeOperation = "lighter";
    const light = glow(color);
    for (let i = count - 1; i >= 0; i -= 2) {
      if (!seen(places[i].x, places[i].y, radius * 3)) continue;
      ctx.globalAlpha = 0.22 + 0.14 * Math.sin(now / 70 - i * 0.35);
      put(ctx, light, places[i].x, places[i].y, wide(i) * 2.1);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
  const [plain, light] = [ball(color, false), ball(color, true)];
  for (let i = count - 1; i >= 0; i--) {
    const { x, y } = places[i];
    if (seen(x, y, radius)) put(ctx, i % 10 < 5 ? light : plain, x, y, wide(i));
  }
  const head = places[0];
  if (!seen(head.x, head.y, radius * 2)) return;
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.scale(radius, radius);
  ctx.rotate(angle);
  const look = goal - angle;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(0.38, side * 0.48);
    disc(ctx, 0.42, "#15161a55");
    disc(ctx, 0.38, "#fff");
    ctx.translate(Math.cos(look) * 0.15, Math.sin(look) * 0.15);
    disc(ctx, 0.21, "#15161a");
    ctx.restore();
  }
  ctx.restore();
}

export function drawFood(ctx, { x, y, worth, color, id }, now, size = 1) {
  const radius = (0.42 + 0.2 * Math.sqrt(worth)) * (1 + 0.14 * Math.sin(now / 260 + id)) * size;
  put(ctx, crumb(color), x + 0.1 * Math.sin(now / 700 + id * 2), y + 0.1 * Math.cos(now / 800 + id * 3), Math.min(2.2, radius));
}

let tiles;
/** Hexagons, so that one can see how fast one is. */
function floor(ctx) {
  if (tiles) return tiles;
  const side = 40;
  const [width, height] = [Math.round(side * Math.sqrt(3)), side * 3];
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const paint = canvas.getContext("2d");
  paint.fillStyle = "#15161a";
  paint.fillRect(0, 0, width, height);
  for (const [x, y] of [[0, 0], [width, 0], [width / 2, side * 1.5], [0, side * 3], [width, side * 3]]) {
    paint.beginPath();
    for (let i = 0; i < 6; i++) paint.lineTo(x + Math.sin((i * Math.PI) / 3) * (side - 3), y + Math.cos((i * Math.PI) / 3) * (side - 3));
    paint.closePath();
    const fill = paint.createLinearGradient(0, y - side, 0, y + side);
    fill.addColorStop(0, "#2b2d35");
    fill.addColorStop(1, "#202127");
    paint.fillStyle = fill;
    paint.fill();
  }
  tiles = ctx.createPattern(canvas, "repeat");
  tiles.setTransform(new DOMMatrix().scale(0.06));
  return tiles;
}
export function drawFloor(ctx, radius) {
  disc(ctx, radius, floor(ctx));
  // Red light at the edge, because it is deadly
  const light = ctx.createRadialGradient(0, 0, radius - 5, 0, 0, radius);
  light.addColorStop(0, "#ff403000");
  light.addColorStop(1, "#ff403066");
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 7);
  ctx.arc(0, 0, radius - 5, 7, 0, true);
  ctx.fillStyle = light;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 7);
  ctx.strokeStyle = "#ff5a45";
  ctx.lineWidth = 0.4;
  ctx.stroke();
}
