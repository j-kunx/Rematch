import { TICK } from "../../public/assets/curves-rules.js";
import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import Arena from "./arena.ts";
import { NAMES, think } from "./bots.ts";
import type { ArenaView, Phase, State, Tick } from "./protocol.ts";
import { type CurvesSettings, SIZES, SPEEDS } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 5000,
  /** Until someone comes back after a crash. */
  back: 3000,
  /** The whole arena from above. */
  over: 4000,
  end: 11_000,
  /** How long someone may be offline until they are taken out. */
  away: 20_000,
};
export type Timing = typeof TIMING;

/** Pages hear from the arena every second tick. */
const SEND_EVERY = 2;
/** Ticks between two thoughts of the computer's snakes. */
const THINK_EVERY = 3;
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
type Bot = Person & { slot: number; side: number; back: number | null; courage: number };

export default class Game implements Playing {
  readonly people: Player[] = [];
  /** The computer's snakes. They fill the arena but cannot win. */
  readonly bots: Bot[] = [];
  readonly arena: Arena;
  readonly #deps: Deps<CurvesSettings>;
  readonly #timing: Timing;
  /** How many others crashed into someone. Stays if they leave and come back. */
  readonly #hits = new Map<string, number>();
  /** Everyone who was in the arena. Without comebacks nobody gets there twice. */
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

  constructor(deps: Deps<CurvesSettings>, timing: Timing = TIMING, random: () => number = Math.random) {
    this.#deps = deps;
    this.#timing = timing;
    const { settings, people } = deps;
    this.#length = Math.round((settings.minutes * 60_000) / TICK);
    // The more snakes, the more room, but a little less for each
    const radius = Math.round((30 + 14 * Math.sqrt(people.length + settings.bots)) * SIZES[settings.size]);
    this.arena = new Arena({ radius, speed: (SPEEDS[settings.speed] * TICK) / 1000, random });
    this.arena.onOut = (slot, by) => this.#onOut(slot, by);
    for (const person of people) this.#add(person, false);
    for (let i = 0; i < settings.bots; i++) {
      const slot = this.#freeSlot();
      const avatar = Array.from({ length: 4 }, () => Math.floor(random() * 10));
      // Sides 1 to 4 are teams
      this.bots.push({ id: `bot-${i}`, name: NAMES[i % NAMES.length]!, avatar, slot, side: settings.teams ? slot + 5 : slot + 1, back: null, courage: random() });
    }
    // In a circle, next to their team, and the computer's snakes in between
    const turn = random() * 2 * Math.PI;
    const circle = (all: (Player | Bot)[], far: number) => all.forEach((one, i) => {
      const angle = turn + (i / all.length) * 2 * Math.PI;
      this.#spawn(one, { x: Math.cos(angle) * radius * far, y: Math.sin(angle) * radius * far });
    });
    circle([...this.people].sort((a, b) => a.side - b.side), 0.45);
    circle(this.bots, 0.72);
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
  #isIn = (player: { slot: number }) => this.arena.snakes.get(player.slot)?.alive ?? false;

  #freeSlot(): number {
    let slot = 0;
    while ([...this.people, ...this.bots].some((one) => one.slot === slot)) slot++;
    return slot;
  }

