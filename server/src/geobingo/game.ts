import Player from "./player.ts";
import type { RegionKey } from "./region.ts";
import { randomWords, type Language, type Word } from "./words.ts";

export type Pano = {
  pano: { pano: string; pov: { heading: number; pitch: number; zoom: number } };
  position: { lat: number; long: number };
};
export type Restriction = { key: RegionKey; val: string } | null;
type Phase = "lobby" | "ingame" | "gameover" | "score";
type Capture = {
  player: Player;
  pano: Pano;
  word: number;
  time: number;
  keep: Set<string>;
  remove: Set<string>;
  removed: boolean;
  extrapoint: boolean;
  nsfw: boolean;
};

export const MAX_WORDS = 200;
export const MAX_WORD_LENGTH = 100;

export default class Game {
  readonly title: string;
  host: Player;
  phase: Phase = "lobby";

  readonly players = new Set<Player>();
  readonly kicked = new Set<string>();
  /** Round length in minutes. */
  time = 10;
  words: Word[];
  lng: Language = "en";
  restriction: Restriction = null;
  onlyOfficialCoverage = false;
  anonVoting = false;

  captures: Capture[] = [];
  captureIndex = 0;
  /** Captures that counted in finished rounds, and in the round being scored now. */
  #scoredBefore: Capture[] = [];
  #scoredNow: Capture[] = [];
  #startedAt = 0;
  #endsAt = 0;
  #roundTimer: NodeJS.Timeout | undefined;
  #updateTimer: NodeJS.Timeout | undefined;

  constructor(host: Player, title: string) {
    this.host = host;
    this.title = title;
    this.players.add(host);
    this.words = randomWords(5);
  }

