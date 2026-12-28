import { randomInt } from "node:crypto";
import { createLayout, edgeVertices, hexVertices, type Layout } from "../../public/assets/cloudstead-geometry.js";
import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { makeBoard, shuffled, type Random } from "./board.ts";
import {
  BONUS, BREEZES, COSTS, GOODS, HOLD, SUPPLY,
  type Board, type Charm, type Good, type Goods, type Kind, type Move, type Offer, type Phase, type Result, type State,
} from "./protocol.ts";
import type { CloudsteadSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 6000,
  /** One second of the time for a turn. */
  second: 1000,
  setup: 45_000,
  roll: 20_000,
  storm: 30_000,
  /** The least time left for a turn after the storm was moved. */
  rest: 15_000,
  /** Every step of someone who is offline, or who let the last ones run out. */
  offline: 2500,
  asleep: 8000,
  end: 20_000,
  /** How long someone may be offline before their turns are skipped. */
  away: 60_000,
};
export type Timing = typeof TIMING;
export const PLAYERS = 6;
const DECK: Record<Charm, number> = { kites: 4, gust: 4, echo: 4, rod: 8, star: 4 };
const MOVES = 60;

type Player = Person & {
  online: boolean;
  seat: number;
  goods: Goods;
  charms: { charm: Charm; turn: number }[];
  breezes: number;
  played: number;
  /** Steps in a row that ran out. */
  slept: number;
  gone: boolean;
  away?: NodeJS.Timeout | undefined;
};
type News = Move extends infer M ? (M extends Move ? Omit<M, "n"> : never) : never;

const none = (): Goods => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
const total = (goods: Goods) => GOODS.reduce((sum, good) => sum + goods[good], 0);
const has = (goods: Goods, cost: Partial<Goods>) => GOODS.every((good) => goods[good] >= (cost[good] ?? 0));
const change = (goods: Goods, by: Partial<Goods>, sign: 1 | -1) => {
  for (const good of GOODS) goods[good] += sign * (by[good] ?? 0);
};

export default class Game implements Playing {
  /** Everyone, those who play first and in the order of their turns. */
  readonly #players: Player[] = [];
  readonly #deps: Deps<CloudsteadSettings>;
  readonly #rules: CloudsteadSettings;
  readonly #timing: Timing;
  readonly #random: Random;
  readonly #board: Board;
  readonly #layout: Layout;
  /** The isles around each vertex, by index. */
  readonly #isles = new Map<string, number[]>();

  #phase: Phase = "ready";
  #timer: NodeJS.Timeout | undefined;
  #closed = false;
  #endsAt = 0;
  #total = 0;
  #turn = 0;
  #holder: Player | undefined;
  /** Who still places a house and a bridge, and the house that has no bridge yet. */
  #setup: Player[] = [];
  #fresh: string | undefined;
  #dice: [number, number] | null = null;
  #storm: number;
  /** Where the turn goes on after the storm was moved. */
  #resume: { phase: "roll" | "build"; left: number } | undefined;
  #buildings = new Map<string, { id: string; kind: "house" | "city" }>();
  #bridges = new Map<string, string>();
  #explorer: string | null = null;
  #charmer: string | null = null;
  #offers: Offer[] = [];
  #deck: Charm[];
  #free = 0;
  #charmed = false;
  #moves: Move[] = [];
  #count = 0;
  #results: Result[] | undefined;