  #add({ id, name, avatar }: Person, connected: boolean): Player {
    const { settings, teams } = this.#deps;
    const slot = this.#freeSlot();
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
    if (this.#closed) return;
    player.timer = setTimeout(() => {
      player.online = false;
      player.back = null;
      const snake = this.arena.snakes.get(player.slot);
      if (snake && this.phase === "play") this.arena.out(snake, -1, "left");
      // The others would have nobody to play against
      const sides = this.#sides(this.people.filter(({ online }) => online));
      if (sides.size === 1) this.#finish([...sides]);
      this.#update();
    }, this.#timing.away);
  }

  #spawn(one: Player | Bot, place?: { x: number; y: number }): void {
    one.back = null;
    this.#played.add(one.id);
    this.arena.spawn(one.slot, one.side, place);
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
    const snake = this.arena.snakes.get(player.slot);
    if (this.phase === "ready" || this.phase === "play") {
      if (snake) this.arena.out(snake, -1, "left");
      const sides = this.#sides(this.people);
      if (sides.size < 2) return this.#finish([...sides]);
    }
    this.arena.snakes.delete(player.slot);
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#person(id);
    if (!player) return;
    clearTimeout(player.timer);
    if (!online) {
      const snake = this.arena.snakes.get(player.slot);
      if (snake) snake.awake = false;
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
    for (const { slot, courage } of this.bots) {
      const snake = arena.snakes.get(slot);
      if (snake?.alive && (arena.tick + slot) % THINK_EVERY === 0) think(arena, snake, courage);
    }
    arena.next();
    for (const player of [...this.people, ...this.bots]) if (player.back !== null && player.back <= arena.tick) this.#spawn(player);
    if (!this.#deps.settings.comeback) {
      const sides = this.#sides(this.people.filter(this.#isIn));
      if (sides.size < 2) return this.#finish([...sides]);
    }
    if (arena.tick >= this.#length) return this.#finish(this.#longest());
    if (arena.tick % SEND_EVERY === 0) this.#send();
    if (this.#news) this.#update();
  }

  #onOut(slot: number, by: number): void {
    this.#news = true;
    const all = [...this.people, ...this.bots];
    const loser = all.find((one) => one.slot === slot);
    const winner = all.find((one) => one.slot === by);
    if (winner) this.#hits.set(winner.id, (this.#hits.get(winner.id) ?? 0) + 1);
    if (!loser || !this.#deps.settings.comeback || ("online" in loser && !loser.online)) return;
    loser.back = this.arena.tick + Math.round(this.#timing.back / TICK);
  }

  /** How much the people of a side have eaten together. */
  #total(side: number): number {
    return this.arena.living().reduce((sum, snake) => sum + (snake.side === side ? Math.floor(snake.mass) : 0), 0);
  }
  /** The sides of people with the longest snakes. */
  #longest(): number[] {
    const sides = [...this.#sides(this.people)];
    const most = Math.max(1, ...sides.map((side) => this.#total(side)));
    return sides.filter((side) => this.#total(side) === most);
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
    const [tick, goal, boost] = args as [number, number, 0 | 1];
    this.arena.steer(player.slot, tick, goal, boost === 1);
  }

  #send(): void {
    if (this.#closed) return;
    const { arena } = this;
    const { food, eaten, events } = arena.take();
    const places = arena.places();
    for (const { id, slot } of this.people) {
      const snake = arena.snakes.get(slot);
      this.#deps.send(id, "tick", [arena.tick, snake?.early ?? null, places, food, eaten, events] satisfies Tick);
      if (snake) snake.early = null;
    }
  }

  /** Everything, for a page that just connected. */
  #hello(player: Player): void {
    if (this.#closed) return;
    // The others get what this page is about to see already
    this.#send();
    this.#deps.send(player.id, "state", this.state(player.id));
    this.#deps.send(player.id, "arena", this.view());
  }

  #update(): void {
    this.#news = false;
    if (this.#closed) return;
    this.#send(); // What happened comes before what it means
    for (const { id } of this.people) this.#deps.send(id, "state", this.state(id));
  }

  view(): ArenaView {
    const { arena } = this;
    return {
      radius: arena.radius, speed: arena.speed, tick: arena.tick, length: this.#length,
      food: arena.allFood(), bodies: arena.bodies(), snakes: arena.places(),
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
      people: [...this.people, ...this.bots].map((one) => {
        const { id, name, avatar, slot, side, back } = one;
        const bot = !("online" in one);
        return { id, name, avatar, online: bot || one.online, bot, slot, side, back, alive: this.#isIn(one), hits: this.#hits.get(id) ?? 0, wins: bot ? 0 : wins(id) };
      }),
      winners: this.winners,
    };
  }
}
