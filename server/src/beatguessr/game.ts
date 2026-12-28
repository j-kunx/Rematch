import { randomInt } from "node:crypto";
import type { Person } from "../rooms.ts";
import { judge, shortTitle } from "./answers.ts";
import type { ChatLine, Phase, State } from "./protocol.ts";
import type { BeatGuessrSettings } from "./settings.ts";
import type { Song } from "./songs.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 3000,
  /** One second of guessing time. */
  second: 1000,
  reveal: 7000,
  end: 8000,
  /** How long someone may be offline, for example to reload, before the game goes on without them. */
  away: 8000,
  /** How long someone may take to open the game. */
  arrive: 15_000,
  /** How long the game goes on with fewer than two players. */
  alone: 10_000,
};
export type Timing = typeof TIMING;

const ARTIST_POINTS = 100;
/** How many songs in a row may fail to load. */
const TRIES = 5;
const LETTER = /[\p{L}\p{N}]/u;

type Gain = { title: number; artist: number };
type Player = Person & {
  score: number;
  online: boolean;
  /** Offline for so long that nobody waits for them. */
  absent: boolean;
  timer?: NodeJS.Timeout | undefined;
};
/** Addresses for the page. */
export type Clip = { audio: string; cover?: string | undefined; link: string };
type Loaded = { song: Song; clip: Clip };
type Deps = {
  /** The songs to choose from, one list for each kind of music. */
  songs: Song[][];
  /** Songs that this room has heard already, also in earlier games. */
  heard: Set<Song>;
  timing: Timing;
  load(song: Song): Promise<Clip | undefined>;
  /** The clip is not needed any more. */
  drop(clip: Clip): void;
  send(id: string, event: "state" | "chat", data: unknown): void;
  /** The game is over by itself, after the winners were shown. */
  ended(): void;
};

const roundTo5 = (n: number) => Math.round(n / 5) * 5;

export default class Game {
  readonly players: Player[] = [];
  /** People who left. They get their points back when they return. */
  readonly #left = new Map<string, Player>();
  readonly #settings: BeatGuessrSettings;
  readonly #deps: Deps;

  phase: Phase = "ready";
  #number = 0;
  #endsAt = 0;
  #startedAt = 0;
  #timer: NodeJS.Timeout | undefined;
  #aloneTimer: NodeJS.Timeout | undefined;
  #hintTimers: NodeJS.Timeout[] = [];
  #closed = false;
  #failed = false;

  /** The song after this one, loaded while this one plays. */
  #next: Promise<Loaded | undefined>;
  #now: Loaded | undefined;
  #shown = new Set<number>();
  #gains = new Map<string, Gain>();
  #everyone = false;

  constructor(people: Person[], settings: BeatGuessrSettings, deps: Deps) {
    this.#settings = { ...settings };
    this.#deps = deps;
    for (const person of people) this.#add(person, false);
    this.#next = this.#find();
    void this.#ready();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearTimeout(this.#aloneTimer);
    this.#hintTimers.forEach(clearTimeout);
    for (const player of this.players) clearTimeout(player.timer);
    this.#dropAll();
  }

