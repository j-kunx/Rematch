import { randomInt } from "node:crypto";
import type { Deps as ModuleDeps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { passing } from "./passing.ts";
import type { Best, Op, PageView, Phase, State, Stroke } from "./protocol.ts";
import type { SketchSettings } from "./settings.ts";
import { SUGGESTIONS } from "./suggestions.ts";

/** All times in milliseconds. */
export const TIMING = {
  /** One second of writing or drawing. */
  second: 1000,
  /** After the time is up, for what is still on its way. */
  grace: 700,
  /** How long a sentence stays readable in memory mode. */
  memory: 8000,
  /** After this long the album goes on without the host. */
  idle: 30_000,
  /** How long an open page stays when the album turns its own pages. */
  auto: { text: 4500, drawing: 8000, empty: 2500 },
  end: 12_000,
  /** How long someone may be offline before nobody waits for them. */
  away: 20_000,
};
export type Timing = typeof TIMING;

export const MAX_TEXT = 140;
/** Size of a drawing: the numbers in it, and a bit for each stroke. The page knows this limit too. */
export const MAX_SIZE = 24_000;
const PER_STROKE = 4;

type Player = Person & {
  online: boolean;
  /** Offline for so long that nobody waits for them. */
  away: boolean;
  /** Left the room. Their pages stay. */
  left: boolean;
  timer?: NodeJS.Timeout | undefined;
  done: boolean;
  suggestion: string;
};
type Page = {
  author: Player;
  kind: "text" | "drawing";
  text: string;
  strokes: Stroke[];
  size: number;
  likes: Set<string>;
};
type Deps = ModuleDeps<SketchSettings> & { timing: Timing };

function shuffled<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}
const isEmpty = (page: Page) => (page.kind === "text" ? !page.text.trim() : (page.strokes.at(-1)?.[0] ?? 3) === 3);
const clean = (text: string) => text.replace(/[\p{C}\s]+/gu, " ").slice(0, MAX_TEXT);

export default class Game implements Playing {
  readonly #deps: Deps;
  readonly #settings: SketchSettings;
  /** Everyone who was ever here. */
  readonly #people = new Map<string, Player>();
  /** Those who were here at the start. This order decides who gets whose book, so nobody may see it. */
  readonly #seats: Player[];
  readonly #offsets: number[];
  /** One for each seat, begun by that player. */
  #books: Page[][];
  #ideas: string[] = [];
  #host: string;

  phase: Phase = "write";
  #step = 0;
  #startedAt = 0;
  #endsAt = 0;
  #timer: NodeJS.Timeout | undefined;
  #closed = false;
  #book = 0;
  #shown = 0;
  #best: { drawing?: Page; sentence?: Page } = {};

  constructor(deps: Deps) {
    this.#deps = deps;
    this.#settings = deps.settings;
    this.#host = deps.host;
    for (const person of deps.people) this.#add(person, false);
    this.#seats = shuffled(this.#people.values());
    this.#books = this.#seats.map(() => []);
    this.#offsets = passing(this.#seats.length, Math.min(this.#seats.length, this.#settings.pages));
    this.#begin();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    for (const player of this.#people.values()) clearTimeout(player.timer);
  }

  // --- People ---

  #add({ id, name, avatar }: Person, connected: boolean): void {
    const player: Player = { id, name, avatar, online: true, away: false, left: false, done: false, suggestion: "" };
    this.#people.set(id, player);
    if (!connected) this.#waitFor(player);
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    player.timer = setTimeout(() => {
      player.online = false;
      player.away = true;
      this.#check();
      this.#update();
    }, this.#deps.timing.away);
  }

  #here = () => [...this.#people.values()].filter((player) => !player.left);

  join(person: Person, connected: boolean): void {
    const player = this.#people.get(person.id);
    if (!player) this.#add(person, connected);
    else {
      const { name, avatar } = person;
      Object.assign(player, { name, avatar });
      if (player.left) {
        Object.assign(player, { left: false, away: false, online: true });
        if (!connected) this.#waitFor(player);
      }
    }
    this.#update();
  }

