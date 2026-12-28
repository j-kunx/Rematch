import type { Language } from "../geobingo/words.ts";
import type { Avatar } from "../session.ts";

// What the server and server/public/assets/wordhints-game.js say to each other.
// Client to server:
//   seat(crew, role)  take a place, seat(null, "digger") to only watch
//   mix()             host: spread everyone over the crews
//   begin()           host: deal a new field, or go back to choosing places after a round
//   hint(word, count) scout: count is 0 to 9, or null for as many as they like
//   mark(plot)        digger: suggest a plot, or take the suggestion back
//   dig(plot, step)   digger: step is the one from the state, so that late clicks do nothing
//   pass(step)        digger: end the turn

/** 0: foxes, 1: badgers */
export type Crew = 0 | 1;
export type Role = "scout" | "digger";
/** What is under a plot. */
export type Find = Crew | "earth" | "nest";

export type PlayerView = {
  id: string; name: string; avatar: Avatar;
  /** null: only watching. */
  crew: Crew | null;
  role: Role;
  online: boolean;
};

/** seats: choosing places. hint: a scout thinks. dig: their crew digs. over: the whole field is shown. */
export type Phase = "seats" | "hint" | "dig" | "over";

export type Plot = {
  word: string;
  dug: boolean;
  /** Only sent once it is dug up, to scouts, and at the end. */
  find?: Find;
  /** Who suggests to dig here. */
  marks: string[];
};
export type Turn = { crew: Crew; word: string; count: number | null; dug: { word: string; find: Find }[] };

/** "state" event, made for each player. */
export type State = {
  you: string;
  host: string;
  language: Language;
  phase: Phase;
  players: PlayerView[];
  /** Counts everything that happens in a round. */
  step: number;
  crew: Crew;
  plots: Plot[];
  /** Finds each crew still has to dig up. */
  left: [number, number];
  /** Rounds won in this room. */
  wins: [number, number];
  /** The crew that plays without rivals, if there is only one. */
  solo: Crew | null;
  /** All hints in this round, the current one last. */
  turns: Turn[];
  /** Plots the crew may still dig up in this turn. null: no limit. */
  digs: number | null;
  /** Milliseconds left. null: no limit. */
  time: number | null;
  /** seats: why the round cannot begin yet. */
  missing?: "scout" | "digger" | "words";
  /** over */
  winner?: Crew;
  reason?: "all" | "nest";
};

/** "refused" event: a hint broke the rules. `word`: the word in the field it is too close to. */
export type Refused = { reason: "one" | "field"; word?: string };
// "gone" event: this person is not in a running game.
