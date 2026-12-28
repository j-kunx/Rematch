import { z } from "zod";

export const MAPS = ["random", "plateau", "eye", "twins", "crescent", "shards"] as const;
export type MapName = (typeof MAPS)[number];

export type CloudsteadSettings = {
  /** Stars that win the game. */
  target: number;
  /** Time for a turn. */
  seconds: number;
  map: MapName;
  /** Rolls without any goods give a breeze. Three of them are worth any good. */
  breezes: boolean;
};

export const defaultCloudstead = (): CloudsteadSettings => ({ target: 10, seconds: 90, map: "plateau", breezes: true });

const schema = z.strictObject({
  target: z.int().min(6).max(14),
  seconds: z.int().min(30).max(180),
  map: z.enum(MAPS),
  breezes: z.boolean(),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeCloudstead(settings: CloudsteadSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
