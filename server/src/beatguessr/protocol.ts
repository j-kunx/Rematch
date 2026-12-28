import type { Avatar } from "../session.ts";

// What the server and server/public/assets/beatguessr-game.js say to each other.
// Client to server: chat(text)

export type PlayerView = {
  id: string; name: string; avatar: Avatar; score: number;
  /** 1 is the leader. Equal scores share a rank. */
  rank: number;
  online: boolean;
  /** What they have guessed of this song. */
  title: boolean;
  artist: boolean;
};

/**
 * ready: the next song is loaded and counted in. playing. reveal: the song and points are shown while it plays on.
 * end: the winners are shown, afterwards the room goes back to its lobby.
 */
export type Phase = "ready" | "playing" | "reveal" | "end";

/** "state" event, made for each player. Sent on connecting and whenever something in it changes. */
export type State = {
  you: string;
  phase: Phase;
  /** 1 is the first song. */
  song: number;
  songs: number;
  /** Whether the artist can be guessed too. */
  withArtist: boolean;
  /** When the phase ends, and the time now, both by the server's clock. ready: 0 while the song is still loading. */
  endsAt: number;
  now: number;
  /** playing and reveal: when the clip began. */
  startedAt: number;
  /** The best first. */
  players: PlayerView[];
  /** The address of the clip, which says nothing about the song. Missing while it is loading. */
  audio?: string;
  /** playing: only for those who guessed it. reveal: for everyone. */
  title?: string;
  artist?: string;
  /** playing: "_" for each hidden letter of the title, all other characters as they are. */
  mask?: string;
  /** reveal */
  result?: { everyone: boolean; points: Record<string, number>; cover?: string; link: string };
  /** end: no more songs could be loaded. */
  failed?: true;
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
