import { z } from "zod";
import { CATEGORIES, forms, OWN } from "./shared.ts";

/** Time to write, in seconds. */
export const SECONDS = [30, 45, 60, 90, 120, 180, 240, 300] as const;
/** What the others have left after someone stopped, in seconds. */
export const GRACE = [0, 5, 10] as const;
export const MIN_CATEGORIES = 3;
export const MAX_CATEGORIES = 10;
const MAX_NAME = 32;

export type StadtLandFlussSettings = {
  /** Ids of built-in categories, or "own:" and the text of one that was typed in. */
  categories: string[];
  rounds: number;
  /** The letters that can be drawn, in order. */
  letters: string;
  seconds: (typeof SECONDS)[number];
  grace: (typeof GRACE)[number];
};

export const defaultStadtLandFluss = (): StadtLandFlussSettings => ({
  categories: ["city", "country", "river", "name", "animal", "job"],
  rounds: 5,
  letters: "ABCDEFGHIJKLMNOPRSTUVWZ",
  seconds: 120,
  grace: 5,
});

const builtIn = z.string().refine((id) => Object.hasOwn(CATEGORIES, id));
const schema = z.strictObject({
  /** Turns one category on or off. */
  category: z.strictObject({ id: z.string().max(100), on: z.boolean() }),
  /** Replaces all built-in categories. */
  surprise: z.array(builtIn).max(MAX_CATEGORIES),
  /** Adds categories, separated by commas, semicolons or lines. */
  own: z.string().max(1000),
  letter: z.strictObject({ id: z.string().regex(/^[A-Z]$/), on: z.boolean() }),
  rounds: z.int().min(1).max(15),
  seconds: z.literal(SECONDS),
  grace: z.literal(GRACE),
}).partial();

const same = (a: string, b: string) => forms(a).some((form) => forms(b).includes(form));
/** A typed name of a built-in category means that one, so that it is translated. */
const idOf = (name: string) =>
  Object.keys(CATEGORIES).find((id) => CATEGORIES[id]!.some((known) => same(known, name))) ?? OWN + name[0]!.toUpperCase() + name.slice(1);

/** Changes some settings. Returns a message if that did not work. */
export function changeStadtLandFluss(settings: StadtLandFlussSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  const { category, surprise, own, letter, ...simple } = data;

  let categories = settings.categories;
  if (surprise) categories = [...new Set([...surprise, ...categories.filter((id) => id.startsWith(OWN))])];
  if (category) {
    if (category.on && !Object.hasOwn(CATEGORIES, category.id)) return "This category does not exist.";
    categories = categories.filter((id) => id !== category.id);
    if (category.on) categories.push(category.id);
  }
  if (own !== undefined) {
    const names = own.normalize("NFC").split(/[,;\n]/).map((name) => name.replace(/[\p{C}\s]+/gu, " ").trim()).filter((name) => forms(name)[0]);
    if (names.some((name) => name.length > MAX_NAME)) return `Categories can have up to ${MAX_NAME} characters.`;
    categories = [...categories];
    for (const id of names.map(idOf)) {
      if (!categories.some((old) => old === id || (id.startsWith(OWN) && old.startsWith(OWN) && same(old.slice(OWN.length), id.slice(OWN.length))))) categories.push(id);
    }
  }
  if (categories.length > MAX_CATEGORIES) return `You can choose up to ${MAX_CATEGORIES} categories.`;

  let { letters } = settings;
  if (letter) {
    letters = [...new Set(letters.replace(letter.id, "") + (letter.on ? letter.id : ""))].sort().join("");
    if (!letters) return "At least one letter has to stay.";
  }
  Object.assign(settings, simple, { categories, letters });
}

export const checkStadtLandFluss = ({ categories }: StadtLandFlussSettings): string | undefined =>
  categories.length < MIN_CATEGORIES ? `Choose at least ${MIN_CATEGORIES} categories.` : undefined;
