import type { Avatar } from "../session.ts";

// What the server and server/public/assets/fuse-game.js say to each other.
// Client to server: type(text) while writing, also out of turn, word(text) to hand in a word

export type PlayerView = {
  id: string; name: string; avatar: Avatar;
  /** 0: out, or only watching. */
  lives: number;
  /** Progress towards a new life, from 0 to 1. */
  charge: number;
  /** Their last word in this game. */
  word: string;
  online: boolean;
  /** Games won in this room. */
  wins: number;
};

/** ready: the game is about to begin. turn: someone holds the bomb. bang: it went off. end: the winner is shown. */
export type Phase = "ready" | "turn" | "bang" | "end";

/** "state" event, made for each player. It never tells when the bomb goes off. */
export type State = {
  you: string;
  phase: Phase;
  /** In the order they play. */
  players: PlayerView[];
  maxLives: number;
  comeback: boolean;
  /** Counts the bombs, so that the page can light a new one. */
  bomb: number;
  /** Counts the turns. */
  turn: number;
  /** Who has the bomb, or had it when it went off. */
  holder: string | null;
  /** The letters the word needs. */
  prompt: string;
  /** What the holder has written so far. */
  typed: string;
  /** bang: a word that would have worked. */
  example?: string;
  /** end */
  winner?: string | null;
  longest?: { name: string; word: string };
};

/** "typed" event: what someone is writing. */
export type Typed = { id: string; text: string };
/** "wrong" event: a word did not count. missing: without the letters. unknown: not in the dictionary. used: said before. */
export type Wrong = { id: string; text: string; reason: "missing" | "unknown" | "used" };
/** "right" event: a word counted. `life`: it won a life. */
export type Right = { id: string; word: string; life: boolean };
// "gone" event: this person is not in a running game.
