import { randomInt } from "node:crypto";
import type { Person } from "../rooms.ts";
import { RANKS, type Card, type Phase, type Rank, type Role, type State } from "./protocol.ts";
import type { LuegenSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 4000,
  /** One second of the time per turn. */
  second: 1000,
  reveal: 5500,
  end: 10_000,
  /** How long someone may be offline before they are out. */
  away: 20_000,
};
export type Timing = typeof TIMING;

export const MAX_SEATS = 8;
/** With this many players, a second deck is mixed in. */
const TWO_DECKS = 5;
const FOUR = 4;

type Player = Person & {
  role: Role;
  hand: Card[];
  /** Lies nobody doubted. */
  lies: number;
  online: boolean;
  timer?: NodeJS.Timeout | undefined;
};
type Deps = {
  timing: Timing;
  /** Games won in this room so far. */
  wins(id: string): number;
  won(id: string): void;
  send(id: string, event: "state", data: State): void;
  /** The game is over by itself, after the winner was shown. */
  ended(): void;
  shuffle?: <T>(items: T[]) => T[];
};

export function shuffled<T>(items: Iterable<T>): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

export const rankOf = (card: Card) => card.slice(0, -2) as Rank;
const order = (card: Card) => RANKS.indexOf(rankOf(card)) * 10 + "shcd".indexOf(card.at(-2)!);
const sorted = (cards: Card[]) => cards.sort((a, b) => order(a) - order(b));

/** Everybody's cards, and how many are left over. Nobody begins with four aces. */
export function deal(players: number, deck: 32 | 52, shuffle: <T>(items: T[]) => T[] = shuffled) {
  const cards: Card[] = [];
  for (const copy of players >= TWO_DECKS ? [0, 1] as const : [0] as const)
    for (const rank of RANKS.slice(-deck / 4)) for (const suit of ["s", "h", "d", "c"] as const) cards.push(`${rank}${suit}${copy}`);
  // Two players would know each other's cards if all were dealt.
  const spare = players === 2 ? Math.floor(cards.length / 3) : 0;
  for (;;) {
    const mixed = shuffle(cards).slice(spare);
    const hands: Card[][] = Array.from({ length: players }, () => []);
    mixed.forEach((card, i) => hands[i % players]!.push(card));
    if (hands.every((hand) => hand.filter((card) => rankOf(card) === "A").length < FOUR)) return { hands, spare };
  }
}

export default class Game {
  readonly players: Player[] = [];
  readonly #settings: LuegenSettings;
  readonly #deps: Deps;
  readonly #ranks: Rank[];
  readonly #copies: number;
  readonly #spare: number;

  phase: Phase = "ready";
  #timer: NodeJS.Timeout | undefined;
  #closed = false;
  #turn = 0;
  #endsAt = 0;
  #holder: string | null = null;
  #claim: Rank | null = null;
  #pile: Card[] = [];
  #last: { id: string; cards: Card[] } | null = null;
  /** How many cards of a rank everybody saw leave the game. */
  readonly #gone = new Map<Rank, number>();
  #news: State["news"] = [];
  #reveal: State["reveal"];
  #winner: string | null = null;

  /** The first people get the seats, in this order. Everyone else watches. */
  constructor(people: Person[], settings: LuegenSettings, deps: Deps) {
    this.#settings = { ...settings };
    this.#deps = deps;
    const seats = Math.min(people.length, MAX_SEATS);
    const { hands, spare } = deal(seats, settings.deck, deps.shuffle);
    this.#spare = spare;
    this.#ranks = RANKS.slice(-settings.deck / 4);
    this.#copies = seats >= TWO_DECKS ? 8 : 4;
    people.forEach((person, i) => this.#add(person, hands[i], false));
    for (const player of this.#in()) this.#tidy(player);
    this.#enter("ready", deps.timing.ready, () => this.#round(this.#in()[0]));
    this.#update();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    for (const player of this.players) clearTimeout(player.timer);
  }

  #player = (id: string | null) => this.players.find((player) => player.id === id);
  #in = () => this.players.filter((player) => player.role === "in");
  #after(player: Player): Player {
    const from = this.players.indexOf(player);
    for (let i = 1; i <= this.players.length; i++) {
      const next = this.players[(from + i) % this.players.length]!;
      if (next.role === "in") return next;
    }
    return player;
  }

  // --- People ---

  #add({ id, name, avatar }: Person, hand: Card[] | undefined, connected: boolean): void {
    const player: Player = { id, name, avatar, role: hand ? "in" : "watching", hand: sorted(hand ?? []), lies: 0, online: true };
    this.players.push(player);
    if (!connected) this.#waitFor(player);
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    player.timer = setTimeout(() => {
      player.online = false;
      this.#drop(player, "left");
      this.#update();
    }, this.#deps.timing.away);
  }

  /** The cards are dealt, so whoever comes now watches. */
  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    this.#add(person, undefined, connected);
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
    this.#drop(player, "left");
    this.players.splice(this.players.indexOf(player), 1);
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    player.online = online;
    clearTimeout(player.timer);
    if (!online) this.#waitFor(player);
    this.#update();
  }

  /** Takes someone and their cards out of the game. */
  #drop(player: Player, role: Role): void {
    if (player.role !== "in" || this.phase === "end") return;
    player.role = role;
    player.hand = [];
    if (this.#in().length < 2) return this.#finish(this.#in()[0]);
    if (this.phase !== "turn") return;
    // Nobody can be held to these cards any more, so the pile goes too.
    if (this.#last?.id === player.id) this.#round(this.#holder === player.id ? this.#after(player) : this.#player(this.#holder));
    else if (this.#holder === player.id) this.#next(this.#after(player));
  }

  // --- Rounds ---

  #enter(phase: Phase, ms: number | undefined, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    if (ms !== undefined) this.#timer = setTimeout(next, ms);
  }

  /** An empty table. The first player may say any rank. */
  #round(first: Player | undefined): void {
    this.#claim = null;
    this.#pile = [];
    this.#last = null;
    this.#reveal = undefined;
    if (first) this.#next(first);
    this.#update();
  }

