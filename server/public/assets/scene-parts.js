// What the game pictures are made of: colours per game, mascots with rim light, and props. The rules are in docs/art-direction.md.
import { INK, colors, creature, dot, hairs, line, shape } from "./character.js";
export { INK, creature, dot, line, shape };

/** ground, its lighter shape, and the deep tone for shadows and the title's scrim */
export const TONES = {
  geobingo: ["#0f7f59", "#22b07c", "#052a1d"], scribble: ["#4a41c9", "#6e64f2", "#141140"], beatguess: ["#bf2568", "#f05a96", "#360a1f"],
  posterguess: ["#c25a17", "#f39a3f", "#381804"], crosswired: ["#29508c", "#4079c9", "#0a1930"], fuse: ["#d48208", "#ffbd2e", "#382002"],
  golf: ["#1c84c8", "#5fbdf5", "#05263c"], geoduel: ["#7f8f0e", "#b6c832", "#232804"], luegen: ["#842a9c", "#b655d0", "#26082e"],
  wordhints: ["#b2405a", "#e67286", "#330d18"], poker: ["#0b776d", "#19ab9b", "#032624"], curves: ["#1f4217", "#356b25", "#0b1a07"],
  turf: ["#146a85", "#2a9dbd", "#05232d"], blast: ["#b83216", "#ff7a2e", "#360b03"], tanks: ["#64741f", "#98ac3c", "#1d2208"],
  sketchphone: ["#6c3bcb", "#976df2", "#1c0c3f"], punchline: ["#ad4d14", "#e2813a", "#301304"], imposter: ["#33415c", "#546a94", "#0d121c"],
  lastcard: ["#ad1a4a", "#e34577", "#310518"], stadtlandfluss: ["#10768f", "#2dabc9", "#04232c"], cloudstead: ["#278076", "#4dbcae", "#062624"],
  typerace: ["#2759bf", "#5490f7", "#091a3e"],
};
export const RED = "#f0452a", RED_DARK = "#a82813", RED_LIGHT = "#ff8a72";
export const BONE = "#fff8ec", BONE_DARK = "#d9cfbe", COAL = "#1f1f26", COAL_LIGHT = "#50525f", STEEL = "#aab0bd", SUN = "#ffd23f";

// --- Faces with energy ---
const BROWS = {
  fierce: "M50 58L92 74M150 58L108 74", worry: "M52 74L88 58M148 74L112 58", up: "M54 62c8-12 28-12 36-2M110 60c8-10 28-10 36 2", cocky: "M52 66h38M110 62c8-14 28-12 36-4",
};
export const open = ({ look = [0, 0], r = 22, xs = [76, 124], y = 90, pupil = 0.48, brow } = {}) => () =>
  xs.map((x) => dot(x, y, r, BONE) + dot(x + look[0], y + look[1], r * pupil) + dot(x + look[0] - r * 0.15, y + look[1] - r * 0.17, r * 0.14, BONE)).join("") + (brow ? line(BROWS[brow], 8) : "");
export const cyclops = (o = {}) => open({ r: 32, xs: [100], y: 86, pupil: 0.44, ...o });
export const spiral = () => [76, 124].map((x) => dot(x, 88, 22, BONE) + line(`M${x} 88c3-4 7 1 4 5-5 6-14 1-13-7 1-11 15-14 21-5 5 9 0 20-10 21`, 4)).join("");
export const joy = () => line("M56 94c6-16 28-16 34 0M110 94c6-16 28-16 34 0", 8);
export const visor = () => shape("M44 72h112v8c0 22-10 33-28 33-15 0-22-11-24-24h-8c-2 13-9 24-24 24-18 0-28-11-28-33z", COAL) + line("M58 82l10 14M114 82l10 14", 6, "#8d93a8");
export const goggles = (o) => () => open({ r: 24, xs: [73, 127], ...o })() + [73, 127].map((x) => `<circle cx="${x}" cy="90" r="25" fill="none" stroke="${INK}" stroke-width="7"/>`).join("") + line("M97 88h6", 7);

