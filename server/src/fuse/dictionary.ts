import { randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { brotliDecompressSync } from "node:zlib";
import type { Language } from "../geobingo/words.ts";
import type { Level } from "./settings.ts";

const read = (name: string) => brotliDecompressSync(fs.readFileSync(path.join(import.meta.dirname, "words", `${name}.br`)));
const lines = (name: string) => read(name).toString("latin1").split("\n");

/** How many of the common words contain the letters: from, up to. */
const SHARE: Record<Level, [number, number]> = { easy: [0.012, 1], normal: [0.004, 1], hard: [0.001, 0.004] };

/** Sorted words, one per line. Stays packed as bytes, because two million strings would need too much memory. */
class WordFile {
  #bytes: Buffer;
  #starts: Uint32Array;

  constructor(bytes: Buffer) {
    this.#bytes = bytes;
    let count = 1;
    for (const byte of bytes) if (byte === 10) count++;
    this.#starts = new Uint32Array(count + 1);
    let n = 1;
    for (let i = 0; i < bytes.length; i++) if (bytes[i] === 10) this.#starts[n++] = i + 1;
    this.#starts[count] = bytes.length + 1;
  }

  has(word: string): boolean {
    const wanted = Buffer.from(word, "latin1");
    let [low, high] = [0, this.#starts.length - 2];
    while (low <= high) {
      const middle = (low + high) >> 1;
      const order = this.#bytes.compare(wanted, 0, wanted.length, this.#starts[middle]!, this.#starts[middle + 1]! - 1);
      if (order === 0) return true;
      if (order < 0) low = middle + 1;
      else high = middle - 1;
    }
    return false;
  }
}

/** What counts of a text: only letters, "T-Shirt" is "tshirt" and "Straße" is "strasse". */
export function clean(text: string, language: Language): string {
  let word = text.normalize("NFC").toLowerCase().replaceAll("ß", "ss");
  if (language === "de") word = word.replace(/[^\u0000-\u007fäöü]/g, (c) => c.normalize("NFD").replace(/\p{M}/gu, ""));
  else word = word.normalize("NFD").replace(/\p{M}/gu, "");
  return word.replace(/[-\s'’‘`´.]/g, "");
}

const UMLAUTS: Record<string, string> = { ae: "ä", oe: "ö", ue: "ü" };
/** The word as written, and with ae, oe and ue read as umlauts for keyboards without them. */
function spellings(word: string): string[] {
  let all = [""];
  for (const part of word.split(/(ae|oe|ue)/)) {
    const umlaut = UMLAUTS[part];
    all = all.flatMap((start) => (umlaut && all.length < 16 ? [start + part, start + umlaut] : [start + part]));
  }
  return all;
}

export interface Dictionary {
  /** The word as the dictionary spells it, if it exists. Of several spellings, one with the `wanted` letters comes first. */
  find(text: string, wanted?: string): string | undefined;
  /** Letters that enough common words of this language contain. */
  prompt(level: Level, last: string): string;
  /** A common word with these letters. */
  example(prompt: string, used: ReadonlySet<string>): string | undefined;
}

export class FileDictionary implements Dictionary {
  #language: Language;
  #words: WordFile;
  #common: string[];
  /** German: what new compounds can start and end with. */
  #starts = new Set<string>();
  #ends = new Set<string>();
  #prompts: Record<Level, string[]>;

  constructor(language: Language) {
    this.#language = language;
    this.#words = new WordFile(read(language));
    this.#common = lines(`${language}-common`);
    if (language === "de") {
      this.#starts = new Set(lines("de-starts"));
      this.#ends = new Set(lines("de-ends"));
    }
    const counts = new Map<string, number>();
    for (const word of this.#common) {
      const parts = new Set<string>();
      for (const size of [2, 3]) for (let i = 0; i + size <= word.length; i++) parts.add(word.slice(i, i + size));
      for (const part of parts) if (/^[a-zäöü]+$/.test(part)) counts.set(part, (counts.get(part) ?? 0) + 1);
    }
    const pick = ([from, to]: [number, number]) =>
      [...counts].filter(([, n]) => n >= from * this.#common.length && n < to * this.#common.length).map(([part]) => part);
    this.#prompts = { easy: pick(SHARE.easy), normal: pick(SHARE.normal), hard: pick(SHARE.hard) };
  }

  #exists(word: string): boolean {
    if (this.#words.has(word)) return true;
    for (let i = 3; i <= word.length - 4; i++) {
      if (this.#starts.has(word.slice(0, i)) && this.#ends.has(word.slice(i))) return true;
    }
    return false;
  }

  find(text: string, wanted = ""): string | undefined {
    const word = clean(text, this.#language);
    if (!/^[a-zäöü]{2,40}$/.test(word)) return;
    const found = (this.#language === "de" ? spellings(word) : [word]).filter((one) => this.#exists(one));
    return found.find((one) => one.includes(wanted)) ?? found[0];
  }

  prompt(level: Level, last: string): string {
    const list = this.#prompts[level];
    for (;;) {
      const prompt = list[randomInt(list.length)]!;
      if (prompt !== last) return prompt;
    }
  }

  example(prompt: string, used: ReadonlySet<string>): string | undefined {
    const fitting = this.#common.filter((word) => word.length <= 12 && word.includes(prompt) && !used.has(word));
    return fitting.length ? fitting[randomInt(fitting.length)] : undefined;
  }
}

const loaded = new Map<Language, Dictionary>();
/** Loads a language when a game first needs it, and keeps it. */
export function dictionary(language: Language): Dictionary {
  let found = loaded.get(language);
  if (!found) loaded.set(language, (found = new FileDictionary(language)));
  return found;
}
