import { z } from "zod";

/** Seconds for each turn, 0 for no limit. */
export const TURN_SECONDS = [0, 15, 30, 45, 60, 90] as const;

export type LuegenSettings = {
  /** 32 cards begin with the seven, 52 with the two. */
  deck: 32 | 52;
  /** Four cards of a kind are laid aside. Four aces always lose. */
  fours: boolean;
  seconds: (typeof TURN_SECONDS)[number];
};

export const defaultLuegen = (): LuegenSettings => ({ deck: 32, fours: true, seconds: 45 });

const schema = z.strictObject({
  deck: z.literal([32, 52]),
  fours: z.boolean(),
  seconds: z.literal(TURN_SECONDS),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeLuegen(settings: LuegenSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
