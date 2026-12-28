import type { Avatar } from "../session.ts";
import type { Mode } from "./settings.ts";

// What the server and server/public/assets/typerace-game.js say to each other.
// Client to server:
// type(race, from, words, partial, mistakes, ms): the words typed since the word number `from`, what stands in the
//   field now, all mistakes in this race so far, and the milliseconds since the green light on the client's clock.
//   Sent about 5 times a second while typing.
// ready(race): seen the result, go on when everyone has.

export type PlayerView = {
  id: string; name: string; avatar: Avatar;
  online: boolean;
  /** Runs in the current race. */
  runs: boolean;
  /** Knocked out in this race. 0: only watches. null: still in. */
  out: number | null;
  /** Characters of the text they have. */
  at: number;
  /** Time in milliseconds, once they have finished. */
  time: number | null;
  /** Place in this race among those who have finished, in the result among all. */
  place: number | null;
  /** Words per minute and share of right keys from 0 to 1, once they have finished or the race is over. */
  wpm: number | null;
  accuracy: number | null;
  points: number;
  /** Points from this race. */
  gained: number;
  /** Average words per minute over all their races so far. */
  average: number;
  ready: boolean;
  /** Games won in this room. */
  wins: number;
};

/** countdown: the traffic light. race: everyone types. result: of one race. end: the winner is shown. */
export type Phase = "countdown" | "race" | "result" | "end";

/** "state" event, made for each player. */
export type State = {
  you: string;
  language: "en" | "de";
  mode: Mode;
  phase: Phase;
  race: number;
  /** How many races there will be at the most. */
  races: number;
  /** Milliseconds left in this phase. In a race: until it is over, once someone has finished. */
  left: number | null;
  /** Milliseconds since the green light. */
  elapsed: number;
  text: string;
  /** Sudden death: the words one is sent back to after a mistake. */
  flags: number[];
  /** Standings order in result and end, otherwise in order of arrival. */
  players: PlayerView[];
  /** Your own typing, to go on after a reload. */
  mine: { words: number; mistakes: number };
  /** Knockout: how many drop out after this race. */
  drops: number;
  /** end */
  winner?: string | null;
  fastest?: { name: string; wpm: number };
};

/** "run" event: how many characters some players have now, by id. */
export type Run = { race: number; at: Record<string, number> };
/** "sync" event: the server has only this many of your words, because they came too fast or some are missing. Send the rest again. */
export type Sync = { race: number; words: number };
// "gone" event: this person is not in a running game.
