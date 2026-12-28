import { randomInt } from "node:crypto";
import type { Language } from "../geobingo/words.ts";
import type { Person } from "../rooms.ts";
import { clash, fold, isOneWord } from "./hints.ts";
import type { Crew, Find, Phase, Role, State, Turn } from "./protocol.ts";
import { splitWords, type WordhintsSettings } from "./settings.ts";

export const PLOTS = 25;
/** The crew that begins has one more to find. */
const FINDS = [9, 8] as const;
/** Own words are mixed in, but never fill more than this part of the field. */
const OWN_SHARE = 10;
const MAX_HINT = 30;

type Player = Person & { crew: Crew | null; role: Role; online: boolean };
type Field = { word: string; find: Find; dug: boolean; marks: Set<string> }[];
type Deps = {
  words: readonly string[];
  /** Words this room had already. They come back once all were used. */
  used: Set<string>;
  /** Rounds won in this room. */
  wins: [number, number];
  /** These people won a round. */
  won(ids: string[]): void;
  send(id: string, event: "state" | "refused", data: unknown): void;
};

const other = (crew: Crew): Crew => (crew ? 0 : 1);
export function shuffled<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

export default class Game {
  readonly players: Player[] = [];
  readonly #language: Language;
  readonly #settings: WordhintsSettings;
  readonly #deps: Deps;
  #host: string;

  phase: Phase = "seats";
  #field: Field = [];
  /** Who has seen what is buried in this round. They cannot dig any more. */
  readonly #knows = new Set<string>();
  #crew: Crew = 0;
  #solo: Crew | null = null;
  #step = 0;
  #turns: Turn[] = [];
  #digs: number | null = null;
  #winner: Crew | undefined;
  #reason: "all" | "nest" | undefined;
  #timer: NodeJS.Timeout | undefined;
  #endsAt: number | null = null;
  #closed = false;

  constructor(people: Person[], host: string, language: Language, settings: WordhintsSettings, deps: Deps) {
    this.#language = language;
    this.#settings = { ...settings };
    this.#deps = deps;
    this.#host = host;
    for (const { id, name, avatar } of people) this.players.push({ id, name, avatar, crew: null, role: "digger", online: false });
    this.#spread();
    this.#update();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
  }

  #player = (id: string) => this.players.find((player) => player.id === id);
  #scout = (crew: Crew) => this.players.find((player) => player.crew === crew && player.role === "scout");
  #diggers = (crew: Crew) => this.players.filter((player) => player.crew === crew && player.role === "digger");
  #running = () => this.phase === "hint" || this.phase === "dig";

  // --- People ---

