import { randomInt } from "node:crypto";
import type { Language } from "../geobingo/words.ts";
import type { Person } from "../rooms.ts";
import { clean, type Dictionary } from "./dictionary.ts";
import type { Phase, State } from "./protocol.ts";
import type { FuseSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 4000,
  /** How long a bomb burns, at least and at most. Nobody is told. */
  fuse: [10_000, 28_000] as [number, number],
  /** One second of the least time per turn. */
  second: 1000,
  bang: 3500,
  end: 8000,
  /** How long someone may be offline before they are out. */
  away: 20_000,
};
export type Timing = typeof TIMING;

/** Letters after the fifth of each word charge a new life. This many are needed. */
const CHARGE = 15;
const FREE_LETTERS = 5;
const MAX_TEXT = 40;

type Player = Person & {
  lives: number;
  charge: number;
  word: string;
  online: boolean;
  timer?: NodeJS.Timeout | undefined;
};
type Deps = {
  dictionary: Dictionary;
  timing: Timing;
  /** Games won in this room so far. */
  wins(id: string): number;
  won(id: string): void;
  send(id: string, event: "state" | "typed" | "wrong" | "right", data: unknown): void;
  /** The game is over by itself, after the winner was shown. */
  ended(): void;
};

function shuffled<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

export default class Game {
  readonly players: Player[] = [];
  /** Everyone who has played. Whoever leaves and returns can only watch. */
  readonly #seen = new Set<string>();
  readonly #language: Language;
  readonly #settings: FuseSettings;
  readonly #deps: Deps;
  readonly #used = new Set<string>();

  phase: Phase = "ready";
  #timer: NodeJS.Timeout | undefined;
  #closed = false;
  #bomb = 0;
  #turn = 0;
  /** When the bomb goes off. */
  #goesOff = 0;
  /** Where the bomb is in the order of play. */
  #place = -1;
  #holder: string | null = null;
  #prompt = "";
  #typed = "";
  #example: string | undefined;
  #winner: string | null = null;
  #longest: State["longest"];

  constructor(people: Person[], language: Language, settings: FuseSettings, deps: Deps) {
    this.#language = language;
    this.#settings = { ...settings };
    this.#deps = deps;
    for (const person of shuffled(people)) this.#add(person, false);
    this.#enter("ready", deps.timing.ready, () => this.#light());
    this.#update();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    for (const player of this.players) clearTimeout(player.timer);
  }

  #player = (id: string | null) => this.players.find((player) => player.id === id);
  #alive = () => this.players.filter((player) => player.lives > 0);

  // --- People ---

  #add({ id, name, avatar }: Person, connected: boolean): void {
    const plays = this.phase === "ready" && !this.#seen.has(id);
    this.#seen.add(id);
    const player: Player = { id, name, avatar, lives: plays ? this.#settings.lives : 0, charge: 0, word: "", online: true };
    this.players.push(player);
    if (!connected) this.#waitFor(player);
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    player.timer = setTimeout(() => {
      player.online = false;
      this.#drop(player);
      this.#update();
    }, this.#deps.timing.away);
  }

  /** People who come before the first bomb play, all others watch. */
  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    this.#add(person, connected);
    this.#update();
  }

  rename({ id, name, avatar }: Person): void {
    const player = this.#player(id);
    if (!player) return;
    Object.assign(player, { name, avatar });
    this.#update();
  }

  leave(id: string): void {
    const player = this.#player(id);
    if (!player) return;
    clearTimeout(player.timer);
    const index = this.players.indexOf(player);
    this.players.splice(index, 1);
    if (index <= this.#place) this.#place -= 1;
    this.#drop(player);
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    player.online = online;
    clearTimeout(player.timer);
    if (!online) this.#waitFor(player);
    this.#update();
  }

  /** Takes someone out of the game. If they had the bomb, it moves on. */
  #drop(player: Player): void {
    player.lives = 0;
    if (this.phase === "end") return;
    if (this.#alive().length < 2) this.#finish();
    else if (this.phase === "turn" && this.#holder === player.id) this.#pass();
  }

  // --- The bomb ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#timer = setTimeout(next, ms);
  }

  /** A new bomb for the next player. */
  #light(): void {
    if (this.#alive().length < 2) {
      this.#finish();
      return this.#update();
    }
    const [least, most] = this.#deps.timing.fuse;
    this.#bomb += 1;
    this.#goesOff = Date.now() + randomInt(least, most + 1);
    this.#example = undefined;
    this.#pass();
    this.#update();
  }

