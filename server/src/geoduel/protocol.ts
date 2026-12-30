import type { Avatar } from "../session.ts";
import type { Bounds, Point } from "./places.ts";
import type { Movement } from "./settings.ts";

// What the server and server/public/assets/geoduel-game.js say to each other.
// Client to server: pin(lat, lng) to place or move the pin, guess() to lock it in,
// ping(lat, lng) to show the team a spot, found(id, place) as the answer to "find". The place is null if there was no Street View.

/** search: looking for a place. intro: the round is announced. play: everyone guesses. result: what the round did. end: the final result. */
export type Phase = "search" | "intro" | "play" | "result" | "end";

export type PlayerView = {
  id: string; name: string; avatar: Avatar; team: number; online: boolean;
  /** Has locked in a guess. */
  guessed: boolean;
  /** Your team's pins during a round, everyone's afterwards. */
  pin: Point | null;
  /** result and end */
  km?: number;
  points?: number;
};
export type TeamView = { health: number; multiplier: number };
export type Place = { pano: string; heading: number };
export type RoundResult = {
  round: number;
  answer: Point & { country: string | null };
  /** Each team's best guess. */
  points: [number, number];
  /** Who made it. */
  best: [string | null, string | null];
  /** The team that won the round. null: nobody. */
  winner: number | null;
  multiplier: number;
  damage: number;
  /** Health before the damage. */
  before: [number, number];
};

/** "state" event, made for each player. */
export type State = {
  you: string;
  team: number;
  phase: Phase;
  round: number;
  /** Milliseconds until the phase ends. null: no limit. */
  left: number | null;
  /** The time is short because someone has guessed. */
  rush: boolean;
  movement: Movement;
  bounds: Bounds;
  maxHealth: number;
  players: PlayerView[];
  teams: [TeamView, TeamView];
  place: Place | null;
  /** All finished rounds. */
  rounds: RoundResult[];
  /** end: the team that won. */
  winner?: number;
};
/** "pin" event: someone on your team moved their pin. */
export type Pin = { id: string } & Point;
/** "ping" event: someone on your team points at a spot. */
export type Ping = Pin;
/** "find" event: look for Street View near one of these points. */
export type Find = { id: number; points: Point[]; /** In metres. */ radius: number };
// "gone" event: this person is not in a running game.
