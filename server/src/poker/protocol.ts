import type { Avatar } from "../session.ts";

// What the server and server/public/assets/poker-game.js say to each other.
// Client to server:
//   act(kind, amount, turn): "fold", "call" (also checks) or "raise" to `amount` in total. `turn` is the turn it is meant for.
//   show(): turns over your own cards after a hand. back(): you are at the table again.

/** Rank and suit, such as "KS" or "TH". */
export type Card = string;

export type PlayerView = {
  id: string; name: string; avatar: Avatar;
  chips: number;
  /** Chips in front of them in this betting round. */
  bet: number;
  /** null: has no cards. "hidden": has two that you cannot see. */
  cards: [Card, Card] | "hidden" | null;
  folded: boolean;
  /** What they did last in this betting round. */
  did: string;
  /** What they won in the hand that just ended. */
  won: number;
  /** Their hand in words, once it is on the table. */
  hand?: string;
  /** Does not react, so the game plays on without them. */
  away: boolean;
  /** Has no chips left and is out of the game. */
  out: boolean;
  /** Games won in this room. */
  wins: number;
};

/**
 * ready: the game is about to begin. deal: cards or chips are moving. turn: someone has to act.
 * result: the pot was won. pause: nobody is at the table. end: the ranking is shown.
 */
export type Phase = "ready" | "deal" | "turn" | "result" | "pause" | "end";

/** What you can do right now. */
export type Options = {
  /** Chips to add for a call. 0: check. */
  call: number;
  /** Lowest and highest total for a raise, if one is possible. */
  raise?: { min: number; max: number };
};

/** "state" event, made for each player. Nobody gets cards they are not allowed to see. */
export type State = {
  you: string;
  phase: Phase;
  /** In the order they sit. People who only watch are not in it. */
  players: PlayerView[];
  watching: number;
  /** Counts the hands. */
  hand: number;
  /** How many hands there are, if the game ends after some. */
  hands?: number;
  blinds: [number, number];
  /** Milliseconds until the blinds go up. */
  raisesIn?: number;
  dealer: string | null;
  board: Card[];
  /** Chips in the middle, without the bets in front of the players. */
  pot: number;
  /** Counts the turns. */
  turn: number;
  holder: string | null;
  /** Milliseconds the holder has left, and had at first. */
  left?: number;
  time?: number;
  options?: Options;
  /** Your hand in words. */
  yours?: string;
  /** result: the five cards that won, unless everyone else folded. */
  best?: Card[];
  /** You may show your cards now. */
  canShow: boolean;
  /** end: best first. `net`: chips won or lost, if people could buy back in. */
  ranking?: { id: string; name: string; avatar: Avatar; net?: number }[];
};
// "gone" event: this person is not in a running game.
