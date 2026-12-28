import type { Avatar } from "../session.ts";
import type { ImposterSettings } from "./settings.ts";
import type { Category } from "./words.ts";

// What the server and server/public/assets/imposter-game.js say to each other.
// Client to server: hint(text), done(), ready(), vote(ids), guess(text), chat(text)

/**
 * deal: everyone reads their word. hint: one after the other gives a hint. talk: free discussion.
 * vote: everyone picks who it was, in secret. tally: who voted for whom.
 * guess: the caught imposters try to name the word. reveal: the round's result. end: the winners.
 */
export type Phase = "deal" | "hint" | "talk" | "vote" | "tally" | "guess" | "reveal" | "end";

export type PlayerView = {
  id: string; name: string; avatar: Avatar; online: boolean; score: number; wins: number;
  /** False for people who came during this round. They watch until the next one. */
  plays: boolean;
  /** One for each hint round so far. null: they had none, or said it aloud. */
  hints: (string | null)[];
  /** They are done with this phase: ready to go on, have voted, or have guessed. */
  done: boolean;
};

export type Face = { id: string; name: string; avatar: Avatar };

export type Result = {
  /** vote: as usual. left: an imposter went away. few: not enough players left. Only "vote" gives points. */
  reason: "vote" | "left" | "few";
  word: string;
  /** undercover: the word that the imposters had. */
  similar?: string;
  /** Also those who have left. */
  imposters: (Face & { caught: boolean; guess?: { text: string; right: boolean } })[];
  points: Record<string, number>;
};

/**
 * "state" event, made for each player. Sent on connecting and whenever something in it changes.
 * In undercover, nothing in it differs between imposters and others except the word itself.
 */
export type State = {
  you: string;
  language: "en" | "de";
  phase: Phase;
  mode: ImposterSettings["mode"];
  aloud: boolean;
  hintWords: number;
  round: number;
  rounds: number;
  hintRound: number;
  hintRounds: number;
  /** How many there are. Everyone may know that. */
  imposters: number;
  /** When the phase ends, and the time now, both by the server's clock. */
  endsAt: number;
  now: number;
  /** This round's players in the order of their hints, then those who watch. */
  players: PlayerView[];
  /** hint: whose turn it is. */
  turn: string | null;
  /** Only for this round's players, and never for clueless imposters. */
  word?: string;
  /** Missing for clueless imposters if the settings say so, and for those who watch. */
  category?: Category | "own";
  /** clueless: only for the imposters themselves. */
  imposter?: true;
  /** vote and tally: a second vote after a tie. */
  runoff: boolean;
  /** vote: who can be picked, and how many. */
  candidates: string[];
  picks: number;
  /** vote: your own choice, after you have sent it. */
  mine?: string[];
  /** tally: who voted for whom, who was voted out, and who is tied. */
  votes?: Record<string, string[]>;
  accused?: string[];
  tied?: string[];
  /** guess: the caught imposters. Innocent people who were voted out are not in it. */
  exposed?: string[];
  /** reveal */
  result?: Result;
  /** end */
  winners?: string[];
};

/** "chat" event: a list of new lines. "chats" event: all lines, on connecting. */
export type ChatLine = { id: string; name: string; avatar: Avatar; text: string };

/**
 * "refused" event, only for the sender. word: too close to their own word. given: somebody already gave this hint.
 * many: too many words. chat: the chat line gives their word away.
 */
export type Refused = { reason: "word" | "given" | "many" | "chat" };