  /** Gives the bomb to the next player who is still in. */
  #pass(): void {
    do this.#place = (this.#place + 1) % this.players.length;
    while (!this.players[this.#place]!.lives);
    this.#holder = this.players[this.#place]!.id;
    this.#prompt = this.#deps.dictionary.prompt(this.#settings.level, this.#prompt);
    this.#typed = "";
    this.#turn += 1;
    // Everyone gets some time, no matter how late they receive it.
    this.#goesOff = Math.max(this.#goesOff, Date.now() + this.#settings.seconds * this.#deps.timing.second);
    this.#enter("turn", this.#goesOff - Date.now(), () => this.#explode());
  }

  #explode(): void {
    const player = this.#player(this.#holder)!;
    player.lives -= 1;
    this.#example = this.#deps.dictionary.example(this.#prompt, this.#used);
    this.#enter("bang", this.#deps.timing.bang, () => this.#light());
    this.#update();
  }

  #finish(): void {
    if (this.phase === "end") return;
    this.#holder = null;
    this.#winner = this.#alive()[0]?.id ?? null;
    if (this.#winner !== null) this.#deps.won(this.#winner);
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
  }

  // --- What players do ---

  #holds = (id: string) => this.phase === "turn" && id === this.#holder;

  type(id: string, text: string): void {
    if (this.phase === "end" || !this.#player(id)) return;
    const shown = text.replace(/[\p{C}\s]+/gu, " ").slice(0, MAX_TEXT);
    if (this.#holds(id)) this.#typed = shown;
    this.#toAll("typed", { id, text: shown }, id);
  }

  word(id: string, input: string): void {
    if (!this.#holds(id)) return;
    const text = input.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, MAX_TEXT);
    if (!text) return;
    const word = this.#deps.dictionary.find(text, this.#prompt);
    const wrong = !(word ?? clean(text, this.#language)).includes(this.#prompt) && !clean(text, this.#language).includes(this.#prompt)
      ? "missing"
      : word === undefined ? "unknown" : this.#used.has(word) ? "used" : undefined;
    this.#typed = text;
    if (wrong || word === undefined) return this.#toAll("wrong", { id, text, reason: wrong });

    const player = this.#player(id)!;
    this.#used.add(word);
    player.word = word;
    if (word.length > (this.#longest?.word.length ?? 0)) this.#longest = { name: player.name, word };
    let life = false;
    if (this.#settings.comeback) {
      player.charge = Math.min(CHARGE, player.charge + Math.max(0, word.length - FREE_LETTERS));
      life = player.charge === CHARGE && player.lives < this.#settings.lives;
      if (life) {
        player.charge = 0;
        player.lives += 1;
      }
    }
    this.#pass();
    this.#toAll("right", { id, word, life });
    this.#update();
  }

  // --- What players get to see ---

  #toAll(event: "typed" | "wrong" | "right", data: unknown, except?: string): void {
    for (const { id } of this.players) if (id !== except) this.#deps.send(id, event, data);
  }

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    return {
      you,
      phase: this.phase,
      players: this.players.map(({ id, name, avatar, lives, charge, word, online }) => ({
        id, name, avatar, lives, charge: charge / CHARGE, word, online, wins: this.#deps.wins(id),
      })),
      maxLives: this.#settings.lives,
      comeback: this.#settings.comeback,
      bomb: this.#bomb,
      turn: this.#turn,
      holder: this.#holder,
      prompt: this.#prompt,
      typed: this.#typed,
      ...(this.phase === "bang" && this.#example !== undefined && { example: this.#example }),
      ...(this.phase === "end" && { winner: this.#winner, ...(this.#longest && { longest: this.#longest }) }),
    };
  }
}
