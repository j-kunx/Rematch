import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { RateLimiter } from "../security.ts";
import Bomb, { kindsOf, MAX_STRIKES } from "./bomb.ts";
import { type Action, type Phase, type Pose, type Role, ROLES, type State } from "./protocol.ts";
import { type CrosswiredSettings, PACES, PER_ROLE } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  end: 90_000,
  /** How long someone may be offline, for example to reload, before the bomb stops without them. */
  away: 8000,
  /** How long someone may take to open the game. */
  arrive: 15_000,
  /** How long the game waits for someone to take a role that nobody has. */
  missing: 90_000,
};
/** After a bomb, a click that was meant for it must not skip the result. */
const PAUSE = 1500;
/** Time between two ducks from the same person. */
const DUCK = 1200;
/** Most packets of speech from one person in 5 seconds. Real speech needs 250. */
export const MAX_TALK = 300;
/** The clock runs faster with each mistake. */
const rateOf = (strikes: number) => 1 + strikes * 0.25;
/** Time to look around, on top of the time for each part. */
const EXTRA = 30_000;

type Player = Person & {
  role: Role | null;
  ready: boolean;
  online: boolean;
  voice: boolean;
  /** Offline for so long that nobody waits for them. */
  absent: boolean;
  /** When they threw their last duck. */
  threw: number;
  timer?: NodeJS.Timeout | undefined;
};

export default class Game implements Playing {
  readonly players: Player[] = [];
  /** The roles of people who left, for when they return. */
  readonly #left = new Map<string, Role | null>();
  readonly #deps: Deps<CrosswiredSettings>;
  phase: Phase = "ready";
  bomb: Bomb | undefined;
  #number = 1;
  #timer: NodeJS.Timeout | undefined;
  #valveTimer: NodeJS.Timeout | undefined;
  #missingTimer: NodeJS.Timeout | undefined;
  #closed = false;
  readonly #talkLimiter = new RateLimiter(MAX_TALK, 5000);
  /** What the clock showed at `#since`. It runs `rateOf(strikes)` times as fast as a real one. */
  #remaining = 0;
  #since = 0;
  #startedAt = 0;
  #doneAt = 0;
  #result: State["result"];
  #complete = false;
  readonly #total = { ms: 0, strikes: 0, booms: 0 };