  join({ id, name, avatar }: Person, online: boolean): void {
    if (this.#player(id)) return this.rename({ id, name, avatar });
    this.players.push({ id, name, avatar, crew: null, role: "digger", online });
    this.#update();
  }

  rename({ id, name, avatar }: Person): void {
    const player = this.#player(id);
    if (!player) return;
    Object.assign(player, { name, avatar });
    this.#update();
  }

  leave(id: string): void {
    const index = this.players.findIndex((player) => player.id === id);
    if (index < 0) return;
    this.players.splice(index, 1);
    for (const plot of this.#field) plot.marks.delete(id);
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    player.online = online;
    this.#update();
  }

  setHost(id: string): void {
    this.#host = id;
    this.#update();
  }

  // --- Places ---

  /** Two crews from four people on, one crew below that. */
  #spread(): void {
    const crews = this.players.length < 4 ? 1 : 2;
    shuffled(this.players).forEach((player, i) => {
      player.crew = (i % crews) as Crew;
      player.role = i < crews ? "scout" : "digger";
    });
  }

  mix(id: string): void {
    if (id !== this.#host || this.phase !== "seats") return;
    this.#spread();
    this.#update();
  }

  seat(id: string, crew: Crew | null, role: Role): void {
    const player = this.#player(id);
    if (!player || this.phase === "over") return;
    if (crew !== null && role === "scout") {
      const scout = this.#scout(crew);
      // An empty chair may be taken, also from someone who lost the connection.
      if (scout && (scout === player || scout.online)) return;
      if (this.#running()) {
        if (player.crew !== null && player.crew !== crew) return;
        if (this.#solo !== null && this.#solo !== crew) return;
        // Someone who scouted for the other crew knows too much.
        if (this.#knows.has(id) && player.crew !== crew) return;
        this.#knows.add(id);
      }
      if (scout) Object.assign(scout, { crew: null, role: "digger" });
    } else if (this.#running()) {
      // During a round people may only come in from watching.
      if (crew === null || player.crew !== null || this.#knows.has(id)) return;
      if (this.#solo !== null && this.#solo !== crew) return;
    }
    Object.assign(player, { crew, role: crew === null ? "digger" : role });
    for (const plot of this.#field) plot.marks.delete(id);
    this.#update();
  }

  /** A crew needs a scout and a digger. The other one may be empty. */
  #missing(): State["missing"] {
    if (this.#pool().length < PLOTS) return "words";
    const crews = ([0, 1] as const).filter((crew) => this.players.some((player) => player.crew === crew));
    if (!crews.length || crews.some((crew) => !this.#scout(crew))) return "scout";
    if (crews.some((crew) => !this.#diggers(crew).length)) return "digger";
  }

  // --- The field ---

  #pool(): string[] {
    const own = splitWords(this.#settings.ownWords);
    return own.length && this.#settings.ownWordsOnly ? own : [...new Set([...own, ...this.#deps.words])];
  }

  /** New words for this room first. None of them is a part of another one, or hints would be hard to check. */
  #draw(): string[] {
    const { used } = this.#deps;
    const own = new Set(splitWords(this.#settings.ownWords));
    const picked: string[] = [];
    const take = (words: Iterable<string>, most: number, strict = true) => {
      for (const word of words) {
        if (picked.length >= most) return;
        if (picked.includes(word) || (strict && clash(word, picked, this.#language))) continue;
        picked.push(word);
      }
    };
    const pool = shuffled(this.#pool());
    const fresh = pool.filter((word) => !used.has(word));
    if (!this.#settings.ownWordsOnly) take(fresh.filter((word) => own.has(word)), OWN_SHARE);
    take(this.#settings.ownWordsOnly || !own.size ? fresh : fresh.filter((word) => !own.has(word)), PLOTS);
    if (picked.length < PLOTS) {
      for (const word of pool) used.delete(word);
      take(pool, PLOTS);
      take(pool, PLOTS, false);
    }
    for (const word of picked) used.add(word);
    return shuffled(picked);
  }

  begin(id: string): void {
    if (id !== this.#host || this.#running()) return;
    if (this.phase === "over") {
      this.phase = "seats";
      this.#field = [];
      this.#turns = [];
      return this.#update();
    }
    if (this.#missing()) return;
    const crews = ([0, 1] as const).filter((crew) => this.#scout(crew));
    this.#solo = crews.length === 1 ? crews[0]! : null;
    this.#crew = this.#solo ?? (randomInt(2) as Crew);
    const { nests } = this.#settings;
    const finds = shuffled<Find>([
      ...Array<Find>(FINDS[0]).fill(this.#crew),
      ...Array<Find>(FINDS[1]).fill(other(this.#crew)),
      ...Array<Find>(nests).fill("nest"),
      ...Array<Find>(PLOTS - FINDS[0] - FINDS[1] - nests).fill("earth"),
    ]);
    this.#field = this.#draw().map((word, i) => ({ word, find: finds[i]!, dug: false, marks: new Set() }));
    this.#knows.clear();
    for (const player of this.players) if (player.crew !== null && player.role === "scout") this.#knows.add(player.id);
    this.#turns = [];
    this.#winner = this.#reason = undefined;
    this.#enter("hint");
    this.#update();
  }

  #enter(phase: "hint" | "dig"): void {
    this.phase = phase;
    this.#step += 1;
    clearTimeout(this.#timer);
    this.#endsAt = null;
    const { seconds } = this.#settings;
    if (!seconds || this.#closed) return;
    this.#endsAt = Date.now() + seconds * 1000;
    this.#timer = setTimeout(() => {
      this.#next();
      this.#update();
    }, seconds * 1000);
  }

  #left = (crew: Crew) => this.#field.filter((plot) => plot.find === crew && !plot.dug).length;

  /** Ends the turn. Without rivals, one of their finds disappears instead of their turn. */
  #next(): void {
    for (const plot of this.#field) plot.marks.clear();
    this.#digs = null;
    const rival = other(this.#crew);
    if (this.#solo === null) this.#crew = rival;
    else {
      const [plot] = shuffled(this.#field.filter((plot) => plot.find === rival && !plot.dug));
      if (plot) plot.dug = true;
      if (!this.#left(rival)) return this.#finish(rival, "all");
    }
    this.#enter("hint");
  }

  #finish(winner: Crew, reason: "all" | "nest"): void {
    clearTimeout(this.#timer);
    this.#endsAt = null;
    this.phase = "over";
    this.#step += 1;
    this.#winner = winner;
    this.#reason = reason;
    for (const plot of this.#field) plot.marks.clear();
    this.#deps.wins[winner] += 1;
    this.#deps.won(this.players.filter((player) => player.crew === winner).map((player) => player.id));
  }

  // --- What players do ---

  hint(id: string, input: string, count: number | null): void {
    if (this.phase !== "hint" || this.#scout(this.#crew)?.id !== id) return;
    const word = input.normalize("NFC").trim().slice(0, MAX_HINT);
    if (!word) return;
    if (!isOneWord(word) || !fold(word, this.#language)) return this.#deps.send(id, "refused", { reason: "one" });
    const near = clash(word, this.#field.filter((plot) => !plot.dug).map((plot) => plot.word), this.#language);
    if (near !== undefined) return this.#deps.send(id, "refused", { reason: "field", word: near });
    this.#turns.push({ crew: this.#crew, word, count, dug: [] });
    // One more than hinted at, to catch up on earlier hints. After a zero there is no limit.
    this.#digs = count ? count + 1 : null;
    this.#enter("dig");
    this.#update();
  }

  #mayDig = (id: string): boolean => {
    const player = this.#player(id);
    return this.phase === "dig" && player?.crew === this.#crew && player.role === "digger";
  };

  mark(id: string, index: number): void {
    const plot = this.#field[index];
    if (!plot || plot.dug || !this.#mayDig(id)) return;
    if (!plot.marks.delete(id)) plot.marks.add(id);
    this.#update();
  }

  dig(id: string, index: number, step: number): void {
    const plot = this.#field[index];
    if (!plot || plot.dug || step !== this.#step || !this.#mayDig(id)) return;
    const crew = this.#crew;
    plot.dug = true;
    plot.marks.clear();
    this.#step += 1;
    this.#turns.at(-1)!.dug.push({ word: plot.word, find: plot.find });
    if (this.#digs !== null) this.#digs -= 1;
    if (plot.find === "nest") this.#finish(other(crew), "nest");
    else if (plot.find !== "earth" && !this.#left(plot.find)) this.#finish(plot.find, "all");
    else if (plot.find !== crew || this.#digs === 0) this.#next();
    this.#update();
  }

  /** A crew has to dig at least once before it may stop. */
  pass(id: string, step: number): void {
    if (step !== this.#step || !this.#mayDig(id) || !this.#turns.at(-1)?.dug.length) return;
    this.#next();
    this.#update();
  }

  // --- What players get to see ---

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const viewer = this.#player(you);
    const all = this.phase === "over" || (this.#running() && viewer?.role === "scout" && viewer.crew !== null);
    const missing = this.phase === "seats" ? this.#missing() : undefined;
    return {
      you,
      host: this.#host,
      language: this.#language,
      phase: this.phase,
      players: this.players.map(({ id, name, avatar, crew, role, online }) => ({ id, name, avatar, crew, role, online })),
      step: this.#step,
      crew: this.#crew,
      plots: this.#field.map(({ word, find, dug, marks }) => ({ word, dug, marks: [...marks], ...((dug || all) && { find }) })),
      left: [this.#left(0), this.#left(1)],
      wins: [...this.#deps.wins],
      solo: this.#solo,
      turns: this.#turns,
      digs: this.#digs,
      time: this.#endsAt === null ? null : Math.max(0, this.#endsAt - Date.now()),
      ...(missing && { missing }),
      ...(this.phase === "over" && { winner: this.#winner!, reason: this.#reason! }),
    };
  }
}
