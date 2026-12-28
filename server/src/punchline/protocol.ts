import type { Language } from "../geobingo/words.ts";
import type { Avatar } from "../session.ts";

// What the server and server/public/assets/punchline-game.js say to each other.
// Client to server:
//   draft(task, text)   what someone has written so far. It counts if the time runs out.
//   answer(task, text)  hands in an answer
//   stock(task)         takes a ready-made answer for half the points
//   vote(side)          0 or 1, during a duel. Can be changed until the vote is over.
//   medals(answers)     the last round's vote: gold, silver, bronze, as places in `finale.answers`

export type Face = { id: string; name: string; avatar: Avatar };

export type PlayerView = Face & {
  online: boolean;
  score: number;
  /** What this round has added to the score so far. */
  gain: number;
  /** write: everything is handed in. Undefined for people without a prompt. Nobody is told this at other times. */
  done?: boolean;
  /** Games won in this room. */
  wins: number;
};

/**
 * intro: a round is announced. write: everyone answers.
 * show: a duel's answers appear. vote: the others vote. reveal: who wrote what, and who voted for it.
 * medals: the vote on the last prompt. podium: its result. scores: between the rounds. end: the winner.
 */
export type Phase = "intro" | "write" | "show" | "vote" | "reveal" | "medals" | "podium" | "scores" | "end";

/** One of your own prompts. */
export type Task = { prompt: string; draft: string; answer: string | null };

export type Side = {
  /** Who should have written it. */
  author: Face;
  /** written: by the author. stock: ready-made, half the points. missed: the author was too slow, so ours stands in for no points. */
  kind: "written" | "stock" | "missed";
  voters: Face[];
  points: number;
  /** Got all votes. */
  sweep: boolean;
};

export type Duel = {
  /** Counts from 1. */
  number: number;
  of: number;
  prompt: string;
  answers: [string, string];
  /** Which answer is yours. Nobody else is told before the reveal. */
  yours: 0 | 1 | null;
  /** Your vote. */
  vote: 0 | 1 | null;
  votes: number;
  /** reveal */
  jinx?: boolean;
  sides?: [Side, Side];
};

export type Place = { text: string; author: Face; stock: boolean; medals: [number, number, number]; points: number };

export type Finale = {
  prompt: string;
  /** In a random order. */
  answers: string[];
  yours: number | null;
  /** Your medals so far. */
  picks: number[];
  /** How many medals you have. */
  medals: number;
  /** How many people are done. */
  votes: number;
  /** podium: the best first. */
  places?: Place[];
};

/** "state" event, made for each player. */
export type State = {
  you: string;
  /** Also for the page's own texts. */
  language: Language;
  phase: Phase;
  /** Milliseconds left in this phase, and how long it is altogether. */
  left: number;
  total: number;
  round: number;
  /** Including the last one. */
  rounds: number;
  /** This is the last round, with one prompt for everyone. */
  final: boolean;
  /** Points for all votes of a duel, or for gold from everyone. */
  worth: number;
  /** Everyone gets two prompts per round. With many people it is one. */
  two: boolean;
  /** In the order they came. */
  players: PlayerView[];
  /** write: your prompts. Empty for people who came too late for this round. */
  tasks?: Task[];
  duel?: Duel;
  finale?: Finale;
  /** end */
  winners?: string[];
  /** end: the best answer of each winner, in the same order. */
  best?: ({ prompt: string; text: string } | null)[];
};
// "gone" event: this person is not in a running game.
