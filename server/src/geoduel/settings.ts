import { z } from "zod";
import { isArea } from "./places.ts";

/** moving: walk anywhere. still: turn and zoom only. frozen: just the first picture. */
export const MOVEMENTS = ["moving", "still", "frozen"] as const;
export type Movement = (typeof MOVEMENTS)[number];
/** winner: a team hits harder after each round it wins. rounds: both hit harder every round from the fifth on. */
export const GROWTHS = ["winner", "rounds", "off"] as const;

export type GeoDuelSettings = {
  /** "world", a continent such as "c:EU", or a country such as "DE". */
  area: string;
  movement: Movement;
  /** Health of each team at the start. */
  health: number;
  /** Longest time for a round in seconds. 0: no limit until someone guesses. */
  seconds: number;
  /** Seconds left for everyone else after the first guess. */
  rush: number;
  growth: (typeof GROWTHS)[number];
};

export const defaultGeoDuel = (): GeoDuelSettings => ({ area: "world", movement: "moving", health: 6000, seconds: 120, rush: 15, growth: "rounds" });

const schema = z.strictObject({
  area: z.string().refine(isArea),
  movement: z.enum(MOVEMENTS),
  health: z.int().min(1000).max(20_000).multipleOf(500),
  seconds: z.union([z.literal(0), z.int().min(10).max(600)]),
  rush: z.int().min(5).max(120),
  growth: z.enum(GROWTHS),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeGeoDuel(settings: GeoDuelSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
