// The drawings of Cloudstead. Everything is centred on 0, 0. Where it goes is decided in cloudstead-geometry.js.
import { CREAM, GOODS, SEATS, SLATE } from "./cloudstead-look.js";
import { SIZE } from "./cloudstead-geometry.js";
import { drawing } from "./drawing.js";
import { BONE_DARK, COAL, COAL_LIGHT, RED_DARK, SUN } from "./scene-parts.js";

const fill = (d, color, more = "") => `<path d="${d}" fill="${color}"${more}/>`;
const line = (d, width, color) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const at = (x, y, body, scale = 1, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${body}</g>`;
const outlined = (d, color, width = 3.5) => `<path d="${d}" fill="${color}" stroke="${SLATE}" stroke-width="${width}" stroke-linejoin="round"/>`;

// --- Goods, about 60 by 56. The light comes from the left: a main colour, one hard shadow side, a thin bright rim ---
const poplar = fill("M-3 12H3V27H-3z", "#4a2a16") + fill("M0-28C14-14 16 8 0 17-16 8-14-14 0-28z", "#b9ec8d") + fill("M1-26C14-14 16 8 0 17-13 7-11-13 1-26z", "#146b43") + fill("M0-28C14-14 16 8 0 17 6 4 6-14 0-28z", "#0a4630");
const block = (x, y) => at(x, y, fill("M-14-4L-8-10H15L9-4z", "#ffc09c") + fill("M-14-4H9V8H-14z", "#b83a1e") + fill("M9-4L15-10V2L9 8z", "#76200d"));
const ear = (turn) => `<g transform="translate(0 26) rotate(${turn})">` + line("M0 0V-34", 2.6, "#7a4306") +
  [-20, -28, -36].map((y) => `<ellipse cx="-4.200" cy="${y}" rx="3.100" ry="5.800" fill="#fff3c4" transform="rotate(-26 -4.200 ${y})"/><ellipse cx="4.200" cy="${y}" rx="3.100" ry="5.800" fill="#a8620a" transform="rotate(26 4.200 ${y})"/>`).join("") + '<ellipse cy="-46" rx="3.100" ry="6" fill="#fff0c2"/></g>';
const pictures = {
  wood: at(-15, 4, poplar, 0.8) + at(15, 4, poplar, 0.8) + poplar,
  brick: block(-13, 17) + block(13, 17) + block(0, 4) + block(0, -9),
  wool: line("M-13 14V25M-4 16V25M9 16V25M17 14V25", 4.5, COAL) + fill("M-20 16C-31 15-32 1-23-2-24-14-9-19-3-12 4-21 20-17 20-6 31-6 32 11 22 14 14 20-12 21-20 16z", CREAM) + fill("M-20 16C-27 15-30 9-28 4-14 13 10 14 28 3 29 8 27 12 22 14 14 20-12 21-20 16z", BONE_DARK) + fill("M-23-9C-29-12-36-8-36-1-36 7-30 10-25 8-19 6-18-6-23-9z", COAL) + fill("M-22-9C-18-14-13-12-14-8-16-5-20-5-22-9z", COAL_LIGHT) + '<circle cx="-29" cy="-1" r="1.900" fill="#fff8ec"/>',
  grain: ear(-24) + ear(24) + ear(0) + line("M-6 13H6", 5, RED_DARK),
  ore: fill("M-32 24L-24 4-11-3 2 7 6 24z", "#53618a") + fill("M-24 4L-11-3 2 7-10 11z", "#e3e9f6") + fill("M-8 24L-2-9 11-24 25-12 32 24z", "#2e3a5c") + fill("M-2-9L11-24 25-12 10-3z", CREAM) + fill("M-8 24L-2-9 10-3 8 24z", "#5d6c96"),
};
const inBox = (box, body) => drawing(box, body);
export const good = (id) => inBox("-36 -34 72 68", pictures[id]);

// --- Fields ---
/** Calm ground in the lower part of a tile, in the darker tone of the tile. */
export const ground = (dark) => fill("M-86.600 30C-45 12 35 52 86.600 24V50L0 100-86.600 50z", dark);
/** `mirrored` turns a picture around, so that a pair does not look stamped. */
export const fieldArt = (id, mirrored) => `<g transform="scale(${((mirrored ? -1 : 1) * SIZE.art) / 34} ${SIZE.art / 34})">${pictures[id]}</g>`;

// --- Numbers ---
const WAYS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
/** A cream lozenge with a hard shadow in the dark tone of its field. Each dot is one way to roll the number with two dice. */
export function medallion(number, dark) {
  const color = WAYS[number] === 5 ? "#c01722" : SLATE;
  const r = SIZE.medallion - 4;
  const dots = Array.from({ length: WAYS[number] }, (_, i) => `<circle cx="${(i - (WAYS[number] - 1) / 2) * 6.5}" cy="15" r="2.300" fill="${color}"/>`).join("");
  return `<path d="M0 ${-r}L${r} 0 0 ${r} ${-r} 0z" transform="translate(0 5)" fill="${dark}" stroke="${dark}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M0 ${-r}L${r} 0 0 ${r} ${-r} 0z" fill="${CREAM}" stroke="${CREAM}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M0 ${-r}L${r} 0 0 ${r} ${-r} 0z" fill="none" stroke="${BONE_DARK}" stroke-width="1.500" stroke-linejoin="round"/>` +
    `<text y="7" text-anchor="middle" font-family="Schibsted" font-weight="800" font-size="30" letter-spacing="-1" fill="${color}">${number}</text>${dots}`;
}

// --- Pieces ---
const shade = (color) => SEATS.find((seat) => seat.color === color)?.dark ?? SLATE;
/** The hard shadow under a piece. */
export const shadow = (kind) => `<circle cy="4" r="${SIZE[kind]}" fill="${SLATE}"/>`;
const pedestal = (r) => `<circle r="${r - 2}" fill="${CREAM}" stroke="${SLATE}" stroke-width="3.500"/>`;
/** One gable, plain and small. */
export const house = (color) => pedestal(SIZE.house) + outlined("M-11 12V-2L0-13 11-2V12z", color, 3) + fill("M0-11.500L9.500-1.500V10.500H0z", shade(color)) + fill("M-3 12V5H3V12z", SLATE);
/** A hall with a tower: wider, taller and on a double ring. */
export const city = (color) => pedestal(SIZE.city) + `<circle r="${SIZE.city - 6}" fill="none" stroke="${color}" stroke-width="3"/>` +
  outlined("M-21 13V-1L-14-7-7-1V-13L0-23 7-13V-1L14-7 21-1V13z", color, 3) + fill("M0-21L5.500-12.500V11.500H0zM-14-5L-8.500 0V11.500H-14zM14-5L19.500 0V11.500H14z", shade(color)) +
  fill("M-3 13V6H3V13zM-2-6H2V0H-2zM-16 6H-12V10H-16zM12 6H16V10H12z", SLATE);
/** From one end to the other, leaving room for the pieces on both vertices. */
export function road([a, b], color) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const cut = (SIZE.house + 3) / length;
  const [x1, y1, x2, y2] = [a.x + (b.x - a.x) * cut, a.y + (b.y - a.y) * cut, b.x + (a.x - b.x) * cut, b.y + (a.y - b.y) * cut].map((n) => n.toFixed(2));
  const d = `M${x1} ${y1}L${x2} ${y2}`;
  return line(d, 16, SLATE) + line(d, 10, color);
}
export const storm = `<circle r="30" fill="${SLATE}"/><circle r="26" fill="none" stroke="#4d6f6a" stroke-width="1.500"/>` +
  fill("M-13 6C-22 6-22-6-13-7-12-18 3-19 6-11 14-14 21-6 17 0 20 4 17 6 14 6z", CREAM) + fill("M-13 6C-19 6-21 3-20 0-10 4 8 2 18-3 19 2 18 6 14 6z", BONE_DARK) + fill("M2 4L-6 14H0L-3 23 8 11H2L6 4z", SUN);

/** What a harbour takes, and how many. */
export const harbourSign = (id) => (id ? at(0, -11, pictures[id], 0.55) : `<text y="-4" text-anchor="middle" font-family="Schibsted" font-weight="700" font-size="16" fill="${SLATE}">Any</text>`) +
  `<text y="${id ? 25 : 19}" text-anchor="middle" font-family="Schibsted" font-weight="800" font-size="21" fill="${SLATE}">${id ? "2:1" : "3:1"}</text>`;
export const harbourColor = (id) => (id ? GOODS[id].color : "#a98357");

const star = fill("M0-17L5-6 17-5 8 3 11 15 0 9-11 15-8 3-17-5-5-6z", "#d08a00") + fill("M0-17L-5-6-17-5-8 3-11 15 0 9z", SUN);
/** Small pictures for the buttons. */
export const icons = {
  bridge: (color) => inBox("-30 -30 60 60", line("M-18 9L18-9", 16, SLATE) + line("M-18 9L18-9", 10, color)),
  house: (color) => inBox("-30 -30 60 60", house(color)),
  city: (color) => inBox("-36 -36 72 72", city(color)),
  charm: () => inBox("-30 -30 60 60", pedestal(25) + star),
  trade: () => inBox("-30 -30 60 60", line("M-15-7H15L7-15M15 7H-15L-7 15", 5, SLATE)),
};
