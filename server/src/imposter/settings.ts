import { z } from "zod";
import { CATEGORIES, type Category, type Pair } from "./words.ts";

export const MODES = ["clueless", "undercover"] as const;
/** Two imposters among fewer people would have it too easy. */
export const TWO_FROM = 7;
const THREE_FROM = 13;
const MAX_WORD_LENGTH = 40;

export type ImposterSettings = {
  /** clueless: imposters know what they are and do not get the word. undercover: they get a similar word, and nobody is told. */
  mode: (typeof MODES)[number];
  /** clueless: imposters see the category. */
  category: boolean;
  /** 0: depends on how many people play. */
  imposters: 0 | 1 | 2;
  /** Everyone says their hints aloud and only presses a button. */
  aloud: boolean;
  /** Most words in one hint. */
  hintWords: number;
  hintRounds: number;
  hintSeconds: number;
  talkSeconds: number;
  rounds: number;
  categories: Category[];
  /** The host's own words, one in each line: "word" or "word / similar word". */
  ownWords: string;
  ownWordsOnly: boolean;
};

export const defaultImposter = (): ImposterSettings => ({
  mode: "clueless", category: true, imposters: 0, aloud: false, hintWords: 1, hintRounds: 2, hintSeconds: 45, talkSeconds: 90,
  rounds: 5, categories: [...CATEGORIES], ownWords: "", ownWordsOnly: false,
});

export const ownPairs = (text: string): Pair[] => (text ? text.split("\n") : []).map((line) => {
  const [word, similar] = line.split(" / ") as [string, string?];
  return similar === undefined ? { word } : { word, similar };
});
/** The own words that can be played. Undercover needs two words. */
export const usablePairs = ({ mode, ownWords }: ImposterSettings): Pair[] =>
  ownPairs(ownWords).filter(({ similar }) => mode === "clueless" || similar !== undefined);

/** Brings own words into one form and drops repeats, no matter if they are separated by commas, semicolons or lines. */
function cleanWords(text: string): string {
  const lines = new Map<string, string>();
  for (const part of text.split(/[,;\n]/)) {
    const words = part.split("/").map((word) => word.replace(/[\p{C}\s]+/gu, " ").trim()).filter(Boolean).slice(0, 2);
    const key = words[0]?.toLowerCase();
    if (key === undefined || lines.has(key)) continue;
    if (words[1]?.toLowerCase() === key) words.pop();
    lines.set(key, words.join(" / "));
  }
  return [...lines.values()].join("\n");
}

const schema = z.strictObject({
  mode: z.enum(MODES),
  category: z.boolean(),
  imposters: z.literal([0, 1, 2]),
  aloud: z.boolean(),
  hintWords: z.int().min(1).max(4),
  hintRounds: z.int().min(1).max(4),
  hintSeconds: z.int().min(15).max(120),
  talkSeconds: z.int().min(30).max(300),
  rounds: z.int().min(1).max(10),
  // In our order and without repeats
  categories: z.array(z.enum(CATEGORIES)).min(1).max(50).transform((ids) => CATEGORIES.filter((id) => ids.includes(id))),
  ownWords: z.string().max(20_000).transform(cleanWords),
  ownWordsOnly: z.boolean(),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeImposter(settings: ImposterSettings, body: unknown): string | undefined {
  const { data, error } = schema.safeParse(body);
  if (!data) return error.issues[0]?.path[0] === "categories" ? "Keep at least one category." : "This setting is not possible.";
  if (ownPairs(data.ownWords ?? "").some(({ word, similar = "" }) => Math.max(word.length, similar.length) > MAX_WORD_LENGTH)) {
    return `Your own words can have up to ${MAX_WORD_LENGTH} characters.`;
  }
  Object.assign(settings, data);
}

/** The own words are only for the host, who then knows what may come up. */
export function viewImposter({ ownWords, ...settings }: ImposterSettings, isHost: boolean): object {
  const own = ownPairs(ownWords);
  return {
    ...settings,
    ownWordCount: own.length,
    ownPairCount: own.filter(({ similar }) => similar !== undefined).length,
    ...(isHost && { ownWords }),
  };
}

/** Returns a message if a game cannot start like this. */
export function checkImposter(people: number, settings: ImposterSettings): string | undefined {
  if (settings.imposters === 2 && people < TWO_FROM) return `Two imposters need at least ${TWO_FROM} players.`;
  if (!settings.ownWordsOnly || !settings.ownWords) return;
  const count = usablePairs(settings).length;
  if (count >= settings.rounds) return;
  return settings.mode === "undercover"
    ? `Every round needs one of your own words with a similar one, like "Kebab / Gyros". You have ${count}.`
    : `Every round needs one of your own words. You have ${count}.`;
}

export function imposterCount(setting: ImposterSettings["imposters"], players: number): number {
  if (setting === 1 || players < TWO_FROM) return 1;
  return setting === 0 && players >= THREE_FROM ? 3 : 2;
}
