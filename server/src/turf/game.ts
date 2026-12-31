import { TICK } from "../../public/assets/turf-rules.js";
import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import Arena from "./arena.ts";
import type { LandView, Phase, State, Tick } from "./protocol.ts";
import { SIZES, SPEEDS, type TurfSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 5000,
  /** Until someone who was caught comes back. */
  back: 3000,
  /** The whole land from above. */
  over: 4000,
  end: 11_000,
  /** How long someone may be offline until they are taken out. */
  away: 20_000,
};
export type Timing = typeof TIMING;

/** Pages hear from the arena every second tick. */
const SEND_EVERY = 2;
/** Most ticks made up for at once if the server was busy. */
const MAX_LATE = 10;

type Player = Person & {
  slot: number;
  side: number;
  online: boolean;
  timer?: NodeJS.Timeout | undefined;
  /** The tick when they come back. */
  back: number | null;
};

export default class Game implements Playing {
  readonly people: Player[] = [];
  readonly arena: Arena;
  readonly #deps: Deps<TurfSettings>;
  readonly #timing: Timing;
  /** How many others someone caught. Stays if they leave and come back. */
  readonly #hits = new Map<string, number>();
  /** Everyone who was on the land. Without comebacks nobody gets there twice. */
  readonly #played = new Set<string>();
  readonly #length: number;
  phase: Phase = "ready";
  winners: number[] = [];
  #ends = 0;
  #timer: NodeJS.Timeout | undefined;
  #loop: NodeJS.Timeout | undefined;
  #next = 0;
  #news = false;
  #closed = false;

  constructor(deps: Deps<TurfSettings>, timing: Timing = TIMING, random: () => number = Math.random) {
    this.#deps = deps;
    this.#timing = timing;
    const { settings, people } = deps;
    this.#length = Math.round((settings.minutes * 60_000) / TICK);
    // The more people, the more land, but a little less for each
    const radius = Math.round((25 + 19 * Math.sqrt(people.length)) * SIZES[settings.size]);
    this.arena = new Arena({ radius, speed: (SPEEDS[settings.speed] * TICK) / 1000, teams: settings.teams > 0, random });
    this.arena.onOut = (slot, by) => this.#onOut(slot, by);
    for (const person of people) this.#add(person, false);
    // In a circle, next to their team
    const turn = random() * 2 * Math.PI;
    [...this.people].sort((a, b) => a.side - b.side).forEach((player, i, all) => {
      const angle = turn + (i / all.length) * 2 * Math.PI;
      const place = { x: Math.cos(angle) * radius * 0.62, y: Math.sin(angle) * radius * 0.62 };
      this.#spawn(player, place);
    });
    this.arena.take();
    this.#enter("ready", timing.ready, () => this.#play());
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearInterval(this.#loop);
    for (const { timer } of this.people) clearTimeout(timer);
  }

  // --- People ---

  #person = (id: string) => this.people.find((person) => person.id === id);
  #sides = (people: Player[]) => new Set(people.map(({ side }) => side));
  #isIn = (player: Player) => this.arena.actors.get(player.slot)?.alive ?? false;

  #add({ id, name, avatar }: Person, connected: boolean): Player {
    const { settings, teams } = this.#deps;
    let slot = 0;
    while (this.people.some((person) => person.slot === slot)) slot++;
    let side = slot + 1;
    if (settings.teams) {
      const size = (team: number) => this.people.filter((person) => person.side === team + 1).length;
      const smallest = [...Array(settings.teams).keys()].reduce((best, team) => (size(team) < size(best) ? team : best));
      side = (teams.get(id) ?? smallest) + 1;
    }
    const player: Player = { id, name, avatar, slot, side, online: true, back: null };
    this.people.push(player);
    if (!connected) this.#waitFor(player);
    return player;
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    player.timer = setTimeout(() => {
      player.online = false;
      player.back = null;
      const actor = this.arena.actors.get(player.slot);
      if (actor && this.phase === "play") this.arena.out(actor, -1, "left");
      // The others would have nobody to play against
      const sides = this.#sides(this.people.filter(({ online }) => online));
      if (sides.size === 1) this.#finish([...sides]);
      this.#update();
    }, this.#timing.away);
  }

  #spawn(player: Player, place?: { x: number; y: number }): void {
    player.back = null;
    this.#played.add(player.id);
    this.arena.spawn(player.slot, player.side, place);
    this.#news = true;
  }

