import type { Avatar } from "../session.ts";

// What the server and server/public/assets/curves-game.js say to each other.
// Times are in ticks and angles in radians, see public/assets/curves-rules.js.
// Every snake has a slot from 0. A side is slot + 1, or the team + 1 in teams. The computer's snakes are never in a team.
//
// Client to server: steer(tick, goal, boost), the direction (times ANGLE) and whether to sprint (0 or 1) from this tick on.
//   Pages send it when it changes and a few times a second anyway, so that the server can tell them whether it arrives in time.

export type PersonView = {
  id: string; name: string; avatar: Avatar;
  online: boolean;
  /** Steered by the computer. */
  bot: boolean;
  slot: number;
  side: number;
  alive: boolean;
  /** The tick when they come back, or null. */
  back: number | null;
  /** How many others crashed into them. */
  hits: number;
  /** Games won in this room. */
  wins: number;
};
export type Phase = "ready" | "play" | "over" | "end";
/** Event "state": everything but the arena. */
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
/** Event "arena": everything in the arena, at the start and for pages that connect later. */
export type ArenaView = {
  radius: number;
  /** Units per tick without sprinting. */
  speed: number;
  tick: number;
  /** The tick when the game ends. */
  length: number;
  /** See `Tick`. */
  food: number[];
  /** Where each body lies, from the end to the head: x, y, x, y and so on, times PLACE. */
  bodies: [slot: number, points: number[]][];
  snakes: number[];
};
/** Someone is out. `by` is the slot they ran into, or -1. */
export type CurvesEvent = [slot: number, by: number, why: Why];
/** They ran into a body, two heads met, they ran into the edge, or they left. */
export type Why = "body" | "head" | "edge" | "left";
/** Event "tick": news about the arena. */
export type Tick = [
  tick: number,
  /** How many ticks too early the page's last steering arrived. Negative: too late. */
  early: number | null,
  /** Seven numbers for every snake: slot, x and y (times PLACE), angle and goal (times ANGLE), mass (times MASS), and 1 if sprinting + 2 if moving. */
  snakes: number[],
  /** Five numbers for each new piece of food: id, x and y (times PLACE), its worth, and the side it came from or 0. */
  food: number[],
  /** Two numbers for each piece that was eaten: id and slot. */
  eaten: number[],
  events: CurvesEvent[],
];
