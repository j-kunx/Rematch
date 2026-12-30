import type { Person } from "../rooms.ts";
import { smallest, type Teams } from "../golf/settings.ts";
import { boundsOf, candidates, codeAt, distance, isInArea, points, scaleOf, type Bounds, type Point } from "./places.ts";
import type { Find, Phase, Pin, Ping, Place, RoundResult, State } from "./protocol.ts";
import type { GeoDuelSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  intro: 4000,
  result: 11_000,
  end: 25_000,
  /** One second of the time to guess. */
  second: 1000,
  /** How long a browser may look for a place before another one is asked. */
  find: 8000,
  /** The pause between searches after several found nothing. */
  retry: 1500,
};
export type Timing = typeof TIMING;

/** Search distances in metres. They grow until something turns up. */
const RADII = [5000, 20_000, 50_000, 100_000];
const CANDIDATES = 6;
/** With growing rounds, the first ones all count the same. */
const CALM_ROUNDS = 4;
const STEP = 0.5;

type Player = Person & { team: number; online: boolean; guessed: boolean; pin: Point | null; km?: number | undefined; points?: number | undefined };
type Found = Place & Point;
type Deps = {
  timing: Timing;
  won(id: string): void;
  send(id: string, event: "state" | "pin" | "ping" | "find", data: State | Pin | Ping | Find): void;
  /** The game is over by itself, after the winner was shown. */
  ended(): void;
};
type Pair<T> = [T, T];
const other = (team: number) => 1 - team;

export default class Game {
  readonly players: Player[] = [];
  readonly #settings: GeoDuelSettings;
  readonly #deps: Deps;
  readonly #bounds: Bounds;
  readonly #scale: number;
  /** The teams of people who left and may return. */
  readonly #left = new Map<string, number>();

  phase: Phase = "search";
  #round = 0;
  #health: Pair<number>;
  #multiplier: Pair<number> = [1, 1];
  #rounds: RoundResult[] = [];
  #place: Found | undefined;
  /** The place for the round after this one, found ahead so that nobody has to wait. */
  #next: Found | undefined;
  #search: { id: number; by: string; asked: Point[]; radius: number } | undefined;
  #searches = 0;
  #misses = 0;
  #searchTimer: NodeJS.Timeout | undefined;
  #timer: NodeJS.Timeout | undefined;
  /** When the phase ends. */
  #endsAt: number | undefined;
  #rush = false;
  #winner: number | undefined;
  #closed = false;

  constructor(people: Person[], teams: Teams, settings: GeoDuelSettings, deps: Deps) {
    this.#settings = { ...settings };
    this.#deps = deps;
    this.#bounds = boundsOf(settings.area);
    this.#scale = scaleOf(settings.area);
    this.#health = [settings.health, settings.health];
    for (const person of people) this.#add(person, teams.get(person.id), false);
    this.#update();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearTimeout(this.#searchTimer);
  }

  #player = (id: string) => this.players.find((player) => player.id === id);
  #members = (team: number) => this.players.filter((player) => player.team === team);

  // --- People ---

