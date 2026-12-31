import { z } from "zod";

/** Units per second. */
export const SPEEDS = { slow: 9, normal: 11.5, fast: 14.5 } as const;
/** How large the arena is compared to the usual one. */
export const SIZES = { small: 0.75, normal: 1, large: 1.35 } as const;

export type CurvesSettings = {
  minutes: number;
  speed: keyof typeof SPEEDS;
  size: keyof typeof SIZES;
  /** Snakes that the computer steers. */
  bots: number;
  /** Whether people come back after a crash. If not, the last side wins. */
  comeback: boolean;
  /** 0: everyone alone. */
  teams: number;
};

export const defaultCurves = (): CurvesSettings => ({ minutes: 4, speed: "normal", size: "normal", bots: 6, comeback: true, teams: 0 });

const schema = z.strictObject({
  minutes: z.int().min(1).max(15),
  speed: z.enum(["slow", "normal", "fast"]),
  size: z.enum(["small", "normal", "large"]),
  bots: z.int().min(0).max(15),
  comeback: z.boolean(),
  teams: z.literal([0, 2, 3, 4]),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeCurves(settings: CurvesSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
