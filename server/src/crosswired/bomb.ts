import { randomInt } from "node:crypto";
import type { Action, FeltPart, Manual, SeenPart } from "./protocol.ts";

/** A random whole number below n. */
export type Dice = (n: number) => number;

/** Mugs in these colours stand on the table, so that Mute can point at them. */
export const COLORS = ["red", "yellow", "green", "blue"] as const;
export type Color = (typeof COLORS)[number];
/** How many symbols crosswired-bomb.js can draw. */
export const SYMBOLS = 14;
/** Numbers on the dial, from 1. As many as a hand has fingers. */
export const DIAL = 5;
export const MAX_STRIKES = 3;
/** How long a valve takes to burst, in milliseconds. */
export const VALVE = 45_000;

export type Part = { solved: boolean } & (
  | { kind: "cables"; colors: string[]; lamp: Color; cut: boolean[]; answer: number }
  | { kind: "levers"; colors: Color[]; bumps: number[]; touched: boolean[]; up: boolean[]; answer: boolean[] }
  | { kind: "dial"; at: number; lamp: Color; bumps: number; touched: boolean; answer: number }
  | { kind: "keypad"; symbols: number[]; order: number[]; pressed: number[] }
  | { kind: "valve"; since: number }
);
type Kind = Part["kind"];

/** What is on each bomb. The first one only has what is easy to explain. */
const BOMBS: Kind[][] = [
  ["cables", "dial"],
  ["cables", "levers", "dial"],
  ["cables", "levers", "keypad", "valve"],
  ["levers", "dial", "keypad", "cables", "valve"],
  ["cables", "levers", "dial", "keypad", "dial", "valve"],
];
export const kindsOf = (bomb: number): Kind[] => BOMBS[Math.min(bomb, BOMBS.length) - 1]!;

