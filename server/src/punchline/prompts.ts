import { randomInt } from "node:crypto";
import type { Language } from "../geobingo/words.ts";
import * as de from "./content-de.ts";
import * as en from "./content-en.ts";

export const CONTENT = { en, de };

export function shuffled<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** Deals the prompts of one game, and nothing twice until everything had its turn in this room. */
export class Deck {
  readonly #content: (typeof CONTENT)[Language];
  readonly #own: readonly string[];
  readonly #ownOnly: boolean;
  /** What the room has seen in all its games. */
  readonly #seen: Set<string>;
  /** What this game has seen. */
  readonly #dealt = new Set<string>();

  constructor(language: Language, own: readonly string[], ownOnly: boolean, seen: Set<string>) {
    this.#content = CONTENT[language];
    this.#own = own;
    this.#ownOnly = ownOnly && own.length > 0;
    this.#seen = seen;
  }

  #fresh = (pool: readonly string[]) => pool.filter((text) => !this.#seen.has(text));

  #take(pool: readonly string[]): string {
    if (!this.#fresh(pool).length) for (const text of pool) if (!this.#dealt.has(text)) this.#seen.delete(text);
    const fresh = this.#fresh(pool);
    const from = fresh.length ? fresh : pool;
    const text = from[randomInt(from.length)]!;
    this.#seen.add(text);
    this.#dealt.add(text);
    return text;
  }

  #deal(ours: readonly string[]): string {
    // If more people came than the host wrote prompts for, ours fill the gap.
    if (this.#ownOnly) return this.#take(this.#own.some((text) => !this.#dealt.has(text)) ? this.#own : ours);
    // Every other prompt is the host's while there are new ones. Otherwise a few would hardly ever come up.
    const own = this.#fresh(this.#own);
    return this.#take(own.length && randomInt(2) ? own : ours);
  }

  prompt = (): string => this.#deal(this.#content.PROMPTS);
  final = (): string => this.#deal(this.#content.FINALS);
  stock = (): string => this.#take(this.#content.STOCK);
}
