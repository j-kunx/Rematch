import type { Avatar } from "../session.ts";
import type { ScribbleSettings } from "./settings.ts";

// What the server and server/public/assets/scribble.js say to each other.
// Client to server: choose(index), chat(text), draw(ops), undo(), rate(good), votekick(id)

/**
 * Canvas is 800 by 600. Every stroke, fill and clear begins with [0], which is what undo goes back to.
 * [0] begin, [1, color, size, x0, y0, x1, y1] line, [2, color, x, y] fill, [3] clear.
 * Numbers are whole. color is 0 to 25, size is 4 to 40.
 */
export type Op = number[];

export type PlayerView = {
  id: string; name: string; avatar: Avatar; score: number;
  /** 1 is the leader. Equal scores share a rank. */
  rank: number;
  guessed: boolean;
  online: boolean;
};

/**
 * round: "Round 2" is shown. choosing: the drawer picks a word. drawing. reveal: the word and points are shown.
 * end: the winners are shown, afterwards the room goes back to its lobby.
 */
export type Phase = "round" | "choosing" | "drawing" | "reveal" | "end";

/** "state" event, made for each player. Sent on connecting and whenever something in it changes. */
export type State = {
  you: string;
  host: string;
  phase: Phase;
  round: number;
  rounds: number;
  mode: ScribbleSettings["mode"];
  drawer: string | null;
  /** When the phase ends, and the time now, both by the server's clock. */
  endsAt: number;
  now: number;
  /** In the order they draw. */
  players: PlayerView[];
  /** choosing: only for the drawer. */
  choices?: string[];
  /** drawing: only for those who know it. reveal: for everyone. */
  word?: string;
  /** drawing: "_" for each hidden letter, all other characters as they are. Missing in hidden mode. */
  mask?: string;
  /** reveal: why the turn ended and who got how many points in it. */
  result?: { reason: "guessed" | "time" | "left"; points: Record<string, number> };
};

/** "chat" event */
export type ChatLine = {
  /**
   * chat: somebody wrote text. secret: the same, but only seen by those who know the word.
   * All others are complete sentences in text: guessed (green), close (yellow, only for that player),
   * join (green), leave (red), drawing (blue), word (green), good (green), bad (red), vote (yellow), info.
   */
  kind: "chat" | "secret" | "guessed" | "close" | "join" | "leave" | "drawing" | "word" | "good" | "bad" | "vote" | "info";
  /** Who it is about. */
  id?: string;
  name?: string;
  text: string;
};

// "canvas" event: Op[], the whole drawing, on connecting and when a turn begins (empty).
// "draw" event: Op[], what to add. "undo" event: remove everything from the last [0] on.
// The drawer applies their own draw and undo right away and does not get them back.