  join(person: Person, connected: boolean): void {
    if (this.#person(person.id)) return this.rename(person);
    const player = this.#add(person, connected);
    this.#hello(player);
    if (this.phase === "ready" || this.phase === "play") this.#return(player);
    this.#update();
  }
  /** Lets someone in who just came, if they may. */
  #return(player: Player): void {
    if (this.#deps.settings.comeback || !this.#played.has(player.id)) this.#spawn(player);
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
    const actor = this.arena.actors.get(player.slot);
    if (this.phase === "ready" || this.phase === "play") {
      if (actor) this.arena.out(actor, -1, "left");
      const sides = this.#sides(this.people);
      if (!sides.has(player.side)) this.arena.clear(player.side);
      if (sides.size < 2) return this.#finish([...sides]);
    }
    this.arena.actors.delete(player.slot);
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#person(id);
    if (!player) return;
    clearTimeout(player.timer);
    if (!online) {
      const actor = this.arena.actors.get(player.slot);
      if (actor) actor.awake = false;
      return this.#waitFor(player);
    }
    const news = !player.online;
    player.online = true;
    this.#hello(player);
    if (news && this.phase === "play" && !this.#isIn(player)) this.#return(player);
    if (news) this.#update();
  }

  // --- The game ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#ends = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
  }

  #play(): void {
    this.phase = "play";
    this.#next = Date.now() + TICK;
    this.#loop = setInterval(() => this.#run(), TICK);
    this.#update();
  }

  #run(): void {
    const now = Date.now();
    if (now - this.#next > MAX_LATE * TICK) this.#next = now; // The clock jumped or the server slept
    for (; this.#next <= now && this.phase === "play" && !this.#closed; this.#next += TICK) this.#step();
  }

  #step(): void {
    const { arena } = this;
    arena.next();
    for (const player of this.people) if (player.back !== null && player.back <= arena.tick) this.#spawn(player);
    if (!this.#deps.settings.comeback) {
      const sides = this.#sides(this.people.filter(this.#isIn));
      if (sides.size < 2) return this.#finish([...sides]);
    }
    if (arena.tick >= this.#length) return this.#finish(this.#largest());
    if (arena.tick % SEND_EVERY === 0) this.#send();
    if (this.#news) this.#update();
  }

  #onOut(slot: number, by: number): void {
    this.#news = true;
    const player = this.people.find((person) => person.slot === slot);
    const catcher = this.people.find((person) => person.slot === by);
    if (player && catcher && catcher.side !== player.side) this.#hits.set(catcher.id, (this.#hits.get(catcher.id) ?? 0) + 1);
    if (player?.online && this.#deps.settings.comeback) player.back = this.arena.tick + Math.round(this.#timing.back / TICK);
  }

  /** The sides with the most land. */
  #largest(): number[] {
    const { counts } = this.arena;
    const sides = [...this.#sides(this.people)];
    const most = Math.max(...sides.map((side) => counts[side]!));
    return sides.filter((side) => counts[side] === most);
  }

  #finish(winners: number[]): void {
    if (this.phase === "over" || this.phase === "end") return;
    clearInterval(this.#loop);
    this.winners = winners;
    for (const person of this.people) {
      person.back = null;
      if (winners.includes(person.side)) this.#deps.won(person.id);
    }
    this.#send();
    this.#enter("over", this.#timing.over, () => {
      this.#enter("end", this.#timing.end, () => this.#deps.ended());
      this.#update();
    });
    this.#update();
  }

  // --- Messages ---

  on(id: string, event: string, args: any[]): void {
    const player = this.#person(id);
    if (event !== "steer" || !player || (this.phase !== "ready" && this.phase !== "play")) return;
    const [tick, goal] = args as [number, number];
    this.arena.steer(player.slot, tick, goal);
  }

  #send(): void {
    if (this.#closed) return;
    const { arena } = this;
    const { cells, events } = arena.take();
    const places = arena.places();
    for (const { id, slot } of this.people) {
      const actor = arena.actors.get(slot);
      this.#deps.send(id, "tick", [arena.tick, actor?.early ?? null, places, cells, events] satisfies Tick);
      if (actor) actor.early = null;
    }
  }

  /** Everything, for a page that just connected. */
  #hello(player: Player): void {
    if (this.#closed) return;
    // The others get what this page is about to see already
    this.#send();
    this.#deps.send(player.id, "state", this.state(player.id));
    this.#deps.send(player.id, "land", this.view());
  }

  #update(): void {
    this.#news = false;
    if (this.#closed) return;
    this.#send(); // What happened comes before what it means
    for (const { id } of this.people) this.#deps.send(id, "state", this.state(id));
  }

  view(): LandView {
    const { arena } = this;
    return {
      radius: arena.radius, speed: (SPEEDS[this.#deps.settings.speed] * TICK) / 1000, tick: arena.tick, length: this.#length,
      cells: arena.cells(), trails: arena.trails(), actors: arena.places(),
    };
  }

  state(you: string): State {
    const { settings, wins } = this.#deps;
    return {
      you,
      phase: this.phase,
      left: this.phase === "play" ? 0 : Math.max(0, this.#ends - Date.now()),
      teams: settings.teams,
      comeback: settings.comeback,
      people: this.people.map((player) => {
        const { id, name, avatar, online, slot, side, back } = player;
        return { id, name, avatar, online, slot, side, back, alive: this.#isIn(player), hits: this.#hits.get(id) ?? 0, wins: wins(id) };
      }),
      winners: this.winners,
    };
  }
}
