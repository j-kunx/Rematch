import { randomInt } from "node:crypto";
import { TICK } from "../../public/assets/blast-rules.js";
import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import Arena, { MAX_FIELD, shuffle } from "./arena.ts";
import type { Phase, State, Tick } from "./protocol.ts";
import type { BlastSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  /** Before the first round there is more to look at. */
  first: 6000,
  ready: 3500,
  over: 3500,
  end: 11_000,
  /** How long someone may be offline until the next round starts without them. */
  away: 20_000,
};
export type Timing = typeof TIMING;

/** Pages hear from the arena every second tick. */
const SEND_EVERY = 2;
/** Even if nothing happens, so that their clocks stay right. */
const BEAT = 10;
/** Most ticks made up for at once if the server was busy. */
const MAX_LATE = 10;

type Player = Person & {
  side: string;
  color: number;
  online: boolean;
  timer?: NodeJS.Timeout | undefined;
  /** What this person was told last, so that only news is sent. */
  told: number;
};
/** What stays even if someone leaves and comes back. */
type Record = { played: number; hits: number };

export default class Game implements Playing {
  readonly people: Player[] = [];
  readonly #deps: Deps<BlastSettings>;
  readonly #timing: Timing;
  readonly #random: (max: number) => number;
  readonly #records = new Map<string, Record>();
  /** Rounds won, by a person's id or "team0" and so on. */
  readonly #scores = new Map<string, number>();

  phase: Phase = "wait";
  arena: Arena | undefined;
  #round = 0;
  #winner: string | null = null;
  #ends = 0;
  #timer: NodeJS.Timeout | undefined;
  #loop: NodeJS.Timeout | undefined;
  #next = 0;
  #closed = false;

  constructor(deps: Deps<BlastSettings>, timing: Timing = TIMING, random: (max: number) => number = (max) => randomInt(max)) {
    this.#deps = deps;
    this.#timing = timing;
    this.#random = random;
    for (const person of deps.people) this.#add(person, false);
    this.#prepare();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearInterval(this.#loop);
    for (const { timer } of this.people) clearTimeout(timer);
  }

  // --- People ---

  #person = (id: string) => this.people.find((person) => person.id === id);