  rename({ id, name, avatar }: Person): void {
    const player = this.#people.get(id);
    if (!player) return;
    Object.assign(player, { name, avatar });
    this.#update();
  }

  leave(id: string): void {
    const player = this.#people.get(id);
    if (!player || player.left) return;
    clearTimeout(player.timer);
    Object.assign(player, { left: true, online: false });
    if (this.#making() && this.#seats.filter((seat) => !seat.left).length < 2) this.#openAlbum();
    else this.#check();
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#people.get(id);
    if (!player || player.left) return;
    clearTimeout(player.timer);
    player.online = online;
    if (online) player.away = false;
    else this.#waitFor(player);
    this.#update();
    if (online) this.#sendAll(player);
  }

  setHost(id: string): void {
    this.#host = id;
    this.#update();
  }

  // --- Making the books ---

  #making = () => this.phase === "write" || this.phase === "draw" || this.phase === "describe";

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#timer = setTimeout(next, ms);
  }

  /** Everyone gets a book with a fresh page in it. */
  #begin(): void {
    const phase = this.#step === 0 ? "write" : this.#step % 2 ? "draw" : "describe";
    this.#books.forEach((book, i) => {
      const author = this.#seats[(i + this.#offsets[this.#step]!) % this.#seats.length]!;
      book.push({ author, kind: phase === "draw" ? "drawing" : "text", text: "", strokes: [], size: 0, likes: new Set() });
    });
    for (const player of this.#seats) {
      player.done = false;
      player.suggestion = this.#idea();
    }
    const { second, grace } = this.#deps.timing;
    const ms = (phase === "draw" ? this.#settings.drawSeconds : this.#settings.writeSeconds) * second;
    this.#startedAt = Date.now();
    this.#endsAt = this.#startedAt + ms;
    this.#enter(phase, ms + grace, () => this.#next());
    this.#update();
    for (const player of this.#seats) this.#sendSource(player);
  }

  #next(): void {
    // Whoever is here but wrote nothing takes the idea they were offered.
    for (const player of this.#seats) {
      const [page, before] = this.#pages(player);
      if (page.kind === "text" && isEmpty(page) && !player.left && !player.away && this.#isFree(before)) page.text = player.suggestion;
      page.text = page.text.trim();
    }
    this.#step += 1;
    if (this.#step < this.#offsets.length) return this.#begin();
    this.#step -= 1;
    this.#openAlbum();
    this.#update();
  }

  /** Goes on early when nobody has to be waited for. */
  #check(): void {
    if (!this.#making()) return;
    const active = this.#seats.filter((player) => !player.left && !player.away);
    if (active.length && active.every((player) => player.done)) this.#next();
  }

  #idea(): string {
    if (!this.#ideas.length) this.#ideas = shuffled(SUGGESTIONS[this.#deps.language]);
    return this.#ideas.pop()!;
  }

  /** The page somebody is working on, and the one before it. */
  #pages(player: Player): [Page, Page | undefined] {
    const count = this.#seats.length;
    const book = this.#books[(this.#seats.indexOf(player) - this.#offsets[this.#step]! + count) % count]!;
    return [book[this.#step]!, book[this.#step - 1]];
  }
  #isFree = (before: Page | undefined) => !before || isEmpty(before);

  /** The page somebody may change now. */
  #open(id: string, step: number, kind: Page["kind"]): Page | undefined {
    const player = this.#people.get(id);
    if (!player || player.left || player.done || !this.#making() || step !== this.#step || !this.#seats.includes(player)) return;
    const [page] = this.#pages(player);
    return page.kind === kind ? page : undefined;
  }

  // --- What players do ---

  on(id: string, event: string, args: any[]): void {
    const [a, b, c] = args;
    if (event === "text") this.#text(id, a, b);
    else if (event === "idea") this.#newIdea(id, a);
    else if (event === "draw") this.#draw(id, a, b);
    else if (event === "undo") this.#undo(id, a);
    else if (event === "done") this.#done(id, a, b);
    else if (event === "like") this.#like(id, a, b, c);
    else if (event === "next" && id === this.#host && this.phase === "album" && a === this.#book && b === this.#shown) this.#turn();
  }

  #text(id: string, step: number, text: string): void {
    const page = this.#open(id, step, "text");
    if (page) page.text = clean(text);
  }

  #newIdea(id: string, step: number): void {
    if (!this.#open(id, step, "text")) return;
    const player = this.#people.get(id)!;
    player.suggestion = this.#idea();
    this.#deps.send(id, "state", this.state(id));
  }

  #draw(id: string, step: number, ops: Op[]): void {
    const page = this.#open(id, step, "drawing");
    if (!page) return;
    for (const op of ops) {
      if (op[0] === 4) {
        page.strokes = [];
        page.size = 0;
        continue;
      }
      const last = page.strokes.at(-1);
      const longer = op[0] === 1;
      const size = longer ? op.length - 1 : op.length + PER_STROKE;
      if (page.size + size > MAX_SIZE || (longer && last?.[0] !== 0)) continue;
      page.size += size;
      if (longer) for (let i = 1; i < op.length; i++) last!.push(op[i]!);
      else page.strokes.push([...op]);
    }
  }

  #undo(id: string, step: number): void {
    const page = this.#open(id, step, "drawing");
    const stroke = page?.strokes.pop();
    if (stroke) page!.size -= stroke.length + PER_STROKE;
  }

  #done(id: string, step: number, done: boolean): void {
    const player = this.#people.get(id);
    if (!player || player.left || !this.#making() || step !== this.#step || !this.#seats.includes(player) || player.done === done) return;
    player.done = done;
    const now = this.#step;
    this.#check();
    if (this.#making() && this.#step === now) this.#update();
  }

  // --- The album ---

  #openAlbum(): void {
    this.#books = this.#books.filter((book) => book.some((page) => !isEmpty(page)));
    if (!this.#books.length) return this.#finish();
    this.#openBook(0);
  }

  #openBook(book: number): void {
    this.#book = book;
    this.#shown = 1;
    this.#wait();
    this.#update();
    this.#sendBook();
  }

  #wait(): void {
    const { auto, idle } = this.#deps.timing;
    const page = this.#books[this.#book]![this.#shown - 1]!;
    const alone = this.#settings.autoplay || !this.#people.get(this.#host)?.online;
    this.#enter("album", alone ? auto[isEmpty(page) ? "empty" : page.kind] : idle, () => this.#turn());
  }

  /** Opens one more page, the next book, or shows the favourites. */
  #turn(): void {
    const pages = this.#books[this.#book]!;
    if (this.#shown < pages.length) {
      this.#shown += 1;
      this.#wait();
      this.#update();
      // The last page also brings the names, if they were hidden.
      if (this.#settings.anonymous && this.#shown === pages.length) return this.#sendBook();
      const index = this.#shown - 1;
      for (const { id } of this.#here()) this.#deps.send(id, "page", { book: this.#book, index, page: this.#view(pages[index]!, id, this.#named()) });
    } else if (this.#book + 1 < this.#books.length) this.#openBook(this.#book + 1);
    else {
      this.#finish();
      this.#update();
    }
  }

  #like(id: string, book: number, index: number, liked: boolean): void {
    const page = this.phase === "album" && book === this.#book && index < this.#shown ? this.#books[book]![index] : undefined;
    const player = this.#people.get(id);
    if (!page || !player || player.left || page.author === player || isEmpty(page) || page.likes.has(id) === liked) return;
    liked ? page.likes.add(id) : page.likes.delete(id);
    this.#update();
  }

  #finish(): void {
    const all = this.#books.flat();
    const total = new Map<Player, number>();
    for (const { author, likes } of all) total.set(author, (total.get(author) ?? 0) + likes.size);
    // If two pages have as many likes, the one counts whose author got more likes in all.
    const best = (kind: Page["kind"]) =>
      all.filter((page) => page.kind === kind && page.likes.size)
        .sort((a, b) => b.likes.size - a.likes.size || total.get(b.author)! - total.get(a.author)!)[0];
    const [drawing, sentence] = [best("drawing"), best("text")];
    this.#best = { ...(drawing && { drawing }), ...(sentence && { sentence }) };
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
    for (const author of new Set(Object.values(this.#best).map((page) => page.author))) if (!author.left) this.#deps.won(author.id);
    for (const { id } of this.#here()) this.#sendBest(id);
  }

  // --- What players get to see ---

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.#here()) this.#deps.send(id, "state", this.state(id));
  }

  /** What is too large to be part of every state. */
  #sendAll(player: Player): void {
    const { id } = player;
    if (this.phase === "album") return this.#sendBook(id);
    if (this.phase === "end") return this.#sendBest(id);
    if (!this.#seats.includes(player)) return;
    if (this.phase === "draw") this.#deps.send(id, "canvas", { step: this.#step, strokes: this.#pages(player)[0].strokes });
    this.#sendSource(player);
  }

  #sendSource(player: Player): void {
    if (this.#closed || player.left || this.phase !== "describe") return;
    this.#deps.send(player.id, "source", { step: this.#step, strokes: this.#pages(player)[1]!.strokes });
  }

  #named = () => !this.#settings.anonymous || this.#shown === this.#books[this.#book]!.length;

  #view(page: Page, you: string, named: boolean): PageView {
    const { kind, author, text, strokes } = page;
    return {
      kind, empty: isEmpty(page), mine: author.id === you,
      ...(kind === "text" ? { text } : { strokes }),
      ...(named && { author: { name: author.name, avatar: author.avatar } }),
    };
  }

  #sendBook(to?: string): void {
    const pages = this.#books[this.#book]!.slice(0, this.#shown);
    for (const { id } of this.#here()) {
      if (to === undefined || to === id) this.#deps.send(id, "book", { book: this.#book, pages: pages.map((page) => this.#view(page, id, this.#named())) });
    }
  }

  #sendBest(id: string): void {
    const best = (page: Page | undefined): Best | undefined => page && { ...this.#view(page, id, true), likes: page.likes.size };
    this.#deps.send(id, "best", { drawing: best(this.#best.drawing), sentence: best(this.#best.sentence) });
  }

  state(you: string): State {
    const player = this.#people.get(you);
    const state: State = {
      you, host: this.#host, language: this.#deps.language, phase: this.phase,
      step: this.#step, steps: this.#offsets.length, endsAt: this.#endsAt, now: Date.now(),
      players: this.#here().map((one) => ({
        id: one.id, name: one.name, avatar: one.avatar, online: one.online, plays: this.#seats.includes(one), done: one.done,
      })),
    };
    if (this.#making() && player && this.#seats.includes(player)) {
      const [page, before] = this.#pages(player);
      const free = this.#isFree(before);
      state.task = { done: player.done, text: page.text, free };
      if (page.kind === "text" && free) state.task.suggestion = player.suggestion;
      if (page.kind === "drawing" && !free) {
        const hidesAt = this.#startedAt + this.#deps.timing.memory;
        const memory = this.#settings.mode === "memory";
        if (memory) state.task.hidesAt = hidesAt;
        if (!memory || Date.now() < hidesAt) state.task.sentence = before!.text;
      }
    }
    if (this.phase === "album") {
      const pages = this.#books[this.#book]!;
      const open = pages.slice(0, this.#shown);
      state.album = {
        book: this.#book, books: this.#books.length, shown: this.#shown, pages: pages.length,
        ...(this.#named() && { owner: pages[0]!.author.name }),
        likes: open.map((page) => page.likes.size), liked: open.map((page) => page.likes.has(you)),
      };
    }
    return state;
  }
}
