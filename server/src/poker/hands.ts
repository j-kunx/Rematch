import type { Card } from "./protocol.ts";

const RANKS = "23456789TJQKA";
export const DECK: readonly Card[] = [..."SHDC"].flatMap((suit) => [...RANKS].map((rank) => rank + suit));

const ONE = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "jack", "queen", "king", "ace"];
const one = (rank: number) => ONE[rank - 2]!;
const many = (rank: number) => (rank === 6 ? "sixes" : `${one(rank)}s`);
const rankOf = (card: Card) => RANKS.indexOf(card[0]!) + 2;

export type Hand = {
  /** The higher one wins. The same: they share. */
  score: number;
  /** The cards that count, at most five. */
  cards: Card[];
  /** In words, such as "two pair, kings and fives". */
  name: string;
};

/** The top card of the best straight, with its cards. An ace also counts as one. */
function straight(cards: Card[]): { top: number; cards: Card[] } | undefined {
  const byRank = new Map(cards.map((card) => [rankOf(card), card]));
  const ace = byRank.get(14);
  if (ace) byRank.set(1, ace);
  for (let top = 14; top >= 5; top--) {
    const run = [0, 1, 2, 3, 4].map((n) => byRank.get(top - n));
    if (run.every((card) => card !== undefined)) return { top, cards: run };
  }
}

/** The best hand that these two to seven cards make. */
export function bestHand(all: Card[]): Hand {
  const sorted = all.toSorted((a, b) => rankOf(b) - rankOf(a));
  const make = (kind: number, cards: Card[], name: string, ranks = cards.map(rankOf)): Hand => ({
    score: [0, 1, 2, 3, 4].reduce((sum, i) => sum * 15 + (ranks[i] ?? 0), kind), cards, name,
  });

  const suited = [..."SHDC"].map((suit) => sorted.filter((card) => card[1] === suit)).find((cards) => cards.length >= 5);
  const straightFlush = suited && straight(suited);
  if (straightFlush) {
    const { top, cards } = straightFlush;
    return make(8, cards, top === 14 ? "royal flush" : `straight flush, ${one(top)} high`, [top]);
  }

  // Cards of the same rank together, the most first, then the highest
  const groups = Object.values(Object.groupBy(sorted, rankOf) as Record<string, Card[]>)
    .sort((a, b) => b.length - a.length || rankOf(b[0]!) - rankOf(a[0]!));
  const [first, second] = groups as [Card[], Card[] | undefined];
  const top = rankOf(first[0]!);
  /** Fills up to five cards with the highest others. */
  const fill = (...used: Card[]) => [...used, ...sorted.filter((card) => !used.includes(card))].slice(0, 5);

  if (first.length === 4) return make(7, fill(...first), `four ${many(top)}`);
  if (first.length === 3 && second && second.length >= 2) {
    return make(6, [...first, ...second.slice(0, 2)], `full house, ${many(top)} over ${many(rankOf(second[0]!))}`);
  }
  if (suited) return make(5, suited.slice(0, 5), `flush, ${one(rankOf(suited[0]!))} high`);
  const run = straight(sorted);
  if (run) return make(4, run.cards, `straight, ${one(run.top)} high`, [run.top]);
  if (first.length === 3) return make(3, fill(...first), `three ${many(top)}`);
  if (first.length === 2 && second?.length === 2) {
    return make(2, fill(...first, ...second), `two pair, ${many(top)} and ${many(rankOf(second[0]!))}`);
  }
  if (first.length === 2) return make(1, fill(...first), `pair of ${many(top)}`);
  return make(0, fill(), `${one(top)} high`);
}

/** Splits the pot into a main pot and side pots. Everyone can only win from those they paid into. */
export function potsOf(paid: { id: string; total: number; folded: boolean }[]): { amount: number; ids: string[] }[] {
  const pots: { amount: number; ids: string[] }[] = [];
  let below = 0;
  for (const level of [...new Set(paid.map((p) => p.total))].filter(Boolean).sort((a, b) => a - b)) {
    const payers = paid.filter((p) => p.total >= level);
    const amount = (level - below) * payers.length;
    below = level;
    const ids = payers.filter((p) => !p.folded).map((p) => p.id);
    const last = pots.at(-1);
    // The same people, or only chips of someone who folded
    if (last && (!ids.length || ids.length === last.ids.length)) last.amount += amount;
    else pots.push({ amount, ids });
  }
  return pots;
}
