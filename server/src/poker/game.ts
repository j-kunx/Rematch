import { randomInt } from "node:crypto";
import type { Person } from "../rooms.ts";
import { bestHand, DECK, potsOf } from "./hands.ts";
import type { Card, Options, Phase, State } from "./protocol.ts";
import type { PokerSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 3500,
  /** Two cards for everyone. */
  deal: 1500,
  /** The last bet of a round stays where it is. */
  settle: 500,
  /** Bets move to the middle. */
  collect: 650,
  /** New cards on the board. */
  board: 900,
  /** New cards when all chips are in and nobody can bet any more. */
  runout: 1900,
  /** The pot goes to the winner, after a showdown or when everyone else folded. */
  showdown: 7000,
  folded: 3200,
  end: 14_000,
  /** One second of a turn. */
  second: 1000,
  /** How long someone may be offline before the game plays on without them. */
  away: 20_000,
  /** Turn of someone who is away. */
  auto: 900,
  minute: 60_000,
};
export type Timing = typeof TIMING;

export const SEATS = 10;
/** All chips are multiples of this. */
export const UNIT = 10;
/** Small blinds. The big one is twice as much. */
const BLINDS = [10, 20, 30, 50, 80, 120, 200, 300, 500, 800, 1200, 2000, 3000, 5000, 10_000];

type Player = Person & {
  chips: number;
  /** All chips they got from the bank. */
  bought: number;
  bet: number;
  /** Chips paid into this hand. */
  total: number;
  cards: [Card, Card] | null;
  folded: boolean;
  /** Has acted since the last full raise. */
  acted: boolean;
  /** Everyone can see their cards. */
  shown: boolean;
  did: string;
  won: number;
  away: boolean;
  online: boolean;
  /** Turns in a row without an answer. */
  missed: number;
  /** Left the room. They keep the seat until the hand is over. */
  left: boolean;
  /** knockout: grows with everyone who goes out. 0: still in. */
  out: number;
  /** Chips at the start of the hand. */
  before: number;
  timer?: NodeJS.Timeout | undefined;
};
type Watcher = Person & { online: boolean };
type Deps = {
  timing: Timing;
  /** Games won in this room so far. */
  wins(id: string): number;
  won(id: string): void;
  send(id: string, event: "state", data: State): void;
  /** The game is over by itself, after the ranking was shown. */
  ended(): void;
  /** A shuffled deck. Cards are taken from the end. */
  deck?(): Card[];
};

function shuffled<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** No-limit Texas hold'em. */
export default class Game {
  /** In the order they sit and act. */
  #players: Player[] = [];
  /** They get a seat as soon as one is free, if the format allows it. */
  #watchers: Watcher[] = [];
  /** open: what people had when they left, so that coming back is no fresh start. */
  readonly #bank = new Map<string, { chips: number; bought: number }>();
  readonly #settings: PokerSettings;
  readonly #deps: Deps;

  phase: Phase = "ready";
  #timer: NodeJS.Timeout | undefined;
  #closed = false;
  #began = Date.now();
  #hand = 0;
  #small = BLINDS[0]!;
  #dealer: Player | undefined;
  #deck: Card[] = [];
  #board: Card[] = [];
  /** The highest bet in this round, and by how much a raise has to raise it. */
  #bet = 0;
  #step = 0;
  #turn = 0;
  #holder: Player | undefined;
  #endsAt = 0;
  #time = 0;
  #best: Card[] | undefined;
  #outs = 0;
  #ranking: State["ranking"];

  constructor(people: Person[], settings: PokerSettings, deps: Deps) {
    this.#settings = { ...settings };
    this.#deps = deps;
    for (const person of shuffled(people)) this.#add(person, false);
    this.#enter("ready", deps.timing.ready, () => this.#deal());
    this.#update();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    for (const player of this.#players) clearTimeout(player.timer);
  }

