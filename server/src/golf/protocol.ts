import type { Avatar } from "../session.ts";
import type { CourseId } from "./courses.ts";
import type { Hole, Wall } from "./physics.ts";
import type { Format } from "./settings.ts";

// What the server and server/public/assets/golf-game.js say to each other.
// Client to server: shoot(angle, power, chip). The angle is in radians from the x axis towards z, the power from 0 to 1.
// ready(index) while the scores of that hole are shown: go on, once everyone wants to.

/** intro: the hole is shown, but whoever is quick may already hit. play: everyone plays at once. score: results of the hole. end: the final result. */
export type Phase = "intro" | "play" | "score" | "end";

export type PlayerView = { id: string; name: string; avatar: Avatar; team: number | null; online: boolean };
export type BallView = {
  key: number;
  /** One player, or a whole team that shares this ball. */
  owners: string[];
  /** Who may hit it next. */
  shooter: string | null;
  strokes: number;
  /** Chips left on this hole. */
  chips: number;
  /** In the cup, or out of strokes. */
  done: boolean;
  holed: boolean;
};
/** Whoever scores together: a player or a team. */
export type SideView = {
  /** A player's id, or a team's number. */
  id: string;
  name: string;
  team: number | null;
  members: string[];
  /** Score on each finished hole. null: not there yet. */
  holes: (number | null)[];
  total: number;
};

/** "state" event, made for each player. */
export type State = {
  you: string;
  phase: Phase;
  /** Milliseconds until the phase ends. */
  left: number;
  limit: number;
  format: Format | null;
  players: PlayerView[];
  balls: BallView[];
  /** Best first. */
  sides: SideView[];
  /** end: who won. */
  winners: string[];
  /** Name of the next hole. */
  next: string | null;
  /** score and end: who wants to go on. */
  ready: string[];
};
/** "hole" event: what the hole looks like. */
export type HoleEvent = { index: number; pars: number[]; course: CourseId; hole: Hole; walls: Wall[] };
/** "move" event: seconds since the hole began, which places all obstacles, and the balls as [key, x, y, z, hidden]. */
export type Move = { t: number; balls: [number, number, number, number, 0 | 1][] };
/** "fx" event: something to hear. */
export type Fx = { type: "putt" | "cup" | "splash" | "out" | "knock"; ball: number; /** cup: what was special about it. */ tricks?: string[] };
// "gone" event: this person is not in a running game.