  constructor(deps: Deps<CloudsteadSettings>, timing: Timing, random: Random = randomInt) {
    this.#deps = deps;
    this.#rules = deps.settings;
    this.#timing = timing;
    this.#random = random;
    shuffled(deps.people, random).forEach((person, i) => this.#add(person, false, i < PLAYERS ? i : -1));
    const seated = this.#seated();
    this.#board = makeBoard(this.#rules.map, seated.length, random);
    this.#layout = createLayout(this.#board.isles.map(({ q, r }) => [q, r]));
    for (const vertex of this.#layout.vertices) this.#isles.set(vertex, []);
    this.#board.isles.forEach(({ q, r }, i) => hexVertices(q, r).forEach((vertex) => this.#isles.get(vertex)!.push(i)));
    this.#storm = this.#board.isles.findIndex((isle) => !isle.good);
    this.#deck = shuffled((Object.keys(DECK) as Charm[]).flatMap((charm) => Array<Charm>(DECK[charm]).fill(charm)), random);
    // The last one places twice in a row, then it goes back
    this.#setup = [...seated, ...seated.toReversed()];
    this.#enter("ready", timing.ready, () => {
      this.#nextSetup();
      this.#update();
    });
    this.#update();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    for (const player of this.#players) clearTimeout(player.away);
  }

  #player = (id: string | null) => this.#players.find((player) => player.id === id);
  #seated = () => this.#players.filter((player) => player.seat >= 0);
  #active = () => this.#seated().filter((player) => !player.gone);

  // --- People ---