function shuffled<T>(list: readonly T[], dice: Dice): T[] {
  const all = [...list];
  for (let i = all.length - 1; i > 0; i--) {
    const j = dice(i + 1);
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

export default class Bomb {
  readonly parts: Part[];
  readonly manual: Manual = {};
  strikes = 0;

  constructor(kinds: Kind[], now: number, dice: Dice = (n) => randomInt(n)) {
    const any = <T>(list: readonly T[]): T => list[dice(list.length)]!;
    // Neighbours in a table differ, so that nobody is right by accident.
    const cables = COLORS.map((lamp) => ({ lamp, cut: shuffled(COLORS, dice).slice(0, 3) as [string, string, string] }));
    const levers = COLORS.map((color) => {
      const first = dice(2) === 1;
      return { color, up: [first, !first] as [boolean, boolean] };
    });
    const dial = COLORS.map((lamp) => ({ lamp, to: shuffled([1, 2, 3, 4, 5], dice).slice(0, 3) as [number, number, number] }));
    const keypad = shuffled(Array.from({ length: SYMBOLS }, (_, i) => i), dice).slice(0, 8);
    for (const [kind, page] of Object.entries({ cables, levers, dial, keypad })) if (kinds.includes(kind as Kind)) Object.assign(this.manual, { [kind]: page });

    const make: Record<Kind, () => Part> = {
      cables: () => {
        const [count, row] = [3 + dice(3), any(cables)];
        const cut = row.cut[count - 3]!;
        // All in different colours. White is never the right one.
        const colors = shuffled([cut, ...shuffled([...COLORS, "white"].filter((color) => color !== cut), dice).slice(0, count - 1)], dice);
        return { kind: "cables", solved: false, colors, lamp: row.lamp, cut: colors.map(() => false), answer: colors.indexOf(cut) };
      },
      levers: () => {
        const colors = Array.from({ length: 4 }, () => any(COLORS));
        const bumps = colors.map(() => 1 + dice(2));
        const answer = colors.map((color, i) => levers.find((row) => row.color === color)!.up[bumps[i]! - 1]!);
        const up = answer.map(() => dice(2) === 1);
        if (up.every((one, i) => one === answer[i])) up[0] = !up[0];
        return { kind: "levers", solved: false, colors, bumps, touched: colors.map(() => false), up, answer };
      },
      dial: () => {
        const [row, bumps] = [any(dial), 1 + dice(3)];
        const answer = row.to[bumps - 1]!;
        return { kind: "dial", solved: false, at: 1 + ((answer + dice(DIAL - 1)) % DIAL), lamp: row.lamp, bumps, touched: false, answer };
      },
      keypad: () => {
        const symbols = shuffled(keypad, dice).slice(0, 4);
        const order = keypad.filter((symbol) => symbols.includes(symbol)).map((symbol) => symbols.indexOf(symbol));
        return { kind: "keypad", solved: false, symbols, order, pressed: [] };
      },
      valve: () => ({ kind: "valve", solved: false, since: now }),
    };
    this.parts = kinds.map((kind) => make[kind]());
  }

  /** The parts that have to be solved. */
  #tasks = () => this.parts.filter((part) => part.kind !== "valve");
  get count(): number {
    return this.#tasks().length;
  }
  get solved(): number {
    return this.#tasks().filter((part) => part.solved).length;
  }

  /** Does something to a part. Returns false if that is not possible, and then nothing has changed. */
  act(index: number, what: Action, n: number, now: number): boolean {
    const part = this.parts[index];
    if (!part || part.solved) return false;
    const check = (right: boolean) => {
      if (right) part.solved = true;
      else this.strikes += 1;
      return true;
    };
    if (part.kind === "cables" && what === "cut" && part.cut[n] === false) {
      part.cut[n] = true;
      return check(n === part.answer);
    }
    if (part.kind === "levers") {
      if (what === "touch" && part.touched[n] === false) return (part.touched[n] = true);
      if (what === "flip" && part.up[n] !== undefined) {
        part.up[n] = !part.up[n];
        return true;
      }
      if (what === "set") return check(part.up.every((up, i) => up === part.answer[i]));
    }
    if (part.kind === "dial") {
      if (what === "touch" && !part.touched) return (part.touched = true);
      if (what === "turn" && Math.abs(n) === 1) {
        part.at = 1 + ((part.at - 1 + n + DIAL) % DIAL);
        return true;
      }
      if (what === "set") return check(part.at === part.answer);
    }
    if (part.kind === "keypad" && what === "press" && part.symbols[n] !== undefined && !part.pressed.includes(n)) {
      if (part.order[part.pressed.length] !== n) {
        part.pressed = [];
        return check(false);
      }
      part.pressed.push(n);
      if (part.pressed.length === part.order.length) part.solved = true;
      return true;
    }
    if (part.kind === "valve" && what === "pump") {
      part.since = now;
      return true;
    }
    return false;
  }

  /** Milliseconds until the first valve bursts. Infinity without one. */
  burstsIn = (now: number): number => Math.min(Infinity, ...this.parts.map((part) => (part.kind === "valve" ? part.since + VALVE - now : Infinity)));
  /** A valve that is full bursts, counts as a mistake and starts again. */
  burst(now: number): void {
    for (const part of this.parts) if (part.kind === "valve" && part.since + VALVE <= now) {
      part.since = now;
      this.strikes += 1;
    }
  }

  /** For Blind. */
  felt(): FeltPart[] {
    return this.parts.map((part): FeltPart => {
      const { solved } = part;
      switch (part.kind) {
        case "cables": return { kind: "cables", solved, cut: [...part.cut] };
        case "levers": return { kind: "levers", solved, up: [...part.up], bumps: part.bumps.map((n, i) => (part.touched[i] ? n : null)) };
        case "dial": return { kind: "dial", solved, bumps: part.touched ? part.bumps : null };
        case "keypad": return { kind: "keypad", solved, pressed: part.symbols.map((_, i) => part.pressed.includes(i)) };
        case "valve": return { kind: "valve", solved };
      }
    });
  }

  /** For Deaf. */
  seen(now: number): SeenPart[] {
    return this.parts.map((part): SeenPart => {
      const { solved } = part;
      switch (part.kind) {
        case "cables": return { kind: "cables", solved, cut: [...part.cut], colors: part.colors, lamp: part.lamp };
        case "levers": return { kind: "levers", solved, up: [...part.up], colors: part.colors };
        case "dial": return { kind: "dial", solved, at: part.at, lamp: part.lamp };
        case "keypad": return { kind: "keypad", solved, pressed: part.symbols.map((_, i) => part.pressed.includes(i)), symbols: part.symbols };
        case "valve": return { kind: "valve", solved, age: now - part.since, lasts: VALVE };
      }
    });
  }
}
