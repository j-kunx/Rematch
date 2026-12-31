// The pictures of the games and the crowd on the home page. How to draw a new one: docs/art-direction.md.
// No style attributes, the site's CSP blocks them.
import { drawing } from "./drawing.js";
import {
  BONE, BONE_DARK, COAL, COAL_LIGHT, OUTLINE, RED, RED_DARK, RED_LIGHT, STEEL, SUN, TONES, ace, at, back, bomb, box,
  burst, can, chip, crate, creature, curve, cyclops, dot, goggles, headphones, heart, hex, home, joy, key, line,
  mascot, mic, number, open, pencil, pin, pixels, rays, say, shape, snake, spade, stand, tankBody, tile, visor,
} from "./scene-parts.js";

const wide = (y, fill) => box(-900, y, 2300, 900, fill);
const flash = "#fff1b8", cool = "#c9f1ff";

/** Each game's picture, 480 by 400 with room around it. The title covers everything below y = 270. */
const scenes = {
  geobingo: ([, b, d]) => dot(290, 170, 188, b) + shape("M-60 300l150-60 120 44 130-50 220 60v300H-60z", "#fff0cd") + shape("M90 240l120 44v300H90zM340 234l220 60v290H340z", "#e6d2a4") + curve("M-20 330C90 280 200 360 420 290", "#ff9d3c", 13) +
    stand({ skin: "yellow", hair: "propeller", eyes: open({ look: [-8, 4], xs: [70, 124] }), mouth: "grin" }, 282, 340, 300, 3) + at(326, 176, 0, curve("M44 46L104 112", d, 28) + curve("M44 46L104 112", "#8a4b22", 18) + dot(0, 0, 66, COAL) + dot(0, 0, 54, BONE) + dot(-12, 8, 27) + dot(-20, -4, 8, BONE) + curve("M-38-22C-32-34-22-42-10-44", "#bfe6f5", 8)) + at(84, 282, -10, pin(), 2),
  geoduel: ([, b, d]) => shape("M-400-400H300L180 900H-400z", b) + stand({ skin: "blue", hair: "fire", eyes: open({ look: [10, 2], brow: "fierce" }), mouth: "grit", rim: BONE }, 92, 330, 285, 7) + stand({ skin: "pink", hair: "horns", eyes: open({ look: [-10, 2], brow: "fierce" }), mouth: "shout", light: "right", rim: BONE }, 388, 330, 285, -7) +
    dot(240, 440, 176, d) + dot(240, 440, 164, "#3fa9ea") + shape("M120 330c40-50 90-40 104-14s-12 42-34 50-6 60-40 60-60-50-30-96zM270 300c50-8 100 40 116 92s-50 20-68 6-60-80-48-98z", "#6fc94f") + at(240, 284, 0, pin(), 1.45),
  scribble: ([, b, d]) => curve("M-60 250C40 40 130 40 120 150S20 250 90 90 270-20 300 80 200 240 330 60 520 40 560 160", b, 26) + stand({ skin: "orange", hair: "antennae", eyes: open({ look: [7, 6], brow: "up" }), mouth: "tongue" }, 190, 340, 300, -4) +
    at(306, 300, 38, box(-9, -194, 40, 230, `${d}`, 6), 1.55) + at(306, 292, 38, pencil(), 1.65) + curve("M168 330C120 300 60 330-20 296", BONE, 13),
  beatguess: ([, b, d]) => rays(240, 175, 14, b) + dot(240, 180, 192, d) + [164, 138].map((r) => `<circle cx="240" cy="180" r="${r}" fill="none" stroke="#7a2a4c" stroke-width="5"/>`).join("") +
    stand({ skin: "mint", hair: undefined, eyes: joy, mouth: "shout", over: headphones(SUN, "#d99a12") }, 240, 338, 306, -5) + at(66, 128, -14, dot(0, 0, 22, BONE) + box(13, -98, 10, 98, BONE) + shape("M13-98C34-90 58-80 54-46 44-62 32-66 13-66z", BONE)) + at(410, 116, 12, dot(-26, 0, 18, BONE) + dot(30, -8, 18, BONE) + box(-17, -76, 9, 76, BONE) + box(39, -84, 9, 76, BONE) + shape("M-17-76L48-86V-66L-17-56z", BONE)),
  posterguess: ([, b, d]) => rays(320, 130, 12, b) + at(312, 146, 7, box(-112, -128, 236, 270, d, 6) + box(-120, -136, 236, 270, BONE, 6) + `<g transform="translate(-108 -124)">${pixels(26.6)}</g>`) + stand({ skin: "lilac", hair: "spaghetti", eyes: goggles({ look: [11, -5] }), mouth: "ooh", light: "right", rim: flash }, 118, 338, 280, 6),
  crosswired: ([, b, d]) => shape("M-400 40L900-100V120L-400 260z", b) + stand({ skin: "lilac", hair: "sprout", eyes: () => box(30, 70, 140, 36, COAL, 5) + shape("M160 78l40-14-10 24 14 16-40-6z", COAL), mouth: "grit", rim: cool }, 72, 330, 238, -7) + stand({ skin: "orange", hair: "plaster", eyes: open({ look: [-9, 6], brow: "worry" }), mouth: "none", light: "right", rim: cool, over: `<g transform="rotate(-5 100 140)">${box(58, 126, 84, 30, STEEL, 3)}</g>` }, 408, 330, 238, 7) +
    stand({ skin: "yellow", eyes: open({ look: [0, 10], r: 25, xs: [74, 126], brow: "worry" }), mouth: "shout", rim: cool, over: headphones(COAL, "#000") }, 240, 296, 262) + box(126, 226, 228, 180, COAL, 16) + box(144, 240, 192, 60, "#4a0f08", 7) + at(240, 270, 0, say("0:07", 52, "#ff5a40")) +
    curve("M-40 180C80 300 100 190 170 236", RED, 13) + curve("M520 170C420 300 380 190 312 236", SUN, 13),
  fuse: ([, b]) => rays(414, 62, 13, b) + stand({ skin: "green", hair: "sprout", eyes: open({ look: [10, -6], r: 26, xs: [72, 126], brow: "worry" }), mouth: "shout", light: "right", rim: flash }, 128, 334, 290, -9) + at(330, 196, 4, bomb(at(0, 8, 0, say("SCH", 52)), COAL, SUN), 1.55),
  golf: ([, b, d]) => dot(120, 120, 150, b) + shape("M-600 230C-200 190 120 250 300 220S800 190 1100 230V1200H-600z", "#4fb544") + shape("M-600 300C-200 270 160 320 340 292S800 280 1100 300V1200H-600z", "#2f8f3a") + at(404, 236, 4, box(-4, -216, 9, 216, BONE, 4) + shape("M5-214L-96-180 5-146z", RED) + shape("M5-172L-60-168 5-146z", RED_DARK)) +
    stand({ skin: "pink", hair: "horns", eyes: open({ look: [10, 9], brow: "fierce" }), mouth: "sly", rim: BONE }, 150, 326, 288, 5) + curve("M236 176L298 300", STEEL, 13) + shape("M286 286l62 8c10 20-8 28-54 22z", COAL_LIGHT) + dot(380, 280, 40, "#1c6a28") + dot(376, 268, 40, BONE) + shape("M396 233a40 40 0 0 1-30 74c26-12 40-44 30-74z", BONE_DARK) + [[360, 256], [376, 250], [366, 272], [383, 268]].map(([x, y]) => dot(x, y, 4, BONE_DARK)).join(""),
  luegen: ([, b]) => shape("M150-300H330L480 900H0z", b) + stand({ skin: "cream", hair: "hat", eyes: open({ look: [-13, 1], brow: "cocky" }), mouth: "sly" }, 214, 326, 290, -3) + [-26, -9, 8, 25].map((a, i) => `<g transform="translate(330 500) rotate(${a}) translate(0 -238) scale(1.25)">${i === 2 ? ace(spade, COAL) : back(RED, RED_LIGHT)}</g>`).join(""),
  wordhints: ([, b, d]) => dot(240, 150, 180, b) + stand({ skin: "blue", hair: "cone", eyes: cyclops({ look: [8, 14] }), mouth: "none", rim: flash }, 240, 292, 300) + tile("MOON", 70, 190, -5, BONE, COAL, BONE_DARK, 1.2) + tile("KING", 410, 190, 5, BONE, COAL, BONE_DARK, 1.2) + tile("FISH", 240, 218, 0, RED, "#fff", RED_DARK, 1.42) + wide(286, d),
  poker: ([, b, d]) => dot(240, 130, 190, b) + stand({ skin: "grey", hair: "hat", eyes: visor, mouth: "grin", rim: BONE }, 232, 322, 296, -3) + `<ellipse cx="240" cy="470" rx="520" ry="190" fill="${d}"/>` + at(386, 238, 15, ace(heart, RED), 1.4) + at(84, 240, -15, ace(spade, COAL), 1.4) + at(76, 84, -20, chip("#2f6fe0"), 1.05) + at(420, 78, 18, chip(RED), 1.05) + at(236, 306, 0, chip("#2f6fe0"), 1),
  curves: ([, b]) => [[60, 60, SUN], [240, 250, "#ff8fd0"], [452, 238, "#4fe3d0"], [30, 190, "#c08bff"], [254, 44, SUN]].map(([x, y, c]) => dot(x, y, 20, b) + dot(x, y, 11, c)).join("") + snake("M700-60C480-60 470 90 372 92S300 90 278 96", 278, 100, 172, "#3fb0ff", "#0e4f8a", "#93d5ff", 1.4) + snake("M-300 360C-80 380-10 330 40 260S90 190 130 178", 138, 180, -14, RED, "#7a1808", RED_LIGHT, 1.6),
  turf: ([, b, d]) => shape("M-600 160C-200 120 40 150 90 230S60 380 0 900H-600z", "#d9621a") + shape("M-600 140C-200 100 40 130 90 210S60 360 0 900H-600z", "#ff9434") + curve("M70 262C170 330 420 330 432 200 440 90 370 48 300 74", d, 62) + curve("M70 246C170 314 420 314 432 184 440 74 370 32 300 58", "#ffc08a", 56) + stand({ skin: "orange", hair: "banana", eyes: open({ look: [-10, 3], brow: "fierce" }), mouth: "grin", rim: flash }, 246, 262, 250, -10),
  blast: ([, b]) => at(250, 170, 0, burst(330, 13, 0.56, b, 0.2) + burst(220, 13, 0.56, SUN, 0.35) + burst(150, 11, 0.6, "#fff3c4")) + at(52, 96, -24, crate, 0.95) + at(74, 262, 9, crate, 1.05) + at(440, 262, -14, crate, 0.95) + stand({ skin: "green", hair: "horns", eyes: open({ look: [9, -8], brow: "fierce" }), mouth: "grin", light: "right", rim: flash }, 214, 338, 282, -5) + at(374, 146, 10, bomb("", COAL, SUN), 1.08),
  tanks: ([, b, d]) => dot(110, 120, 96, SUN) + shape("M-600 300C-100 230 160 320 340 262S800 200 1100 260V1200H-600z", "#7a4b28") + shape("M-600 330C-100 290 200 340 400 296S900 270 1100 300V1200H-600z", "#553117") + stand({ skin: "mint", hair: "cone", eyes: open({ look: [10, -4], brow: "fierce" }), mouth: "shout", light: "right", rim: flash }, 156, 262, 236, -3) + at(218, 214, -22, box(0, -18, 158, 36, d, 10) + box(0, -18, 158, 15, "#456b36", 8) + box(140, -24, 28, 48, "#456b36", 6)) + at(412, 134, 0, burst(82, 10, 0.5, RED) + burst(54, 9, 0.5, SUN) + dot(0, 0, 17, BONE)) + at(42, 246, -2, tankBody("#456b36", "#6d9c4e", "#456b36"), 1.18),
  sketchphone: ([, b, d]) => shape("M240-400L900-400V900H240z", b) + stand({ skin: "yellow", hair: "fish", eyes: joy, mouth: "shout", rim: BONE }, 84, 334, 268, 6) + stand({ skin: "blue", hair: "mop", eyes: open({ look: [-8, 0], r: 26, xs: [74, 126], brow: "up" }), mouth: "ooh", light: "right", rim: BONE }, 404, 334, 268, -6) + curve("M196 246C226 254 262 254 290 178", BONE, 6) + at(168, 246, 84, can(RED, RED_DARK), 1.15) + at(308, 160, -80, can(SUN, "#d99a12"), 1.15),
  punchline: ([, b]) => shape("M200-300H320L520 900H20z", b) + `<ellipse cx="270" cy="350" rx="260" ry="48" fill="#ffc27a"/>` + stand({ skin: "blue", hair: "spaghetti", eyes: joy, mouth: "shout", rim: flash }, 286, 338, 296, 7) + at(130, 176, 14, mic(), 1.5) + at(436, 74, 12, say("HA", 74, BONE)) + at(52, 70, -14, say("HA", 54, BONE)),
  imposter: ([, b]) => rays(240, 170, 10, b) + stand({ skin: "mint", hair: "sprout", eyes: open({ look: [9, 2], brow: "worry" }), mouth: "smile", rim: BONE }, 76, 326, 232, -5) + stand({ skin: "mint", hair: "sprout", eyes: open({ look: [-9, 2], brow: "worry" }), mouth: "smile", light: "right", rim: BONE }, 404, 326, 232, 5) +
    stand({ dark: ["#15161d", "#0b0b10", "#15161d"], hair: undefined, rim: RED, mouth: "none", eyes: () => shape("M54 78l38 14c-4 19-34 17-38-14zM146 78l-38 14c4 19 34 17 38-14z", BONE) + shape("M60 128c26 12 54 12 80 0-4 22-20 32-40 32s-36-10-40-32z", BONE) + line("M74 134v18M87 137v21M100 138v22M113 137v21M126 134v18M64 144c24 8 48 8 72 0", 4, "#15161d"), over: line("M100 60V32", 7, "#15161d") + shape("M100 30C88 6 64 6 54 16c6 20 28 26 46 14zM100 26c8-24 32-26 44-18-4 22-26 30-44 18z", RED) }, 240, 342, 308),
  lastcard: ([, b]) => rays(330, 190, 12, b) + stand({ skin: "blue", hair: "egg", eyes: open({ look: [9, 4], brow: "fierce" }), mouth: "shout", light: "right", rim: flash }, 138, 336, 290, -6) + at(344, 164, 13, number("1", "#ffb400"), 2.05),
  stadtlandfluss: ([, b, d]) => dot(380, 90, 62, SUN) + shape("M200 300L370 96 560 300z", "#57698c") + shape("M370 96l52 56-26 14-22-18-26 20-22-14z", BONE) + [[-24, 90, 84, RED], [66, 30, 72, "#fff0cd"], [420, 150, 90, "#ff9d3c"]].map(([x, y, w, c]) => box(x, y, w, 400, c) + Array.from({ length: 8 }, (_, r) => [0.2, 0.6].map((k) => box(x + w * k, y + 18 + r * 34, 13, 19, d)).join("")).join("")).join("") +
    stand({ skin: "green", hair: "fish", eyes: open({ look: [7, 5], brow: "fierce" }), mouth: "grin", rim: BONE }, 246, 330, 278, 4) + shape("M-600 280C-200 256 100 306 260 280S700 262 1100 284V1200H-600z", "#2f9fe0") + curve("M10 306h64M380 300h70", "#a5ddf7", 9),
  cloudstead: ([, b, d]) => shape("M-900-400H1400V92H-900z", d) + shape("M70 96C10 96 10 30 66 26 70-34 160-40 182 6 230-26 290 0 286 46 330 50 330 96 290 96z", "#5b7f86") + shape("M330 60L270 170H314L290 260 392 140H344L372 60z", SUN) + hex(40, 300, "#e6b93f", 1.25) + hex(230, 300, "#6fc25a", 1.25) + hex(420, 300, "#d9693f", 1.25) + stand({ skin: "cream", hair: "fire", eyes: open({ look: [9, -7], r: 24, xs: [74, 126], brow: "up" }), mouth: "shout", light: "right", rim: flash }, 176, 316, 268, -4) + at(400, 262, 3, home(RED, RED_DARK), 1.8),
  typerace: ([, b, d]) => shape("M-300 70L330 44-300 100zM-300 150L300 140-300 186zM-300 226L260 214-300 256z", b) + stand({ skin: "pink", hair: "mop", eyes: open({ look: [10, 0], brow: "worry" }), mouth: "grit", rim: BONE }, 112, 236, 214, 14) + stand({ skin: "green", hair: "fire", eyes: open({ look: [11, 0], brow: "fierce" }), mouth: "tongue", rim: BONE }, 320, 252, 262, 15) + ["Q", "W", "E", "R", "T"].map((l, i) => at(26 + i * 108, 258, 0, l === "R" ? key(l, RED, "#fff", RED_DARK) : key(l), 1.3)).join(""),
};

