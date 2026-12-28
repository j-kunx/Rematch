import type { Language } from "../geobingo/words.ts";
import { clash, fold } from "../wordhints/hints.ts";

const ARTICLES = /^(?:the|an?|der|die|das|den|dem|ein|eine|einen)\s+/i;
/** Shorter words turn up inside others by accident, like "Ei" in "Reise". */
const LONG = 4;

/** They are in many titles and give nothing away. */
const FILLERS = new Set("the of and in a an der die das den dem des und im in mit von zu".split(" "));

const parts = (text: string, language: Language) => text.split(/[\s/-]+/).map((part) => fold(part, language)).filter((part) => part && !FILLERS.has(part));

/** Tells whether a hint gives a word away: the word, a part or another form of it. */
export function tooClose(hint: string, word: string, language: Language): boolean {
  if (clash(hint, [word], language) !== undefined) return true;
  const secrets = [fold(word, language), ...parts(word, language)];
  return parts(hint, language).some((mine) => clash(mine, [word], language) !== undefined || secrets.some((secret) => sameStem(mine, secret)));
}

/** "swimmer" and "swimming", or "Zoo" and "Zoos". */
function sameStem(a: string, b: string): boolean {
  let shared = 0;
  while (shared < a.length && a[shared] === b[shared]) shared++;
  const short = Math.min(a.length, b.length);
  if (short === 3) return shared === 3 && Math.max(a.length, b.length) <= 5;
  return shared >= 5 && shared >= 0.7 * short;
}

/** Tells whether a chat line says a word. Milder than for hints, so that people can still talk. */
export function says(line: string, word: string, language: Language): boolean {
  const secret = fold(word, language);
  if (!secret) return false;
  if (parts(word, language).length > 1) return fold(line, language).includes(secret);
  return parts(line, language).some((part) => (secret.length >= LONG ? part.includes(secret) : part === secret));
}

/** How many letters have to change to turn one word into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length]!;
}

/** Tells whether a guess means the word. Small typing mistakes and plurals are fine, the similar word is not. */
export function isRight(guess: string, word: string, similar: string | undefined, language: Language): boolean {
  const plain = (text: string) => fold(text.trim().replace(ARTICLES, ""), language);
  const [mine, secret] = [plain(guess), plain(word)];
  if (!mine || (similar !== undefined && mine === plain(similar) && mine !== secret)) return false;
  if (mine === secret) return true;
  const plural = Math.abs(mine.length - secret.length) <= 2 && (mine.startsWith(secret) || secret.startsWith(mine));
  if (plural && Math.min(mine.length, secret.length) >= 3) return true;
  return distance(mine, secret) <= (secret.length >= 9 ? 2 : secret.length >= 5 ? 1 : 0);
}