const MOUTHS = {
  shout: () => shape("M64 124c24-9 48-9 72 0 3 27-12 46-36 46s-39-19-36-46z") + shape("M70 125c20-6 40-6 60 0l-2 11c-18-4-38-4-56 0z", BONE) + shape("M80 160c6-13 34-13 40 0-8 11-32 11-40 0z", "#f2557c"),
  grin: () => shape("M56 124c30 9 58 9 88 0-2 27-20 41-44 41s-42-14-44-41z") + shape("M62 127c26 7 50 7 76 0-1 7-3 12-6 17-20 5-44 5-64 0-3-5-5-10-6-17z", BONE) + line("M81 131v14M100 132v14M119 131v14", 3),
  grit: () => `<rect x="60" y="124" width="80" height="30" rx="11" fill="${INK}"/><rect x="66" y="129" width="68" height="20" rx="6" fill="${BONE}"/>` + line("M66 139h68M80 129v20M94 129v20M108 129v20M122 129v20", 3),
  sly: () => line("M66 136c22 16 50 14 70-10", 7) + shape("M106 143l13-6 1 17z", BONE),
  ooh: () => `<ellipse cx="100" cy="142" rx="14" ry="18" fill="${INK}"/>`,
  smile: () => line("M70 132c18 17 42 17 60 0", 7),
  tongue: () => shape("M66 126h68c0 17-13 25-34 25s-34-8-34-25z") + shape("M92 138h28c3 18-2 34-14 34s-16-16-14-34z", "#f2557c"),
};
const HAIR = { antennae: 0, egg: 1, cone: 2, sprout: 3, curl: 4, fire: 5, spaghetti: 6, horns: 7, fish: 8, propeller: 9, mop: 10, banana: 11, hat: 12, plaster: 13 };
const SKIN = { green: 0, blue: 1, lilac: 2, yellow: 3, pink: 4, mint: 5, orange: 6, cream: 7, grey: 8, brown: 9 };
export const OUTLINE = "M36 198c-14 0-20-12-14-24 8-14 24-18 24-40 0-10-6-18-6-34 0-36 24-56 60-56s61 20 60 56c0 16-7 24-6 34 1 22 18 26 25 40 5 12-1 24-15 24z";

let ids = 0;
export const freshId = (name) => `${name}-${++ids}`;
/** A mascot, 200 by 200. `light` is the side the rim light comes from, `rim` its colour. */
export function mascot({ skin, hair, eyes = open(), mouth = "grin", light = "left", rim = "#fff3cf", over = "", dark }) {
  const [main, shade, second] = dark ?? colors[SKIN[skin]];
  const id = freshId("body"), side = light === "left" ? 1 : -1;
  const flip = (body) => (side === 1 ? body : `<g transform="translate(200 0) scale(-1 1)">${body}</g>`);
  return `<clipPath id="${id}"><path d="${OUTLINE}"/></clipPath><g clip-path="url(#${id})">` + shape(OUTLINE, rim) + `<g transform="translate(${side * 7} 5)">${shape(OUTLINE, main)}</g>` +
    flip(shape("M205 215V70L158 62c6 42 0 66-16 88-14 20-34 38-70 50z", shade)) + `</g>` + (hair ? hairs[HAIR[hair]](second, main) : "") + (MOUTHS[mouth] ?? (() => ""))() + eyes(second, main, shade) + over;
}

