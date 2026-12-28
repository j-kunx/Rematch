import type { Avatar } from "../session.ts";

// What the server and server/public/assets/blast-game.js say to each other.
// Lengths are in units, 200 for each tile, and times in ticks of 25 ms (see public/assets/blast-rules.js).
// Players on the field are known by their place in `actors`, tiles by row * width + column.
//
// Client to server: go(seq, commands), what the player did in the last ticks. Ticks without anything are left out.
//   A command is the direction (0 none, 1 up, 2 right, 3 down, 4 left) + 8 for a bomb + 16 for the action.
//   `seq` counts the commands and is the number of the last one.

export type PersonView = {
  id: string; name: string; avatar: Avatar;
  online: boolean;
  team: number | null;
  /** From 0 to 11. Different for everyone in the arena. */
  color: number;
  /** Rounds won in this game, by the team if there are teams. */
  score: number;
  /** Others knocked out in this game. */
  hits: number;
  /** Games won in this room. */
  wins: number;
};

/** wait: too few people are there. ready: the arena is shown. over: someone won the round. end: the result. */
export type Phase = "wait" | "ready" | "play" | "over" | "end";

/** 0: out. 1: in. 2: out and throwing from the edge. */
export type Life = 0 | 1 | 2;

export type ActorView = {
  id: string;
  x: number; y: number; face: number;
  life: Life;
  /** See SLOW and the others in blast-rules.js. 0: none. */
  curse: number;
  /** Bombs at once, tiles a flame reaches, boots, and 1 for kick + 2 for glove + 4 for remote. */
  gear: [number, number, number, number];
};
export type BombView = [id: number, by: number, x: number, y: number, fuse: number, remote: 0 | 1];
/** An explosion with its reach up, right, down and left. */
export type BlastView = [x: number, y: number, up: number, right: number, down: number, left: number];

export type Arena = {
  tick: number;
  w: number; h: number;
  /** One digit for each tile: 0 floor, 1 pillar, 2 crate, 3 burning crate, 4 wall. What is in the crates is not told. */
  cells: string;
  /** The same for items that lie around. */
  items: string;
  actors: ActorView[];
  bombs: BombView[];
  /** Explosions that still burn, with their age. */
  blasts: [age: number, ...BlastView][];
  /** The first wall falls at tick `from`, the next every `pace` ticks. `closed` of them are down. */
  walls: { from: number; pace: number; closed: number };
};

/** "state" event: everything, after connecting and whenever a phase or the people change. */
export type State = {
  you: string;
  phase: Phase;
  round: number;
  /** Milliseconds until the phase is over. */
  left: number;
  /** Round wins needed. */
  goal: number;
  teams: number;
  revenge: boolean;
  people: PersonView[];
  arena: Arena | null;
  /** Number of the last command that counted for you. */
  seq: number;
  /** over and end: a team's number, a person's id, or null for a draw. */
  winner?: string | number | null;
};

/** Changes in the arena, in order. Getting one twice does no harm. */
export type Change =
  | ["bomb", ...BombView]
  /** A bomb rolls. */
  | ["roll", id: number, x: number, y: number]
  /** A bomb flies from here to there. */
  | ["fly", id: number, x: number, y: number, toX: number, toY: number, ticks: number]
  | ["blast", id: number, ...BlastView, crates: number[]]
  /** A bomb is gone without a bang. */
  | ["gone", id: number]
  /** A tile is floor now, with an item or 0. */
  | ["floor", tile: number, item: number]
  /** Someone took an item, or a flame burned it (-1). */
  | ["take", tile: number, who: number]
  | ["gear", who: number, ...ActorView["gear"]]
  | ["curse", who: number, curse: number]
  /** `by` is -1 for a wall, and `who` for their own bomb. */
  | ["out", who: number, by: number, life: Life]
  /** So many walls are down. */
  | ["wall", closed: number];

/** "tick" event, 20 times a second while something happens. `moves` is [who, x, y, face] for everyone who moved, in a row. */
export type Tick = [tick: number, seq: number, moves: number[], changes: Change[]];
// "gone" event: this person is not in a running game.
