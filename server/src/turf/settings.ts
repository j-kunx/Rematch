import { z } from "zod";

/** Cells per second. */
export const SPEEDS = { slow: 11, normal: 14, fast: 18 } as const;
/** How large the land is compared to the usual one. */
export const SIZES = { small: 0.75, normal: 1, large: 1.35 } as const;

export type TurfSettings = {
  minutes: number;
  speed: keyof typeof SPEEDS;
  size: keyof typeof SIZES;
  /** Whether people come back after they were caught. If not, the last side wins. */
  comeback: boolean;
  /** 0: everyone alone. */
  teams: number;
};

export const defaultTurf = (): TurfSettings => ({ minutes: 3, speed: "normal", size: "normal", comeback: true, teams: 0 });

const schema = z.strictObject({
  minutes: z.int().min(1).max(10),
  speed: z.enum(["slow", "normal", "fast"]),
  size: z.enum(["small", "normal", "large"]),
  comeback: z.boolean(),
  teams: z.literal([0, 2, 3, 4]),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeTurf(settings: TurfSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