/** A game's picture. It fills its box and crops what does not fit. `still` comes closer, for places without a title on it. */
export function scene(game, still) {
  const tones = TONES[game];
  const picture = drawing(still ? "8 4 464 363" : "-44 8 568 474", box(-1200, -1200, 2880, 2880, tones[0]) + scenes[game](tones));
  picture.setAttribute("preserveAspectRatio", "xMidYMin slice");
  return picture;
}
/** The deep tone of a game's picture, which its title stands on. */
export const deepTone = (game) => TONES[game][2];

// --- The crowd on the home page: x is where they stand ---
const behind = [[90, 330], [300, 390], [500, 430], [1100, 430], [1300, 390], [1510, 330]];
const put = (body, x, size) => `<g class="hop"><g transform="translate(${x} 440) scale(${size / 200}) translate(-100 -198)">${body}</g></g>`;
const crew = [
  [{ skin: "lilac", hair: "antennae", eyes: cyclops({ look: [12, -4] }), mouth: "grin" }, 196, 290], [{ skin: "yellow", hair: "banana", eyes: open({ look: [9, -4], brow: "cocky" }), mouth: "sly" }, 404, 345],
  [{ skin: "pink", hair: "horns", eyes: open({ look: [9, -5], brow: "up" }), mouth: "tongue" }, 590, 262], [{ skin: "mint", eyes: joy, mouth: "shout", light: "right", over: headphones(SUN, "#d99a12") }, 1010, 262],
  [{ skin: "grey", hair: "hat", eyes: visor, mouth: "grin", light: "right" }, 1196, 345], [{ skin: "green", hair: "fire", eyes: open({ look: [-9, -4], brow: "fierce" }), mouth: "grit", light: "right" }, 1404, 290],
];

/** The crowd on the home page. `show` puts the player's own character in the middle, in the group with the class "mine". */
export function crowd() {
  const picture = drawing("0 -52 1600 472", behind.map(([x, size]) => put(shape(OUTLINE, "#b52d18"), x, size)).join("") +
    crew.map(([who, x, size]) => put(mascot(who), x, size)).join("") + `<g class="hop mine"></g>`);
  picture.setAttribute("preserveAspectRatio", "xMidYMax slice");
  const mine = picture.querySelector(".mine");
  return { picture, mine, show: (avatar) => (mine.innerHTML = at(800, 440, 0, `<g transform="translate(-100 -198)">${creature(avatar)}</g>`, 1.95)) };
}
