// The cards of Last Card. Every colour has its own shape, so nobody has to rely on the colour.
import { drawing } from "./drawing.js";

export const COLORS = {
  r: { name: "red", fill: "#d43f2a", dark: "#8e1f10" },
  y: { name: "yellow", fill: "#f2b92f", dark: "#7a4d00" },
  g: { name: "green", fill: "#3b9147", dark: "#1c5a27" },
  b: { name: "blue", fill: "#2f6dd0", dark: "#173f86" },
};
const CREAM = "#fff6df";
const NIGHT = "#1d1e23";

// 100 by 100 each
const SHAPES = {
  // A heart, a star, a clover and a drop
  r: '<path d="M50 94C24 76 4 58 4 35 4 6 41 1 50 27 59 1 96 6 96 35c0 23-20 41-46 59z"/>',
  y: '<path d="M50 13l12 26 28 3-21 19 6 28-25-14-25 14 6-28-21-19 28-3z" stroke-width="16" stroke-linejoin="round"/>',
  g: '<path d="M50 50 60 98H40z"/><circle cx="29" cy="29" r="25"/><circle cx="71" cy="29" r="25"/><circle cx="27" cy="67" r="23"/><circle cx="73" cy="67" r="23"/><path d="M30 30h40v38H30z"/>',
  b: '<path d="M50 1c12 24 38 38 38 62a38 35 0 0 1-76 0C12 39 38 25 50 1z"/>',
};
const shape = (color, fill, x, y, size) =>
  `<g transform="translate(${x} ${y}) scale(${size / 100})" fill="${fill}" stroke="${fill}" stroke-width="0">${SHAPES[color]}</g>`;
/** The shape of a colour on its own. */
export const pip = (color, fill = COLORS[color].fill) => drawing("0 0 100 100", shape(color, fill, 0, 0, 100));

// A jump over someone, and two arrows that pass each other
const SIGNS = {
  s: '<path d="M10 62C16 14 74 10 84 50M64 46l21 9 10-21"/><circle cx="48" cy="78" r="8"/>',
  r: '<path d="M14 34h62M56 13l21 21-21 21M86 70H24M44 49 23 70l21 21"/>',
};
const sign = (kind, color, x, y, size) =>
  `<g transform="translate(${x} ${y}) scale(${size / 100})" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">${SIGNS[kind]}</g>`;
const text = (value, color, x, y, size) =>
  `<text x="${x}" y="${y}" font-family="Bagel, sans-serif" font-size="${size}" text-anchor="middle" fill="${color}">${value}</text>`;
const label = (kind) => ({ d: "+2", f: "+4" })[kind] ?? kind;

const card = (className, markup) => {
  const element = document.createElement("span");
  element.className = `lc ${className}`;
  element.append(drawing("0 0 70 100", markup));
  return element;
};

/** The printed side. `chosen` is the colour that was picked for a wild card. */
export function face(id, chosen) {
  const [color, kind] = id;
  if (color === "x") {
    const four = Object.keys(COLORS).map((one, i) => [one, i % 2, i >> 1]);
    return card("wild", `<rect width="70" height="100" fill="${NIGHT}"/>
      ${kind === "f" ? text("+4", CREAM, 17, 24, 21) : ""}
      ${four.map(([one, x, y]) => shape(one, COLORS[one].fill, 7 + x * 10, (kind === "f" ? 31 : 8) + y * 10, 8.5)).join("")}
      <rect x="13" y="42" width="50" height="50" rx="10" fill="${CREAM}"/>
      ${chosen ? shape(chosen, COLORS[chosen].fill, 19, 48, 38) : four.map(([one, x, y]) => shape(one, COLORS[one].fill, 18 + x * 21, 47 + y * 21, 19)).join("")}`);
  }
  const { fill, dark } = COLORS[color];
  const light = color === "y" ? "#3a2600" : "#fff";
  const drawn = kind in SIGNS;
  const long = label(kind).length > 1;
  return card("", `<rect width="70" height="100" fill="${fill}"/>
    ${drawn ? sign(kind, light, 5, 6, 19) : text(label(kind), light, long ? 17 : 14, 25, long ? 21 : 26)}
    ${shape(color, light, 7, 31, 14)}
    ${shape(color, CREAM, 13, 41, 52)}
    ${drawn ? sign(kind, dark, 26, 54, 26) : text(label(kind), dark, 39, long ? 76 : 78, long ? 22 : 31)}`);
}

/** The back: one eye that keeps the secret. */
export const back = () => card("back", `<rect width="70" height="100" fill="#b32b52"/>
  <rect x="5.5" y="5.5" width="59" height="89" rx="6" fill="none" stroke="${CREAM}" stroke-width="2.5"/>
  <path d="M12 50q23-30 46 0-23 30-46 0z" fill="${CREAM}"/><circle cx="35" cy="50" r="10" fill="${NIGHT}"/><circle cx="38.5" cy="46.5" r="3" fill="${CREAM}"/>
  <path d="M20 31l-4-7M35 26v-8M50 31l4-7" stroke="${CREAM}" stroke-width="3" stroke-linecap="round"/>`);

const KINDS = { s: "skip", r: "reverse", d: "+2" };
export const nameOfCard = ([color, kind]) =>
  color === "x" ? (kind === "f" ? "wild +4" : "wild card") : `${COLORS[color].name} ${KINDS[kind] ?? kind}`;
