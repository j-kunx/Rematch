import { z } from "zod";

export const LEVELS = ["easy", "normal", "hard"] as const;
export type Level = (typeof LEVELS)[number];

export type FuseSettings = {
  /** Lives at the start, and the most someone can have. */
  lives: number;
  /** The least time in seconds everyone gets for a word. */
  seconds: number;
  level: Level;
  /** Long words win back lives. */
  comeback: boolean;
};

export const defaultFuse = (): FuseSettings => ({ lives: 3, seconds: 5, level: "normal", comeback: true });

const schema = z.strictObject({
  lives: z.int().min(1).max(5),
  seconds: z.int().min(2).max(15),
  level: z.enum(LEVELS),
  comeback: z.boolean(),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeFuse(settings: FuseSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
