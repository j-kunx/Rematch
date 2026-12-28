import { z } from "zod";

export const FORMATS = ["knockout", "open"] as const;
export type Format = (typeof FORMATS)[number];

export type PokerSettings = {
  /** knockout: out without chips, and the last one wins. open: people buy back in, and the most chips win. */
  format: Format;
  /** Chips at the start. */
  stack: number;
  /** Seconds for each turn. */
  seconds: number;
  /** knockout: minutes until the blinds go up. */
  minutes: number;
  /** open: hands until the game ends. */
  hands: number;
};

export const defaultPoker = (): PokerSettings => ({ format: "knockout", stack: 1500, seconds: 30, minutes: 5, hands: 20 });

const schema = z.strictObject({
  format: z.enum(FORMATS),
  stack: z.int().min(500).max(5000).multipleOf(500),
  seconds: z.int().min(10).max(90),
  minutes: z.int().min(2).max(15),
  hands: z.int().min(5).max(60),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changePoker(settings: PokerSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
