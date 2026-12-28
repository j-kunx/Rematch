import { z } from "zod";

export const SECONDS = [15, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 150, 180, 210, 240] as const;
export const MODES = ["normal", "hidden", "combination"] as const;
const MAX_WORD_LENGTH = 32;

export type ScribbleSettings = {
  seconds: number;
  rounds: number;
  mode: (typeof MODES)[number];
  /** How many words the drawer can choose from. */
  choices: number;
  /** How many letters are revealed during a turn. */
  hints: number;
  /** The host's own words, separated by ", ". */
  ownWords: string;
  ownWordsOnly: boolean;
};

export const defaultScribble = (): ScribbleSettings => ({
  seconds: 80, rounds: 3, mode: "normal", choices: 3, hints: 2, ownWords: "", ownWordsOnly: false,
});

export const splitWords = (text: string): string[] => (text ? text.split(", ") : []);

/** Trims words and drops repeats, no matter if they are separated by commas, semicolons or lines. */
function cleanWords(text: string): string {
  const words = new Map<string, string>();
  for (const part of text.split(/[,;\n]/)) {
    const word = part.replace(/\s+/g, " ").trim();
    if (word && !words.has(word.toLowerCase())) words.set(word.toLowerCase(), word);
  }
  return [...words.values()].join(", ");
}

const schema = z.strictObject({
  seconds: z.literal(SECONDS),
  rounds: z.int().min(1).max(10),
  mode: z.enum(MODES),
  choices: z.int().min(1).max(5),
  hints: z.int().min(0).max(5),
  ownWords: z.string().max(20_000).transform(cleanWords),
  ownWordsOnly: z.boolean(),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeScribble(settings: ScribbleSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  if (splitWords(data.ownWords ?? "").some((word) => word.length > MAX_WORD_LENGTH)) {
    return `Your own words can have up to ${MAX_WORD_LENGTH} characters.`;
  }
  Object.assign(settings, data);
}
