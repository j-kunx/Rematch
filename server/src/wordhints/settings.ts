import { z } from "zod";

/** Time for a hint, and again for the digging, in seconds. 0: no limit. */
export const SECONDS = [0, 45, 60, 90, 120, 180, 240] as const;
const MAX_WORD_LENGTH = 24;

export type WordhintsSettings = {
  seconds: (typeof SECONDS)[number];
  /** Wasp nests in the field. */
  nests: number;
  /** The host's own words, separated by ", ". */
  ownWords: string;
  ownWordsOnly: boolean;
};

export const defaultWordhints = (): WordhintsSettings => ({ seconds: 0, nests: 1, ownWords: "", ownWordsOnly: false });

export const splitWords = (text: string): string[] => (text ? text.split(", ") : []);

/** Trims words and drops repeats, no matter if they are separated by commas, semicolons or lines. */
function cleanWords(text: string): string {
  const words = new Map<string, string>();
  for (const part of text.normalize("NFC").split(/[,;\n]/)) {
    const word = part.replace(/[\p{C}\s]+/gu, " ").trim();
    if (word && !words.has(word.toLowerCase())) words.set(word.toLowerCase(), word);
  }
  return [...words.values()].join(", ");
}

const schema = z.strictObject({
  seconds: z.literal(SECONDS),
  nests: z.int().min(1).max(3),
  ownWords: z.string().max(20_000).transform(cleanWords),
  ownWordsOnly: z.boolean(),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeWordhints(settings: WordhintsSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  if (splitWords(data.ownWords ?? "").some((word) => word.length > MAX_WORD_LENGTH)) {
    return `Your own words can have up to ${MAX_WORD_LENGTH} characters.`;
  }
  Object.assign(settings, data);
}
