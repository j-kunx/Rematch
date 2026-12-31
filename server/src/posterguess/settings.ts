import { z } from "zod";
import { ERAS, GENRES, KINDS, type Era, type Genre, type Kind } from "./titles.ts";

export const SECONDS = [15, 20, 30, 40, 50, 60, 90] as const;

export type PosterGuessSettings = {
  kinds: Kind[];
  genres: Genre[];
  eras: Era[];
  posters: number;
  seconds: number;
  /** Whether everyone sees how long the title is. */
  lengths: boolean;
  /** How many letters of the title are revealed during a poster. Only if its length is shown. */
  hints: number;
};

export const defaultPosterGuess = (): PosterGuessSettings => ({
  kinds: [...KINDS], genres: [...GENRES], eras: [...ERAS], posters: 10, seconds: 30, lengths: true, hints: 2,
});

/** Some of a list, in its own order and each one once. */
const some = <const T extends readonly string[]>(all: T) =>
  z.array(z.enum(all)).max(all.length).transform((chosen) => all.filter((one) => (chosen as string[]).includes(one)) as T[number][]);

const schema = z.strictObject({
  kinds: some(KINDS),
  genres: some(GENRES),
  eras: some(ERAS),
  posters: z.int().min(5).max(30),
  seconds: z.literal(SECONDS),
  lengths: z.boolean(),
  hints: z.int().min(0).max(5),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changePosterGuess(settings: PosterGuessSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  if (data.kinds && !data.kinds.length) return "Keep at least one category.";
  if (data.genres && !data.genres.length) return "Keep at least one genre.";
  if (data.eras && !data.eras.length) return "Keep at least one time.";
  Object.assign(settings, data);
}
