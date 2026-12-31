import type { Avatar } from "../session.ts";
import type { Genre, Kind } from "./titles.ts";

// What the server and server/public/assets/posterguess-game.js say to each other.
// Client to server: chat(text)

export type PlayerView = {
  id: string; name: string; avatar: Avatar; score: number;
  /** 1 is the leader. Equal scores share a rank. */
  rank: number;
  online: boolean;
  /** Has guessed this poster. */
  guessed: boolean;
};

/**
 * ready: the next poster is loaded and counted in. playing. reveal: the clear poster and the points are shown.
 * end: the winners are shown, afterwards the room goes back to its lobby.
 */
export type Phase = "ready" | "playing" | "reveal" | "end";

/** "state" event, made for each player. Sent on connecting and whenever something in it changes. */
export type State = {
  you: string;
  phase: Phase;
  /** 1 is the first poster. */
  poster: number;
  posters: number;
  /** When the phase ends, and the time now, both by the server's clock. ready: 0 while the poster is still loading. */
  endsAt: number;
  now: number;
  /** The best first. */
  players: PlayerView[];
  /** playing and reveal: what everyone may know. */
  kind?: Kind;
  genre?: Genre;
  /** playing: only for those who guessed it. reveal: for everyone. */
  title?: string;
  year?: number;
  /** playing: "_" for each hidden letter of the title, all other characters as they are. Missing if its length is secret. */
  mask?: string;
  /** reveal */
  result?: { everyone: boolean; points: Record<string, number>; link: string };
  /** end: no more posters could be loaded. */
  failed?: true;
};

/** "picture" event. The page fades from the picture before to this one. */
export type Picture = {
  /** The poster this belongs to, as in the state. */
  poster: number;
  image: Buffer;
  /** How long the fade takes, in milliseconds. */
  fade: number;
};

/** "chat" event */
export type ChatLine = {
  /**
   * chat: somebody wrote text. secret: the same, but only seen by those who know the title.
   * All others are complete sentences in text: guessed, close (only for that player), join, leave, word, info.
   */
  kind: "chat" | "secret" | "guessed" | "close" | "join" | "leave" | "word" | "info";
  id?: string;
  name?: string;
  text: string;
};
