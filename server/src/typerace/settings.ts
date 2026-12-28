import { z } from "zod";

export const MODES = ["race", "sudden", "knockout"] as const;
export type Mode = (typeof MODES)[number];
export const LENGTHS = ["short", "medium", "long"] as const;
export type Length = (typeof LENGTHS)[number];
export const KINDS = ["mix", "stories", "facts", "words", "twisters", "numbers"] as const;
export type Kind = (typeof KINDS)[number];
/** Seconds after the first finish. 0: as long as the winner needed. */
export const GRACES = [0, 10, 20, 30, 60, 120] as const;

export type TypeRaceSettings = {
  mode: Mode;
  /** Races in the cup. In a knockout the most there can be. */
  races: number;
  length: Length;
  kind: Kind;
  /** With punctuation and capitals. */
  marks: boolean;
  /** How long the others have after the first finish. */
  grace: number;
};

export const defaultTypeRace = (): TypeRaceSettings =>
  ({ mode: "race", races: 5, length: "medium", kind: "mix", marks: true, grace: 0 });

const schema = z.strictObject({
  mode: z.enum(MODES),
  races: z.int().min(1).max(10),
  length: z.enum(LENGTHS),
  kind: z.enum(KINDS),
  marks: z.boolean(),
  grace: z.literal([...GRACES]),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeTypeRace(settings: TypeRaceSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
