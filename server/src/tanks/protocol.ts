import type { Avatar } from "../session.ts";
import type { Columns } from "./terrain.ts";
import type { Weapon } from "./weapons.ts";

// What the server and server/public/assets/tanks-game.js say to each other.
// Client to server:
//   drive(direction) for a few points to the left (-1) or right (1), sent again and again while the button is down
//   aim(angle, power, weapon) while aiming, so that the shot is right even if time runs out
//   fire(angle, power, weapon) locks the shot in
// Angles are in degrees: 0 is right, 90 is up. Power is 1 to 100.

export type PlayerView = {
  id: string; name: string; avatar: Avatar; online: boolean;
  /** Games won in this room. */
  wins: number;
};
export type TankView = {
  id: number;
  /** Who shares this tank, up to three people who take turns. */
  crew: string[];
  /** Who of them plays this round. */
  gunner: string | null;
  /** -1 in games without teams. */
  team: number;
  x: number; y: number;
  /** 0: destroyed. */
  hp: number;
  /** Health at the start. Small teams have stronger tanks. */
  max: number;
  /** What its umbrella still catches. */
  shield: number;
  /** Where the barrel points. For the others it is the last shot, or live when tanks take turns. */
  angle: number;
  /** Has fired this turn. */
  locked: boolean;
  /** Damage done to others so far. */
  dealt: number;
};

/** ready: the game is about to begin. aim: one tank or all tanks aim. fly: shots are in the air. end: the result is shown. */
export type Phase = "ready" | "aim" | "fly" | "end";

/** "state" event, made for each player. In "fly" it already has the tanks as they are after the shots. */
export type State = {
  you: string;
  phase: Phase;
  /** Everyone aims at once. */
  together: boolean;
  teams: number;
  round: number;
  /** Counts the turns, or the rounds if all aim at once. */
  turn: number;
  /** Rounds from this one on cost every tank some health. */
  rust: number;
  /** From -100 (to the left) to 100, and how much 100 speeds a shot up. */
  wind: number;
  windForce: number;
  /** aim: time left in ms. */
  left: number;
  players: PlayerView[];
  tanks: TankView[];
  /** Whose turn it is when tanks take turns. */
  current: number | null;
  /** Your tank. */
  mine?: { tank: number; ammo: Partial<Record<Weapon, number>>; fuel: number; power: number; weapon: Weapon; active: boolean };
  /** end: the tanks that won, also destroyed ones of the winning team. */
  winners?: number[];
};

/** "field" event: the terrain, sent when a page connects. `first` is how it looked at the start, for the grass. */
export type Field = { width: number; height: number; look: number; first: Columns; now: Columns };

/** "shots" event: everything that happens until the next turn. Times are ms from its start. Paths are x, y, x, y, ... every 1/30 s. */
export type Shots = {
  ms: number;
  flights: { weapon: Weapon | "crumb"; at: number; until: number; path: number[] }[];
  /** Tanks that fall or slide. jump: a moving van put it there. */
  moves: { tank: number; at: number; path: number[]; jump: boolean }[];
  /** Circles that were dug (0) or filled (1): at, x, y, radius, value, at, x, ... */
  digs: number[];
  booms: { at: number; x: number; y: number; r: number }[];
  /** by: the tank that did it, or -1 for a fall. */
  hits: { at: number; tank: number; damage: number; hp: number; shield: number; by: number }[];
  dead: { at: number; tank: number; by: number }[];
};

/** "moved" event: a tank drove. */
export type Moved = { tank: number; x: number; y: number; hp: number; fuel: number };
/** "aimed" event: the barrel of the tank whose turn it is. Never sent when all aim at once. */
export type Aimed = { tank: number; angle: number };
// "gone" event: this person is not in a running game.
