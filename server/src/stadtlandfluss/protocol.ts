import type { Language } from "../geobingo/words.ts";
import type { Avatar } from "../session.ts";

// What the server and server/public/assets/stadtlandfluss-game.js say to each other.
// Client to server, while writing:
//   write(round, field, text) an unfinished answer, stop(round) everything is filled in, done(round, on) nothing more comes to mind
// Later, with `step` from the state, so that late clicks do not count for the next phase:
//   vote(step, answer, thumbs up | strike it | null) as true, false or null, ready(step), next(step) by the host

/**
 * draw: a letter is drawn. write: everyone fills in their sheet. collect: time is up, pages hand in what is not sent yet.
 * review: all answers of the round, until everyone is ready. scores: after a round. end: the podium.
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

/** What one person wrote in one category. Nothing is checked, only the others can strike it. */
export type Answer = {
  id: number;
  category: number;
  by: string;
  text: string;
  /** Thumbs up give a bonus. */
  up: number;
  down: number;
  /** So many thumbs down strike it. */
  needed: number;
  /** What you voted. */
  mine: boolean | null;
  struck: boolean;
  /** Without the bonus. */
  points: number;
  bonus: number;
};

/** "state" event, made for each player. */
export type State = {
  you: string;
  host: string;
  language: Language;
  phase: Phase;
  /** Counts every change of phase. */
  step: number;
  /** Milliseconds until the phase ends by itself. null: it does not. */
  left: number | null;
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
  /** review */
  answers?: Answer[];
  /** review: how many thumbs up you have left. */
  likes?: number;
  /** end */
  winners?: string[];
};

/** "filled" event: someone has filled in another field, or cleared one. */
export type Filled = { id: string; filled: number };
// "gone" event: this person is not in a running game.
