import type { Avatar } from "../session.ts";

// What the server and server/public/assets/luegen-game.js say to each other.
// Client to server: lay(cards, rank) to play cards face down, call() to doubt the last player.
// The rank only counts for the first cards of a round.

export const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"] as const;
export type Rank = (typeof RANKS)[number];
/** Rank, suit and which deck it is from, such as "10h0" or "As1". */
export type Card = `${Rank}${"s" | "h" | "d" | "c"}${0 | 1}`;

/** plays, lost with four aces, left the game, or only watches */
export type Role = "in" | "aces" | "left" | "watching";

export type PlayerView = {
  id: string; name: string; avatar: Avatar;
  role: Role;
  /** How many cards they hold. Which ones is only known to them. */
  cards: number;
  online: boolean;
  /** Games won in this room. */
  wins: number;
};

/** ready: cards are dealt. turn: someone plays or doubts. reveal: the doubted cards are shown. end: the winner is shown. */
export type Phase = "ready" | "turn" | "reveal" | "end";

/** "state" event, made for each player. */
export type State = {
  you: string;
  phase: Phase;
  /** In the order they play. */
  players: PlayerView[];
  /** Your own cards, sorted. */
  hand: Card[];
  /** All ranks in this deck, and those that are completely out of the game. */
  ranks: Rank[];
  closed: Rank[];
  /** Cards nobody has, with two players. */
  spare: number;
  /** Counts every play, so that the page can animate it. */
  turn: number;
  holder: string | null;
  /** Milliseconds left for this turn, and all of them. Missing without a limit. */
  left?: number;
  total?: number;
  /** What the cards of this round are said to be. Null before the first cards. */
  claim: Rank | null;
  pile: number;
  /** The cards that can be doubted. */
  last: { id: string; count: number } | null;
  /** What happened when the last pile was picked up, or at the start. */
  news: { id: string; rank: Rank }[];
  /** reveal */
  reveal?: { cards: Card[]; lie: boolean; caller: string; accused: string; loser: string };
  /** end */
  winner?: string | null;
  /** end: who got away with the most lies. */
  liar?: { name: string; lies: number };
};
// "gone" event: this person is not in a running game.