  #add({ id, name, avatar }: Person, wanted: number | undefined, online: boolean): void {
    const team = wanted ?? smallest(this.players.map((player) => player.team), 2);
    this.players.push({ id, name, avatar, team, online, guessed: false, pin: null });
  }

  join(person: Person, online: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    this.#add(person, this.#left.get(person.id), online);
    this.#look();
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
    this.#left.set(id, player.team);
    this.players.splice(this.players.indexOf(player), 1);
    this.#lost(id);
    if (this.phase !== "end" && !this.#members(player.team).length) this.#finish(other(player.team));
    else this.#check();
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    player.online = online;
    if (online) this.#look();
    else this.#lost(id);
    this.#check();
    this.#update();
  }

  // --- Finding places ---

  /** Asks somebody's browser for a place, unless one is waiting already. */
  #look(): void {
    if (this.#closed || this.phase === "end" || this.#next || this.#search) return;
    clearTimeout(this.#searchTimer);
    const online = this.players.filter((player) => player.online);
    const finder = online[this.#searches % (online.length || 1)];
    if (!finder) return;
    const radius = RADII[Math.min(this.#misses, RADII.length - 1)]!;
    const search = { id: ++this.#searches, by: finder.id, asked: candidates(this.#settings.area, CANDIDATES), radius };
    this.#search = search;
    this.#searchTimer = setTimeout(() => this.#missed(), this.#deps.timing.find);
    this.#deps.send(finder.id, "find", { id: search.id, points: search.asked, radius });
  }

  #missed(): void {
    clearTimeout(this.#searchTimer);
    this.#search = undefined;
    this.#misses += 1;
    if (this.#misses < RADII.length) return this.#look();
    // Otherwise browsers that cannot reach Google would ask it without end.
    this.#searchTimer = setTimeout(() => this.#look(), this.#deps.timing.retry);
  }

  #lost(id: string): void {
    if (this.#search?.by === id) this.#missed();
  }

  found(id: string, search: number, place: Found | null): void {
    if (this.#search?.by !== id || this.#search.id !== search) return;
    const { asked, radius } = this.#search;
    const near = place && asked.some((point) => distance(point, place) * 1000 <= radius * 1.05);
    if (!near || !isInArea(this.#settings.area, place)) return this.#missed();
    clearTimeout(this.#searchTimer);
    this.#search = undefined;
    this.#misses = 0;
    this.#next = place;
    if (this.phase === "search") this.#begin();
  }

  // --- Rounds ---

  #enter(phase: Phase, ms: number | undefined, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#endsAt = ms === undefined ? undefined : Date.now() + ms;
    if (ms !== undefined) this.#timer = setTimeout(next, ms);
  }

  #begin(): void {
    if (!this.#next) {
      this.#enter("search", undefined, () => {});
      this.#look();
      return this.#update();
    }
    this.#place = this.#next;
    this.#next = undefined;
    this.#round += 1;
    this.#rush = false;
    if (this.#settings.growth === "rounds") {
      const multiplier = 1 + STEP * Math.max(0, this.#round - CALM_ROUNDS);
      this.#multiplier = [multiplier, multiplier];
    }
    for (const player of this.players) Object.assign(player, { guessed: false, pin: null, km: undefined, points: undefined });
    this.#enter("intro", this.#deps.timing.intro, () => this.#play());
    this.#look();
    this.#update();
  }

  #play(): void {
    const { seconds } = this.#settings;
    this.#enter("play", seconds ? seconds * this.#deps.timing.second : undefined, () => this.#score());
    this.#check();
    this.#update();
  }

  /** Ends the round early once nobody is left to wait for. */
  #check(): void {
    if (this.phase !== "play" || !this.players.some((player) => player.guessed)) return;
    if (this.players.every((player) => player.guessed || !player.online)) this.#score();
  }

  #score(): void {
    const answer = this.#place!;
    const best: Pair<Player | undefined> = [undefined, undefined];
    for (const player of this.players) {
      // A pin that was not locked in still counts.
      if (!player.pin) continue;
      player.km = distance(player.pin, answer);
      player.points = points(player.km, this.#scale);
      const rival = best[player.team];
      if (!rival || player.km < rival.km!) best[player.team] = player;
    }
    const scores: Pair<number> = [best[0]?.points ?? 0, best[1]?.points ?? 0];
    const winner = scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1;
    const multiplier = winner === null ? 1 : this.#multiplier[winner]!;
    const before: Pair<number> = [...this.#health];
    const damage = Math.round(Math.abs(scores[0] - scores[1]) * multiplier);
    if (winner !== null) {
      this.#health[other(winner)] = Math.max(0, before[other(winner)]! - damage);
      if (this.#settings.growth === "winner") this.#multiplier[winner]! += STEP;
    }
    this.#rounds.push({
      round: this.#round,
      answer: { lat: answer.lat, lng: answer.lng, country: codeAt(answer) ?? null },
      points: scores, best: [best[0]?.id ?? null, best[1]?.id ?? null], winner, multiplier, damage, before,
    });
    const over = this.#health.includes(0);
    this.#enter("result", this.#deps.timing.result, () => {
      if (over) this.#finish(winner!);
      else return this.#begin();
      this.#update();
    });
    this.#update();
  }

  #finish(winner: number): void {
    if (this.phase === "end") return;
    clearTimeout(this.#searchTimer);
    this.#search = undefined;
    this.#winner = winner;
    for (const { id } of this.#members(winner)) this.#deps.won(id);
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
  }

  // --- What players do ---

  pin(id: string, lat: number, lng: number): void {
    const player = this.#player(id);
    if (this.phase !== "play" || !player || player.guessed) return;
    player.pin = { lat, lng };
    for (const mate of this.#members(player.team)) if (mate !== player) this.#deps.send(mate.id, "pin", { id, lat, lng });
  }

  /** Shows teammates a spot for a moment. This also works after a guess, to help the others. */
  ping(id: string, lat: number, lng: number): void {
    const player = this.#player(id);
    if (this.phase !== "play" || !player) return;
    for (const mate of this.#members(player.team)) if (mate !== player) this.#deps.send(mate.id, "ping", { id, lat, lng });
  }

  guess(id: string): void {
    const player = this.#player(id);
    if (this.phase !== "play" || !player?.pin || player.guessed) return;
    player.guessed = true;
    if (!this.#rush) {
      this.#rush = true;
      const rush = this.#settings.rush * this.#deps.timing.second;
      if (this.#endsAt === undefined || this.#endsAt - Date.now() > rush) this.#enter("play", rush, () => this.#score());
    }
    this.#check();
    this.#update();
  }

  // --- What players get to see ---

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const team = this.#player(you)?.team ?? 0;
    const open = this.phase === "result" || this.phase === "end";
    return {
      you, team,
      phase: this.phase,
      round: this.#round,
      left: this.#endsAt === undefined ? null : Math.max(0, this.#endsAt - Date.now()),
      rush: this.phase === "play" && this.#rush,
      movement: this.#settings.movement,
      bounds: this.#bounds,
      maxHealth: this.#settings.health,
      players: this.players.map((player) => ({
        id: player.id, name: player.name, avatar: player.avatar, team: player.team, online: player.online, guessed: player.guessed,
        pin: open || player.team === team ? player.pin : null,
        ...(open && player.points !== undefined && { km: player.km!, points: player.points }),
      })),
      teams: [0, 1].map((n) => ({ health: this.#health[n]!, multiplier: this.#multiplier[n]! })) as State["teams"],
      place: this.#place ? { pano: this.#place.pano, heading: this.#place.heading } : null,
      rounds: this.#rounds,
      ...(this.phase === "end" && { winner: this.#winner! }),
    };
  }
}