  /** Sends the new state to everyone, at most once per 100 ms. */
  update(): void {
    this.#updateTimer ??= setTimeout(() => {
      this.#updateTimer = undefined;
      for (const player of this.players) if (player.lobby === this) player.sendState();
    }, 100);
  }

  close(): void {
    clearTimeout(this.#roundTimer);
    clearTimeout(this.#updateTimer);
    for (const player of this.players) if (player.lobby === this) player.lobby = undefined;
  }

  // --- People ---

  /** Returns a message if the player cannot join. */
  join(player: Player): string | undefined {
    if (this.kicked.has(player.id)) return "You were kicked from this lobby.";
    if (player.lobby && player.lobby !== this) player.lobby.leave(player);
    this.players.add(player);
    player.lobby = this;
    this.update();
  }

  leave(player: Player): void {
    if (player.lobby === this) player.lobby = undefined;
    this.update();
  }

  makeHost(id: string): void {
    const player = [...this.players].find((p) => p.id === id);
    if (player) this.host = player;
    this.update();
  }

  kick(id: string): void {
    const player = [...this.players].find((p) => p.id === id);
    if (!player || player === this.host) return;
    this.kicked.add(player.id);
    this.players.delete(player);
    if (player.lobby === this) {
      player.lobby = undefined;
      player.sendState();
    }
    const before = this.captures.slice(0, this.captureIndex).filter((c) => c.player !== player).length;
    this.captures = this.captures.filter((c) => c.player !== player);
    this.captureIndex = Math.max(0, Math.min(before, this.captures.length - 1));
    if (this.phase === "gameover" && !this.captures.length) this.#toLobby();
    this.update();
  }

  // --- Lobby ---

  /** Words are numbered by position, so they must not change while a round is on. */
  #editWords(edit: () => void): void {
    if (this.phase !== "lobby") return;
    edit();
    this.update();
  }

  newRandomWord(i: number): void {
    this.#editWords(() => {
      const [word] = randomWords(1, this.words);
      if (word && this.words[i]) this.words[i] = word;
    });
  }

  newRandomWords(locked: number[]): void {
    this.#editWords(() => {
      const fresh = randomWords(this.words.length, this.words);
      this.words = this.words.map((word, i) => (locked.includes(i) ? word : (fresh.pop() ?? word)));
    });
  }

  changeWord(word: string, i: number): void {
    this.#editWords(() => {
      if (this.words[i]) this.words[i] = { word };
    });
  }

  deleteWord(i: number): void {
    this.#editWords(() => this.words.splice(i, 1));
  }

  addWord(): void {
    this.#editWords(() => {
      if (this.words.length < MAX_WORDS) this.words.push(...randomWords(1, this.words));
    });
  }

  addCustomWords(input: string): void {
    this.#editWords(() => {
      for (const part of input.split(";")) {
        const word = part.trim();
        if (word && word.length <= MAX_WORD_LENGTH && this.words.length < MAX_WORDS) this.words.push({ word });
      }
    });
  }

  // --- Round ---

  start(): void {
    if (this.phase !== "lobby" || !this.words.length) return;
    this.captures = [];
    this.captureIndex = 0;
    this.phase = "ingame";
    this.#startedAt = Date.now();
    this.#endsAt = this.#startedAt + this.time * 60_000;
    clearTimeout(this.#roundTimer);
    this.#roundTimer = setTimeout(() => this.end(), this.time * 60_000);
    this.update();
  }

  /** Adds a capture, or takes it back if the player already has one for this word. */
  toggleCapture(player: Player, pano: Pano, word: number): boolean {
    if (this.phase !== "ingame" || !this.words[word]) return false;
    const existing = this.captures.findIndex((c) => c.word === word && c.player === player);
    if (existing >= 0) {
      this.captures.splice(existing, 1);
    } else {
      this.captures.push({
        player,
        pano,
        word,
        time: Math.floor((Date.now() - this.#startedAt) / 1000),
        keep: new Set(),
        remove: new Set(),
        removed: false,
        extrapoint: false,
        nsfw: false,
      });
    }
    this.update();
    return true;
  }

  end(): void {
    if (this.phase !== "ingame") return;
    clearTimeout(this.#roundTimer);
    this.captureIndex = 0;
    this.captures.sort((a, b) => a.word - b.word);
    this.phase = this.captures.length ? "gameover" : "lobby";
    this.update();
  }

  // --- Voting and score ---

  setCaptureIndex(i: number): void {
    if (this.phase === "gameover" && this.captures[i]) this.captureIndex = i;
    this.update();
  }

  vote(player: Player, vote: "keep" | "remove", i: number): void {
    const capture = this.captures[i];
    if (this.phase !== "gameover" || !capture) return;
    capture.keep.delete(player.id);
    capture.remove.delete(player.id);
    capture[vote].add(player.id);
    this.update();
  }

  editCapture(i: number, change: Partial<Pick<Capture, "removed" | "extrapoint" | "nsfw">>): void {
    const capture = this.captures[i];
    if (this.phase !== "gameover" || !capture) return;
    Object.assign(capture, change);
    this.update();
  }

  goToScore(): void {
    if (this.phase !== "gameover") return;
    this.#scoredNow = [...this.captures];
    this.phase = "score";
    this.update();
  }

  backToVoting(): void {
    if (this.phase !== "score") return;
    this.#scoredNow = [];
    this.phase = "gameover";
    this.update();
  }

  nextRound(): void {
    if (this.phase !== "score") return;
    this.#scoredBefore.push(...this.#scoredNow);
    this.#scoredNow = [];
    this.#toLobby();
    this.update();
  }

  #toLobby(): void {
    this.phase = "lobby";
    this.captures = [];
    this.captureIndex = 0;
  }

  #score(captures: Capture[]) {
    const score: Record<string, { id: string; points: number }> = {};
    for (const { player, removed, extrapoint } of captures) {
      if (removed) continue;
      const entry = (score[player.id] ??= { id: player.id, points: 0 });
      entry.points += extrapoint ? 2 : 1;
    }
    return score;
  }

  // --- What players get to see ---

  #person(player: Player) {
    return { id: player.id, name: player.name, online: player.online && player.lobby === this };
  }

  #words() {
    return this.words.map(({ word }) => ({ word: typeof word === "string" ? word : word[this.lng] }));
  }

  #people() {
    return [...this.players]
      .map((player) => this.#person(player))
      .sort((a, b) => Number(b.online) - Number(a.online));
  }

  toGameState() {
    const base = {
      gameMode: "NormalGame" as const,
      host: this.#person(this.host),
      title: this.title,
      words: this.#words(),
    };
    switch (this.phase) {
      case "lobby":
        return {
          ...base,
          gamePhase: "lobby" as const,
          players: this.#people(),
          score: this.#score(this.#scoredBefore),
          time: this.time,
          anonVoting: this.anonVoting,
          onlyOfficialCoverage: this.onlyOfficialCoverage,
          restriction: this.restriction,
        };
      case "ingame":
        return {
          ...base,
          gamePhase: "ingame" as const,
          time: this.time,
          gameEndTime: this.#endsAt,
          onlyOfficialCoverage: this.onlyOfficialCoverage,
          restriction: this.restriction,
          // No locations here, or players could read where others found something.
          captures: this.captures.map((c) => ({ word: c.word, player: this.#person(c.player) })),
        };
      case "gameover":
        return {
          ...base,
          gamePhase: "gameover" as const,
          captureIndex: this.captureIndex,
          anonVoting: this.anonVoting,
          captures: this.captures.map((c) => ({
            voting: { keep: [...c.keep], remove: [...c.remove] },
            removed: c.removed,
            extrapoint: c.extrapoint,
            nsfw: c.nsfw,
            pano: c.pano,
            word: c.word,
            time: c.time,
            player: this.anonVoting ? null : this.#person(c.player),
          })),
        };
      case "score":
        return {
          ...base,
          gamePhase: "score" as const,
          players: this.#people(),
          score: this.#score([...this.#scoredBefore, ...this.#scoredNow]),
          oldScore: this.#score(this.#scoredBefore),
          captures: this.captures.map((c) => ({
            removed: c.removed,
            extrapoint: c.extrapoint,
            pano: c.pano,
            word: c.word,
            player: this.#person(c.player),
          })),
        };
    }
  }
}
