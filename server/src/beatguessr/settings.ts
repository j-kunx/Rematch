import { z } from "zod";
import { PACKS, type Pack } from "./songs.ts";

/** The clips are 30 seconds long. */
export const SECONDS = [10, 15, 20, 25, 30] as const;

export type BeatGuessrSettings = {
  packs: Pack[];
  songs: number;
  seconds: number;
  /** How many letters of the title are revealed during a song. */
  hints: number;
  /** Whether the artist can be guessed too, for extra points. */
  artist: boolean;
};

export const defaultBeatGuessr = (): BeatGuessrSettings => ({
  packs: ["80s", "90s", "2000s", "2010s", "2020s"], songs: 10, seconds: 25, hints: 2, artist: true,
});

const schema = z.strictObject({
  packs: z.array(z.enum(PACKS)).max(PACKS.length).transform((packs) => PACKS.filter((pack) => packs.includes(pack))),
  songs: z.int().min(5).max(30),
  seconds: z.literal(SECONDS),
  hints: z.int().min(0).max(5),
  artist: z.boolean(),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeBeatGuessr(settings: BeatGuessrSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  if (data.packs && !data.packs.length) return "Keep at least one kind of music.";
  Object.assign(settings, data);
}
