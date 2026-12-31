import { api } from "./api.js";
import { drawing, icon } from "./drawing.js";

// The characters people put together. A character is a list of numbers: [colour, mouth, eyes, hair].
// The server checks them against PARTS in src/session.ts, so both need the same counts.

// Skin, shade, and a second colour for hair
export const colors = [
  ["#a8dc4f", "#7fb52f", "#ff7fb6"],
  ["#74c7f5", "#469fd2", "#ffd04d"],
  ["#c3a4fa", "#9a78dc", "#a8ec5c"],
  ["#ffd04d", "#dfa61f", "#6fb7ff"],
  ["#ff9ecb", "#e06fa4", "#6fe0c8"],
  ["#6fe0c0", "#3cb394", "#ff9a5c"],
  ["#ffa45c", "#df7c31", "#fff0c9"],
  ["#f3e6cf", "#cdb893", "#ff7d6b"],
  ["#d5d9e2", "#a4aab8", "#c9f04f"],
  ["#b98563", "#8f6042", "#ffc3dc"],
];

export const INK = "#1b1a1f";
const WHITE = "#fffdf7";
export const line = (d, width = 5, color = INK) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const shape = (d, color = INK) => `<path d="${d}" fill="${color}"/>`;
export const dot = (x, y, r, color = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const ball = (x, y, r, px = 0, py = 0, pupil = r * 0.45) => dot(x, y, r, WHITE) + dot(x + px, y + py, pupil);

const mouths = [
  // Grin with teeth of every size
  () => shape("M56 124c28 9 62 9 90-2-1 28-19 43-45 43s-44-14-45-41z") + shape("M64 127l15 3-2 14-11-2zM83 130h13l1 20-13-1zM101 130l12-1-1 10-10 1zM117 128l17-3-4 20-12-1z", WHITE),
  // Buck teeth
  () => line("M66 128c20 13 48 13 68-1", 6) + shape("M86 135h13v23c-7 3-13 1-13-4zM101 135h14v17c-1 6-8 8-14 5z", WHITE),
  // A tongue that is far too long
  () => shape("M68 124h64c0 15-12 23-32 23s-32-8-32-23z") + shape("M88 134h26c2 18-4 24 2 38 4 10-6 19-16 16-12-3-12-16-9-28 2-8-3-16-3-26z", "#f2557c") + line("M101 142c1 10-2 16 0 28", 3, "#b92f57"),
  // Duck bill
  () => shape("M54 134c12-20 30-10 46-16 16 6 34-4 46 16 5 9-8 14-46 14s-51-5-46-14z", "#ff9a2e") + shape("M64 146c22 6 50 6 72 0-4 14-18 20-36 20s-32-6-36-20z", "#d9731a") + dot(90, 128, 2.5) + dot(110, 128, 2.5),
  // Zipped shut
  () => line("M58 136c28 6 56 6 82 0", 7, "#6d717d") + line("M66 129v15M78 131v15M90 132v15M102 132v15M114 131v15M126 129v15", 4, WHITE) + shape("M136 130h13v12l-3 16h-8l-3-16z", "#c9ccd4") + dot(142, 152, 2.5),
  // Lips
  () => shape("M60 137c10-7 22-20 32-17 5 1 6 4 8 4s3-3 8-4c10-3 22 10 32 17-12 15-24 22-40 22s-28-7-40-22z", "#ea3d5e") + line("M66 137c22 5 46 5 68 0", 4, "#8d1734"),
  // Tiny mouth, much drool
  () => `<ellipse cx="100" cy="134" rx="9" ry="8" fill="${INK}"/>` + shape("M102 138h9c2 14-2 18 2 28 2 8-10 9-11 1-1-10 2-16 0-29z", "#bfeaff"),
  // Mouth that lost its way
  () => line("M58 142c8-18 16-18 22-4s14 12 20-2 14-14 20 0 12 12 20-6", 6.5),
  // Underbite
  () => line("M60 142c22-10 58-10 80 0", 6.5) + shape("M70 139l4-24 12 20zM114 135l13-21 4 24z", WHITE),
  // Braces
  () => shape("M60 122h80c4 24-14 36-40 36s-44-12-40-36z") + shape("M65 125h70c1 10-5 16-9 18H74c-5-3-9-9-9-18z", WHITE) + line("M67 134h66", 3, "#5d8fd6") + [76, 88, 100, 112, 124].map((x) => `<rect x="${x - 3.5}" y="130" width="7" height="8" rx="1.5" fill="#7d8494"/>`).join(""),
  // Moustache with somebody behind it
  (c) => shape("M100 128c-10-14-32-12-40 2-6 10-18 10-24 2 0 24 40 34 64 14 24 20 64 10 64-14-6 8-18 8-24-2-8-14-30-16-40-2z", c) + line("M92 158c5 3 11 3 16 0"),
  // Scream
  () => `<ellipse cx="100" cy="143" rx="25" ry="30" fill="${INK}"/>` + shape("M80 160c4-14 36-14 40 0-6 12-34 12-40 0z", "#f2557c") + shape("M97 113h6v14a3 3 0 0 1-6 0z", "#f2557c"),
];

const eyes = [
  // Googly, each looking somewhere else
  () => ball(76, 88, 22, -8, 7) + ball(124, 86, 22, 7, -8),
  // Cyclops
  (_c, _s, shade) => ball(100, 84, 31, 3, 4, 14) + dot(108, 81, 5, WHITE) + line("M70 72c8-18 52-18 60 0", 6, shade),
  // Three
  () => ball(66, 92, 16, 3, 3) + ball(100, 74, 18, 0, 4) + ball(134, 92, 16, -3, 3),
  // On stalks
  (_c, skin) => line("M58 96C44 90 32 78 28 60M142 96c14-6 26-18 30-36", 11, skin) + ball(27, 52, 19, 6, 4) + ball(173, 52, 19, -8, -3),
  // One huge, one tiny
  () => ball(78, 86, 29, 7, 5, 12) + ball(128, 94, 11, -2, 2, 5),
  // Has not slept since Tuesday
  (_c, skin, shade) => [76, 124].map((x) => ball(x, 90, 20, 0, 7, 8) + shape(`M${x - 22} 90c0-30 44-30 44 0z`, shade) + line(`M${x - 13} 116c7 5 19 5 26 0`, 4, shade)).join(""),
  // Hypnotised
  () => [76, 124].map((x) => dot(x, 88, 21, WHITE) + line(`M${x} 88c3-4 7 1 4 5-5 6-14 1-13-7 1-11 15-14 21-5 5 9 0 20-10 21`, 4)).join(""),
  // Far too far apart
  () => dot(54, 88, 7) + dot(146, 88, 7),
  // Spider
  () => ball(82, 90, 14, 2, 3) + ball(116, 90, 14, -2, 3) + ball(60, 78, 9, 2, 1) + ball(138, 78, 9, -2, 1) + ball(88, 65, 8, 1, 2) + ball(111, 65, 8, -1, 2),
  // Furious under one eyebrow
  (c) => ball(78, 94, 17, 5, 2) + ball(122, 94, 17, -5, 2) + shape("M52 66c18 0 34 6 48 14 14-8 30-14 48-14 3 10-2 17-10 18-14 1-26 6-38 13-12-7-24-12-38-13-8-1-13-8-10-18z", c),
  // Cross-eyed behind bottle glasses
  () => [74, 126].map((x, i) => ball(x, 88, 23, i ? -11 : 11, 2, 7) + `<circle cx="${x}" cy="88" r="23" fill="none" stroke="${INK}" stroke-width="6"/>`).join("") + line("M97 86h6", 6),
  // Lizard
  () => [76, 124].map((x) => `<ellipse cx="${x}" cy="88" rx="21" ry="17" fill="#ffe14d"/><ellipse cx="${x}" cy="88" rx="4.5" ry="15" fill="${INK}"/>`).join(""),
];

export const hairs = [
  // Antennae
  (c, skin) => line("M82 54C80 36 72 28 62 22M118 54c2-18 12-24 22-36", 6, skin) + dot(60, 20, 11, c) + dot(142, 17, 11, c),
  // Fried egg
  () => shape("M48 54c-8-14 8-20 18-24 8-14 28-16 40-10 16-6 36 2 38 16 14 6 14 20 2 22-8 14-22 0-34 8-10 6-18-6-32-2-14 4-28 4-32-10z", WHITE) + dot(98, 39, 14, "#ffb71f") + dot(93, 34, 4, "#ffe08a"),
  // Traffic cone
  () => shape("M92 4h16l22 50H70z", "#ff6a2b") + shape("M85 20h30l7 15H78z", WHITE) + `<rect x="56" y="48" width="88" height="13" rx="5" fill="#ff6a2b"/>`,
  // Sprout
  () => line("M100 56c-2-14 2-22 0-34", 6, "#3f9b46") + shape("M100 28C88 6 66 6 56 14c6 18 26 24 44 14zM100 24c8-22 30-24 42-16-4 20-24 28-42 16z", "#62c95a"),
  // The last hair
  (c) => line("M100 54c-6-16-30-20-26-34 4-12 24-10 22 4-2 10-18 8-16-2", 6, c),
  // On fire
  () => shape("M64 60C48 40 66 32 66 14c12 6 14 14 14 20 4-14 14-20 14-32 18 10 22 22 20 34 6-4 8-10 8-18 16 14 26 28 14 42z", "#ff7a2b") + shape("M80 60c-8-12 4-16 6-26 8 6 8 12 8 16 4-4 8-8 8-16 12 8 18 18 12 26z", "#ffd43b"),
  // Spaghetti
  () => shape("M50 66c-2-30 22-44 50-44s52 14 50 44c-14-14-86-14-100 0z", "#ffe08a") + line("M56 60c-14 10 2 20-8 36M70 52c-10 8 0 14-6 24M88 26c-20 4-24 14-30 24M144 60c14 10-2 22 8 40M130 52c10 8-2 14 4 24M112 26c20 4 26 14 32 26M84 44c10-10 24-8 32 0M94 34c8-4 20 0 26 6", 6, "#f2bf45") + dot(100, 22, 13, "#b5533a") + dot(96, 18, 3, "#d97a5c"),
  // Horns
  () => shape("M62 66C36 62 24 40 34 14c8 18 22 26 44 34zM138 66c26-4 38-26 28-52-8 18-22 26-44 34z", "#fff0c9") + line("M42 42l12-6M52 55l12-10M158 42l-12-6M148 55l-12-10", 4, "#d9bd84"),
  // A fish, asleep
  () => shape("M44 40c18-26 66-28 88-4l24-18c-4 14-4 26 2 42l-26-14c-24 20-68 18-88-6z", "#5b9dff") + shape("M84 22c8-12 22-14 30-10l-6 14z", "#3b77d6") + line("M58 38c4 3 8 3 11 0", 4) + line("M80 30c5 7 5 14 0 20", 4, "#3b77d6"),
  // Propeller cap
  () => shape("M52 64c0-26 20-40 48-40s48 14 48 40c-28-10-68-10-96 0z", "#ef4b4b") + shape("M82 58c0-16 6-28 18-34 12 6 18 18 18 34-12-2-24-2-36 0z", "#ffd43b") + line("M100 24V12", 5, "#8b909c") + shape("M100 12C84 0 66 2 60 10c8 10 26 10 40 2 14 8 32 8 40-2-6-8-24-10-40 2z", "#5bc8ff"),
  // Mop
  (c) => shape("M44 62L22 58l14-14L20 28l22 0L38 8l22 10L70 0l14 14L100 0l14 15L132 2l6 18 22-8-2 20 22 0-14 16 14 14-22 0 8 24-18-10 2 28-14-18c-8-18-24-28-50-28S60 68 54 86L40 104l2-28-18 10z", c),
  // Banana peel
  () => shape("M92 8h14l4 22c26 0 44 14 50 46-14-8-24-16-34-20 2 12 0 22-8 34-10-10-14-20-16-34-6 12-10 22-22 30-6-12-6-22-4-32-10 6-20 14-34 20 6-30 24-44 48-46z", "#ffdf4d") + shape("M92 8h14l1 8H91z", "#7a5b2a") + line("M100 34c-1 8 0 12 2 20M84 38c-6 4-8 8-8 14M116 38c6 4 10 8 10 16", 3.5, "#dcae1f"),
  // Very small top hat
  (c) => `<g transform="rotate(14 126 40)"><rect x="110" y="8" width="34" height="38" rx="3" fill="#4a4358"/><rect x="110" y="31" width="34" height="9" fill="${c}"/><rect x="98" y="43" width="58" height="9" rx="4.5" fill="#4a4358"/></g>`,
  // Just a plaster
  () => `<g transform="rotate(-18 118 58)"><rect x="92" y="49" width="52" height="19" rx="9.5" fill="#ffd9b8"/><rect x="109" y="49" width="18" height="19" fill="#f0b98d"/></g>`,
];

export const PARTS = [colors.length, mouths.length, eyes.length, hairs.length];

/** A character as SVG markup, 200 by 200. */
export const creature = ([color, mouth, eye, hair]) => {
  const [skin, shade, second] = colors[color];
  return `
    ${shape("M36 198c-14 0-20-12-14-24 8-14 24-18 24-40 0-10-6-18-6-34 0-36 24-56 60-56s61 20 60 56c0 16-7 24-6 34 1 22 18 26 25 40 5 12-1 24-15 24z", skin)}
    ${shape("M164 198c14 0 20-12 15-24-7-14-24-18-25-40-1-10 6-18 6-34 0-14-4-26-11-35 4 42-3 70-9 86-8 24-30 40-62 47z", shade)}
    ${mouths[mouth](second)}${hairs[hair](second, skin)}${eyes[eye](second, skin, shade)}`;
};

/** The colour of a character's skin. */
export const skinOf = ([color]) => colors[color][0];

/** Draws a character. */
export const bust = (avatar) => drawing("0 0 200 200", creature(avatar));

export const isAvatar = (value) =>
  Array.isArray(value) && value.length === PARTS.length && value.every((n, i) => Number.isInteger(n) && n >= 0 && n < PARTS[i]);

const roll = (count) => Math.floor(Math.random() * count);
export const randomAvatar = () => PARTS.map(roll);

// Top to bottom, next to the part they change
const rows = [[3, "hair"], [2, "eyes"], [1, "mouth"], [0, "colour"]];

const DICE = '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" stroke-width="3"/>';

/** Fills `root` with the character maker. `onChange` gets every new character. */
export function characterMaker(root, start, onChange) {
  let avatar = start;
  const picture = document.createElement("div");
  picture.className = "bust";
  const show = () => picture.replaceChildren(bust(avatar));
  const set = (next) => {
    avatar = next;
    show();
    onChange(avatar);
  };
  const button = (className, label, d, action) => {
    const element = document.createElement("button");
    element.type = "button";
    element.className = className;
    element.title = label;
    element.setAttribute("aria-label", label);
    element.append(icon(d));
    element.addEventListener("click", action);
    return element;
  };
  const arrows = (label, d, step) => {
    const column = document.createElement("div");
    column.className = "arrows";
    for (const [part, name] of rows) {
      const count = PARTS[part];
      column.append(button("key", `${label} ${name}`, d, () => set(avatar.with(part, (avatar[part] + step + count) % count))));
    }
    return column;
  };
  const dice = button("key dice", "Randomize", DICE, () => {
    // Every part changes, so a click never seems to do nothing
    set(avatar.map((value, part) => (value + 1 + roll(PARTS[part] - 1)) % PARTS[part]));
  });
  root.classList.add("maker");
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "Your character");
  root.replaceChildren(arrows("Previous", '<path d="m15 5-7 7 7 7"/>', -1), picture, arrows("Next", '<path d="m9 5 7 7-7 7"/>', 1), dice);
  show();
  return { get: () => avatar, set: (next) => ((avatar = next), show()) };
}

/** Saves characters shortly after the last click, one request at a time. */
export function avatarSaver(onError) {
  let next;
  let timer;
  let running = Promise.resolve();
  const send = () => {
    clearTimeout(timer);
    const avatar = next;
    next = undefined;
    if (avatar) running = running.then(() => api("me", { avatar })).catch(onError);
    return running;
  };
  return {
    save(avatar) {
      next = avatar;
      localStorage.setItem("avatar", JSON.stringify(avatar));
      clearTimeout(timer);
      timer = setTimeout(send, 250);
    },
    /** Resolves once everything is saved. */
    done: send,
  };
}
