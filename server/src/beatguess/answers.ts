import type { Song } from "./songs.ts";

export type Verdict = "right" | "close" | "wrong";

const ARTICLE = /^(the|a|an|der|die|das|ein|eine) (?=.)/;

/** Lower case, without accents and punctuation, as single words. */
export function simplify(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ß", "ss")
    .replace(/(?<=\p{L})!(?=\p{L})/gu, "i").replace(/(?<=\p{L})\$(?=\p{L})/gu, "s") // P!nk, Ke$ha
    .replace(/['’`´.]/g, "").replace(/[&+]/g, " and ").replace(/\bund\b/g, "and")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
/** All ways to write a text, without spaces: with and without its first article, and "ä" as "a" and "ae". */
export function spellings(text: string): string[] {
  const umlauts = text.normalize("NFC").toLowerCase().replace(/[äöü]/g, (c) => ({ ä: "ae", ö: "oe", ü: "ue" })[c]!);
  return [...new Set([text, umlauts].flatMap((way) => {
    const simple = simplify(way);
    return [simple, simple.replace(ARTICLE, "")].map((one) => one.replaceAll(" ", ""));
  }))].filter(Boolean);
}
/** How many letters have to be typed, left out or changed to get from one text to the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
}
/** Long names may have more typos. Numbers have to be exact. */
const typos = (length: number) => (length < 6 ? 0 : length < 10 ? 1 : 2);
const digits = (text: string) => text.replace(/\D/g, "");

export function compare(guess: string, answers: string[]): Verdict {
  let best: Verdict = "wrong";
  const guesses = spellings(guess);
  for (const answer of answers.flatMap(spellings)) {
    for (const one of guesses) {
      if (one === answer) return "right";
      if (digits(one) !== digits(answer) || Math.abs(one.length - answer.length) > 4 || answer.length < 3) continue;
      const wrong = distance(one, answer);
      if (wrong <= typos(answer.length)) return "right";
      if (wrong <= Math.max(1, typos(answer.length) * 2)) best = "close";
    }
  }
  return best;
}

/** "Satisfaction" for "(I Can't Get No) Satisfaction" */
export const shortTitle = (title: string): string => title.replace(/\s*\([^)]*\)\s*/g, " ").trim() || title;

/** What a guess gets right. It can name the title, the artist, or both in any order. */
export function judge(text: string, song: Song): { title: Verdict; artist: Verdict } {
  const titles = [song.title, shortTitle(song.title), ...song.aliases];
  const result = { title: compare(text, titles), artist: compare(text, song.artists) };
  if (result.title === "right" || result.artist === "right") return result;

  const words = simplify(text).split(" ");
  for (let i = 1; i < words.length; i++) {
    const before = words.slice(0, i).join(" ");
    const after = words.slice(i).join(" ").replace(/^(by|von|from) (?=.)/, "");
    for (const [title, artist] of [[before, after], [after, before]] as const) {
      if (compare(title, titles) === "right" && compare(artist, song.artists) === "right") return { title: "right", artist: "right" };
    }
  }
  // "I think it's Bohemian Rhapsody". Short names could be there by chance.
  const all = spellings(text);
  const names = (answers: string[]) => answers.flatMap(spellings).some((answer) => answer.length >= 8 && all.some((one) => one.includes(answer)));
  if (names(titles)) result.title = "right";
  if (names(song.artists)) result.artist = "right";
  return result;
}
