import { z } from "zod";

/** The strongest wind, as acceleration of a shot. */
export const WINDS = { none: 0, breeze: 26, windy: 50, storm: 90 } as const;
/** Special weapons at the start, and rounds until everyone gets another one. */
export const SUPPLIES = { none: [0, 0], some: [3, 2], lots: [6, 1] } as const;
const names = <T extends object>(from: T) => Object.keys(from) as [keyof T & string, ...(keyof T & string)[]];

export type TanksSettings = {
  health: number;
  /** Time to aim in seconds. */
  seconds: number;
  wind: keyof typeof WINDS;
  weapons: keyof typeof SUPPLIES;
  /** Everyone aims at once, and all shots fly together. */
  together: boolean;
  /** 0: everyone for themselves. */
  teams: 0 | 2 | 3 | 4;
};

/** With one turn after another, a full room would mostly wait. So everyone aims at once unless the host wants otherwise. */
export const defaultTanks = (): TanksSettings => ({ health: 100, seconds: 30, wind: "breeze", weapons: "some", together: true, teams: 0 });

const schema = z.strictObject({
  health: z.int().min(50).max(300),
  seconds: z.int().min(10).max(90),
  wind: z.enum(names(WINDS)),
  weapons: z.enum(names(SUPPLIES)),
  together: z.boolean(),
  teams: z.union([z.literal(0), z.literal(2), z.literal(3), z.literal(4)]),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeTanks(settings: TanksSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
