import type { Language } from "../geobingo/words.ts";

/** Shorter words turn up inside others by accident, like "Ei" in "Reise". */
const LONG = 4;

/** Makes different spellings of a word equal. In German also "Bäume" and "Baeume", which then contain "Baum". */
export function fold(word: string, language: Language): string {
  let text = word.toLowerCase().replaceAll("ß", "ss").normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");
  if (language === "de") text = text.replace(/([aou])e/g, "$1");
  return text;
}

/** One word without spaces. Hyphens and apostrophes are fine. */
export const isOneWord = (text: string): boolean => /^[\p{L}\p{N}]+(?:['’.&-][\p{L}\p{N}]+)*$/u.test(text);

/** The first word in the field that a hint repeats, contains or is a part of. */
export function clash(hint: string, words: Iterable<string>, language: Language): string | undefined {
  const mine = fold(hint, language);
  for (const word of words) {
    for (const part of [word, ...word.split(/[\s-]+/)]) {
      const other = fold(part, language);
      if (!other) continue;
      if (mine === other) return word;
      if (other.length >= LONG && mine.includes(other)) return word;
      if (mine.length >= LONG && other.includes(mine)) return word;
    }
  }
}
