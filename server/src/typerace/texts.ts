import { randomInt } from "node:crypto";
import type { Language } from "../geobingo/words.ts";
import type { Length, TypeRaceSettings } from "./settings.ts";
import * as de from "./texts-de.ts";
import * as en from "./texts-en.ts";

const TEXTS = { en, de };
/** How many words a list of random words has. */
const COUNT = { short: 14, medium: 32, long: 60 } as const;
/** Tongue twisters are put together until there are this many characters. */
export const LEAST = { short: 60, medium: 150, long: 300 } as const;

/** When each text was last raced, so that a room does not get the same ones again soon. */
const raced = new Map<string, number>();
let count = 0;
/** One of the half that has not been seen for longest. */
function pick(pool: readonly string[]): string {
  const old = [...pool].sort((a, b) => (raced.get(a) ?? 0) - (raced.get(b) ?? 0)).slice(0, Math.ceil(pool.length / 2));
  const text = old[randomInt(old.length)]!;
  raced.set(text, ++count);
  return text;
}
const any = (list: readonly string[]) => list[randomInt(list.length)]!;

function series(length: Length, next: () => string): string {
  const list: string[] = [];
  while (list.length < COUNT[length]) {
    const word = next();
    if (word !== list.at(-1)) list.push(word);
  }
  return list.join(" ");
}

/** "47 ducks 8:45 3.99 1206 socks": numbers of every kind, with something to count now and then. */
function numbers(language: Language, length: Length): string {
  const { things } = TEXTS[language];
  let counted = false;
  return series(length, () => {
    if (counted) {
      counted = false;
      return any(things);
    }
    const kind = randomInt(5);
    if (kind === 0) return `${randomInt(1, 24)}:${String(randomInt(60)).padStart(2, "0")}`;
    if (kind === 1) return `${randomInt(1, 100)}${language === "de" ? "," : "."}${String(randomInt(100)).padStart(2, "0")}`;
    counted = true;
    return String(randomInt(2, kind === 2 ? 10_000 : 100));
  });
}

/** Small letters, and nothing but words. Apostrophes stay, because "don't" is a word. */
export const plain = (text: string): string =>
  text.toLowerCase().replace(/-/g, " ").replace(/[^\p{L}\p{N}' ]/gu, "").replace(/ +/g, " ").trim();

/** A text for one race. */
export function text(language: Language, { kind, length, marks }: Pick<TypeRaceSettings, "kind" | "length" | "marks">): string {
  const { stories, facts, twisters, words } = TEXTS[language];
  let result: string;
  if (kind === "words") result = series(length, () => any(words));
  else if (kind === "numbers") result = numbers(language, length);
  else if (kind === "twisters") {
    const parts: string[] = [];
    while (parts.join(" ").length < LEAST[length]) parts.push(pick(twisters));
    result = parts.join(" ");
  } else result = pick({ stories: stories[length], facts: facts[length], mix: [...stories[length], ...facts[length]] }[kind]);
  return marks ? result : plain(result);
}
