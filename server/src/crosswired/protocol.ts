import type { Avatar } from "../session.ts";

// What the server and server/public/assets/crosswired-game.js say to each other.
// Client to server:
//   ready(on), next() after a bomb and at the end
//   act(part, what, n), only from Blind:
//     touch with the number of a lever, or 0 for the plate of a dial. cut a cable. flip a lever. turn a dial by 1 or -1.
//     press a key. pump a valve. set: the button that says a part is done.
//   pose(numbers, shape), how someone looks and holds their hand. See Pose.
//   gesture(n), plays one of the gestures of the wheel
//   duck(id), throws a rubber duck at someone
//   voice(on), joins or leaves the voice chat
//   talk(packet), a few hundredths of a second of speech as one Opus packet
// Speech goes through the server, never from one player to another, so nobody learns an IP address. The server
// also decides who hears whom. It does not keep any of it.

/** The numbers of the lobby's "teams". */
export const ROLES = ["blind", "deaf", "mute"] as const;
export type Role = (typeof ROLES)[number];

export const ACTIONS = ["touch", "cut", "flip", "turn", "press", "pump", "set"] as const;
export type Action = (typeof ACTIONS)[number];

/** Head: yaw and pitch. Hand: x, y, z and a quaternion. Everything in metres and radians in the room. */
export type Pose = number[];
export const POSE_LENGTH = 9;
/** Shapes of a hand: pointing, 1 to 5 fingers, thumb up, thumb down, fist. */
export const SHAPES = 9;
/** In crosswired-hands.js */
export const GESTURES = 8;

/** Largest Opus packet in bytes. Speech needs about 160. */
export const MAX_PACKET = 600;

export type PersonView = {
  id: string; name: string; avatar: Avatar; online: boolean;
  /** null: only watches. */
  role: Role | null;
  ready: boolean;
  /** In the voice chat of the game. */
  voice: boolean;
};

/** ready: everyone reads what to do and gets their sound right. play. after: the bomb is done, everyone may talk. end: the result. */
export type Phase = "ready" | "play" | "after" | "end";

/** What Blind can feel. Never colours, symbols or numbers. Bumps are null until they are touched. */
export type FeltPart = { solved: boolean } & (
  | { kind: "cables"; cut: boolean[] }
  | { kind: "levers"; up: boolean[]; bumps: (number | null)[] }
  | { kind: "dial"; bumps: number | null }
  | { kind: "keypad"; pressed: boolean[] }
  | { kind: "valve" }
);
/** What Deaf can see. Never the bumps. */
export type SeenPart = { solved: boolean } & (
  | { kind: "cables"; cut: boolean[]; colors: string[]; lamp: string }
  | { kind: "levers"; up: boolean[]; colors: string[] }
  | { kind: "dial"; at: number; lamp: string }
  | { kind: "keypad"; pressed: boolean[]; symbols: number[] }
  /** Full after `lasts` milliseconds, `age` of them are over. */
  | { kind: "valve"; age: number; lasts: number }
);

/** Only the pages for what is on the bomb. */
export type Manual = {
  /** The colour of the cable to cut, for each lamp and for 3, 4 and 5 cables. */
  cables?: { lamp: string; cut: [string, string, string] }[];
  /** If a lever goes up, for each colour with one and with two bumps. */
  levers?: { color: string; up: [boolean, boolean] }[];
  /** The number to set, for each lamp with one, two and three bumps. */
  dial?: { lamp: string; to: [number, number, number] }[];
  /** Symbols in the order to press them. */
  keypad?: number[];
};

/** "state" event, made for each player. */
export type State = {
  you: string;
  phase: Phase;
  /** 1 is the first bomb. */
  bomb: number;
  bombs: number;
  people: PersonView[];
  /** If people talk in the game. Otherwise the page explains what to do in their own call. */
  voice: boolean;
  /** Roles nobody has. The game waits for them. */
  missing: Role[];
  /** play and after. A valve is not counted, it can only be kept from bursting. */
  parts?: number;
  solved?: number;
  strikes?: number;
  /** play: how fast the clock runs, for its ticking */
  rate?: number;
  /** play, for Blind */
  felt?: FeltPart[];
  /** play, for Deaf. `left` is in milliseconds. */
  seen?: { parts: SeenPart[]; left: number };
  /** play, for Mute */
  manual?: Manual;
  /** after */
  result?: { defused: boolean; why: "defused" | "time" | "strikes"; left: number };
  /** after and end: over all bombs. `ms` is the time spent on them. */
  total?: { ms: number; strikes: number; booms: number };
  /** end: false if the game stopped early. */
  complete?: boolean;
};
// "pose" event: [id, pose, shape]. During a bomb, Blind only gets the head from Mute, as [yaw, pitch]. With the hand,
// Blind could read the answers without Deaf.
// "gesture" event: [id, n]. During a bomb, Blind gets none from Mute.
// "duck" event: [from, to]
// "talk" event: [id, packet]. Only for people who may hear it, see #talk in game.ts.
// "gone" event: this person is not in a running game.
