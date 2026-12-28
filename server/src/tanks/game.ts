import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { drive, settle, simulate, type Body, type Shot } from "./physics.ts";
import type { Aimed, Field, Moved, Phase, State } from "./protocol.ts";
import { SUPPLIES, WINDS, type TanksSettings } from "./settings.ts";
import { landscape, type Columns, type Terrain } from "./terrain.ts";
import { draw, type Weapon } from "./weapons.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 4000,
  /** One second of aiming. */
  second: 1000,
  /** Added to the length of the shots, so that slow pages see the end too. */
  after: 1100,
  end: 10_000,
  /** How long someone may be offline before nobody waits for them. */
  away: 10_000,
};
export type Timing = typeof TIMING;

export const MAX_TANKS = 12;
/** What one tank can drive in a turn, and with one message. */
const FUEL = 130;
const DRIVE = 4;
/** From this round on every tank loses health, so that no game goes on forever. */
export const RUST = 16;
const RUST_DAMAGE = 10;
const LOOKS = 4;

type Player = Person & { online: boolean; away: boolean; timer?: NodeJS.Timeout | undefined };
type Tank = Body & {
  crew: string[];
  gunner: string | null;
  team: number;
  max: number;
  ammo: Partial<Record<Weapon, number>>;
  fuel: number;
  angle: number;
  /** Where the barrel pointed when the turn began. */
  shown: number;
  power: number;
  weapon: Weapon;
  /** Has aimed this turn, so the shot counts even if time runs out. */
  aimed: boolean;
  locked: boolean;
  dealt: number;
};

export default class Game implements Playing {
  readonly #deps: Deps<TanksSettings>;
  readonly #timing: Timing;
  readonly #random: () => number;
  readonly #players = new Map<string, Player>();
  readonly #terrain: Terrain;
  readonly #first: Columns;
  readonly #look: number;
  /** In the order they take turns. */
  readonly tanks: Tank[];

  phase: Phase = "ready";
  #timer: NodeJS.Timeout | undefined;
  #endsAt = 0;
  #closed = false;
  round = 0;
  #turn = 0;
  /** Place of the current tank in the order. */
  #place = -1;
  #wind = 0;
  #winners: number[] = [];

  constructor(deps: Deps<TanksSettings>, timing: Timing, random: () => number = Math.random) {
    this.#deps = deps;
    this.#timing = timing;
    this.#random = random;
    for (const person of deps.people) this.#add(person, false);

    const crews = this.#crews();
    const { terrain, spots } = landscape(crews.length, random);
    this.#terrain = terrain;
    this.#look = Math.floor(random() * LOOKS);
    const { health, teams, weapons } = deps.settings;
    const sizes = crews.reduce<Record<number, number>>((all, { team }) => ({ ...all, [team]: (all[team] ?? 0) + 1 }), {});
    const largest = Math.max(...Object.values(sizes));
    const ammo: Tank["ammo"] = {};
    for (const weapon of draw(SUPPLIES[weapons][0], ammo, random)) ammo[weapon] = (ammo[weapon] ?? 0) + 1;
    // Two teams face each other, everyone else is mixed
    const places = teams === 2 ? spots : this.#shuffled(spots);
    if (teams === 2 && random() < 0.5) places.reverse();
    const byTeam = [...crews.keys()].sort((a, b) => (teams === 2 ? crews[a]!.team - crews[b]!.team : 0));
    this.tanks = crews.map(({ team, crew }, id) => {
      // A team with fewer tanks gets the same health in total
      const max = teams ? Math.round((health * largest) / sizes[team]!) : health;
      const tank: Tank = {
        id, crew, gunner: crew[0] ?? null, team, side: teams ? team : id, max, hp: max, shield: 0,
        x: places[byTeam.indexOf(id)]!, y: 0, ammo: { ...ammo }, fuel: FUEL, angle: 90, shown: 90, power: 60, weapon: "shell",
        aimed: false, locked: false, dealt: 0,
      };
      tank.y = terrain.ground(tank.x, terrain.height * 0.36);
      settle(terrain, tank);
      tank.angle = tank.shown = tank.x < terrain.width / 2 ? 60 : 120;
      return tank;
    });
    this.#first = terrain.columns();
    this.#enter("ready", timing.ready, () => this.#nextTurn());
    this.#update();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    for (const { timer } of this.#players.values()) clearTimeout(timer);
  }

