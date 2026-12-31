import { INK, creature, dot, line, shape } from "./character.js";
import { drawing } from "./drawing.js";

// The pictures of the games and of the crew on the home page. No style attributes, the site's CSP blocks them.

/** A character standing on `bottom`, `size` wide. */
const who = (avatar, x, bottom, size, turn = 0) =>
  `<g transform="translate(${x} ${bottom}) rotate(${turn}) scale(${size / 200}) translate(-100 -198)">${creature(avatar)}</g>`;
/** Puts a drawing that is centred on 0, 0 somewhere else. */
const at = (x, y, turn, body, scale = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${body}</g>`;
const box = (x, y, w, h, fill, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const ground = (y, fill) => box(-1500, y, 3400, 1500, fill);
const say = (text, size, fill = "#fff", y = size * 0.35) => `<text y="${y}" text-anchor="middle" font-family="Bagel" font-size="${size}" fill="${fill}">${text}</text>`;
const curve = (d, color, width) => line(d, width, color);

// Things the characters hold or stand next to, centred on 0, 0
const card = (inner, fill = "#fffdf7") => box(-42, -60, 84, 120, fill, 11) + inner;
const back = card(box(-33, -51, 66, 102, "#d23a22", 6) + shape("M0-34L20 0 0 34-20 0z", "#ffb3a3"));
const heart = shape("M0 26C-34 2-26-24-10-24-3-24 0-18 0-14 0-18 3-24 10-24 26-24 34 2 0 26z", "#d23a22");
const spade = shape("M0-28C28-4 30 16 14 18 7 19 3 14 2 11L8 28H-8L-2 11C-3 14-7 19-14 18-30 16-28-4 0-28z", INK);
const bomb = (inner = "") => curve("M34-62C46-84 62-88 78-80", "#e8d3a8", 9) + at(80, -80, 0, shape("M0-26L7-9 24-13 12 1 24 15 6 11 0 28-7 11-24 15-12 1-24-13-7-9z", "#ffd43b") + dot(0, 0, 8, "#fff")) + `<rect x="18" y="-76" width="32" height="24" rx="5" fill="#4d4f5a" transform="rotate(28 34 -64)"/>` + dot(0, 0, 70, "#26262d") + shape("M-48-22C-42-42-26-52-10-54-4-54-4-46-10-45-24-42-34-34-39-19-42-13-50-15-48-22z", "#666975") + inner;
const pin = (color) => shape("M0 0C-8-22-34-36-34-64A34 34 0 0 1 34-64C34-36 8-22 0 0z", color) + dot(0, -64, 13, "#fff");
const pencil = box(-13, -130, 26, 130, "#ffc93c") + box(-4, -130, 8, 130, "#ffe08a") + box(-13, -150, 26, 14, "#c9ccd4") + box(-13, -168, 26, 20, "#ff8fa8", 7) + shape("M-13 0H13L0 34z", "#f3d9b1") + shape("M-5 21H5L0 34z", INK);
const chips = (n, color) => Array.from({ length: n }, (_, i) => box(-34, -i * 14 - 14, 68, 13, color, 5) + box(-22, -i * 14 - 14, 10, 13, "#fff") + box(12, -i * 14 - 14, 10, 13, "#fff")).join("");
const crate = box(-40, -40, 80, 80, "#c98a4b", 6) + box(-28, -28, 56, 56, "#a96d33") + curve("M-24-24L24 24M24-24L-24 24", "#e0a566", 11);
const flag = box(-4, -190, 8, 190, "#fffdf7", 4) + shape("M4-188L78-162 4-134z", "#ff5a45");
const mic = box(-6, 0, 12, 260, "#c9ccd4") + box(-17, -44, 34, 60, "#3b3d47", 10) + dot(0, -58, 32, "#c9ccd4") + curve("M-28-68H28M-31-56H31M-27-44H27", "#8b909c", 4);
const note = dot(0, 0, 15, "#fff") + box(9, -66, 7, 66, "#fff") + shape("M9-66C22-60 38-54 36-32 30-42 22-44 9-44z", "#fff");
const key = (letter, fill = "#fffdf7") => box(-37, -30, 74, 74, "#b9bfcc", 13) + box(-37, -38, 74, 70, fill, 13) + at(0, -4, 0, say(letter, 38, INK));

/** Each game's picture, 400 by 400. The edges get cropped, so what matters stays in the middle. */
const scenes = {
  geobingo: { color: "#1c7f58", draw: () =>
    dot(200, 185, 150, "#2b9a6d") + who([3, 0, 4, 9], 195, 300, 240) +
    shape("M20 262l90-24 90 24 90-24 90 24v150H20z", "#fff3d6") + shape("M110 238l90 24v150h-90zM290 238l90 24v150h-90z", "#ecd9ae") +
    curve("M20 330C90 300 130 350 200 320S320 300 380 330", "#ffb84d", 16) + curve("M150 250C160 300 130 350 150 410M300 245C280 300 320 350 300 410", "#7fc4e8", 11) +
    at(318, 326, 8, pin("#e5402a")) + at(86, 344, -8, pin("#3f7fe0"), 0.75) +
    at(248, 170, 0, curve("M30 32L66 76", "#5b3a1f", 17) + `<circle r="42" fill="#dff4ff" fill-opacity=".55" stroke="#fffdf7" stroke-width="11"/>`) },
  geoduel: { color: "#8a7414", draw: () =>
    who([4, 8, 9, 7], 108, 218, 165, -14) + who([1, 7, 9, 13], 292, 218, 165, 14) + dot(200, 345, 175, "#4aa9e0") +
    shape("M70 270c40-50 80-40 100-20s-10 40-30 50 0 50-30 60-70-40-40-90zM230 210c50-10 100 30 120 80s-40 40-60 20-20-20-50-30-40-60-10-70zM200 350c30-10 70 10 60 50h-80c-10-20 0-40 20-50z", "#7cc65a") +
    at(130, 305, -10, pin("#e5402a"), 1.1) + at(275, 300, 10, pin("#5a55cf"), 1.1) },
  scribble: { color: "#5a55cf", draw: () =>
    ground(340, "#46419f") + who([6, 2, 0, 0], 200, 235, 215) + `<g transform="rotate(-3 200 260)">` + box(62, 178, 276, 190, "#fffdf7", 8) +
    curve("M130 320c-14-40 0-74 14-94l18 24c14-5 28-5 42 0l20-24c14 26 20 60 6 94-22 22-78 22-100 0z", "#e5402a", 8) + curve("M160 278v6M200 278v6M174 300c4 6 10 6 13 0 4 6 10 6 13 0M124 292l-32-8M124 304l-32 4M240 292l28-8M240 304l28 4", "#3a6fd8", 7) + `</g>` + at(306, 268, 34, pencil, 1.05) },
  beatguess: { color: "#c9356f", draw: () =>
    dot(200, 200, 172, "#2a2029") + `<circle cx="200" cy="200" r="150" fill="none" stroke="#4a3a48" stroke-width="5"/><circle cx="200" cy="200" r="128" fill="none" stroke="#4a3a48" stroke-width="5"/>` +
    who([5, 11, 6, 4], 200, 345, 280) + curve("M118 190C112 62 288 62 282 190", "#fffdf7", 17) + box(92, 166, 42, 78, "#ffd04d", 18) + box(266, 166, 42, 78, "#ffd04d", 18) + at(62, 132, -12, note, 1.1) + at(338, 118, 14, note, 1.3) + at(350, 300, 0, note, 0.8) },
  fuse: { color: "#b5620f", draw: () =>
    ground(318, "#8f4b08") + who([0, 11, 0, 3], 118, 325, 220, -8) + who([2, 11, 4, 8], 318, 325, 170, 10) + at(208, 262, 0, bomb(at(0, 4, 0, say("SCH", 50))), 1.25) },
  golf: { color: "#2272a8", draw: () =>
    shape("M-1500 250C-900 200-300 300 60 240S420 200 1900 260V1900H-1500z", "#5cb84f") + shape("M-1500 320C-700 280-100 340 200 300S900 330 1900 300V1900H-1500z", "#4aa140") +
    `<ellipse cx="300" cy="318" rx="42" ry="13" fill="#1d4a1c"/>` + at(300, 318, 0, flag, 1.15) + who([4, 9, 10, 9], 122, 330, 220) + curve("M176 246L226 340", "#e4e7ee", 9) + shape("M220 330l34 10c6 12-6 16-32 12z", "#8b909c") + dot(268, 346, 13, "#fff") },
  luegen: { color: "#96399c", draw: () =>
    ground(330, "#762a7c") + who([7, 10, 11, 12], 200, 325, 290) + shape("M282 118c10 16 14 24 6 32-9 8-22-2-17-14z", "#9fe0ff") + shape("M306 160c7 11 9 17 4 22-6 5-15-1-12-10z", "#9fe0ff") +
    [-34, -17, 0, 17, 34].map((a) => `<g transform="translate(200 440) rotate(${a}) translate(0 -152)">${back}</g>`).join("") },
  wordhints: { color: "#983c62", draw: () =>
    who([1, 4, 2, 2], 200, 232, 200) + [["MOON", 88, 250, -5, "#fff3d6"], ["FISH", 200, 244, 2, "#ff8a6b"], ["KING", 312, 250, 5, "#fff3d6"], ["TREE", 92, 328, 3, "#7cc0ff"], ["BANK", 204, 324, -3, "#fff3d6"], ["", 314, 330, -4, "#33262c"]].map(([w, x, y, r, f]) => at(x, y, r, box(-52, -34, 104, 68, f, 9) + say(w, 29, "#3a2230"))).join("") +
    at(314, 322, -12, `<ellipse cx="-13" cy="-22" rx="11" ry="21" fill="#dff4ff" transform="rotate(-24 -13 -22)"/><ellipse cx="11" cy="-22" rx="11" ry="21" fill="#dff4ff" transform="rotate(20 11 -22)"/><ellipse rx="33" ry="20" fill="#ffd04d"/>` + curve("M-9-18V18M8-18V18", INK, 8) + dot(-22, -4, 4)) },
  poker: { color: "#16777f", draw: () =>
    who([8, 5, 10, 12], 200, 296, 265) + `<ellipse cx="200" cy="400" rx="340" ry="130" fill="#7a4a26"/><ellipse cx="200" cy="408" rx="318" ry="120" fill="#1f9a62"/>` +
    at(170, 300, -12, card(at(0, 4, 0, spade, 1.2) + at(-28, -42, 0, say("A", 24, INK)))) + at(238, 304, 10, card(at(0, 4, 0, heart, 1.2) + at(-28, -42, 0, say("A", 24, "#d23a22")))) + at(72, 346, 0, chips(5, "#e5402a")) + at(334, 346, 0, chips(7, "#3a6fd8")) + at(350, 362, 0, chips(2, "#ffb71f")) },
  curves: { color: "#4b7a1f", draw: () =>
    box(-1500, -1500, 3400, 3400, "#26331a") + curve("M-1200 330C-600 330-60 350 60 300S130 110 220 90 330 130 320 190", "#ff5a45", 26) + curve("M1500 60C900 60 420 20 350 60S270 230 190 230 80 180 92 120", "#4db4ff", 26) + curve("M-1200 420C-300 420 330 440 350 340S260 270 220 320", "#ffd04d", 26) +
    who([6, 0, 9, 7], 318, 256, 108, 0) + who([1, 11, 0, 4], 92, 136, 108, 0) + who([3, 2, 7, 3], 212, 372, 108, 0) },
  turf: { color: "#2b6f8f", draw: () =>
    shape("M-1500 250C-700 190-200 240 20 226 120 218 150 262 168 318 184 368 150 420 60 440L-1500 1900z", "#a8431f") + shape("M-1500 226C-700 166-200 216 20 202 120 194 150 238 168 294 184 344 150 396 60 416L-1500 1900z", "#ff8a2b") +
    shape("M1900-1500V170C900 200 420 190 330 160 250 130 236 60 262-20L300-1500z", "#5a9a1c") + shape("M1900-1500V146C900 176 420 166 330 136 250 106 236 36 262-44L300-1500z", "#97df34") +
    curve("M120 330C190 380 330 380 344 300 352 250 300 236 262 250", "#ffc08a", 30) + curve("M290 90C240 150 150 170 110 110", "#cdf59a", 30) +
    who([6, 0, 9, 7], 246, 322, 150, -8) + who([0, 11, 0, 4], 96, 156, 135, 8) },
  blast: { color: "#b03a2a", draw: () =>
    ground(290, "#8c2a1c") + shape("M200 40l28 76 70-50-22 82 100 0-80 54 80 60-104-10 14 84-66-56-46 76-16-88-92 40 50-76-96-22 88-40-62-68 90 18z", "#ffb71f") + shape("M200 110l16 50 48-20-18 46 60 18-60 24 22 48-52-22-20 48-22-48-52 18 24-46-58-22 60-20-22-48 52 20z", "#fff0b0") +
    at(62, 306, 0, crate) + at(62, 228, 6, crate, 0.9) + at(346, 306, 0, crate) + who([0, 11, 4, 5], 270, 345, 170, 14) + at(150, 292, 0, bomb(), 0.8) },
  tanks: { color: "#5f6b2c", draw: () =>
    dot(320, 105, 42, "#f2d467") + shape("M-1500 330C-600 330-160 330 0 316 80 306 90 290 160 290S280 300 330 250 430 200 520 230 1000 330 1900 300V1900H-1500z", "#8a5a34") +
    `<path d="M214 168C270 60 350 90 372 196" fill="none" stroke="#fffdf7" stroke-width="7" stroke-dasharray="2 17" stroke-linecap="round"/>` + who([5, 8, 11, 2], 128, 250, 165) + `<g transform="translate(10 214) rotate(-32 160 12)">${box(160, 0, 100, 24, "#3f6d3a", 10)}</g>` + box(66, 206, 124, 52, "#4f8a48", 20) + box(36, 246, 184, 34, "#5fa056", 14) + box(28, 266, 200, 42, "#2f3326", 21) + [54, 91, 128, 165, 202].map((x) => dot(x, 287, 13, "#8b909c")).join("") },
  sketchphone: { color: "#7a4fc0", draw: () =>
    ground(320, "#633ca5") + who([3, 6, 5, 6], 92, 325, 185) + who([4, 1, 3, 10], 312, 325, 185) + curve("M158 270C185 300 215 300 242 270", "#fffdf7", 5) + at(148, 262, 62, box(-20, -26, 40, 52, "#c9ccd4", 6) + box(-20, -14, 40, 24, "#e5402a")) + at(252, 262, -62, box(-20, -26, 40, 52, "#c9ccd4", 6) + box(-20, -14, 40, 24, "#3a6fd8")) +
    shape("M112 52h176c14 0 22 8 22 20v66c0 12-8 20-22 20H176l-34 28 6-28h-36c-14 0-22-8-22-20V72c0-12 8-20 22-20z", "#fffdf7") + curve("M130 128c0-26 22-34 42-32 14 2 20 12 18 22h-60zM136 128v12M180 128v12M190 104c10-14 20-4 14 6", "#3f9b46", 6) + at(256, 108, 0, say("?", 72, "#e5402a")) },
  punchline: { color: "#a8541a", draw: () =>
    shape("M130-400H270L390 350H10z", "#c9702c") + `<ellipse cx="200" cy="350" rx="190" ry="38" fill="#e59a4e"/>` + who([9, 0, 1, 11], 215, 356, 265) + at(112, 232, 0, mic, 0.95) + at(334, 116, 12, shape("M-52-34h104c10 0 16 6 16 16v36c0 10-6 16-16 16H0l-34 26 6-26h-24c-10 0-16-6-16-16v-36c0-10 6-16 16-16z", "#fffdf7") + say("HA", 46, "#d23a22"), 0.95) },
  imposter: { color: "#4a5568", draw: () =>
    ground(325, "#394252") + who([5, 7, 7, 3], 78, 318, 190) + who([5, 7, 7, 3], 322, 318, 190) + dot(200, 200, 118, "#ffd04d") +
    `<g transform="translate(200 345) scale(1.3) translate(-100 -198)">${shape("M36 198c-14 0-20-12-14-24 8-14 24-18 24-40 0-10-6-18-6-34 0-36 24-56 60-56s61 20 60 56c0 16-7 24-6 34 1 22 18 26 25 40 5 12-1 24-15 24z", "#17181d")}${line("M100 56c-2-14 2-22 0-34", 6, "#17181d")}${shape("M100 28C88 6 66 6 56 14c6 18 26 24 44 14zM100 24c8-22 30-24 42-16-4 20-24 28-42 16z", "#17181d")}${shape("M62 84l30 12c-4 14-26 12-30-12zM138 84l-30 12c4 14 26 12 30-12z", "#fff")}</g>` + at(200, 290, 0, say("?", 74)) },
  lastcard: { color: "#b32b52", draw: () =>
    who([1, 11, 0, 1], 200, 290, 265) + [["7", "#2f86d8", -30], ["3", "#3f9b46", -10], ["7", "#e8a80f", 10], ["1", "#e5402a", 30]].map(([n, c, a], i) => `<g transform="translate(200 470) rotate(${a}) translate(0 ${i === 3 ? -200 : -176})">${box(-50, -72, 100, 144, "#fffdf7", 14)}${box(-41, -63, 82, 126, c, 9)}${at(0, 0, 0, say(n, 78))}</g>`).join("") },
  stadtlandfluss: { color: "#1b7a8c", draw: () =>
    dot(300, 92, 38, "#ffd04d") + shape("M170 270c60-120 100-130 150-60s110 10 400 60v80H170z", "#5cb84f") + shape("M250 200l58-92 70 104z", "#8b93a6") + shape("M285 144l23-36 26 40-14 8-12-10-12 8z", "#fff") +
    box(24, 120, 62, 170, "#ffb08a") + box(90, 78, 56, 212, "#fff3d6") + box(150, 150, 54, 140, "#ff7f66") + [[38, 140], [60, 140], [38, 172], [60, 172], [38, 204], [60, 204], [102, 98], [124, 98], [102, 130], [124, 130], [102, 162], [124, 162], [102, 194], [124, 194], [164, 170], [184, 170], [164, 202], [184, 202]].map(([x, y]) => box(x, y, 11, 17, "#31505c")).join("") +
    shape("M-1500 262C-400 240 200 290 420 262S1000 250 1900 262V1900H-1500z", "#4db4e8") + who([4, 5, 5, 8], 236, 372, 190) + shape("M-1500 330C-400 316 140 346 250 330S900 320 1900 330V1900H-1500z", "#2f93cf") + curve("M40 300h50M330 296h44M60 366h64M300 362h54", "#a5ddf7", 7) },
  typerace: { color: "#3565b8", draw: () =>
    curve("M-60 130H60M-90 175H30M-40 220H50", "#7fa8ea", 9) + ground(292, "#274f96") + who([0, 2, 9, 5], 262, 268, 195, 13) + who([4, 7, 0, 10], 108, 262, 160, 11) + ["Q", "W", "E", "R", "T"].map((l, i) => at(36 + i * 82, 296, 0, key(l, i === 3 ? "#ffd04d" : undefined))).join("") + ["A", "S", "D", "F", "G"].map((l, i) => at(58 + i * 82, 378, 0, key(l))).join("") },
  cloudstead: { color: "#5f9a98", draw: () => {
    const tile = (x, y, fill) => at(x, y, 0, `<path d="M0-92L80-46V46L0 92-80 46V-46z" fill="#efe2c2" stroke="#efe2c2" stroke-width="16" stroke-linejoin="round"/><path d="M0-84L73-42V42L0 84-73 42V-42z" fill="${fill}"/>`);
    const home = (x, y, fill, scale) => at(x, y, 0, box(-26, -30, 52, 44, "#fffdf7") + shape("M-36-26L0-60 36-26z", fill) + box(-8, -10, 16, 24, "#22333b"), scale);
    return tile(40, 90, "#b4cb7c") + tile(200, 90, "#5c9468") + tile(360, 90, "#cf8460") + tile(-40, 228, "#93a5b1") + tile(120, 228, "#e6c063") + tile(280, 228, "#b4cb7c") + tile(440, 228, "#5c9468") + tile(40, 366, "#cf8460") + tile(200, 366, "#93a5b1") + tile(360, 366, "#e6c063") +
      who([7, 3, 0, 5], 200, 300, 230) + home(86, 316, "#d9573f", 1.25) + home(318, 316, "#2f6fb3", 1.25) + at(306, 104, 0, shape("M-40 18C-66 18-66-14-40-16-38-46-4-50 8-30 28-40 48-24 44-4 60 2 58 18 44 18z", "#22333b") + shape("M4 18L-14 42H-2L-8 62 16 34H4L12 18z", "#eda320"));
  } },
};

/** A game's picture. It fills its box and crops what does not fit. */
export function scene(game) {
  const { color, draw } = scenes[game];
  const picture = drawing("0 0 400 400", box(-1500, -1500, 3400, 3400, color) + draw());
  picture.setAttribute("preserveAspectRatio", "xMidYMid slice");
  return picture;
}

// Character, place and size. The small ones stand in front.
const crew = [
  [[2, 7, 3, 0], 130, 330], [[0, 8, 9, 7], 385, 380], [[8, 5, 10, 12], 1215, 380], [[6, 1, 2, 9], 1475, 330],
  [[1, 0, 4, 8], 250, 250], [[4, 2, 0, 10], 580, 300], [[5, 11, 6, 3], 1040, 300], [[3, 3, 7, 2], 1350, 250],
];

/** The crowd on the home page. `show` puts the player's own character in the middle, in the group with the class "mine". */
export function crowd() {
  const hand = [back, card(at(0, 4, 0, heart, 1.2)), card(at(0, 4, 0, spade, 1.2))];
  const picture = drawing("0 0 1600 460", `
    ${crew.map(([avatar, x, size]) => `<g class="hop">${who(avatar, x, 470, size)}</g>`).join("")}
    ${at(505, 335, -20, flag, 0.9)}${at(120, 395, -24, pencil, 1.1)}${at(278, 420, 0, bomb(), 0.62)}
    ${hand.map((one, i) => `<g transform="translate(1210 510) rotate(${i * 26 - 26}) translate(0 -118)">${one}</g>`).join("")}
    ${at(1000, 340, 14, mic, 0.8)}${at(1500, 445, 6, pin("#3f7fe0"), 1.3)}
    <g class="hop mine"></g>`);
  picture.setAttribute("preserveAspectRatio", "xMidYMax slice");
  const mine = picture.querySelector(".mine");
  return { picture, mine, show: (avatar) => (mine.innerHTML = who(avatar, 800, 470, 410)) };
}
