import type { Avatar } from "../session.ts";

// What the server and server/public/assets/turf-game.js say to each other.
// Times are in ticks, lengths in cells and angles in radians, see public/assets/turf-rules.js.
// Everyone in the game has a slot from 0. A side is slot + 1, or the team + 1 in teams.
//
// Client to server: steer(tick, goal), the direction (times ANGLE) from this tick on. Pages send it when it changes
//   and a few times a second anyway, so that the server can tell them whether it arrives in time.

export type PersonView = {
  id: string; name: string; avatar: Avatar;
  online: boolean;
  slot: number;
  side: number;
  alive: boolean;
  /** The tick when they come back, or null. */
  back: number | null;
  /** How many others they caught. */
  hits: number;
  /** Games won in this room. */
  wins: number;
};
export type Phase = "ready" | "play" | "over" | "end";
/** Event "state": everything but the land. */
export type State = {
  you: string;
  phase: Phase;
  /** Milliseconds until the next phase, 0 while playing. */
  left: number;
  teams: number;
  comeback: boolean;
  people: PersonView[];
  /** Sides that won, at the end. */
  winners: number[];
};
/** Event "land": the whole land, at the start and for pages that connect later. */
export type LandView = {
  radius: number;
  /** Cells per tick. */
  speed: number;
  tick: number;
  /** The tick when the game ends. */
  length: number;
  /** Everything that belongs to someone, see `pack`. */
  cells: number[];
  /** Trails by slot: x, y, x, y and so on, times PLACE. */
  trails: [slot: number, points: number[]][];
  actors: number[];
};
export type TurfEvent =
  | [type: "out", slot: number, by: number, why: Why]
  /** Someone closed a loop and got this many cells. */
  | [type: "take", slot: number, cells: number];
/** Their trail was cut, they ran into their own, two heads met, or all their land was taken. */
export type Why = "cut" | "own" | "crash" | "land" | "left";
/** Event "tick": news about the land. */
export type Tick = [
  tick: number,
  /** How many ticks too early the page's last steering arrived. Negative: too late. */
  early: number | null,
  /** Six numbers for everyone who is in: slot, x and y (times PLACE), angle and goal (times ANGLE), and 1 with a trail + 2 if moving. */
  actors: number[],
  /** Cells that changed, see `pack`. */
  cells: number[],
  events: TurfEvent[],
];
