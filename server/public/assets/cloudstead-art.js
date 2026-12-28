// The drawings of Cloudstead. Everything is centred on 0, 0. Where it goes is decided in cloudstead-geometry.js.
import { CREAM, GOODS, SLATE } from "./cloudstead-look.js";
import { SIZE } from "./cloudstead-geometry.js";
import { drawing } from "./drawing.js";

const fill = (d, color, more = "") => `<path d="${d}" fill="${color}"${more}/>`;
const line = (d, width, color) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const at = (x, y, body, scale = 1, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${body}</g>`;
const outlined = (d, color, width = 3.5) => `<path d="${d}" fill="${color}" stroke="${SLATE}" stroke-width="${width}" stroke-linejoin="round"/>`;

// --- Goods, about 60 by 56 ---
const poplar = fill("M-3 12H3V27H-3z", "#5d4636") + fill("M0-28C14-14 16 8 0 17-16 8-14-14 0-28z", "#2f6349") + fill("M0-28C-14-14-16 8 0 17-5 4-5-14 0-28z", "#46805d");
const block = (x, y) => at(x, y, fill("M-14-4L-8-10H15L9-4z", "#e9a98a") + fill("M-14-4H9V8H-14z", "#a34a31") + fill("M9-4L15-10V2L9 8z", "#79321f"));
const ear = (turn) => `<g transform="translate(0 26) rotate(${turn})">` + line("M0 0V-34", 2.6, "#8b5e17") +
  [-20, -28, -36].map((y) => `<ellipse cx="-4.200" cy="${y}" rx="3.100" ry="5.800" fill="#a8741d" transform="rotate(-26 -4.200 ${y})"/><ellipse cx="4.200" cy="${y}" rx="3.100" ry="5.800" fill="#fff0c2" transform="rotate(26 4.200 ${y})"/>`).join("") + '<ellipse cy="-46" rx="3.100" ry="6" fill="#fff0c2"/></g>';
const pictures = {
  wood: at(-15, 4, poplar, 0.8) + at(15, 4, poplar, 0.8) + poplar,
  brick: block(-13, 17) + block(13, 17) + block(0, 4) + block(0, -9),
  wool: line("M-13 14V25M-4 16V25M9 16V25M17 14V25", 4.5, "#4c4a4f") + fill("M-20 16C-31 15-32 1-23-2-24-14-9-19-3-12 4-21 20-17 20-6 31-6 32 11 22 14 14 20-12 21-20 16z", "#fffaf0") + fill("M-20 16C-27 15-30 9-28 4-14 13 10 14 28 3 29 8 27 12 22 14 14 20-12 21-20 16z", "#ddd5c4") + fill("M-23-9C-29-12-36-8-36-1-36 7-30 10-25 8-19 6-18-6-23-9z", "#4c4a4f") + fill("M-22-9C-18-14-13-12-14-8-16-5-20-5-22-9z", "#4c4a4f") + '<circle cx="-29" cy="-1" r="1.900" fill="#fffaf0"/>',
  grain: ear(-24) + ear(24) + ear(0) + line("M-6 13H6", 5, "#a34a31"),
  ore: fill("M-32 24L-24 4-11-3 2 7 6 24z", "#5c6d79") + fill("M-24 4L-11-3 2 7-10 11z", "#b9c6ce") + fill("M-8 24L-2-9 11-24 25-12 32 24z", "#475863") + fill("M-2-9L11-24 25-12 10-3z", "#cfd9de") + fill("M-8 24L-2-9 10-3 8 24z", "#6d7f8b"),
};
const inBox = (box, body) => drawing(box, body);
export const good = (id) => inBox("-36 -34 72 68", pictures[id]);

// --- Fields ---
/** Calm ground in the lower part of a tile, in the same tone as the tile. */
export const ground = fill("M-86.600 30C-45 12 35 52 86.600 24V50L0 100-86.600 50z", SLATE, ' opacity=".07"');
/** `mirrored` turns a picture around, so that a pair does not look stamped. */
export const fieldArt = (id, mirrored) => `<g transform="scale(${((mirrored ? -1 : 1) * SIZE.art) / 34} ${SIZE.art / 34})">${pictures[id]}</g>`;

// --- Numbers ---
const WAYS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
/** A cream lozenge. Each dot is one way to roll the number with two dice. */
export function medallion(number) {
  const color = WAYS[number] === 5 ? "#b3202c" : SLATE;
  const r = SIZE.medallion - 4;
  const dots = Array.from({ length: WAYS[number] }, (_, i) => `<circle cx="${(i - (WAYS[number] - 1) / 2) * 6.5}" cy="15" r="2.300" fill="${color}"/>`).join("");
  return `<path d="M0 ${-r}L${r} 0 0 ${r} ${-r} 0z" fill="${CREAM}" stroke="${CREAM}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M0 ${-r}L${r} 0 0 ${r} ${-r} 0z" fill="none" stroke="${color}" stroke-opacity=".3" stroke-width="1.500" stroke-linejoin="round"/>` +
    `<text y="7" text-anchor="middle" font-family="Schibsted" font-weight="800" font-size="30" letter-spacing="-1" fill="${color}">${number}</text>${dots}`;
}

// --- Pieces ---
const pedestal = (r) => `<circle r="${r - 2}" fill="${CREAM}" stroke="${SLATE}" stroke-width="3.500"/>`;
/** One gable, plain and small. */
export const house = (color) => pedestal(SIZE.house) + outlined("M-11 12V-2L0-13 11-2V12z", color, 3) + fill("M-11-2L0-13 11-2V2L0-8-11 2z", SLATE, ' opacity=".28"') + fill("M-3 12V5H3V12z", SLATE);
/** A hall with a tower: wider, taller and on a double ring. */
export const city = (color) => pedestal(SIZE.city) + `<circle r="${SIZE.city - 6}" fill="none" stroke="${color}" stroke-width="3"/>` +
  outlined("M-21 13V-1L-14-7-7-1V-13L0-23 7-13V-1L14-7 21-1V13z", color, 3) + fill("M-7-13L0-23 7-13V-9H-7zM-21-1L-14-7-7-1V3H-21zM7-1L14-7 21-1V3H7z", SLATE, ' opacity=".28"') +
  fill("M-3 13V6H3V13zM-2-6H2V0H-2zM-16 6H-12V10H-16zM12 6H16V10H12z", SLATE);
/** From one end to the other, leaving room for the pieces on both vertices. */
export function road([a, b], color) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const cut = (SIZE.house + 3) / length;
  const [x1, y1, x2, y2] = [a.x + (b.x - a.x) * cut, a.y + (b.y - a.y) * cut, b.x + (a.x - b.x) * cut, b.y + (a.y - b.y) * cut].map((n) => n.toFixed(2));
  const d = `M${x1} ${y1}L${x2} ${y2}`;
  return line(d, 16, SLATE) + line(d, 10, color);
}
export const storm = `<circle r="30" fill="${SLATE}"/><circle r="26" fill="none" stroke="${CREAM}" stroke-opacity=".35" stroke-width="1.500"/>` +
  fill("M-13 6C-22 6-22-6-13-7-12-18 3-19 6-11 14-14 21-6 17 0 20 4 17 6 14 6z", CREAM) + fill("M2 4L-6 14H0L-3 23 8 11H2L6 4z", "#eda320");

/** What a harbour takes, and how many. */
export const harbourSign = (id) => (id ? at(0, -11, pictures[id], 0.55) : `<text y="-4" text-anchor="middle" font-family="Schibsted" font-weight="700" font-size="16" fill="${SLATE}">Any</text>`) +
  `<text y="${id ? 25 : 19}" text-anchor="middle" font-family="Schibsted" font-weight="800" font-size="21" fill="${SLATE}">${id ? "2:1" : "3:1"}</text>`;
export const harbourColor = (id) => (id ? GOODS[id].color : "#b99b6b");

const star = fill("M0-17L5-6 17-5 8 3 11 15 0 9-11 15-8 3-17-5-5-6z", "#eda320");
/** Small pictures for the buttons. */
export const icons = {
  bridge: (color) => inBox("-30 -30 60 60", line("M-18 9L18-9", 16, SLATE) + line("M-18 9L18-9", 10, color)),
  house: (color) => inBox("-30 -30 60 60", house(color)),
  city: (color) => inBox("-36 -36 72 72", city(color)),
  charm: () => inBox("-30 -30 60 60", pedestal(25) + star),
  trade: () => inBox("-30 -30 60 60", line("M-15-7H15L7-15M15 7H-15L-7 15", 5, SLATE)),
};