// --- Props ---
export const box = (x, y, w, h, fill, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
export const at = (x, y, turn, body, scale = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${body}</g>`;
export const curve = (d, color, width) => line(d, width, color);
export const say = (text, size, fill = BONE, y = size * 0.35) => `<text y="${y}" text-anchor="middle" font-family="Bagel" font-size="${size}" fill="${fill}">${text}</text>`;
export const stand = (who, x, bottom, size, turn = 0) => `<g transform="translate(${x} ${bottom}) rotate(${turn}) scale(${size / 200}) translate(-100 -198)">${mascot(who)}</g>`;
export const rays = (x, y, n, color, r = 700) => shape(Array.from({ length: n }, (_, i) => {
  const p = (a) => `${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`, a = (i * 2 * Math.PI) / n;
  return `M${x} ${y}L${p(a)}L${p(a + Math.PI / n)}z`;
}).join(""), color);
export const burst = (r, n, inner, color, tilt = 0) => shape("M" + Array.from({ length: n * 2 }, (_, i) => {
  const a = tilt + (i * Math.PI) / n, q = i % 2 ? r * inner : r * (i % 4 ? 0.84 : 1);
  return `${(q * Math.cos(a)).toFixed(1)} ${(q * Math.sin(a)).toFixed(1)}`;
}).join("L") + "z", color);
export const spade = (c) => shape("M0-28C28-4 30 16 14 18 7 19 3 14 2 11L8 28H-8L-2 11C-3 14-7 19-14 18-30 16-28-4 0-28z", c);
export const heart = (c) => shape("M0 26C-34 2-26-24-10-24-3-24 0-18 0-14 0-18 3-24 10-24 26-24 34 2 0 26z", c);
export const card = (inner, fill = BONE) => box(-39, -56, 84, 120, "#00000040", 10) + box(-42, -60, 84, 120, fill, 10) + inner;
export const ace = (suit, color) => card(at(0, 6, 0, suit(color), 1.3) + at(-28, -42, 0, say("A", 24, color)));
export const back = (main, mark) => card(box(-34, -52, 68, 104, main, 5) + shape("M0-34L21 0 0 34-21 0z", mark) + shape("M0-16L10 0 0 16-10 0z", main));
export const number = (n, color) => card(box(-34, -52, 68, 104, color, 6) + say(n, 70));
export const pin = (main = RED, dark = RED_DARK) => shape("M0 0C-8-22-34-36-34-64A34 34 0 0 1 34-64C34-36 8-22 0 0z", main) + shape("M0 0C8-22 34-36 34-64A34 34 0 0 0 10-97C25-62 14-30 0 0z", dark) + dot(0, -64, 13, BONE);
export const spark = burst(34, 9, 0.5, SUN) + burst(20, 8, 0.5, RED, 0.3) + dot(0, 0, 7, BONE);
export const bomb = (inner = "", main = COAL, light = "#62657a", lit = true) => curve("M34-62C44-86 56-94 74-94", "#e8d3a8", 9) + (lit ? at(80, -94, 0, spark) : "") + `<rect x="18" y="-78" width="34" height="26" rx="5" fill="${COAL_LIGHT}" transform="rotate(28 34 -64)"/>` + dot(0, 0, 70, main) +
  shape("M-48-22C-42-42-26-52-10-54-4-54-4-46-10-45-24-42-34-34-39-19-42-13-50-15-48-22z", light) + inner;
export const headphones = (main, dark) => curve("M44 94C40 14 160 14 156 94", main, 13) + box(26, 74, 34, 56, main, 14) + box(140, 74, 34, 56, dark, 14);
export const pencil = (main = RED, dark = RED_DARK) => box(-15, -150, 30, 150, main) + box(5, -150, 10, 150, dark) + box(-15, -165, 30, 16, STEEL) + box(-15, -186, 30, 23, "#ff9db0", 7) + shape("M-15 0H15L0 36z", "#f3d9b1") + shape("M-5 24H5L0 36z", INK);
export const mic = (main = COAL, dark = "#000") => box(-7, 20, 14, 300, STEEL) + box(-17, -10, 34, 62, main, 9) + dot(0, -30, 36, STEEL) + shape("M10-65A36 36 0 0 1 10 5C24-18 24-42 10-65z", "#7a808f") + curve("M-30-42H30M-35-27H35M-31-12H31", "#7a808f", 4);
export const chip = (color) => dot(3, 5, 34, "#00000040") + dot(0, 0, 34, color) + `<circle r="27" fill="none" stroke="${BONE}" stroke-width="12" stroke-dasharray="11 10.2"/>` + dot(0, 0, 20, color);
export const key = (letter, fill = BONE, ink = COAL, edge = BONE_DARK) => box(-37, -28, 74, 74, edge, 13) + box(-37, -38, 74, 70, fill, 13) + at(0, -4, 0, say(letter, 38, ink));
export const crate = box(-46, -46, 92, 92, "#c98a4b", 6) + box(-33, -33, 66, 66, "#9a5f2d") + curve("M-28 28L28-28", "#e6ae6c", 13);
export const tile = (w, x, y, r, fill = BONE, ink = COAL, edge = BONE_DARK, s = 1) => at(x, y, r, box(-62, -26, 124, 62, edge, 9) + box(-62, -34, 124, 62, fill, 9) + at(0, -3, 0, say(w, 34, ink)), s);
export const home = (fill, dark) => box(-26, -30, 52, 44, BONE) + box(8, -30, 18, 44, BONE_DARK) + shape("M-36-26L0-62 36-26z", fill) + shape("M10-26L0-62 36-26z", dark) + box(-15, -10, 16, 24, COAL);
export const hex = (x, y, fill, s = 1) => at(x, y, 0, `<path d="M0-84L73-42V42L0 84-73 42V-42z" fill="${fill}"/>`, s);
export const can = (main, dark) => box(-28, -34, 56, 68, main, 6) + box(8, -34, 20, 68, dark, 6) + box(-28, -34, 56, 9, STEEL, 4) + box(-28, 25, 56, 9, STEEL, 4);
export const PIXELS = ["yyyyyyyy", "yyywwyyy", "oyywwyyo", "ooobbooo", "oobbbboo", "rrbbbbrr", "rrrbbrrr", "pprbbrpp", "ppbbbbpp"];
const PIXEL = { y: "#ffd04d", w: "#fff3d6", o: "#ff9a4d", r: "#e5604a", p: "#8a4a86", b: "#3a2a4a" };
export const pixels = (size) => PIXELS.flatMap((row, y) => [...row].map((c, x) => box(x * size, y * size, size + 0.5, size + 0.5, PIXEL[c]))).join("");
export const snake = (d, x, y, turn, main, dark, light, s = 1) => curve(d, dark, 78 * s) + curve(d, main, 64 * s) + `<path d="${d}" fill="none" stroke="${light}" stroke-width="${64 * s}" stroke-dasharray="20 44"/>` +
  at(x, y, turn, shape("M34-8L64-4 54 2 64 8 34 8z", "#f2557c") + dot(0, 0, 47, dark) + dot(0, 0, 40, main) + [-19, 19].map((e) => dot(14, e, 17, BONE) + dot(21, e, 9)).join(""), s);
export const tankBody = (main, light, dark) => box(26, -52, 128, 56, main, 20) + box(36, -46, 70, 12, light, 6) + box(-8, -8, 196, 38, light, 14) + box(-16, 14, 212, 46, COAL, 23) + [12, 51, 90, 129, 168].map((x) => dot(x, 37, 14, STEEL) + dot(x, 37, 6, dark)).join("");
export const shell = shape("M-24-13H8C24-13 34-4 38 0 34 4 24 13 8 13H-24z", RED) + box(-32, -15, 10, 30, RED_DARK, 2);
