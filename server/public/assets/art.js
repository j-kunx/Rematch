import { drawing } from "./drawing.js";

/** Each game's name in big letters. Every game has its own colour. */
const covers = {
  geobingo: { text: "Geo Bingo", color: "#1c7f58", edge: "#0c4a31", size: 160 },
  scribble: { text: "Scribble", color: "#5a55cf", edge: "#2f2b86" },
  beatguessr: { text: "Beat Guessr", color: "#c9356f", edge: "#74143a", size: 134 },
  fuse: { text: "Short Fuse", color: "#b5620f", edge: "#6a3503", size: 142 },
  golf: { text: "Mini Golf", color: "#2272a8", edge: "#0f4165" },
  geoduel: { text: "Geo Duel", color: "#8a7414", edge: "#4d4006" },
  luegen: { text: "Lügen", color: "#96399c", edge: "#521657" },
  poker: { text: "Poker", color: "#16777f", edge: "#07424a" },
  wordhints: { text: "Word Hints", color: "#983c62", edge: "#551a33", size: 142 },
};

export function cover(game) {
  const { text, color, edge, size = 165 } = covers[game];
  const letters = (y, fill) => `<text x="400" y="${y}" fill="${fill}" text-anchor="middle" font-family="Bagel" font-size="${size}">${text}</text>`;
  return drawing("0 0 800 260", `<rect width="800" height="260" fill="${color}"/>${letters(194, edge)}${letters(184, "#fff")}`);
}

export const freeSeat = () =>
  drawing("0 0 100 100", '<rect x="2" y="2" width="96" height="96" rx="12" class="seat-box" stroke-width="3" stroke-dasharray="7 7.8" stroke-linecap="round"/><path d="M50 36v28M36 50h28" class="seat-plus" stroke-width="5" stroke-linecap="round"/>');
