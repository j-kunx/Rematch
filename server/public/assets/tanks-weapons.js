import { drawing } from "./drawing.js";

const DARK = "#26272b";

// Names, what they do, and pictures (40 by 40, flying to the right). The rules are in server/src/tanks/weapons.ts.
export const WEAPONS = {
  shell: ["Plain shell", "Never runs out", `<path d="M7 13h15c7 0 12 4 13 7-1 3-6 7-13 7H7z" fill="#d9a441"/><path d="M7 13h6v14H7z" fill="#a8752a"/>`],
  fat: ["Fat One", "A huge hole and a lot of damage", `<path d="M9 9 3 5v30l6-4z" fill="#7d818c"/><ellipse cx="22" cy="20" rx="16" ry="13" fill="#4b4e57"/><path d="M33 11q5 9 0 18-3-9 0-18z" fill="#ee5b3f"/>`],
  triple: ["Triplets", "Three shells that spread out", `<path d="M10 5h11q8 1 9 4-1 3-9 4H10zM14 16h11q8 1 9 4-1 3-9 4H14zM10 27h11q8 1 9 4-1 3-9 4H10z" fill="#e6b14c"/><path d="M10 5h4v8h-4zM14 16h4v8h-4zM10 27h4v8h-4z" fill="#a8752a"/>`],
  bounce: ["Bouncy ball", "Jumps four times, then goes off", `<circle cx="20" cy="20" r="14" fill="#ff6fa8"/><path d="M8 13q12 8 24 0M8 27q12-8 24 0" fill="none" stroke="#fff6df" stroke-width="4"/>`],
  bowl: ["Bowling ball", "Rolls downhill until it hits someone", `<circle cx="20" cy="20" r="15" fill="#5a63c9"/><circle cx="24" cy="12" r="2.4" fill="${DARK}"/><circle cx="29" cy="17" r="2.4" fill="${DARK}"/><circle cx="22" cy="19" r="2.4" fill="${DARK}"/>`],
  mole: ["Mole", "Digs through the ground and goes off at the end", `<ellipse cx="17" cy="21" rx="14" ry="11" fill="#7a5a48"/><path d="M26 13q12 5 12 9-1 4-12 7z" fill="#a27e67"/><circle cx="37" cy="22" r="3" fill="#ff8fae"/><circle cx="26" cy="17" r="2" fill="${DARK}"/><path d="M15 29l3 7 3-5 3 5 2-8z" fill="#ffc3a8"/>`],
  popcorn: ["Popcorn", "Bursts into six small ones", `<path d="M10 17h20l-3 20H13z" fill="#fff6df"/><path d="M14 17h4l1 20h-4zM22 17h4l-1 20h-4z" fill="#ee5b3f"/><circle cx="12" cy="13" r="5" fill="#ffe9a8"/><circle cx="20" cy="9" r="6" fill="#fff1c4"/><circle cx="28" cy="13" r="5" fill="#ffe9a8"/>`],
  dirt: ["Dirt pile", "Makes a hill, or buries someone", `<path d="M3 33q3-9 9-11 2-11 9-12 8 2 9 11 6 3 8 12z" fill="#a8703a"/><circle cx="15" cy="27" r="2" fill="#7c4f24"/><circle cx="24" cy="21" r="2" fill="#7c4f24"/><circle cx="28" cy="29" r="2" fill="#7c4f24"/>`],
  pigeon: ["Angry pigeon", "Flies up, then goes for the closest enemy", `<path d="M3 25 13 17q7-6 14-3 1-6 6-6 5 1 5 6-1 5-5 6-3 11-15 11-7 0-9-4z" fill="#9aa3b8"/><path d="M12 19q3-13 13-16-2 11 0 16-5 6-13 0z" fill="#747d94"/><path d="M37 12l3 3-3 1z" fill="#f2a63a"/><circle cx="33" cy="12" r="1.7" fill="${DARK}"/><path d="M30 9l5 1" stroke="${DARK}" stroke-width="1.5"/>`],
  needle: ["Needle", "Fast and straight, wind or not. Has to hit exactly", `<path d="M2 18h24l13 2-13 2H2z" fill="#dfe3ec"/><circle cx="5" cy="20" r="4" fill="#ee5b3f"/>`],
  umbrella: ["Umbrella", "Instead of a shot: catches the next 45 damage", `<path d="M20 6v26q0 4 4 4t4-4" fill="none" stroke="#a8752a" stroke-width="3"/><path d="M3 21Q5 5 20 5t17 16q-5-4-8.500 0-4-4-8.500 0-4-4-8.500 0-4-4-8.500 0z" fill="#ee5b3f"/><path d="M11.500 21Q12 9 20 5q8 4 8.500 16-4-4-8.500 0-4-4-8.500 0z" fill="#fff6df"/>`],
  van: ["Moving van", "Takes your tank to where it lands", `<path d="M3 9h22v20H3z" fill="#4fb6a2"/><path d="M26 15h7l5 7v7H26z" fill="#fff6df"/><path d="M29 17h4l3 5h-7z" fill="#74c7f5"/><circle cx="11" cy="30" r="4.500" fill="${DARK}"/><circle cx="30" cy="30" r="4.500" fill="${DARK}"/>`],
  crumb: ["", "", `<circle cx="14" cy="22" r="8" fill="#ffe9a8"/><circle cx="25" cy="24" r="8" fill="#ffe9a8"/><circle cx="20" cy="14" r="9" fill="#fff1c4"/>`],
};
export const picture = (weapon) => drawing("0 0 40 40", WEAPONS[weapon][2]);

/** Draws a drawing's shapes on a canvas. The site does not allow SVG as an image. */
function paint(ctx, element, inherited = {}) {
  for (const node of element.children) {
    const get = (name) => node.getAttribute(name) ?? inherited[name];
    const style = Object.fromEntries(["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"].map((name) => [name, get(name)]));
    const n = (name) => Number(node.getAttribute(name) ?? 0);
    ctx.save();
    const turn = /rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)/.exec(node.getAttribute("transform") ?? "");
    if (turn) {
      const [angle, x, y] = turn.slice(1).map(Number);
      ctx.translate(x, y);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.translate(-x, -y);
    }
    if (node.localName === "g") paint(ctx, node, style);
    else {
      const path = new Path2D(node.localName === "path" ? node.getAttribute("d") : undefined);
      if (node.localName === "circle") path.arc(n("cx"), n("cy"), n("r"), 0, 7);
      if (node.localName === "ellipse") path.ellipse(n("cx"), n("cy"), n("rx"), n("ry"), 0, 0, 7);
      if (node.localName === "rect") path.roundRect(n("x"), n("y"), n("width"), n("height"), n("rx"));
      if (style.fill !== "none") {
        ctx.fillStyle = style.fill ?? "#000";
        ctx.fill(path);
      }
      if (style.stroke && style.stroke !== "none") {
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = Number(style["stroke-width"] ?? 1);
        ctx.lineCap = style["stroke-linecap"] ?? "butt";
        ctx.lineJoin = style["stroke-linejoin"] ?? "miter";
        ctx.stroke(path);
      }
    }
    ctx.restore();
  }
}
/** A drawing as a small canvas, which is quick to draw again and again. */
export function sprite(svg, size) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const scale = size / svg.viewBox.baseVal.width;
  ctx.scale(scale, scale);
  paint(ctx, svg);
  return canvas;
}
