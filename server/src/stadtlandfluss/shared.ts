import type { Language } from "../geobingo/words.ts";

type Shared = {
  CATEGORIES: Record<string, [string, string]>;
  OWN: string;
  nameOf(id: string, language: Language): string;
  forms(text: string): string[];
  begins(text: string, letter: string): boolean;
  plausible(text: string, letter: string): boolean;
};
// The pages use the same file, so that both sides agree on what counts.
const file = new URL("../../public/assets/stadtlandfluss-shared.js", import.meta.url);
export const { CATEGORIES, OWN, nameOf, forms, begins, plausible }: Shared = await import(file.href);