  /** Everyone who gets to see the game. */
  get people(): Person[] {
    return [...this.#players.filter((p) => !p.left), ...this.#watchers];
  }

  #player = (id: string) => this.#players.find((player) => player.id === id);
  #knockout = () => this.#settings.format === "knockout";
  /** Has cards and can still win. */
  #live = () => this.#players.filter((p) => p.cards && !p.folded);
  /** Everyone in order, beginning with whoever sits after this player. */
  #after(player: Player | undefined): Player[] {
    const i = player ? this.#players.indexOf(player) + 1 : 0;
    return [...this.#players.slice(i), ...this.#players.slice(0, i)];
  }

  // --- People ---

  #add(person: Person, connected: boolean): void {
    const { id, name, avatar } = person;
    if (this.#players.length >= SEATS || (this.#knockout() && this.phase !== "ready")) {
      this.#watchers.push({ id, name, avatar, online: connected });
      return;
    }
    const { chips, bought } = this.#bank.get(id) ?? { chips: this.#settings.stack, bought: this.#settings.stack };
    const player: Player = {
      id, name, avatar, chips, bought, bet: 0, total: 0, cards: null, folded: false, acted: false, shown: false,
      did: "", won: 0, away: false, online: connected, missed: 0, left: false, out: 0, before: chips,
    };
    this.#players.push(player);
    if (!connected) this.#waitFor(player);
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    player.timer = setTimeout(() => {
      this.#setAway(player, true);
      this.#update();
    }, this.#deps.timing.away);
  }

  #setAway(player: Player, away: boolean): void {
    if (!away) player.missed = 0;
    if (player.away === away) return;
    player.away = away;
    if (this.phase === "turn" && this.#holder === player) this.#startClock();
    if (!away && this.phase === "pause") this.#deal();
  }

  join(person: Person, connected: boolean): void {
    const player = this.#player(person.id);
    if (player) {
      player.left = false; // Back before the hand was over
      this.setOnline(person.id, connected);
    } else if (!this.#watchers.some((w) => w.id === person.id)) this.#add(person, connected);
    this.rename(person);
    if (this.phase === "pause") this.#deal();
  }

  rename({ id, name, avatar }: Person): void {
    const someone = this.#player(id) ?? this.#watchers.find((w) => w.id === id);
    if (!someone) return;
    Object.assign(someone, { name, avatar });
    this.#update();
  }

  leave(id: string): void {
    this.#watchers = this.#watchers.filter((w) => w.id !== id);
    const player = this.#player(id);
    if (!player || player.left) return this.#update();
    clearTimeout(player.timer);
    player.left = true;
    player.away = true;
    // With all chips in the pot there is nothing left to decide, so the cards play on.
    if (this.phase !== "result" && player.cards && !player.folded && player.chips && this.#live().length > 1) {
      player.folded = true;
      player.did = "Left";
      if (this.phase === "turn" && (this.#holder === player || this.#live().length === 1)) this.#next(player);
    }
    if (this.phase === "ready") this.#sweep();
    if (this.phase === "pause") this.#deal();
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const watcher = this.#watchers.find((w) => w.id === id);
    if (watcher) watcher.online = online;
    const player = this.#player(id);
    if (player && !player.left) {
      player.online = online;
      clearTimeout(player.timer);
      if (online) this.#setAway(player, false);
      else this.#waitFor(player);
    }
    this.#update();
  }

  // --- A hand ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#timer = setTimeout(() => {
      next();
      this.#update();
    }, ms);
  }

  /** Between two hands: empties and fills seats. */
  #sweep(): void {
    for (const player of this.#players) {
      Object.assign(player, { cards: null, bet: 0, total: 0, folded: false, acted: false, shown: false, did: "", won: 0 });
      if (player.chips) continue;
      if (this.#knockout()) continue;
      player.chips = this.#settings.stack;
      player.bought += this.#settings.stack;
    }
    for (const { id, chips, bought, left } of this.#players) if (left) this.#bank.set(id, { chips, bought });
    // The button has to move on from where it was, even if that player is gone.
    if (this.#dealer?.left) {
      this.#dealer = this.#after(this.#dealer).reverse().find((p) => !p.left);
    }
    this.#players = this.#players.filter((p) => !p.left);
    if (this.#knockout()) return;
    const waiting = this.#watchers;
    this.#watchers = [];
    for (const { online, ...person } of waiting) this.#add(person, online);
  }

  #deal(): void {
    const { timing } = this.#deps;
    if (this.#knockout()) {
      // Whoever had fewer chips before the hand is out first.
      for (const player of this.#players.filter((p) => !p.chips && !p.out).sort((a, b) => a.before - b.before)) player.out = ++this.#outs;
    }
    this.#sweep();
    this.#board = [];
    this.#best = undefined;
    this.#holder = undefined;
    const playing = this.#players.filter((p) => p.chips);
    if (playing.length < 2 || (!this.#knockout() && this.#hand >= this.#settings.hands)) return this.#finish();
    if (playing.every((p) => p.away)) {
      clearTimeout(this.#timer);
      this.phase = "pause";
      return;
    }

    this.#hand += 1;
    this.#small = BLINDS[Math.min(this.#level(), BLINDS.length - 1)]!;
    this.#deck = this.#deps.deck?.() ?? shuffled(DECK);
    const order = () => this.#after(this.#dealer).filter((p) => p.chips);
    this.#dealer = order()[0]!;
    for (const player of playing) player.before = player.chips;
    const seats = order();
    for (const player of seats) player.cards = [this.#deck.pop()!, this.#deck.pop()!];
    // With two players, the dealer pays the small blind.
    const [small, big] = seats.length === 2 ? [seats[1]!, seats[0]!] : [seats[0]!, seats[1]!];
    this.#pay(small, this.#small);
    this.#pay(big, this.#small * 2);
    this.#bet = this.#step = this.#small * 2;
    this.#enter("deal", timing.deal, () => this.#next(big));
  }

  #level = () => (this.#knockout() ? Math.floor((Date.now() - this.#began) / (this.#settings.minutes * this.#deps.timing.minute)) : 0);

  #pay(player: Player, amount: number): void {
    const paid = Math.min(amount, player.chips);
    player.chips -= paid;
    player.bet += paid;
    player.total += paid;
  }

  #hasToAct(player: Player): boolean {
    if (!player.cards || player.folded || !player.chips) return false;
    if (player.acted && player.bet >= this.#bet) return false;
    const others = this.#live().filter((p) => p !== player);
    // Nobody left to bet against, and nothing to call
    return others.some((p) => p.chips) || others.some((p) => p.bet > player.bet);
  }

  /** The next turn after this player, or the end of the betting round. */
  #next(player: Player | undefined): void {
    this.#holder = undefined;
    const live = this.#live();
    if (live.length === 1) return this.#collect(() => this.#win(live[0]!));
    const next = this.#after(player).find((p) => this.#hasToAct(p));
    if (!next) {
      return this.#collect(() => {
        if (this.#live().length === 1) this.#win(this.#live()[0]!);
        else if (this.#board.length === 5) this.#showdown();
        else this.#open();
      });
    }
    this.#holder = next;
    this.#turn += 1;
    this.#startClock();
  }

  #startClock(): void {
    const player = this.#holder!;
    const { timing } = this.#deps;
    this.#time = player.away ? timing.auto : this.#settings.seconds * timing.second;
    this.#endsAt = Date.now() + this.#time;
    this.#enter("turn", this.#time, () => {
      if (!player.away && ++player.missed >= 2) player.away = true;
      this.#do(player, player.bet < this.#bet ? "fold" : "call");
    });
  }

  /** Everyone sees the last bet for a moment. Then the bets go to the middle, and chips that nobody called go back. */
  #collect(then: () => void): void {
    const { settle, collect } = this.#deps.timing;
    this.#enter("deal", settle, () => {
      const [most, second] = this.#players.toSorted((a, b) => b.bet - a.bet) as [Player, Player | undefined];
      const extra = most.folded ? 0 : most.bet - (second?.bet ?? 0);
      most.bet -= extra;
      most.total -= extra;
      most.chips += extra;
      const moved = this.#players.some((p) => p.bet);
      for (const player of this.#players) {
        player.bet = 0;
        player.acted = false;
        if (!player.folded && player.chips) player.did = "";
      }
      this.#bet = 0;
      this.#step = this.#small * 2;
      if (moved) this.#enter("deal", collect, then);
      else then();
    });
  }

  /** The next cards on the board. */
  #open(): void {
    const { timing } = this.#deps;
    const live = this.#live();
    // If nobody can bet any more, all cards are turned over first, and then the board fills up by itself.
    const done = live.filter((p) => p.chips).length < 2;
    if (done && !live.every((p) => p.shown)) {
      for (const player of live) player.shown = true;
      return this.#enter("deal", timing.runout / 2, () => this.#open());
    }
    this.#board.push(...this.#deck.splice(this.#board.length ? -1 : -3).reverse());
    if (!done) return this.#enter("deal", timing.board, () => this.#next(this.#dealer));
    this.#enter("deal", timing.runout, () => (this.#board.length === 5 ? this.#showdown() : this.#open()));
  }

  /** Everyone else folded. */
  #win(player: Player): void {
    this.#give(player, this.#players.reduce((sum, p) => sum + p.total, 0));
    this.#enter("result", this.#deps.timing.folded, () => this.#deal());
  }

  #give(player: Player, amount: number): void {
    player.chips += amount;
    player.won += amount;
  }

  #showdown(): void {
    const hands = new Map(this.#live().map((p) => [p.id, bestHand([...p.cards!, ...this.#board])]));
    for (const player of this.#live()) player.shown = true;
    potsOf(this.#players).forEach(({ amount, ids }, i) => {
      const top = Math.max(...ids.map((id) => hands.get(id)!.score));
      const winners = this.#after(this.#dealer).filter((p) => ids.includes(p.id) && hands.get(p.id)!.score === top);
      if (!i) this.#best = [...new Set(winners.flatMap((p) => hands.get(p.id)!.cards))];
      // What cannot be split goes to those who sit first after the dealer.
      const units = amount / UNIT;
      winners.forEach((player, n) => {
        this.#give(player, (Math.floor(units / winners.length) + (n < units % winners.length ? 1 : 0)) * UNIT);
      });
    });
    this.#enter("result", this.#deps.timing.showdown, () => this.#deal());
  }

  #finish(): void {
    this.#holder = undefined;
    const net = (p: Player) => p.chips - p.bought;
    const ranked = this.#knockout()
      ? this.#players.toSorted((a, b) => (b.out || Infinity) - (a.out || Infinity) || 0)
      : this.#players.toSorted((a, b) => net(b) - net(a));
    this.#ranking = ranked.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, ...(!this.#knockout() && { net: net(p) }) }));
    if (ranked[0]) this.#deps.won(ranked[0].id);
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
  }

  // --- What players do ---

  #options(player: Player): Options {
    const call = Math.min(player.chips, Math.max(0, this.#bet - player.bet));
    const others = this.#live().filter((p) => p !== player);
    // More than anyone else has would only come back.
    const max = Math.min(player.bet + player.chips, Math.max(0, ...others.filter((p) => p.chips).map((p) => p.bet + p.chips)));
    // An all-in below a full raise does not let people raise again who already acted.
    const allowed = !player.acted || this.#bet - player.bet >= this.#step;
    if (!allowed || max <= this.#bet) return { call };
    return { call, raise: { min: Math.min(this.#bet + this.#step, max), max } };
  }

  act(id: string, kind: "fold" | "call" | "raise", amount: number, turn: number): void {
    const player = this.#player(id);
    if (!player || this.phase !== "turn" || player !== this.#holder || turn !== this.#turn) return;
    this.#do(player, kind, amount);
    player.missed = 0;
    player.away = player.left;
    this.#update();
  }

  #do(player: Player, kind: "fold" | "call" | "raise", amount = 0): void {
    const { call, raise } = this.#options(player);
    if (kind === "fold") {
      player.folded = true;
      player.did = "Fold";
    } else if (kind === "call" || !raise) {
      this.#pay(player, call);
      player.did = call ? "Call" : "Check";
    } else {
      const to = Math.min(raise.max, Math.max(raise.min, Math.round(amount / UNIT) * UNIT));
      const by = to - this.#bet;
      player.did = this.#bet ? "Raise" : "Bet";
      this.#pay(player, to - player.bet);
      this.#bet = to;
      if (by >= this.#step) {
        this.#step = by;
        for (const other of this.#players) other.acted = false;
      }
    }
    if (!player.chips && kind !== "fold") player.did = "All in";
    player.acted = true;
    this.#next(player);
  }

  #canShow = (player: Player | undefined) => this.phase === "result" && Boolean(player?.cards) && !player!.shown;

  show(id: string): void {
    const player = this.#player(id);
    if (!this.#canShow(player)) return;
    player!.shown = true;
    this.#update();
  }

  /** Back at the table after missing turns. */
  back(id: string): void {
    const player = this.#player(id);
    if (!player?.away || player.left) return;
    this.#setAway(player, false);
    this.#update();
  }

  // --- What players get to see ---

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.people) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const me = this.#player(you);
    const ended = this.phase === "result" && this.#board.length === 5;
    const minute = this.#settings.minutes * this.#deps.timing.minute;
    const acting = this.phase === "turn" && this.#holder !== undefined;
    return {
      you,
      phase: this.phase,
      players: this.#players.map((p) => ({
        id: p.id, name: p.name, avatar: p.avatar, chips: p.chips, bet: p.bet, folded: p.folded, did: p.did, won: p.won,
        cards: p.cards && (p.id === you || p.shown ? p.cards : p.folded ? null : "hidden"),
        ...(ended && p.shown && !p.folded && { hand: bestHand([...p.cards!, ...this.#board]).name }),
        away: p.away, out: this.#knockout() && !p.chips && !p.cards, wins: this.#deps.wins(p.id),
      })),
      watching: this.#watchers.length,
      hand: this.#hand,
      ...(!this.#knockout() && { hands: this.#settings.hands }),
      blinds: [this.#small, this.#small * 2],
      ...(this.#knockout() && this.#level() < BLINDS.length - 1 && { raisesIn: minute - ((Date.now() - this.#began) % minute) }),
      dealer: this.#dealer?.id ?? null,
      board: [...this.#board],
      pot: this.phase === "result" ? 0 : this.#players.reduce((sum, p) => sum + p.total - p.bet, 0),
      turn: this.#turn,
      holder: this.#holder?.id ?? null,
      ...(acting && { left: Math.max(0, this.#endsAt - Date.now()), time: this.#time }),
      ...(acting && this.#holder === me && me && { options: this.#options(me) }),
      ...(me?.cards && !me.folded && { yours: bestHand([...me.cards, ...this.#board]).name }),
      ...(this.#best && { best: this.#best }),
      canShow: this.#canShow(me),
      ...(this.#ranking && { ranking: this.#ranking }),
    };
  }
}
