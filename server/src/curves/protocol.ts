// What the server and the page of Curves tell each other.
//
// Lines move in a fixed way between two changes, so only the changes are sent. The page moves the lines
// itself with the same steps (curves-motion.js) and ends up at exactly the same places.
// Time is counted in ticks, 60 a second. A round begins with tick 0, and the countdown before it is negative.

export const KINDS = [
  "fastSelf", "slowSelf", "thinSelf", "sharpSelf", "wallsSelf", "flySelf",
  "fastOthers", "slowOthers", "thickOthers", "sharpOthers", "reverseOthers",
  "wallsAll", "gapsAll", "clearAll",
] as const;
export type Kind = (typeof KINDS)[number];
/** -1: left, 0: straight on, 1: right. */
export type Turn = -1 | 0 | 1;

/** What a line is doing, added up. */
export const FLAG = {
  /** It leaves a gap. */
  gap: 1,
  /** It flies over everything and leaves nothing behind. */
  fly: 2,
  /** It leaves the field on one side and returns on the other. */
  wrap: 4,
  reverse: 8,
  /** It turns by 90 degrees with each press. */
  sharp: 16,
} as const;

/** `i` is the place in `Round.line`. */
export type FieldEvent =
  /** A line goes on from here in a new way. `steer` is the number of the last steering that counted. */
  | ["line", tick: number, i: number, x: number, y: number, angle: number, turn: Turn, speed: number, radius: number, flags: number, steer: number]
  /** A crash. `by`: whose line it was, or -1 for a wall, -2 for someone who left. */
  | ["crash", tick: number, i: number, x: number, y: number, by: number]
  | ["item", tick: number, id: number, kind: Kind, x: number, y: number]
  /** Someone got an item. With "clearAll" all lines so far are gone. */
  | ["pick", tick: number, id: number, i: number, kind: Kind]
  /** A power-up works on this line until then. */
  | ["effect", tick: number, i: number, kind: Kind, until: number];

/** Server to page, "round": everything about the field. Comes when a round begins, and when a page has missed something. */
export type Round = {
  frame: number;
  tick: number;
  width: number;
  height: number;
  /** How far a line turns per tick, in radians. */
  bend: number;
  /** Who is in this round. */
  line: string[];
  /** All that has happened since the start, or since the field was cleared. */
  events: FieldEvent[];
};
/** Server to page, "frame", 20 times a second: the number of this message, the time, and what happened until then. */
export type Frame = [frame: number, tick: number, events: FieldEvent[]];

export type Phase = "round" | "scores" | "end";
/** Server to page, "state": everything around the field. */
export type State = {
  you: string;
  phase: Phase;
  round: number;
  /** Points that end the game. */
  target: number;
  teams: number;
  powerups: boolean;
  players: {
    id: string; name: string; avatar: number[];
    /** Index in the page's list of colours. Nobody shares one. */
    color: number;
    team: number | null;
    score: number;
    /** Points from this round. */
    gained: number;
    /** Still going in this round. */
    alive: boolean;
    /** Has a line in this round. */
    plays: boolean;
    online: boolean;
    wins: number;
  }[];
  /** Points of each team. */
  scores: number[];
  /** Who survived the round. Only in "scores". */
  survivors?: string[];
  /** Only in "end". */
  winners?: string[];
};

// Page to server:
// "steer" (turn, tick, number): turn from this tick on. The page picks the tick at which this message should arrive.
// "ping" (number, frame): the newest frame that arrived. Pages that fall behind get nothing until they have caught up.
// Server to page, "pong": [number, tick].