  #next(player: Player): void {
    this.#holder = player.id;
    this.#turn += 1;
    const ms = this.#settings.seconds ? this.#settings.seconds * this.#deps.timing.second : undefined;
    this.#endsAt = Date.now() + (ms ?? 0);
    this.#enter("turn", ms, () => this.#playFor(player));
  }

  /** Time is up. Plays one card, a true one if there is one. */
  #playFor(player: Player): void {
    // Playing on would hand the last player the win.
    if (this.#last && !this.#player(this.#last.id)?.hand.length) return this.call(player.id);
    const card = player.hand.find((one) => rankOf(one) === this.#claim) ?? player.hand[randomInt(player.hand.length)]!;
    this.lay(player.id, [card], rankOf(card));
  }

  lay(id: string, cards: string[], rank?: string): void {
    const player = this.#player(id);
    if (!player || this.phase !== "turn" || this.#holder !== id) return;
    const picked = player.hand.filter((card) => cards.includes(card));
    if (picked.length < 1 || picked.length > FOUR || picked.length !== cards.length) return;
    const claim = this.#claim ?? this.#ranks.find((one) => one === rank && !this.#isClosed(one));
    if (!claim) return;

    // Playing on means believing the cards before.
    if (this.#last) {
      const before = this.#player(this.#last.id)!;
      if (this.#last.cards.some((card) => rankOf(card) !== claim)) before.lies += 1;
      if (!before.hand.length) {
        this.#finish(before);
        return this.#update();
      }
    }
    this.#claim = claim;
    player.hand = player.hand.filter((card) => !picked.includes(card));
    this.#pile.push(...picked);
    this.#last = { id, cards: picked };
    this.#next(this.#after(player));
    this.#update();
  }

  call(id: string): void {
    if (this.phase !== "turn" || this.#holder !== id || !this.#last) return;
    const { id: accused, cards } = this.#last;
    const lie = cards.some((card) => rankOf(card) !== this.#claim);
    this.#reveal = { cards, lie, caller: id, accused, loser: lie ? accused : id };
    this.#news = [];
    this.#enter("reveal", this.#deps.timing.reveal, () => this.#settle());
    this.#update();
  }

  /** The loser takes the pile, and whoever was right begins the next round. */
  #settle(): void {
    const { accused, caller, lie, loser: loserId } = this.#reveal!;
    const loser = this.#player(loserId);
    const right = this.#player(lie ? caller : accused);
    if (loser?.role === "in") {
      loser.hand = sorted([...loser.hand, ...this.#pile]);
      this.#tidy(loser);
    }
    this.#pile = [];
    this.#last = null;
    this.#reveal = undefined;
    const done = [right, loser].find((player) => player?.role === "in" && !player.hand.length);
    const left = this.#in();
    if (done || left.length < 2) {
      this.#finish(done ?? left[0]);
      return this.#update();
    }
    this.#round(right?.role === "in" ? right : loser ? this.#after(loser) : left[0]);
  }

  /** Four aces lose. Four of any other rank are laid aside, if the settings say so. */
  #tidy(player: Player): void {
    const count = (rank: Rank) => player.hand.filter((card) => rankOf(card) === rank).length;
    const lay = (rank: Rank) => {
      this.#news.push({ id: player.id, rank });
      this.#gone.set(rank, (this.#gone.get(rank) ?? 0) + FOUR);
    };
    if (count("A") >= FOUR) {
      lay("A");
      player.role = "aces";
      player.hand = [];
      return;
    }
    if (!this.#settings.fours) return;
    for (const rank of this.#ranks) {
      while (count(rank) >= FOUR) {
        lay(rank);
        let taken = 0;
        player.hand = player.hand.filter((card) => rankOf(card) !== rank || ++taken > FOUR);
      }
    }
  }

  #isClosed = (rank: Rank) => (this.#gone.get(rank) ?? 0) >= this.#copies;

  #finish(winner: Player | undefined): void {
    if (this.phase === "end") return;
    this.#holder = null;
    this.#reveal = undefined;
    this.#winner = winner?.id ?? null;
    if (winner) this.#deps.won(winner.id);
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
  }

  // --- What players get to see ---

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const liar = this.players.reduce<Player | undefined>((best, one) => (one.lies > (best?.lies ?? 0) ? one : best), undefined);
    return {
      you,
      phase: this.phase,
      players: this.players.map(({ id, name, avatar, role, hand, online }) => ({
        id, name, avatar, role, cards: hand.length, online, wins: this.#deps.wins(id),
      })),
      hand: this.#player(you)?.hand ?? [],
      ranks: this.#ranks,
      closed: this.#ranks.filter(this.#isClosed),
      spare: this.#spare,
      turn: this.#turn,
      holder: this.#holder,
      ...(this.phase === "turn" && this.#settings.seconds && {
        left: Math.max(0, this.#endsAt - Date.now()), total: this.#settings.seconds * this.#deps.timing.second,
      }),
      claim: this.#claim,
      pile: this.#pile.length,
      last: this.#last && { id: this.#last.id, count: this.#last.cards.length },
      news: this.#news,
      ...(this.#reveal && { reveal: this.#reveal }),
      ...(this.phase === "end" && { winner: this.#winner, ...(liar && { liar: { name: liar.name, lies: liar.lies } }) }),
    };
  }
}
