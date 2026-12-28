import type { Avatar } from "../session.ts";
import type { Card, Color } from "./cards.ts";
import type { LastCardSettings } from "./settings.ts";

// What the server and server/public/assets/lastcard-game.js say to each other.
// Client to server:
// play(card, color?, target?)  a wild card needs a colour, a 7 needs someone to swap with if hands are swapped
// draw()       take a card, or everything a +2 or +4 costs
// pass()       keep the card that was just drawn
// call()       say "Last card!"
// catch(id)    someone has one card left and did not say it
// challenge()  the +4 was a bluff

/** in: has cards. out: got rid of them. watching: not in this round. */
export type Role = "in" | "out" | "watching";
export type PlayerView = {
  id: string; name: string; avatar: Avatar; online: boolean;
  role: Role;
  cards: number;
  /** Said "Last card!". */
  called: boolean;
  /** Did not say it, and can be caught right now. */
  open: boolean;
  /** Place in this round, once they are out. */
  place?: number;
  points: number;
};

/** ready: about to begin. score: points after a round. end: the result. */
export type Phase = "ready" | "turn" | "score" | "end";

/** What happened, for animations and messages. Never tells which cards were drawn. `n` counts them. */
export type Move = { n: number; id: string } & (
  | { type: "play"; card: Card; jump: boolean }
  | { type: "draw"; count: number; why: "turn" | "penalty" | "caught" | "bluff" | "wrong" }
  | { type: "skip" | "call" | "around" }
  | { type: "catch"; by: string }
  | { type: "swap"; other: string }
  | { type: "out"; place: number }
);

export type Result = {
  id: string; name: string; avatar: Avatar; place: number;
  /** Cards left. */
  cards: number;
  /** Points won in this round, and altogether. */
  gained: number; points: number;
};

/** "state" event, made for each player: only their own cards are in it. */
export type State = {
  you: string;
  phase: Phase;
  /** In the order they sit. */
  players: PlayerView[];
  rules: LastCardSettings;
  round: number;
  /** Counts the turns. */
  turn: number;
  holder: string | null;
  /** 1: down the list of players. -1: up. */
  direction: 1 | -1;
  top: Card | null;
  /** The colour that is wanted, also after a wild card. */
  color: Color | null;
  /** Cards left to draw. */
  deck: number;
  /** What the holder has to draw if they cannot answer. */
  penalty: number;
  hand: Card[];
  /** Cards you can play right now, also out of turn. */
  playable: Card[];
  /** The card you just drew and may play or keep. */
  drew: Card | null;
  mayChallenge: boolean;
  /** You can say "Last card!" now. */
  mayCall: boolean;
  /** The newest moves. */
  moves: Move[];
  /** Time left for the turn and all of it, in milliseconds. */
  left?: number;
  total?: number;
  /** score and end, best first. */
  results?: Result[];
};
// "gone" event: this person is not in a running game.
