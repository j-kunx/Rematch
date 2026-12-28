// Turns a book into one tall picture and saves it.
import { createCanvas, HEIGHT, WIDTH } from "./scribble-canvas.js";

const PAGE = 720;
const PAD = 40;
const PICTURE = 520; // Width of a drawing, and the most for a sentence
const GAP = 34;
const NAME = 30;
const TITLE = "44px Bagel, sans-serif";
const BODY = "650 26px Schibsted, sans-serif";
const SMALL = "650 19px Schibsted, sans-serif";

/** Breaks text into lines, also inside of words that are too long. */
function wrap(context, text, width) {
  const fits = (line) => context.measureText(line).width <= width;
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && !fits(`${line} ${word}`)) {
      lines.push(line);
      line = "";
    }
    line = line ? `${line} ${word}` : word;
    while (!fits(line)) {
      let end = line.length - 1;
      while (end > 1 && !fits(line.slice(0, end))) end--;
      lines.push(line.slice(0, end));
      line = line.slice(end);
    }
  }
  return [...lines, line];
}

/** Pages are { name, text } or { name, ops }. */
export async function savePicture(title, pages) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  context.font = TITLE;
  const titleLines = wrap(context, title, PAGE - 2 * PAD);
  context.font = BODY;
  const parts = pages.map(({ name, text, ops }) => {
    if (ops) {
      const picture = document.createElement("canvas");
      Object.assign(picture, { width: WIDTH, height: HEIGHT });
      createCanvas(picture).add(ops);
      return { name, picture, height: (PICTURE * HEIGHT) / WIDTH };
    }
    const lines = wrap(context, text, PICTURE - 40);
    return { name, lines, width: Math.max(...lines.map((line) => context.measureText(line).width)) + 40, height: lines.length * 34 + 26 };
  });

  // The pictures show their steps in the next frame.
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);

  // Changing the size also resets the font.
  canvas.width = PAGE;
  canvas.height = PAD * 2 + titleLines.length * 50 + parts.reduce((sum, { height }) => sum + GAP + NAME + height, 0);
  context.fillStyle = "#26272b";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const write = (text, x, y, font, color) => {
    context.font = font;
    context.fillStyle = color;
    context.fillText(text, x, y);
  };
  context.textBaseline = "top";
  titleLines.forEach((line, i) => write(line, PAD, PAD + i * 50, TITLE, "#ff7059"));
  let y = PAD + titleLines.length * 50;
  for (const { name, picture, lines, width, height } of parts) {
    y += GAP;
    context.textAlign = picture ? "right" : "left";
    write(name, picture ? PAGE - PAD : PAD, y, SMALL, "#bbbdc4");
    context.textAlign = "left";
    y += NAME;
    if (picture) {
      context.drawImage(picture, PAGE - PAD - PICTURE, y, PICTURE, height);
    } else {
      context.fillStyle = "#fff6df";
      context.beginPath();
      context.roundRect(PAD, y, width, height, 12);
      context.fill();
      lines.forEach((line, i) => write(line, PAD + 20, y + 15 + i * 34, BODY, "#2f3036"));
    }
    y += height;
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "book"}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
