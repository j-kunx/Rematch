// Comparing what someone typed with the text. The page has the same rules in assets/typerace-game.js.

const SPELLED: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };

/**
 * Makes different ways to write the same thing equal: keyboards that set curly quotes and long dashes by themselves,
 * and keyboards without umlauts. So "ue" counts as "ü" for everyone.
 */
export const fold = (text: string): string =>
  text.normalize("NFC")
    .replace(/[‘’´`]/g, "'").replace(/[“”„«»]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...")
    .replace(/[äöüÄÖÜß]/g, (letter) => SPELLED[letter]!);

/** How many characters of a word have been typed right, up to the first mistake. */
export function reach(word: string, typed: string): number {
  const have = fold(typed);
  let folded = "";
  let count = 0;
  for (const letter of word) {
    folded += fold(letter);
    if (!have.startsWith(folded)) break;
    count++;
  }
  return count;
}

/** The words one is sent back to after a mistake in sudden death: sentence starts, but never far apart. */
export function flags(words: readonly string[]): number[] {
  const list = [0];
  for (let i = 1; i < words.length; i++) {
    const far = i - list.at(-1)!;
    if (far >= 9 || (far >= 4 && /[.!?:]"?$/.test(words[i - 1]!))) list.push(i);
  }
  return list;
}