  constructor(deps: Deps<CrosswiredSettings>) {
    this.#deps = deps;
    for (const person of deps.people) this.#add(person, ROLES[deps.teams.get(person.id) ?? -1] ?? null, false);
    this.#check();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearTimeout(this.#valveTimer);
    clearTimeout(this.#missingTimer);
    for (const player of this.players) clearTimeout(player.timer);
  }

  #player = (id: string) => this.players.find((player) => player.id === id);

  // --- People ---

  #add(person: Person, role: Role | null, connected: boolean): void {
    const { id, name, avatar } = person;
    const player: Player = { id, name, avatar, role, ready: false, online: true, voice: false, absent: false, threw: -Infinity };
    this.players.push(player);
    if (!connected) player.timer = setTimeout(() => {
      player.online = false;
      this.#giveUpOn(player);
    }, TIMING.arrive);
  }

  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    const old = this.#left.get(person.id) ?? null;
    const free = old && this.players.filter(({ role }) => role === old).length < PER_ROLE;
    this.#left.delete(person.id);
    this.#add(person, free ? old : null, connected);
    this.#check();
  }

  leave(id: string): void {
    const player = this.#player(id);
    if (!player) return;
    clearTimeout(player.timer);
    this.players.splice(this.players.indexOf(player), 1);
    this.#left.set(id, player.role);
    this.#check();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    clearTimeout(player.timer);
    player.online = online;
    if (online) player.absent = false;
    else {
      player.voice = false; // Their page joins again when it is back
      player.timer = setTimeout(() => this.#giveUpOn(player), TIMING.away);
    }
    this.#check();
  }

  rename({ id, name, avatar }: Person): void {
    const player = this.#player(id);
    if (!player) return;
    Object.assign(player, { name, avatar });
    this.#update();
  }

  #giveUpOn(player: Player): void {
    player.absent = true;
    this.#check();
  }

  #missing = (): Role[] => ROLES.filter((role) => !this.players.some((player) => player.role === role && !player.absent));

  /** After people changed: fills roles that nobody has, or stops the bomb until someone is there. */
  #check(): void {
    if (this.#closed) return;
    if (this.phase !== "end") {
      for (const role of this.#missing()) {
        if (this.players.filter((player) => player.role === role).length >= PER_ROLE) continue;
        const watcher = this.players.find((player) => !player.role && !player.absent);
        if (watcher) watcher.role = role;
      }
      if (this.#missing().length) {
        if (this.phase === "play") this.#prepare(); // Nobody can do it without them. It is not a boom.
        this.#missingTimer ??= setTimeout(() => this.#finish(false), TIMING.missing);
      } else {
        clearTimeout(this.#missingTimer);
        this.#missingTimer = undefined;
      }
    }
    this.#startIfReady();
    this.#update();
  }

  // --- Bombs ---

  #prepare(): void {
    clearTimeout(this.#timer);
    clearTimeout(this.#valveTimer);
    this.phase = "ready";
    this.bomb = undefined;
    for (const player of this.players) player.ready = false;
  }

  #startIfReady(): void {
    if (this.phase !== "ready" || this.#missing().length) return;
    if (this.players.some((player) => player.role && !player.absent && !player.ready)) return;
    this.phase = "play";
    this.#startedAt = this.#since = Date.now();
    this.bomb = new Bomb(kindsOf(this.#number), this.#since);
    this.#remaining = EXTRA + this.bomb.count * PACES[this.#deps.settings.pace] * 1000;
    this.#wind();
  }

  #clock = () => Math.max(0, this.#remaining - (Date.now() - this.#since) * rateOf(this.bomb!.strikes));

  #wind(): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#done("time"), this.#remaining / rateOf(this.bomb!.strikes));
    this.#watchValve();
  }

  #watchValve(): void {
    clearTimeout(this.#valveTimer);
    const ms = this.bomb!.burstsIn(Date.now());
    if (ms < Infinity) this.#valveTimer = setTimeout(() => this.#change((bomb, now) => (bomb.burst(now), true)), Math.max(0, ms));
  }

  #done(why: "defused" | "time" | "strikes"): void {
    clearTimeout(this.#timer);
    clearTimeout(this.#valveTimer);
    const defused = why === "defused";
    this.#result = { defused, why, left: why === "time" ? 0 : Math.round(this.#remaining) };
    this.#total.ms += Date.now() - this.#startedAt;
    this.#total.strikes += this.bomb!.strikes;
    if (!defused) this.#total.booms += 1;
    this.#doneAt = Date.now();
    this.phase = "after";
    this.#update();
  }

  #next(): void {
    if (Date.now() - this.#doneAt < PAUSE) return;
    if (this.phase === "end") return this.#deps.ended();
    if (this.phase !== "after") return;
    // After a boom, the same step comes again with another bomb.
    if (this.#result!.defused && this.#number >= this.#deps.settings.bombs) return this.#finish(true);
    if (this.#result!.defused) this.#number += 1;
    this.#prepare();
    this.#update();
  }

  #finish(complete: boolean): void {
    clearTimeout(this.#missingTimer);
    clearTimeout(this.#timer);
    this.phase = "end";
    this.#complete = complete;
    this.#doneAt = Date.now();
    if (complete) for (const { id, role } of this.players) if (role) this.#deps.won(id);
    this.#timer = setTimeout(() => this.#deps.ended(), TIMING.end);
    this.#update();
  }

  // --- What players do ---

  on(id: string, event: string, args: any[]): void {
    const player = this.#player(id);
    if (!player) return;
    if (event === "talk") return this.#talk(player, args[0] as Uint8Array);
    if (event === "voice") {
      const on = (args[0] as boolean) && this.#deps.settings.voice === "game";
      if (player.voice === on) return;
      player.voice = on;
      return this.#update();
    }
    if (!player.role) return;
    if (event === "next") return this.#next();
    if (event === "ready") {
      if (this.phase !== "ready") return;
      player.ready = args[0] as boolean;
      this.#startIfReady();
      return this.#update();
    }
    if (event === "pose") {
      const [pose, shape] = args as [Pose, number];
      return this.#tell(player, "pose", [id, pose, shape], [id, pose.slice(0, 2), 0]);
    }
    if (event === "gesture") return this.#tell(player, "gesture", [id, args[0]]);
    if (event === "duck") return this.#duck(player, args[0] as string);
    if (event === "act" && this.phase === "play" && player.role === "blind") {
      const [part, what, n] = args as [number, Action, number];
      this.#change((bomb, now) => bomb.act(part, what, n, now));
    }
  }

  /** Tells the others what someone does. Blind must not learn the answers from Mute's hands, so they get `less` or nothing. */
  #tell(from: Player, event: string, data: unknown, less?: unknown): void {
    for (const player of this.players) {
      if (player === from) continue;
      const hidden = this.phase === "play" && player.role === "blind" && from.role === "mute";
      if (!hidden || less) this.#deps.send(player.id, event, hidden ? less : data);
    }
  }

  /** Passes speech on. During a bomb only Blind and Deaf can be heard, and Deaf hears nobody. */
  #talk(from: Player, packet: Uint8Array): void {
    const play = this.phase === "play";
    if (!from.voice || (play && from.role !== "blind" && from.role !== "deaf")) return;
    if (!this.#talkLimiter.hit(from.id)) return;
    for (const player of this.players) {
      if (player === from || !player.voice || (play && player.role === "deaf")) continue;
      this.#deps.send(player.id, "talk", [from.id, packet], true);
    }
  }

  #duck(from: Player, to: string): void {
    const now = Date.now();
    const target = this.#player(to);
    if (!target?.role || target === from || now - from.threw < DUCK) return;
    from.threw = now;
    for (const player of this.players) this.#deps.send(player.id, "duck", [from.id, to]);
  }

  /** Changes the bomb, and sees what comes of it. */
  #change(change: (bomb: Bomb, now: number) => boolean): void {
    const bomb = this.bomb!;
    const now = Date.now();
    const [left, strikes] = [this.#clock(), bomb.strikes];
    if (!change(bomb, now)) return;
    const finished = bomb.solved === bomb.count;
    if (finished || bomb.strikes !== strikes) {
      this.#remaining = left;
      this.#since = now;
      if (finished) return this.#done("defused");
      if (bomb.strikes >= MAX_STRIKES) return this.#done("strikes");
      this.#wind();
    } else this.#watchValve();
    this.#update();
  }

  // --- What players get to see ---

  #update(): void {
    if (this.#closed) return;
    for (const { id } of [...this.players]) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const { phase, bomb } = this;
    const role = this.#player(you)?.role;
    const state: State = {
      you, phase, bomb: this.#number, bombs: this.#deps.settings.bombs,
      people: this.players.map(({ id, name, avatar, online, role, ready, voice }) => ({ id, name, avatar, online, role, ready, voice })),
      voice: this.#deps.settings.voice === "game",
      missing: phase === "end" ? [] : this.#missing(),
    };
    if (bomb && (phase === "play" || phase === "after")) Object.assign(state, { parts: bomb.count, solved: bomb.solved, strikes: bomb.strikes });
    if (bomb && phase === "play") {
      state.rate = rateOf(bomb.strikes);
      if (role === "blind") state.felt = bomb.felt();
      if (role === "deaf") state.seen = { parts: bomb.seen(Date.now()), left: Math.round(this.#clock()) };
      if (role === "mute") state.manual = bomb.manual;
    }
    if (phase === "after" && this.#result) state.result = this.#result;
    if (phase === "after" || phase === "end") state.total = { ...this.#total };
    if (phase === "end") state.complete = this.#complete;
    return state;
  }
}
