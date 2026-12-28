import { z } from "zod";

export const SPEEDS = ["slow", "normal", "fast"] as const;
export const AMOUNTS = ["off", "few", "many"] as const;

export type CurvesSettings = {
  speed: (typeof SPEEDS)[number];
  powerups: (typeof AMOUNTS)[number];
  /** Points that end the game, with a lead of 2. 0: depends on how many play. */
  target: number;
  /** 0: everyone plays for themselves. */
  teams: 0 | 2 | 3 | 4;
};

export const defaultCurves = (): CurvesSettings => ({ speed: "normal", powerups: "few", target: 0, teams: 0 });

const schema = z.strictObject({
  speed: z.enum(SPEEDS),
  powerups: z.enum(AMOUNTS),
  target: z.int().min(0).max(200),
  teams: z.union([z.literal(0), z.literal(2), z.literal(3), z.literal(4)]),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeCurves(settings: CurvesSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