  #add({ id, name, avatar }: Person, connected: boolean): void {
    const { settings, teams } = this.#deps;
    let side = id;
    if (settings.teams) {
      const size = (team: number) => this.people.filter((person) => person.side === `team${team}`).length;
      const smallest = [...Array(settings.teams).keys()].reduce((best, team) => (size(team) < size(best) ? team : best));
      side = `team${teams.get(id) ?? smallest}`;
    }
    const player: Player = { id, name, avatar, side, color: this.#freeColor(this.people), online: true, told: -1 };
    this.people.push(player);
    // Whoever comes later has not missed anything. Otherwise they would play all rounds that are left.
    const played = this.people.length > 1 && this.#round ? Math.min(...this.people.map((p) => this.#records.get(p.id)?.played ?? Infinity)) : 0;
    if (!this.#records.has(id)) this.#records.set(id, { played: Number.isFinite(played) ? played : 0, hits: 0 });
    if (!connected) this.#waitFor(player);
  }

  /** One that none of these people has, if there is any. */
  #freeColor(people: Player[]): number {
    const taken = new Set(people.map(({ color }) => color));
    for (let color = 0; color < MAX_FIELD; color++) if (!taken.has(color)) return color;
    return people.length % MAX_FIELD;
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    player.timer = setTimeout(() => {
      player.online = false;
      this.#update();
    }, this.#timing.away);
  }

  /** People who come later play from the next round on. */
  join(person: Person, connected: boolean): void {
    if (this.#person(person.id)) return this.rename(person);
    this.#add(person, connected);
    if (this.phase === "wait") this.#prepare();
    else this.#update();
  }

  rename({ id, name, avatar }: Person): void {
    const player = this.#person(id);
    if (!player) return;
    Object.assign(player, { name, avatar });
    this.#update();
  }

  leave(id: string): void {
    const player = this.#person(id);
    if (!player) return;
    clearTimeout(player.timer);
    this.people.splice(this.people.indexOf(player), 1);
    if (this.phase === "end") return this.#update();
    const index = this.arena?.actors.findIndex((actor) => actor.id === id) ?? -1;
    if (index >= 0) this.arena!.out(index, index, true);
    const sides = new Set(this.people.map(({ side }) => side));
    if (sides.size < 2) return this.#finish([...sides][0] ?? null);
    // In the middle of a round the next tick finds out whether it is decided.
    if (this.phase === "ready" && this.arena!.sides().size < 2) this.#prepare();
    else this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#person(id);
    if (!player) return;
    clearTimeout(player.timer);
    if (!online) return this.#waitFor(player);
    const news = !player.online;
    player.online = true;
    if (this.phase === "wait") return this.#prepare();
    if (news) this.#update();
    else this.#tell(player);
  }

  // --- Rounds ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#ends = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
  }

  /** Whoever plays the next round. If there are too many people, those who had the fewest rounds. */
  #field(): Player[] {
    const waiting = shuffle(this.people.filter(({ online }) => online), this.#random)
      .sort((a, b) => this.#records.get(a.id)!.played - this.#records.get(b.id)!.played);
    const teams = Map.groupBy(waiting, ({ side }) => side);
    const field: Player[] = [];
    // One from each team in turn, so that they stay as even as they are
    if (this.#deps.settings.teams) {
      for (let i = 0; field.length < MAX_FIELD && i < waiting.length; i++) {
        for (const team of teams.values()) if (team[i] && field.length < MAX_FIELD) field.push(team[i]!);
      }
      return field.sort((a, b) => a.side.localeCompare(b.side));
    }
    return waiting.slice(0, MAX_FIELD);
  }

  /** Shows the arena of the next round, or waits if too few people are there. */
  #prepare(): void {
    clearInterval(this.#loop);
    const field = this.#field();
    const sides = new Set(field.map(({ side }) => side));
    if (sides.size < 2) {
      if (this.phase === "wait" && this.#timer) return this.#update();
      this.arena = undefined;
      this.#enter("wait", this.#timing.away, () => this.#finish([...new Set(this.people.filter((p) => p.online).map((p) => p.side))][0] ?? null));
      return this.#update();
    }
    field.forEach((player, i) => {
      if (field.findIndex(({ color }) => color === player.color) < i) player.color = this.#freeColor(field);
    });
    this.#round += 1;
    this.#winner = null;
    this.arena = new Arena(field.map(({ id, side }) => ({ id, side })), this.#deps.settings, this.#random);
    this.arena.onOut = (who, by) => {
      const [out, killer] = [this.arena!.actors[who]!, this.arena!.actors[by]];
      if (killer && killer.side !== out.side) this.#records.get(killer.id)!.hits += 1;
    };
    this.#enter("ready", this.#round === 1 ? this.#timing.first : this.#timing.ready, () => this.#play());
    this.#update();
  }

  #play(): void {
    for (const { id } of this.arena!.actors) this.#records.get(id)!.played += 1;
    this.phase = "play";
    this.#next = Date.now() + TICK;
    this.#loop = setInterval(() => this.#run(), TICK);
    this.#update();
  }

  #run(): void {
    const now = Date.now();
    if (now - this.#next > MAX_LATE * TICK) this.#next = now; // The clock jumped or the server slept
    for (; this.#next <= now && !this.#closed; this.#next += TICK) {
      const arena = this.arena!;
      arena.next();
      const sides = arena.sides();
      if (this.phase === "play" && sides.size < 2) this.#decide([...sides][0] ?? null);
      else if (arena.tick % SEND_EVERY === 0) this.#send();
    }
  }

  /** Ends the round. It is a draw if the last ones went out together. */
  #decide(side: string | null): void {
    this.arena!.done = true;
    this.#winner = side;
    const score = (this.#scores.get(side ?? "") ?? 0) + 1;
    if (side !== null) this.#scores.set(side, score);
    this.#enter("over", this.#timing.over, () => (side !== null && score >= this.#deps.settings.rounds ? this.#finish(side) : this.#prepare()));
    this.#update();
  }

  #finish(side: string | null): void {
    if (this.phase === "end") return;
    clearInterval(this.#loop);
    this.#winner = side;
    for (const person of this.people) if (person.side === side) this.#deps.won(person.id);
    this.#enter("end", this.#timing.end, () => this.#deps.ended());
    this.#update();
  }

  // --- Messages ---

  on(id: string, event: string, args: any[]): void {
    if (event !== "go") return;
    const actor = this.arena?.actors.find((actor) => actor.id === id);
    if (!actor) return;
    const [seq, commands] = args as [number, number[]];
    if (this.phase === "play" || this.phase === "over") this.arena!.go(actor, seq, commands);
  }

  /** Everything that changed in the arena. */
  #send(): void {
    if (!this.arena?.tick || this.#closed) return;
    const { tick, actors } = this.arena;
    const { moves, changes } = this.arena.take();
    for (const person of this.people) {
      const seq = actors.find((actor) => actor.id === person.id)?.seq ?? 0;
      if (!moves.length && !changes.length && seq === person.told && tick % BEAT) continue;
      person.told = seq;
      this.#deps.send(person.id, "tick", [tick, seq, moves, changes] satisfies Tick);
    }
  }

  #tell(person: Player): void {
    if (!this.#closed) this.#deps.send(person.id, "state", this.state(person.id));
  }
  #update(): void {
    this.#send(); // The explosion comes before the news of who won
    for (const person of this.people) this.#tell(person);
  }

  state(you: string): State {
    const { settings, wins } = this.#deps;
    const side = this.#winner;
    return {
      you,
      phase: this.phase,
      round: this.#round,
      left: this.phase === "play" ? 0 : Math.max(0, this.#ends - Date.now()),
      goal: settings.rounds,
      teams: settings.teams,
      revenge: settings.revenge,
      people: this.people.map(({ id, name, avatar, online, side, color }) => ({
        id, name, avatar, online, color,
        team: settings.teams ? Number(side.slice(4)) : null,
        score: this.#scores.get(side) ?? 0,
        hits: this.#records.get(id)!.hits,
        wins: wins(id),
      })),
      arena: this.arena?.view() ?? null,
      seq: this.arena?.actors.find((actor) => actor.id === you)?.received ?? 0,
      ...((this.phase === "over" || this.phase === "end") && { winner: side !== null && settings.teams ? Number(side.slice(4)) : side }),
    };
  }
}
