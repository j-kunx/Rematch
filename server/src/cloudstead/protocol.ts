import type { Avatar } from "../session.ts";
import type { CloudsteadSettings } from "./settings.ts";

// Cloudstead: homesteads on isles that float in the sky. Numbers decide which isles give goods.
//
// What pages may send:
// place(kind, spot)        build something. `spot` is the id of a vertex for houses and cities, of an edge for bridges
// roll()                   the two dice, at the start of a turn
// storm(isle, victim)      move the storm to an isle by its index, and take one good from someone who lives there (or null)
// offer(give, want)        offer a trade. The holder offers to everyone, all others only to the holder
// withdraw()               take back your offer
// answer(yes)              what you think of the holder's offer
// deal(id)                 the holder closes a trade: with someone who said yes, or by taking that person's own offer
// decline(id)              the holder says no to that person's offer
// swap(give, want)         trade with the wind or a dock: `rates[give]` of one good for one other
// breeze(good)             three breezes for one good
// buy()                    a charm
// use(charm, goods)        play a charm. gust: two goods. echo: one good. others: none
// end()                    the turn is over

export const GOODS = ["wood", "brick", "wool", "grain", "ore"] as const;
export type Good = (typeof GOODS)[number];
export type Goods = Record<Good, number>;
export type Kind = "bridge" | "house" | "city";

/** kites: two free bridges. gust: any two goods. echo: everyone else gives you one of a good, if they have it. rod: move the storm. star: worth a star, is never played. */
export const CHARMS = ["kites", "gust", "echo", "rod", "star"] as const;
export type Charm = (typeof CHARMS)[number];

export const COSTS: Record<Kind | "charm", Partial<Goods>> = {
  bridge: { wood: 1, brick: 1 },
  house: { wood: 1, brick: 1, wool: 1, grain: 1 },
  city: { grain: 2, ore: 3 },
  charm: { wool: 1, grain: 1, ore: 1 },
};
/** How many different isles and how many charms the two bonuses need, and what they are worth. */
export const BONUS = { explorer: 8, charmer: 3, stars: 2 };
/** How many of each everyone can build. */
export const SUPPLY: Record<Kind, number> = { bridge: 14, house: 5, city: 4 };
/** Goods above this are blown away on a 7. */
export const HOLD = 8;
export const BREEZES = 3;

/** Where things are follows from q and r and from the ids of vertices and edges, see cloudstead-geometry.js. */
export type Board = {
  /** `good` is null on the bare rock, where the storm begins. `number` is 2 to 12 without 7. */
  isles: { q: number; r: number; good: Good | null; number: number | null }[];
  /** A harbour at an outer edge. Houses on either vertex swap 2 for 1 of `good`, or 3 for 1 of anything if that is null. */
  docks: { edge: string; good: Good | null }[];
};

export type PlayerView = {
  id: string; name: string; avatar: Avatar; online: boolean;
  /** Which of the 6 colours. -1: only watching. */
  seat: number;
  /** How many goods and charms, not which. */
  goods: number; charms: number;
  breezes: number;
  /** Charms played. */
  played: number;
  /** Different isles their houses and cities touch. */
  isles: number;
  /** Stars everyone can see. Your own also counts your hidden star charms. */
  stars: number;
  /** Has left. The buildings stay, the turns are skipped. */
  gone: boolean;
};

/** ready: about to begin. setup: first houses and bridges. roll: before the dice. storm: the holder moves it. build: the rest of a turn. end: the result. */
export type Phase = "ready" | "setup" | "roll" | "storm" | "build" | "end";

export type Offer = { from: string; give: Goods; want: Goods; yes: string[]; no: string[] };

/** What happened, for animations and messages. `n` counts them. */
export type Move = { n: number; id: string } & (
  /** gains: who got what, and from which isle. breezes: who got one. */
  | { type: "roll"; dice: [number, number]; gains: { id: string; isle: number; good: Good; count: number }[]; breezes: string[] }
  | { type: "blown"; count: number }
  | { type: "place"; kind: Kind; spot: string }
  /** The first goods, for the second house. */
  | { type: "start"; gains: { isle: number; good: Good }[] }
  | { type: "storm"; isle: number; victim: string | null }
  | { type: "deal"; other: string; give: Goods; want: Goods }
  | { type: "swap"; give: Good; count: number; want: Good }
  | { type: "breeze"; good: Good }
  | { type: "buy" }
  /** count: what an echo brought. */
  | { type: "use"; charm: Charm; goods: Good[]; count?: number }
  /** Took over a bonus. */
  | { type: "bonus"; bonus: "explorer" | "charmer" }
  | { type: "turn" }
);

export type Result = { id: string; name: string; avatar: Avatar; seat: number; place: number; stars: number; houses: number; cities: number; charms: number; bonuses: number };

/** "state" event, made for each player: only their own goods and charms are in it. */
export type State = {
  you: string;
  phase: Phase;
  rules: CloudsteadSettings;
  /** Never changes during a game. */
  board: Board;
  /** In the order of their turns. */
  players: PlayerView[];
  holder: string | null;
  turn: number;
  dice: [number, number] | null;
  /** The isle with the storm. */
  storm: number;
  /** What stands on vertices and edges. */
  buildings: { vertex: string; id: string; kind: "house" | "city" }[];
  bridges: { edge: string; id: string }[];
  /** Most different isles, 8 or more, and most charms played, 3 or more. Worth 2 stars each. */
  explorer: string | null;
  charmer: string | null;
  offers: Offer[];
  /** Charms left to buy. */
  deck: number;
  /** Your own things. */
  goods: Goods;
  charms: { charm: Charm; usable: boolean }[];
  /** What a swap costs you. */
  rates: Goods;
  /** Free bridges left to place. */
  free: number;
  /** What you can do right now. Spots are only listed if you can pay for them. */
  can: { bridge: string[]; house: string[]; city: string[]; storm: number[]; buy: boolean; roll: boolean; trade: boolean; end: boolean };
  moves: Move[];
  /** Time left for the turn and all of it, in milliseconds. */
  left?: number;
  total?: number;
  /** end, best first. */
  results?: Result[];
};
// "gone" event: this person is not in a running game.