  points(): Record<string, number> {
    return Object.fromEntries([...this.#left.values(), ...this.players].map(({ id, score }) => [id, score]));
  }

  #player = (id: string) => this.players.find((player) => player.id === id);

  // --- People ---

  #add(person: Person, connected: boolean): Player {
    const old = this.#left.get(person.id);
    this.#left.delete(person.id);
    const player: Player = { score: 0, ...old, id: person.id, name: person.name, avatar: person.avatar, online: true, absent: false };
    this.players.push(player);
    if (!connected) {
      player.timer = setTimeout(() => {
        player.online = false;
        this.#giveUpOn(player);
      }, this.#deps.timing.arrive);
    }
    return player;
  }

  /** `connected`: whether they have the game open already. */
  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    const { name, id } = this.#add(person, connected);
    this.#say({ kind: "join", id, name, text: `${name} joined the game!` });
    this.#countPeople();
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
    this.players.splice(this.players.indexOf(player), 1);
    this.#left.set(id, player);
    this.#say({ kind: "leave", id, name: player.name, text: `${player.name} left the game!` });
    this.#countPeople();
    this.#checkGuessed();
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    clearTimeout(player.timer);
    player.online = online;
    if (online) player.absent = false;
    else player.timer = setTimeout(() => this.#giveUpOn(player), this.#deps.timing.away);
    this.#countPeople();
    this.#update();
  }

  #giveUpOn(player: Player): void {
    player.absent = true;
    this.#countPeople();
    this.#checkGuessed();
    this.#update();
  }

  #countPeople(): void {
    const enough = this.players.filter((player) => player.online).length >= 2;
    if (enough || this.phase === "end") {
      clearTimeout(this.#aloneTimer);
      this.#aloneTimer = undefined;
    } else {
      this.#aloneTimer ??= setTimeout(() => this.#finish(), this.#deps.timing.alone);
    }
  }

  // --- Songs ---

  /** A song nobody has heard yet. Every kind of music has the same chance, no matter how long its list is. */
  #draw(): Song {
    const { songs, heard } = this.#deps;
    const fresh = () => songs.map((list) => list.filter((song) => !heard.has(song))).filter((list) => list.length);
    let lists = fresh();
    if (!lists.length) {
      for (const song of songs.flat()) heard.delete(song);
      lists = fresh();
    }
    const list = lists[randomInt(lists.length)]!;
    const song = list[randomInt(list.length)]!;
    heard.add(song);
    return song;
  }

