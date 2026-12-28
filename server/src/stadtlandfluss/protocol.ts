import type { Language } from "../geobingo/words.ts";
import type { Avatar } from "../session.ts";

// What the server and server/public/assets/stadtlandfluss-game.js say to each other.
// Client to server, while writing:
//   write(round, field, text) an unfinished answer, stop(round) everything is filled in, done(round, on) nothing more comes to mind
// In the review, with `step` from the state, so that late clicks do not count for the next category:
//   vote(step, answer, up | down | null) as true, false or null, same(step, pair, yes | no | null), ready(step), next(step) by the host

/**
 * draw: a letter is drawn. write: everyone fills in their sheet. collect: time is up, pages hand in what is not sent yet.
 * review: the answers to one category. scores: after a round. end: the podium.
 */
export type Phase = "draw" | "write" | "collect" | "review" | "scores" | "end";

export type PlayerView = {
  id: string; name: string; avatar: Avatar; online: boolean;
  score: number;
  /** Points in this round so far. */
  gain: number;
  /** How many fields have something in them. Nobody learns more before the review. */
  filled: number;
  /** Writing: finished. Review and scores: ready to go on. */
  ready: boolean;
  /** Games won in this room. */
  wins: number;
};

/** Votes, and what this person voted. */
export type Votes = { up: number; down: number; mine: boolean | null };

/** The same answer by one or more people. */
export type Answer = Votes & {
  id: number;
  text: string;
  by: string[];
  /** Begins with another letter, so it never counts. */
  wrong: boolean;
  /** The server knows it. It says nothing about answers it does not know. */
  known: boolean;
  /** Someone doubts it. */
  doubted: boolean;
  struck: boolean;
  points: number;
};
/** Two answers that look like the same with a typo. They are, if more people say yes than no. */
export type Pair = Votes & { id: number; a: string; b: string; same: boolean };

/** "state" event, made for each player. */
export type State = {
  you: string;
  host: string;
  language: Language;
  phase: Phase;
  /** Counts every change of phase or category. */
  step: number;
  /** Milliseconds until the phase ends by itself. */
  left: number;
  round: number;
  rounds: number;
  /** Empty while it is drawn. */
  letter: string;
  /** All letters that can be drawn, and those that were. */
  letters: string;
  used: string;
  categories: string[];
  players: PlayerView[];
  /** Who pressed Stop first. */
  stoppedBy: string | null;
  /** write and collect: your own answers as the server has them. */
  mine?: string[];
  review?: { category: number; answers: Answer[]; pairs: Pair[]; empty: string[] };
  /** end */
  winners?: string[];
};

/** "filled" event: someone has filled in another field, or cleared one. */
export type Filled = { id: string; filled: number };
// "gone" event: this person is not in a running game.
