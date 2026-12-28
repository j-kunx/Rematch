import { drawing } from "./drawing.js";

/** Each game's name in big letters. Every game has its own colour. */
const covers = {
  geobingo: { text: "Geo Bingo", color: "#1c7f58", edge: "#0c4a31", size: 160 },
  scribble: { text: "Scribble", color: "#5a55cf", edge: "#2f2b86" },
  beatguess: { text: "Beat Guess", color: "#c9356f", edge: "#74143a", size: 140 },
  fuse: { text: "Short Fuse", color: "#b5620f", edge: "#6a3503", size: 142 },
  golf: { text: "Mini Golf", color: "#2272a8", edge: "#0f4165" },
  geoduel: { text: "Geo Duel", color: "#8a7414", edge: "#4d4006" },
  luegen: { text: "Lügen", color: "#96399c", edge: "#521657" },
  poker: { text: "Poker", color: "#16777f", edge: "#07424a" },
  wordhints: { text: "Word Hints", color: "#983c62", edge: "#551a33", size: 142 },
  curves: { text: "Curves", color: "#4b7a1f", edge: "#28460b" },
  blast: { text: "Blast", color: "#b03a2a", edge: "#631a10" },
  tanks: { text: "Tanks", color: "#5f6b2c", edge: "#333b12" },
  sketchphone: { text: "Sketch Phone", color: "#7a4fc0", edge: "#42267a", size: 118 },
  punchline: { text: "Punchline", color: "#a8541a", edge: "#5d2b08", size: 142 },
  imposter: { text: "Imposter", color: "#4a5568", edge: "#242b38", size: 158 },
  lastcard: { text: "Last Card", color: "#b32b52", edge: "#64112a", size: 150 },
  stadtlandfluss: { text: "Stadt Land Fluss", color: "#1b7a8c", edge: "#08434f", size: 92 },
  typerace: { text: "Type Race", color: "#3565b8", edge: "#183672", size: 148 },
};

export function cover(game) {
  const { text, color, edge, size = 165 } = covers[game];
  const letters = (y, fill) => `<text x="400" y="${y}" fill="${fill}" text-anchor="middle" font-family="Bagel" font-size="${size}">${text}</text>`;
  return drawing("0 0 800 260", `<rect width="800" height="260" fill="${color}"/>${letters(194, edge)}${letters(184, "#fff")}`);
}

export const freeSeat = () =>
  drawing("0 0 100 100", '<rect x="2" y="2" width="96" height="96" rx="12" class="seat-box" stroke-width="3" stroke-dasharray="7 7.8" stroke-linecap="round"/><path d="M50 36v28M36 50h28" class="seat-plus" stroke-width="5" stroke-linecap="round"/>');