  #add({ id, name, avatar }: Person, online: boolean, seat: number): void {
    const player: Player = { id, name, avatar, online, seat, goods: none(), charms: [], breezes: 0, played: 0, slept: 0, gone: false };
    this.#players.push(player);
    if (!online) this.#waitFor(player);
  }

  #waitFor(player: Player): void {
    clearTimeout(player.away);
    player.away = setTimeout(() => {
      this.#drop(player);
      this.#update();
    }, this.#timing.away);
  }

  /** Who comes during the game watches it. Who was in it and left plays on. */
  join(person: Person, connected: boolean): void {
    const player = this.#player(person.id);
    if (!player) {
      this.#add(person, connected, -1);
      return this.#update();
    }
    player.gone = false;
    this.rename(person);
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
    clearTimeout(player.away);
    player.online = false;
    if (player.seat < 0) this.#players.splice(this.#players.indexOf(player), 1);
    else this.#drop(player);
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    const back = online && !player.online;
    player.online = online;
    clearTimeout(player.away);
    if (!online) this.#waitFor(player);
    else player.gone = false;
    // Their turn was cut short because they were not there
    if (back && this.#holder === player && this.#total === this.#timing.offline) this.#restart();
    this.#update();
  }

  /** Someone does not play on. What they have built stays. */
  #drop(player: Player): void {
    if (player.seat < 0 || player.gone) return;
    player.gone = true;
    this.#offers = this.#offers.filter((offer) => offer.from !== player.id);
    for (const offer of this.#offers) offer.yes = offer.yes.filter((id) => id !== player.id);
    if (this.#phase === "end") return;
    if (this.#active().length < 2) this.#finish(this.#active()[0]);
    else if (this.#holder === player) this.#phase === "setup" ? this.#skipSetup() : this.#next();
  }

  // --- Time ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.#phase = phase;
    this.#total = ms;
    this.#endsAt = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
  }

  /** A step of the holder. `late` does it for them if they take too long. */
  #step(phase: Phase, ms: number, late: (player: Player) => void): void {
    const player = this.#holder!;
    const { offline, asleep } = this.#timing;
    this.#enter(phase, !player.online ? Math.min(ms, offline) : player.slept > 1 ? Math.min(ms, asleep) : ms, () => {
      player.slept += 1;
      late(player);
      this.#update();
    });
  }

  /** Gives the holder the full time for the step they are at. */
  #restart(): void {
    if (this.#phase === "setup") this.#startSetup();
    else if (this.#phase === "roll") this.#startRoll();
    else if (this.#phase === "storm") this.#startStorm();
    else if (this.#phase === "build") this.#startBuild();
  }

  #pick = <T>(items: readonly T[]): T | undefined => (items.length ? items[this.#random(items.length)] : undefined);

  // --- The first houses ---

  #nextSetup(): void {
    this.#fresh = undefined;
    this.#holder = this.#setup.shift();
    if (!this.#holder) return this.#next();
    if (this.#holder.gone) return this.#nextSetup();
    this.#startSetup();
  }
  #startSetup(): void {
    this.#step("setup", this.#timing.setup, () => this.#skipSetup());
  }
  /** Places what is missing at random, so that everyone has their two houses. */
  #skipSetup(): void {
    const player = this.#holder!;
    if (!this.#fresh) {
      // At least somewhere with as many isles as possible
      const spots = this.#houseSpots(player);
      const most = Math.max(...spots.map((vertex) => this.#isles.get(vertex)!.length));
      const spot = this.#pick(spots.filter((vertex) => this.#isles.get(vertex)!.length === most));
      if (!spot) return this.#nextSetup();
      this.#place(player, "house", spot);
    }
    const edge = this.#pick(this.#bridgeSpots(player));
    edge ? this.#place(player, "bridge", edge) : this.#nextSetup();
  }

  // --- Turns ---

  #next(): void {
    const seated = this.#seated();
    const from = this.#turn ? seated.indexOf(this.#holder!) : -1;
    for (let i = 1; i <= seated.length; i++) {
      const player = seated[(from + i + seated.length) % seated.length]!;
      if (player.gone) continue;
      this.#holder = player;
      break;
    }
    this.#turn += 1;
    this.#dice = null;
    this.#offers = [];
    this.#free = 0;
    this.#charmed = false;
    this.#resume = undefined;
    this.#say({ type: "turn", id: this.#holder!.id });
    if (!this.#won()) this.#startRoll();
  }

  #startRoll(): void {
    this.#step("roll", this.#timing.roll, () => this.#roll());
  }
  #startBuild(ms = this.#rules.seconds * this.#timing.second): void {
    this.#step("build", ms, () => this.#next());
  }

  #roll(): void {
    const player = this.#holder!;
    const dice: [number, number] = [this.#random(6) + 1, this.#random(6) + 1];
    this.#dice = dice;
    const sum = dice[0] + dice[1];
    const gains: (Move & { type: "roll" })["gains"] = [];
    this.#board.isles.forEach(({ number, good }, isle) => {
      if (number !== sum || !good || isle === this.#storm) return;
      for (const [vertex, { id, kind }] of this.#buildings) {
        if (!this.#isles.get(vertex)!.includes(isle)) continue;
        const count = kind === "city" ? 2 : 1;
        this.#player(id)!.goods[good] += count;
        gains.push({ id, isle, good, count });
      }
    });
    const breezes: string[] = [];
    if (sum !== 7 && this.#rules.breezes) for (const one of this.#active()) {
      if (gains.some((gain) => gain.id === one.id)) continue;
      one.breezes += 1;
      breezes.push(one.id);
    }
    this.#say({ type: "roll", id: player.id, dice, gains, breezes });
    if (sum !== 7) return this.#startBuild();
    for (const one of this.#seated()) {
      const lost = total(one.goods) - HOLD;
      if (lost <= 0) continue;
      for (let i = 0; i < lost; i++) one.goods[this.#anyGood(one)!] -= 1;
      this.#say({ type: "blown", id: one.id, count: lost });
    }
    this.#resume = { phase: "build", left: this.#rules.seconds * this.#timing.second };
    this.#startStorm();
  }

  /** One of someone's goods. What they have more of is more likely. */
  #anyGood = (player: Player) => this.#pick(GOODS.flatMap((good) => Array<Good>(player.goods[good]).fill(good)));

  #startStorm(): void {
    this.#step("storm", this.#timing.storm, (player) => {
      const isle = this.#pick(this.#stormSpots())!;
      this.#moveStorm(player, isle, this.#pick(this.#victims(player, isle)) ?? null);
    });
  }
  #stormSpots = () => this.#board.isles.flatMap((_, i) => (i === this.#storm ? [] : [i]));
  #victims(player: Player, isle: number): string[] {
    const ids = [...this.#buildings].filter(([vertex]) => this.#isles.get(vertex)!.includes(isle)).map(([, { id }]) => id);
    return [...new Set(ids)].filter((id) => id !== player.id && total(this.#player(id)!.goods) > 0);
  }
  #moveStorm(player: Player, isle: number, wanted: string | null): void {
    if (!this.#stormSpots().includes(isle)) return;
    const victims = this.#victims(player, isle);
    const victim = victims.length === 1 ? victims[0]! : wanted;
    if (victims.length && (!victim || !victims.includes(victim))) return;
    this.#storm = isle;
    if (victims.length) {
      const good = this.#anyGood(this.#player(victim)!)!;
      this.#player(victim)!.goods[good] -= 1;
      player.goods[good] += 1;
    }
    this.#say({ type: "storm", id: player.id, isle, victim: victims.length ? victim : null });
    const { phase, left } = this.#resume!;
    this.#resume = undefined;
    phase === "roll" ? this.#startRoll() : this.#startBuild(left);
  }

  // --- Building ---

  #built = (player: Player, kind: Kind) => (kind === "bridge"
    ? [...this.#bridges.values()].filter((id) => id === player.id).length
    : [...this.#buildings.values()].filter((one) => one.id === player.id && one.kind === kind).length);
  #edgesAt = (vertex: string) => this.#layout.vertexEdges.get(vertex)!;

  #houseSpots(player: Player): string[] {
    return this.#layout.vertices.filter((vertex) => !this.#buildings.has(vertex)
      && !this.#edgesAt(vertex).some((edge) => edgeVertices(edge).some((other) => this.#buildings.has(other)))
      && (this.#phase === "setup" || this.#edgesAt(vertex).some((edge) => this.#bridges.get(edge) === player.id)));
  }
  #bridgeSpots(player: Player): string[] {
    if (this.#phase === "setup") return this.#fresh ? this.#edgesAt(this.#fresh).filter((edge) => !this.#bridges.has(edge)) : [];
    // A bridge goes on from your own house or bridge, but not through someone else's house
    return this.#layout.edges.filter((edge) => !this.#bridges.has(edge) && edgeVertices(edge).some((vertex) => {
      const building = this.#buildings.get(vertex);
      return building ? building.id === player.id : this.#edgesAt(vertex).some((other) => this.#bridges.get(other) === player.id);
    }));
  }
  #spots(player: Player, kind: Kind): string[] {
    if (this.#holder !== player) return [];
    if (this.#phase === "setup") return kind === "house" ? (this.#fresh ? [] : this.#houseSpots(player)) : kind === "bridge" ? this.#bridgeSpots(player) : [];
    if (this.#phase !== "build" || this.#built(player, kind) >= SUPPLY[kind]) return [];
    if (!(kind === "bridge" && this.#free) && !has(player.goods, COSTS[kind])) return [];
    if (kind === "bridge") return this.#bridgeSpots(player);
    if (kind === "house") return this.#houseSpots(player);
    return [...this.#buildings].flatMap(([vertex, one]) => (one.id === player.id && one.kind === "house" ? [vertex] : []));
  }

  #place(player: Player, kind: Kind, spot: string): void {
    if (!this.#spots(player, kind).includes(spot)) return;
    const setup = this.#phase === "setup";
    if (kind === "bridge" && this.#free) this.#free -= 1;
    else if (!setup) change(player.goods, COSTS[kind], -1);
    if (kind === "bridge") this.#bridges.set(spot, player.id);
    else this.#buildings.set(spot, { id: player.id, kind });
    this.#say({ type: "place", id: player.id, kind, spot });
    if (setup) {
      if (kind === "bridge") return this.#nextSetup();
      this.#fresh = spot;
      if (this.#built(player, "house") === 2) {
        const gains = this.#isles.get(spot)!.flatMap((isle) => {
          const { good } = this.#board.isles[isle]!;
          return good ? [{ isle, good }] : [];
        });
        for (const { good } of gains) player.goods[good] += 1;
        this.#say({ type: "start", id: player.id, gains });
      }
      return this.#startSetup();
    }
    if (this.#free && !this.#bridgeSpots(player).length) this.#free = 0;
    const reached = this.#reach(player);
    if (reached >= BONUS.explorer && this.#explorer !== player.id && (!this.#explorer || reached > this.#reach(this.#player(this.#explorer)!))) {
      this.#explorer = player.id;
      this.#say({ type: "bonus", id: player.id, bonus: "explorer" });
    }
    this.#won();
  }

  /** How many different isles someone's houses and cities touch. */
  #reach = (player: Player) => new Set([...this.#buildings].flatMap(([vertex, { id }]) => (id === player.id ? this.#isles.get(vertex)! : []))).size;

  // --- Trading ---

  #rates(player: Player): Goods {
    const rates: Goods = { wood: 4, brick: 4, wool: 4, grain: 4, ore: 4 };
    for (const { edge, good } of this.#board.docks) {
      if (!edgeVertices(edge).some((vertex) => this.#buildings.get(vertex)?.id === player.id)) continue;
      if (good) rates[good] = 2;
      else for (const one of GOODS) rates[one] = Math.min(rates[one], 3);
    }
    return rates;
  }

  #offer(player: Player, give: Goods, want: Goods): void {
    if (!total(give) || !total(want) || !has(player.goods, give) || GOODS.some((good) => give[good] && want[good])) return;
    this.#offers = [...this.#offers.filter((offer) => offer.from !== player.id), { from: player.id, give, want, yes: [], no: [] }];
  }

  #answer(player: Player, yes: boolean): void {
    const offer = this.#offers.find((one) => one.from === this.#holder!.id);
    if (!offer || player === this.#holder || (yes && !has(player.goods, offer.want))) return;
    offer.yes = offer.yes.filter((id) => id !== player.id);
    offer.no = offer.no.filter((id) => id !== player.id);
    (yes ? offer.yes : offer.no).push(player.id);
  }

  #deal(player: Player, id: string): void {
    const other = this.#player(id);
    if (!other || other === player) return;
    const mine = this.#offers.find((offer) => offer.from === player.id && offer.yes.includes(id));
    const theirs = this.#offers.find((offer) => offer.from === id);
    // Their own offer comes first, since that is what the holder sees next to their name
    const offer = theirs ?? mine;
    if (!offer) return;
    this.#exchange(player, other, offer);
  }
  #exchange(player: Player, other: Player, offer: Offer): void {
    const [give, want] = offer.from === player.id ? [offer.give, offer.want] : [offer.want, offer.give];
    if (!has(player.goods, give) || !has(other.goods, want)) return;
    change(player.goods, give, -1);
    change(other.goods, give, 1);
    change(other.goods, want, -1);
    change(player.goods, want, 1);
    this.#offers = this.#offers.filter((one) => one !== offer);
    this.#say({ type: "deal", id: player.id, other: other.id, give, want });
  }

  /** Offers and answers that someone can no longer pay for disappear. */
  #tidy(): void {
    this.#offers = this.#offers.filter((offer) => has(this.#player(offer.from)!.goods, offer.give));
    for (const offer of this.#offers) offer.yes = offer.yes.filter((id) => has(this.#player(id)!.goods, offer.want));
  }

  // --- Charms ---

  #usable({ charm, turn }: Player["charms"][number], player: Player): boolean {
    if (this.#holder !== player || this.#charmed || turn === this.#turn || charm === "star") return false;
    if (this.#phase === "roll") return charm === "rod";
    if (this.#phase !== "build") return false;
    return charm !== "kites" || (this.#built(player, "bridge") < SUPPLY.bridge && this.#bridgeSpots(player).length > 0);
  }

  #use(player: Player, charm: Charm, goods: Good[]): void {
    const card = player.charms.find((one) => one.charm === charm && this.#usable(one, player));
    if (!card || goods.length !== ({ gust: 2, echo: 1 } as Partial<Record<Charm, number>>)[charm]! && (charm === "gust" || charm === "echo")) return;
    player.charms.splice(player.charms.indexOf(card), 1);
    player.played += 1;
    this.#charmed = true;
    let count = 0;
    if (charm === "gust") for (const good of goods) player.goods[good] += 1;
    if (charm === "echo") for (const one of this.#seated()) {
      if (one === player || !one.goods[goods[0]!]) continue;
      one.goods[goods[0]!] -= 1;
      player.goods[goods[0]!] += 1;
      count += 1;
    }
    if (charm === "kites") this.#free = Math.min(2, SUPPLY.bridge - this.#built(player, "bridge"));
    this.#say({ type: "use", id: player.id, charm, goods: charm === "gust" || charm === "echo" ? goods : [], ...(charm === "echo" && { count }) });
    if (player.played >= BONUS.charmer && this.#charmer !== player.id && (!this.#charmer || player.played > this.#player(this.#charmer)!.played)) {
      this.#charmer = player.id;
      this.#say({ type: "bonus", id: player.id, bonus: "charmer" });
    }
    if (this.#won()) return;
    if (charm === "rod") {
      this.#resume = { phase: this.#phase as "roll" | "build", left: Math.max(this.#endsAt - Date.now(), this.#timing.rest) };
      this.#startStorm();
    }
  }

  // --- The end ---

  /** Stars everyone can see. */
  #stars = (player: Player) => this.#built(player, "house") + 2 * this.#built(player, "city")
    + (this.#explorer === player.id ? BONUS.stars : 0) + (this.#charmer === player.id ? BONUS.stars : 0);
  #hidden = (player: Player) => player.charms.filter(({ charm }) => charm === "star").length;
  #all = (player: Player) => this.#stars(player) + this.#hidden(player);

  /** Only whoever's turn it is can win. */
  #won(): boolean {
    if (this.#all(this.#holder!) < this.#rules.target) return false;
    this.#finish(this.#holder);
    return true;
  }

  #finish(winner?: Player): void {
    const order = this.#seated().sort((a, b) => Number(b === winner) - Number(a === winner) || this.#all(b) - this.#all(a));
    const others = order.filter((one) => one !== winner);
    this.#results = order.map((player) => {
      const { id, name, avatar, seat } = player;
      const place = player === winner ? 1 : others.findIndex((one) => this.#all(one) === this.#all(player)) + (winner ? 2 : 1);
      const bonuses = (Number(this.#explorer === id) + Number(this.#charmer === id)) * BONUS.stars;
      return { id, name, avatar, seat, place, stars: this.#all(player), houses: this.#built(player, "house"), cities: this.#built(player, "city"), charms: this.#hidden(player), bonuses };
    });
    this.#holder = undefined;
    this.#offers = [];
    if (winner) this.#deps.won(winner.id);
    this.#enter("end", this.#timing.end, () => this.#deps.ended());
  }

  // --- Messages ---

  on(id: string, event: string, args: any[]): void {
    const player = this.#player(id);
    if (!player || player.seat < 0 || player.gone) return;
    const mine = this.#holder === player;
    const building = mine && this.#phase === "build";
    if (mine) player.slept = 0;
    if (event === "place" && mine) this.#place(player, args[0], args[1]);
    else if (event === "roll" && mine && this.#phase === "roll") this.#roll();
    else if (event === "storm" && mine && this.#phase === "storm") this.#moveStorm(player, args[0], args[1]);
    else if (event === "offer" && this.#phase === "build") this.#offer(player, args[0], args[1]);
    else if (event === "withdraw") this.#offers = this.#offers.filter((offer) => offer.from !== id);
    else if (event === "answer" && this.#phase === "build") this.#answer(player, args[0]);
    else if (event === "deal" && building) this.#deal(player, args[0]);
    else if (event === "decline" && building) this.#offers = this.#offers.filter((offer) => offer.from !== args[0] || offer.from === id);
    else if (event === "swap" && building) {
      const [give, want] = args as [Good, Good];
      const count = this.#rates(player)[give];
      if (give === want || player.goods[give] < count) return;
      player.goods[give] -= count;
      player.goods[want] += 1;
      this.#say({ type: "swap", id, give, count, want });
    } else if (event === "breeze" && building && player.breezes >= BREEZES) {
      player.breezes -= BREEZES;
      player.goods[args[0] as Good] += 1;
      this.#say({ type: "breeze", id, good: args[0] });
    } else if (event === "buy" && building && this.#deck.length && has(player.goods, COSTS.charm)) {
      change(player.goods, COSTS.charm, -1);
      player.charms.push({ charm: this.#deck.pop()!, turn: this.#turn });
      this.#say({ type: "buy", id });
      this.#won();
    } else if (event === "use") this.#use(player, args[0], args[1]);
    else if (event === "end" && building) this.#next();
    else return;
    this.#update();
  }

  #say(move: News): void {
    this.#moves.push({ ...move, n: ++this.#count } as Move);
    if (this.#moves.length > MOVES) this.#moves.shift();
  }

  #update(): void {
    if (this.#closed) return;
    this.#tidy();
    for (const { id, online } of this.#players) if (online) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const me = this.#player(you);
    const mine = me !== undefined && me === this.#holder;
    const building = mine && this.#phase === "build";
    const spots = (kind: Kind) => (me && mine ? this.#spots(me, kind) : []);
    const timed = this.#phase !== "ready" && this.#phase !== "end";
    return {
      you,
      phase: this.#phase,
      rules: this.#rules,
      board: this.#board,
      players: this.#players.map((player) => ({
        id: player.id, name: player.name, avatar: player.avatar, online: player.online, seat: player.seat,
        goods: total(player.goods), charms: player.charms.length, breezes: player.breezes, played: player.played,
        isles: this.#reach(player), stars: player.id === you ? this.#all(player) : this.#stars(player), gone: player.gone,
      })),
      holder: this.#holder?.id ?? null,
      turn: this.#turn,
      dice: this.#dice,
      storm: this.#storm,
      buildings: [...this.#buildings].map(([vertex, { id, kind }]) => ({ vertex, id, kind })),
      bridges: [...this.#bridges].map(([edge, id]) => ({ edge, id })),
      explorer: this.#explorer,
      charmer: this.#charmer,
      // Offers to the holder are only for the two of them
      offers: this.#offers.filter((offer) => offer.from === this.#holder?.id || offer.from === you || mine),
      deck: this.#deck.length,
      goods: { ...(me?.goods ?? none()) },
      charms: me?.charms.map((one) => ({ charm: one.charm, usable: this.#usable(one, me) })) ?? [],
      rates: me ? this.#rates(me) : { wood: 4, brick: 4, wool: 4, grain: 4, ore: 4 },
      free: mine ? this.#free : 0,
      can: {
        bridge: spots("bridge"), house: spots("house"), city: spots("city"),
        storm: mine && this.#phase === "storm" ? this.#stormSpots() : [],
        buy: building && this.#deck.length > 0 && has(me.goods, COSTS.charm),
        roll: mine && this.#phase === "roll",
        trade: this.#phase === "build" && me !== undefined && me.seat >= 0 && !me.gone,
        end: building,
      },
      moves: this.#moves,
      ...(timed && { left: Math.max(0, this.#endsAt - Date.now()), total: this.#total }),
      ...(this.#phase === "end" && this.#results && { results: this.#results }),
    };
  }
}
