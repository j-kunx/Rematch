import { drawing } from "./drawing.js";

/** Each game's name in big letters. Every game has its own colour. */
const covers = {
  geobingo: { text: "GeoBingo", color: "#1c7f58", edge: "#0c4a31" },
  scribble: { text: "Scribble", color: "#5a55cf", edge: "#2f2b86" },
};

export function cover(game) {
  const { text, color, edge } = covers[game];
  const letters = (y, fill) => `<text x="400" y="${y}" fill="${fill}" text-anchor="middle" font-family="Bagel" font-size="165">${text}</text>`;
  return drawing("0 0 800 260", `<rect width="800" height="260" fill="${color}"/>${letters(194, edge)}${letters(184, "#fff")}`);
}

export const freeSeat = () =>
  drawing("0 0 100 100", '<rect x="2" y="2" width="96" height="96" rx="12" class="seat-box" stroke-width="3" stroke-dasharray="7 7.8" stroke-linecap="round"/><path d="M50 36v28M36 50h28" class="seat-plus" stroke-width="5" stroke-linecap="round"/>');
