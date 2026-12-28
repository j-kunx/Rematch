// Playing cards for all card games. Their look is in cards.css.
import { drawing } from "./drawing.js";

const SUITS = {
  s: '<path d="M50 6c10 18 40 32 40 54 0 20-24 26-34 12 1 10 5 17 11 22H33c6-5 10-12 11-22-10 14-34 8-34-12C10 38 40 24 50 6z" fill="currentColor"/>',
  h: '<path d="M50 92C28 72 8 56 8 34 8 8 42 4 50 28 58 4 92 8 92 34c0 22-20 38-42 58z" fill="currentColor"/>',
  d: '<path d="M50 4c10 17 22 32 36 46-14 14-26 29-36 46-10-17-22-32-36-46C28 36 40 21 50 4z" fill="currentColor"/>',
  c: '<path d="M50 6c22 0 28 22 16 36 18-6 30 8 27 22-4 18-28 20-37 6 1 11 5 19 11 24H33c6-5 10-13 11-24-9 14-33 12-37-6C4 50 16 36 34 42 22 28 28 6 50 6z" fill="currentColor"/>',
};
const suit = (letter) => drawing("0 0 100 100", SUITS[letter]);

/** The printed side of a card. The suit is s, h, d or c. */
export function cardFace(rank, letter) {
  const card = document.createElement("span");
  card.className = `card ${"hd".includes(letter) ? "red" : "black"}`;
  const corner = document.createElement("b");
  corner.append(rank, suit(letter));
  const large = suit(letter);
  large.classList.add("large");
  card.append(corner, large);
  return card;
}
