import { z } from "zod";

export const CRATES = ["few", "normal", "many"] as const;
export const ITEMS = ["none", "few", "normal", "many"] as const;

export type BlastSettings = {
  /** Round wins needed for the game. */
  rounds: number;
  /** Seconds until the walls close in. */
  seconds: number;
  crates: (typeof CRATES)[number];
  /** How many crates have something inside. */
  items: (typeof ITEMS)[number];
  skulls: boolean;
  /** Who is out throws bombs from the edge. */
  revenge: boolean;
  /** 0: everyone alone. */
  teams: number;
};

export const defaultBlast = (): BlastSettings =>
  ({ rounds: 3, seconds: 120, crates: "normal", items: "normal", skulls: true, revenge: true, teams: 0 });

const schema = z.strictObject({
  rounds: z.int().min(1).max(10),
  seconds: z.int().min(30).max(300),
  crates: z.enum(CRATES),
  items: z.enum(ITEMS),
  skulls: z.boolean(),
  revenge: z.boolean(),
  teams: z.literal([0, 2, 3, 4]),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeBlast(settings: BlastSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