  async #find(): Promise<Loaded | undefined> {
    for (let i = 0; i < TRIES && !this.#closed; i++) {
      const song = this.#draw();
      const clip = await this.#deps.load(song).catch(() => undefined);
      if (clip) return { song, clip };
    }
  }

  #dropAll(): void {
    if (this.#now) this.#deps.drop(this.#now.clip);
    void this.#next.then((next) => next && this.#deps.drop(next.clip));
  }

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    this.#hintTimers.forEach(clearTimeout);
    this.#hintTimers = [];
    if (this.#closed) return;
    this.phase = phase;
    this.#endsAt = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
  }

  async #ready(): Promise<void> {
    if (this.#now) this.#deps.drop(this.#now.clip);
    this.#now = undefined;
    this.#number += 1;
    this.#gains.clear();
    this.#shown.clear();
    this.phase = "ready";
    this.#endsAt = 0;
    this.#update();
    const next = await this.#next;
    if (this.#closed || this.phase !== "ready") return; // It ended while loading
    if (!next) {
      this.#failed = true;
      return this.#finish();
    }
    this.#now = next;
    this.#next = this.#number < this.#settings.songs ? this.#find() : Promise.resolve(undefined);
    this.#enter("ready", this.#deps.timing.ready, () => this.#play());
    this.#update();
  }

  #play(): void {
    const ms = this.#settings.seconds * this.#deps.timing.second;
    this.#startedAt = Date.now();
    this.#enter("playing", ms, () => this.#reveal(false));
    const letters = [...this.#title()].flatMap((c, i) => (LETTER.test(c) ? [i] : []));
    const count = Math.min(this.#settings.hints, letters.length - 1);
    for (let k = 1; k <= count; k++) {
      const [letter] = letters.splice(randomInt(letters.length), 1);
      this.#hintTimers.push(setTimeout(() => {
        this.#shown.add(letter!);
        this.#update();
      }, (ms * k) / (count + 1)));
    }
    this.#update();
  }

  /** The title to guess, without anything in brackets. */
  #title = () => shortTitle(this.#now!.song.title).normalize("NFC");

  /** Everyone who guesses or has guessed, without those who have been gone for a while. */
  #guessers = () => this.players.filter((player) => !player.absent || this.#gains.has(player.id));

  #checkGuessed(): void {
    if (this.phase !== "playing") return;
    const guessers = this.#guessers();
    const done = ({ id }: Player) => {
      const gain = this.#gains.get(id);
      return Boolean(gain?.title && (gain.artist || !this.#settings.artist));
    };
    if (guessers.length && guessers.every(done)) this.#reveal(true);
  }

  #reveal(everyone: boolean): void {
    this.#everyone = everyone;
    for (const [id, gain] of this.#gains) {
      const player = this.#player(id) ?? this.#left.get(id);
      if (player) player.score += gain.title + gain.artist;
    }
    const { title, artists } = this.#now!.song;
    this.#enter("reveal", this.#deps.timing.reveal, () => {
      if (this.#number >= this.#settings.songs) this.#finish();
      else void this.#ready();
    });
    this.#say({ kind: "word", text: `That was '${title}' by ${artists[0]}` });
    this.#update();
  }

  #finish(): void {
    if (this.phase === "end") return;
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
    this.#countPeople();
    this.#update();
  }

  // --- What players do ---

  chat(id: string, input: string): void {
    const player = this.#player(id);
    const text = [...input.normalize("NFC").replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ").trim()].slice(0, 100).join("");
    if (!player || !text) return;
    const { name } = player;
    if (this.phase !== "playing") return this.#say({ kind: "chat", id, name, text });

    const answer = judge(text, this.#now!.song);
    const only = (other: string) => other === id;
    const gain = this.#gains.get(id) ?? { title: 0, artist: 0 };
    const title = answer.title === "right" && !gain.title;
    const artist = this.#settings.artist && answer.artist === "right" && !gain.artist;
    if (title || artist) {
      if (title) {
        const guessers = this.#guessers();
        const still = guessers.filter((other) => !this.#gains.get(other.id)?.title).length / guessers.length;
        const time = Math.max(0, this.#endsAt - Date.now()) / (this.#settings.seconds * this.#deps.timing.second);
        gain.title = roundTo5(100 + 350 * Math.min(1, time) + 50 * still);
      }
      if (artist) gain.artist = ARTIST_POINTS;
      this.#gains.set(id, gain);
      const what = title && artist ? "the song and the artist" : title ? "the song" : "the artist";
      this.#say({ kind: "guessed", id, name, text: `${name} guessed ${what}!` });
      this.#checkGuessed();
      return this.#update();
    }
    // Nobody else may read what would give it away.
    if (answer.title === "right") return this.#say({ kind: "info", text: "You already have the song." }, only);
    if (this.#settings.artist && answer.artist === "right") return this.#say({ kind: "info", text: "You already have the artist." }, only);
    const closeTitle = answer.title === "close" && !gain.title;
    if (closeTitle || (this.#settings.artist && answer.artist === "close" && !gain.artist)) {
      return this.#say({ kind: "close", text: `'${text}' is close!` }, only);
    }
    if (!gain.title) return this.#say({ kind: "chat", id, name, text });
    this.#say({ kind: "secret", id, name, text }, (other) => Boolean(this.#gains.get(other)?.title));
  }

  // --- What players get to see ---

  #say(line: ChatLine, to: (id: string) => boolean = () => true): void {
    for (const { id } of [...this.players]) if (to(id)) this.#deps.send(id, "chat", line);
  }

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const inSong = this.phase === "playing" || this.phase === "reveal";
    const gainOf = (id: string) => (inSong ? this.#gains.get(id) : undefined);
    const state: State = {
      you,
      phase: this.phase,
      song: this.#number,
      songs: this.#settings.songs,
      withArtist: this.#settings.artist,
      endsAt: this.#endsAt,
      now: Date.now(),
      startedAt: this.#startedAt,
      players: this.players.map(({ id, name, avatar, score, online }) => ({
        id, name, avatar, score, online,
        rank: 1 + this.players.filter((other) => other.score > score).length,
        title: Boolean(gainOf(id)?.title),
        artist: Boolean(gainOf(id)?.artist),
      })).sort((a, b) => a.rank - b.rank),
    };
    if (this.#failed) state.failed = true;
    if (!this.#now || this.phase === "end") return state;
    const { song, clip } = this.#now;
    state.audio = clip.audio;
    const everything = this.phase === "reveal";
    if (everything || gainOf(you)?.title) state.title = song.title;
    if (everything || gainOf(you)?.artist) state.artist = song.artists[0]!;
    if (this.phase === "playing") {
      state.mask = [...this.#title()].map((c, i) => (LETTER.test(c) && !this.#shown.has(i) ? "_" : c)).join("");
    }
    if (everything) {
      const points = Object.fromEntries(this.players.map(({ id }) => {
        const gain = this.#gains.get(id);
        return [id, gain ? gain.title + gain.artist : 0];
      }));
      state.result = { everyone: this.#everyone, points, link: clip.link, ...(clip.cover && { cover: clip.cover }) };
    }
    return state;
  }
}