  #shuffled<T>(items: readonly T[]): T[] {
    return items.map((item) => ({ item, order: this.#random() })).sort((a, b) => a.order - b.order).map(({ item }) => item);
  }

  /** Who sits in which tank. With more than twelve people some share one and take turns. Teams alternate in the order. */
  #crews(): { team: number; crew: string[] }[] {
    const people = this.#shuffled([...this.#players.keys()]);
    const teams = this.#deps.settings.teams;
    if (!teams) {
      const crews = Array.from({ length: Math.min(MAX_TANKS, people.length) }, () => ({ team: -1, crew: [] as string[] }));
      people.forEach((id, i) => crews[i % crews.length]!.crew.push(id));
      return crews;
    }
    const sides = Array.from({ length: teams }, (_, team) => people.filter((id) => this.#deps.teams.get(id) === team));
    const most = Math.floor(MAX_TANKS / sides.filter((side) => side.length).length);
    const tanks = sides.flatMap((side, team) => {
      const crews = Array.from({ length: Math.min(most, side.length) }, () => ({ team, crew: [] as string[] }));
      side.forEach((id, i) => crews[i % crews.length]!.crew.push(id));
      return crews.map((crew, i) => ({ ...crew, order: i + team / teams }));
    });
    return tanks.sort((a, b) => a.order - b.order).map(({ team, crew }) => ({ team, crew }));
  }

  // --- People ---

  #add({ id, name, avatar }: Person, connected: boolean): void {
    const player: Player = { id, name, avatar, online: connected, away: false };
    this.#players.set(id, player);
    if (!connected) this.#waitFor(player);
  }
  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    player.timer = setTimeout(() => {
      player.away = true;
      this.#checkLocked();
    }, this.#timing.away);
  }

  /** Whoever comes during a game watches it. */
  join(person: Person, connected: boolean): void {
    if (this.#players.has(person.id)) return this.rename(person);
    this.#add(person, connected);
    if (connected) this.#sendField(person.id);
    this.#update();
  }
  rename({ id, name, avatar }: Person): void {
    const player = this.#players.get(id);
    if (!player) return;
    Object.assign(player, { name, avatar });
    this.#update();
  }
  leave(id: string): void {
    const player = this.#players.get(id);
    if (!player) return;
    clearTimeout(player.timer);
    this.#players.delete(id);
    const tank = this.#tankOf(id);
    if (tank) {
      tank.crew = tank.crew.filter((other) => other !== id);
      if (!tank.crew.length) tank.hp = 0;
      else if (tank.gunner === id) tank.gunner = this.#gunner(tank);
      // During a flight the next turn finds out by itself
      if (this.phase === "ready" || this.phase === "aim") {
        if (this.#over()) this.#finish();
        else if (this.phase === "aim" && !this.#deps.settings.together && !tank.hp && this.tanks[this.#place] === tank) return this.#nextTurn();
        else this.#checkLocked();
      }
    }
    this.#update();
  }
  setOnline(id: string, online: boolean): void {
    const player = this.#players.get(id);
    if (!player) return;
    player.online = online;
    clearTimeout(player.timer);
    if (online) {
      player.away = false;
      this.#sendField(id);
    } else this.#waitFor(player);
    this.#update();
  }

  #tankOf = (id: string) => this.tanks.find(({ crew }) => crew.includes(id));
  #alive = () => this.tanks.filter(({ hp }) => hp > 0);
  #over = () => new Set(this.#alive().map(({ side }) => side)).size < 2;
  #present = (id: string | null) => id !== null && this.#players.get(id)?.away === false;
  /** The crew takes turns, without those who are away. */
  #gunner({ crew }: Tank): string | null {
    const here = crew.filter(this.#present);
    const from = here.length ? here : crew;
    return from[Math.max(0, this.round - 1) % from.length] ?? null;
  }

  // --- Turns ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#endsAt = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
  }

  #nextTurn(): void {
    if (this.#over()) return this.#finish();
    const { together, seconds, wind } = this.#deps.settings;
    if (together) this.#nextRound();
    else this.#nextTank();
    if (this.#over()) return this.#finish();
    this.#turn++;
    this.#wind = WINDS[wind] ? Math.round((this.#random() * 2 - 1) * 100) : 0;
    for (const tank of this.tanks) {
      tank.gunner = tank.hp ? this.#gunner(tank) : null;
      Object.assign(tank, { fuel: FUEL, shown: tank.angle, aimed: false, locked: false });
    }
    this.#enter("aim", seconds * this.#timing.second, () => this.#fire());
    this.#update();
  }
  /** Finds who is next. Those who are away only get a turn if everyone is. */
  #nextTank(): void {
    const count = this.tanks.length;
    const order = Array.from({ length: count }, (_, i) => (this.#place + 1 + i) % count).filter((i) => this.tanks[i]!.hp > 0);
    const next = order.find((i) => this.tanks[i]!.crew.some(this.#present)) ?? order[0]!;
    if (next <= this.#place || !this.round) {
      this.#nextRound();
      if (!this.tanks[next]!.hp) {
        // Rust got it first
        this.#place = next;
        if (!this.#over()) this.#nextTank();
        return;
      }
    }
    this.#place = next;
  }
  #nextRound(): void {
    this.round++;
    const [, every] = SUPPLIES[this.#deps.settings.weapons];
    if (every && this.round > 1 && (this.round - 1) % every === 0) {
      // The same for everyone, so that luck does not decide
      const owned = this.#alive().reduce<Tank["ammo"]>((all, { ammo }) => ({ ...all, ...ammo }), {});
      const [weapon] = draw(1, owned, this.#random);
      for (const { ammo } of this.tanks) ammo[weapon!] = (ammo[weapon!] ?? 0) + 1;
    }
    if (this.round < RUST) return;
    // The strongest stay, or everybody could rust away at once
    const best = Math.max(...this.#alive().map(({ hp }) => hp));
    for (const tank of this.#alive()) tank.hp = Math.max(tank.hp === best ? 1 : 0, tank.hp - RUST_DAMAGE);
  }

  /** The tank someone may use right now. */
  #active(id: string): Tank | undefined {
    if (this.phase !== "aim") return;
    const tank = this.#tankOf(id);
    if (!tank || !tank.hp || tank.locked || tank.gunner !== id) return;
    if (!this.#deps.settings.together && this.tanks[this.#place] !== tank) return;
    return tank;
  }

  on(id: string, event: string, args: any[]): void {
    const tank = this.#active(id);
    if (!tank) return;
    if (event === "drive") return this.#drive(tank, args[0]);
    const [angle, power, weapon] = args as [number, number, Weapon];
    if (weapon !== "shell" && !tank.ammo[weapon]) return;
    Object.assign(tank, { angle: ((Math.round(angle) % 360) + 360) % 360, power: Math.round(power), weapon, aimed: true });
    if (!this.#deps.settings.together) {
      const aimed: Aimed = { tank: tank.id, angle: tank.angle };
      for (const other of this.#players.keys()) if (other !== id) this.#deps.send(other, "aimed", aimed);
    }
    if (event !== "fire") return;
    tank.locked = true;
    if (!this.#checkLocked()) this.#update();
  }
  #drive(tank: Tank, direction: number): void {
    const { moved, damage } = drive(this.#terrain, tank, direction, Math.min(DRIVE, tank.fuel));
    if (!moved) return;
    tank.fuel -= moved;
    // Driving off a cliff hurts, but nobody ends their own game this way
    tank.hp = Math.max(1, tank.hp - damage);
    const { id, x, y, hp, fuel } = tank;
    const data: Moved = { tank: id, x, y, hp, fuel };
    for (const other of this.#players.keys()) this.#deps.send(other, "moved", data);
  }

  /** Fires early once nobody is left to wait for. */
  #checkLocked(): boolean {
    if (this.phase !== "aim") return false;
    const waiting = this.#deps.settings.together ? this.#alive() : [this.tanks[this.#place]!];
    if (waiting.some((tank) => !tank.locked && this.#present(tank.gunner))) return false;
    // Nobody is there at all: the time runs, so that they can come back
    if (!waiting.some(({ locked }) => locked) && !this.#alive().some(({ crew }) => crew.some(this.#present))) return false;
    this.#fire();
    return true;
  }

  #fire(): void {
    const shots: Shot[] = [];
    for (const tank of this.#deps.settings.together ? this.#alive() : [this.tanks[this.#place]!]) {
      if (!tank.hp || !tank.aimed) continue;
      shots.push({ tank: tank.id, weapon: tank.weapon, angle: tank.angle, power: tank.power });
      if (tank.weapon !== "shell" && !(tank.ammo[tank.weapon] = tank.ammo[tank.weapon]! - 1)) delete tank.ammo[tank.weapon];
    }
    if (!shots.length) return this.#nextTurn();
    const result = simulate(this.#terrain, this.#alive(), shots, (this.#wind / 100) * WINDS[this.#deps.settings.wind]);
    for (const { tank, by, damage } of result.hits) {
      const [from, to] = [this.tanks[by], this.tanks[tank]!];
      if (from && from.side !== to.side) from.dealt += damage;
    }
    for (const tank of this.tanks) if (!tank.ammo[tank.weapon]) tank.weapon = "shell";
    this.#enter("fly", result.ms + this.#timing.after, () => this.#nextTurn());
    if (this.#closed) return;
    for (const id of this.#players.keys()) this.#deps.send(id, "shots", result);
    this.#update();
  }

  #finish(): void {
    if (this.phase === "end") return;
    const side = this.#alive()[0]?.side;
    const winners = this.tanks.filter((tank) => tank.side === side && tank.crew.length);
    this.#winners = winners.map(({ id }) => id);
    for (const id of winners.flatMap(({ crew }) => crew)) this.#deps.won(id);
    this.#enter("end", this.#timing.end, () => this.#deps.ended());
    this.#update();
  }

  // --- What players get to see ---

  #sendField(id: string): void {
    const { width, height } = this.#terrain;
    const field: Field = { width, height, look: this.#look, first: this.#first, now: this.#terrain.columns() };
    this.#deps.send(id, "field", field);
  }
  #update(): void {
    if (this.#closed) return;
    for (const id of this.#players.keys()) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const { together, teams, wind } = this.#deps.settings;
    const mine = this.#tankOf(you);
    const current = !together && this.phase !== "ready" ? this.tanks[this.#place] : undefined;
    // While everyone aims, a barrel would give the shot away. The others see the last one.
    const angle = (tank: Tank) => (tank === mine || tank === current || this.phase !== "aim" ? tank.angle : tank.shown);
    return {
      you, phase: this.phase, together, teams, round: this.round, turn: this.#turn, rust: RUST, wind: this.#wind, windForce: WINDS[wind],
      left: Math.max(0, this.#endsAt - Date.now()),
      players: [...this.#players.values()].map(({ id, name, avatar, online }) => ({ id, name, avatar, online, wins: this.#deps.wins(id) })),
      tanks: this.tanks.map((tank) => {
        const { id, crew, gunner, team, x, y, hp, max, shield, locked, dealt } = tank;
        return { id, crew, gunner, team, x, y, hp, max, shield, angle: angle(tank), locked, dealt };
      }),
      current: current?.id ?? null,
      ...(mine && {
        mine: { tank: mine.id, ammo: mine.ammo, fuel: mine.fuel, power: mine.power, weapon: mine.weapon, active: this.#active(you) === mine },
      }),
      ...(this.phase === "end" && { winners: this.#winners }),
    };
  }
}
