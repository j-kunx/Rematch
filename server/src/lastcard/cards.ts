import { randomInt } from "node:crypto";

export const COLORS = ["r", "y", "g", "b"] as const;
export type Color = (typeof COLORS)[number];

/**
 * A card is its colour, its kind and a number that makes it unique: "r7.12".
 * Colours: r, y, g, b, and x for the wild cards.
 * Kinds: 0 to 9, s skip, r reverse, d draw two, w wild, f wild draw four.
 */
export type Card = string;
export const colorOf = (card: Card) => card[0] as Color | "x";
export const kindOf = (card: Card) => card[1]!;
export const isWild = (card: Card) => card[0] === "x";

/** What a card costs whoever still holds it at the end of a round. */
export const pointsOf = (card: Card) => (isWild(card) ? 50 : /\d/.test(kindOf(card)) ? Number(kindOf(card)) : 20);

export function shuffled<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** 108 cards per pack: one 0 and two of everything else in each colour, and four of each wild card. */
export function fullDeck(packs: number): Card[] {
  const faces = [
    ...COLORS.flatMap((color) => [...`0112233445566778899ssrrdd`].map((kind) => color + kind)),
    ...[..."wwwwffff"].map((kind) => `x${kind}`),
  ];
  return Array.from({ length: packs }, () => faces).flat().map((face, i) => `${face}.${i}`);
}

const ORDER = "rygbx";
const KINDS = "0123456789srdwf";
export const sorted = (cards: Card[]) =>
  [...cards].sort((a, b) => ORDER.indexOf(a[0]!) - ORDER.indexOf(b[0]!) || KINDS.indexOf(a[1]!) - KINDS.indexOf(b[1]!) || Number(a.slice(3)) - Number(b.slice(3)));
