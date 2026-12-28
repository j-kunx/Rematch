import { z } from "zod";

export const STACKING = ["none", "same", "mixed"] as const;
export const DRAWING = ["one", "play", "until"] as const;
export const ENDINGS = ["places", "round", "rounds", "points"] as const;

export type LastCardSettings = {
  /** Cards everyone gets at the start of a round. */
  cards: number;
  /** Time for a turn. */
  seconds: number;
  /** Whether a +2 or +4 can be answered. same: only with the same kind. mixed: with any of the two. */
  stacking: (typeof STACKING)[number];
  /** one: draw a card and the turn ends. play: it may be played at once. until: draw until a card fits, which may be played. */
  drawing: (typeof DRAWING)[number];
  /** Whoever does not say "Last card!" can be caught and draws two. */
  call: boolean;
  /** Exactly the same card can be played out of turn. */
  jump: boolean;
  /** A 7 swaps hands with someone, a 0 passes all hands along. */
  swap: boolean;
  /** A +4 can be challenged. It is a bluff if its player had the wanted colour. */
  challenge: boolean;
  /** places: until one player is left. round: until someone is out. rounds and points: with points for the cards of the others. */
  ending: (typeof ENDINGS)[number];
  rounds: number;
  target: number;
};

export const defaultLastCard = (): LastCardSettings => ({
  cards: 7, seconds: 20, stacking: "same", drawing: "one", call: true, jump: true, swap: false, challenge: false,
  ending: "places", rounds: 3, target: 300,
});

const schema = z.strictObject({
  cards: z.int().min(3).max(10),
  seconds: z.int().min(5).max(60),
  stacking: z.enum(STACKING),
  drawing: z.enum(DRAWING),
  call: z.boolean(),
  jump: z.boolean(),
  swap: z.boolean(),
  challenge: z.boolean(),
  ending: z.enum(ENDINGS),
  rounds: z.int().min(2).max(10),
  target: z.int().min(100).max(1000),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeLastCard(settings: LastCardSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
