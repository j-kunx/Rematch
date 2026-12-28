import type { Deps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { colorOf, fullDeck, isWild, kindOf, pointsOf, shuffled, sorted, type Card, type Color } from "./cards.ts";
import type { Move, Phase, Result, Role, State } from "./protocol.ts";
import type { LastCardSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  ready: 4500,
  /** One second of the time for a turn. */
  second: 1000,
  /** A turn of someone who is offline. */
  offline: 2500,
  /** A turn of someone who let the last turns run out. */
  asleep: 6000,
  /** How long after their move someone can still say "Last card!" before others can catch them. */
  grace: 1200,
  /** How long others can catch them at least, no matter how fast the next player is. */
  catch: 2500,
  score: 9000,
  end: 11_000,
  /** How long someone may be offline before their cards are taken away. */
  away: 60_000,
};
export type Timing = typeof TIMING;

export const SEATS = 10;
/** More players than this need a second pack of cards. */
const ONE_PACK = 6;
const CAUGHT = 2;
const WRONG = 2;
const MOVES = 24;

type Player = Person & {
  online: boolean;
  role: Role;
  hand: Card[];
  called: boolean;
  /** Turns in a row that ran out. */
  slept: number;
  points: number;
  gained: number;
  away?: NodeJS.Timeout | undefined;
};
type News = Move extends infer M ? (M extends Move ? Omit<M, "n"> : never) : never;

export default class Game implements Playing {
  /** Everyone, in the order they sit. */
  readonly #players: Player[] = [];
  readonly #deps: Deps<LastCardSettings>;
  readonly #rules: LastCardSettings;
  readonly #timing: Timing;
  readonly #shuffle: typeof shuffled;

  #phase: Phase = "ready";
  #timer: NodeJS.Timeout | undefined;
  #closed = false;
  #endsAt = 0;
  #total = 0;
  #round = 0;
  #turn = 0;
  #holder: Player | undefined;
  /** Who began the last round. The next one begins with their neighbour. */
  #first: Player | undefined;
  #direction: 1 | -1 = 1;
  #deck: Card[] = [];
  #pile: Card[] = [];
  #color: Color | null = null;
  #penalty = 0;
  #drew: Card | null = null;
  /** The top card was just played, so that the same card can jump in. */
  #fresh = false;
  /** The +4 that can be challenged. */
  #four: { player: Player; bluff: boolean } | undefined;
  /** Who did not say "Last card!", and the turn in which that happened. */
  #silent: { player: Player; turn: number; until: number; open: boolean; timer: NodeJS.Timeout } | undefined;
  /** Who is out in this round, best first. They stay here if they leave the room. */
  #out: Player[] = [];
  /** Turns in a row without a move, because there is no card left to draw. */
  #stuck = 0;
  #moves: Move[] = [];
  #count = 0;
  #results: Result[] | undefined;

  constructor(deps: Deps<LastCardSettings>, timing: Timing, shuffle = shuffled) {
    this.#deps = deps;
    this.#shuffle = shuffle;
    this.#rules = deps.settings;
    this.#timing = timing;
    for (const person of shuffle(deps.people)) this.#add(person, false);
    this.#enter("ready", timing.ready, () => this.#deal());
    this.#update();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearTimeout(this.#silent?.timer);
    for (const player of this.#players) clearTimeout(player.away);
  }

  #player = (id: string) => this.#players.find((player) => player.id === id);
  #in = () => this.#players.filter((player) => player.role === "in");

  // --- People ---

  #add({ id, name, avatar }: Person, online: boolean): void {
    const player: Player = { id, name, avatar, online, role: "watching", hand: [], called: false, slept: 0, points: 0, gained: 0 };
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

  /** People who come during a round watch it. They can play in the next one. */
  join(person: Person, connected: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    this.#add(person, connected);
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
    clearTimeout(player.away);
    this.#drop(player);
    if (this.#first === player) this.#first = this.#players[this.#players.indexOf(player) - 1];
    this.#players.splice(this.#players.indexOf(player), 1);
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    const back = online && !player.online;
    player.online = online;
    clearTimeout(player.away);
    if (!online) this.#waitFor(player);
    // Their turn was cut short because they were not there
    else if (back && this.#phase === "turn" && this.#holder === player && this.#total === this.#timing.offline) this.#startClock();
    this.#update();
  }

  /** Takes someone out of the round. Their cards go back under the deck. */
  #drop(player: Player): void {
    if (player.role !== "in") return;
    const next = this.#after(player);
    player.role = "watching";
    this.#deck.unshift(...this.#shuffle(player.hand));
    player.hand = [];
    if (this.#silent?.player === player) this.#hush();
    if (this.#four?.player === player) this.#four = undefined;
    if (this.#phase !== "turn") return;
    if (this.#in().length < 2) this.#endRound();
    else if (this.#holder === player) this.#begin(next);
  }

  // --- Rounds ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.#phase = phase;
    this.#total = ms;
    this.#endsAt = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
  }

  #deal(): void {
    // Whoever played the last round keeps their seat, the others fill the free ones
    const wanted = this.#players.filter((player) => player.online || this.#round === 0);
    const seated = [...wanted.filter((player) => player.role !== "watching"), ...wanted.filter((player) => player.role === "watching")].slice(0, SEATS);
    this.#out = [];
    for (const player of this.#players) {
      Object.assign(player, { role: seated.includes(player) ? "in" : "watching", hand: [], called: false, slept: 0, gained: 0 });
    }
    this.#results = undefined;
    if (seated.length < 2) {
      this.#finish();
      return this.#update();
    }
    this.#round += 1;
    this.#deck = this.#shuffle(fullDeck(seated.length > ONE_PACK ? 2 : 1));
    for (const player of seated) player.hand = this.#deck.splice(-this.#rules.cards);
    // The first card is always a number, so that nobody loses their first turn to luck
    const start = this.#deck.findLastIndex((card) => /\d/.test(kindOf(card)));
    this.#pile = this.#deck.splice(start, 1);
    this.#color = colorOf(this.#pile[0]!) as Color;
    this.#direction = 1;
    this.#penalty = 0;
    this.#four = undefined;
    this.#fresh = false;
    this.#stuck = 0;
    this.#hush();
    // They sit in a random order, so the first seat is as good as any
    this.#first = this.#first ? this.#after(this.#first) : seated[0]!;
    this.#begin(this.#first);
    this.#update();
  }

  /** The next player with cards. */
  #after(player: Player): Player {
    const count = this.#players.length;
    let place = this.#players.indexOf(player);
    do place = (place + this.#direction + count) % count;
    while (this.#players[place]!.role !== "in" && this.#players[place] !== player);
    return this.#players[place]!;
  }

  #begin(player: Player): void {
    this.#turn += 1;
    this.#holder = player;
    this.#drew = null;
    for (const one of this.#players) if (one.hand.length > 1) one.called = false;
    // The next player has moved, so it is too late to catch someone
    if (this.#silent && this.#turn > this.#silent.turn + 1 && Date.now() >= this.#silent.until) this.#hush();
    this.#startClock();
  }

  #startClock(): void {
    const player = this.#holder!;
    const full = this.#rules.seconds * this.#timing.second;
    const ms = !player.online ? this.#timing.offline : player.slept > 1 ? Math.min(full, this.#timing.asleep) : full;
    this.#enter("turn", ms, () => {
      player.slept += 1;
      if (!this.#drew) this.#take(player);
      if (this.#phase === "turn" && this.#drew) this.#next();
      this.#update();
    });
  }

  /** The turn goes to the next player. */
  #next(): void {
    this.#begin(this.#after(this.#holder!));
  }

  /** Someone has no cards left. */
  #goOut(player: Player): void {
    player.role = "out";
    if (this.#silent?.player === player) this.#hush();
    this.#out.push(player);
    this.#say({ type: "out", id: player.id, place: this.#out.length });
  }

  #endRound(): void {
    this.#hush();
    // Without a winner everyone else has left, or no move is possible: fewest cards first
    const rest = this.#in().sort((a, b) => a.hand.length - b.hand.length);
    const order = [...this.#out, ...rest];
    const winner = order[0];
    const { ending } = this.#rules;
    if (winner && (ending === "rounds" || ending === "points")) {
      winner.gained = rest.filter((one) => one !== winner).flatMap((one) => one.hand).reduce((sum, card) => sum + pointsOf(card), 0);
      winner.points += winner.gained;
      const best = Math.max(...this.#players.map((one) => one.points));
      const over = ending === "rounds" ? this.#round >= this.#rules.rounds : best >= this.#rules.target;
      if (!over && this.#players.filter((one) => one.online).length > 1) {
        this.#results = this.#ranking();
        return this.#enter("score", this.#timing.score, () => this.#deal());
      }
      return this.#finish();
    }
    this.#results = order.map((player, i) => this.#result(player, i + 1));
    this.#finish();
  }

  #result = ({ id, name, avatar, hand, gained, points }: Player, place: number): Result =>
    ({ id, name, avatar, place, cards: hand.length, gained, points });

  /** Everyone who took part, by points. The same points are the same place. */
  #ranking(): Result[] {
    const played = this.#players.filter((one) => one.role !== "watching" || one.points).sort((a, b) => b.points - a.points);
    return played.map((player) => this.#result(player, played.findIndex((one) => one.points === player.points) + 1));
  }

  #finish(): void {
    this.#holder = undefined;
    this.#results ??= this.#ranking();
    for (const { id, place } of this.#results) if (place === 1) this.#deps.won(id);
    this.#enter("end", this.#timing.end, () => this.#deps.ended());
  }

  // --- Cards ---

  #top = () => this.#pile.at(-1)!;

  /** Gives someone cards. There may be fewer than wanted if nearly all are in someone's hand. */
  #give(player: Player, count: number, why: (Move & { type: "draw" })["why"]): Card[] {
    const drawn: Card[] = [];
    while (drawn.length < count) {
      const card = this.#draw();
      if (card === undefined) break;
      drawn.push(card);
    }
    this.#receive(player, drawn, why);
    return drawn;
  }

  #draw(): Card | undefined {
    if (!this.#deck.length) this.#deck = this.#shuffle(this.#pile.splice(0, this.#pile.length - 1));
    return this.#deck.pop();
  }

  #receive(player: Player, cards: Card[], why: (Move & { type: "draw" })["why"]): void {
    if (!cards.length) return;
    player.hand.push(...cards);
    player.called = false;
    if (this.#silent?.player === player) this.#hush();
    this.#say({ type: "draw", id: player.id, count: cards.length, why });
  }

  /** Whether a card fits on the pile. */
  #fits(card: Card): boolean {
    const top = kindOf(this.#top());
    const kind = kindOf(card);
    if (this.#penalty) {
      if (this.#rules.stacking === "none") return false;
      return this.#rules.stacking === "mixed" ? "df".includes(kind) : kind === top;
    }
    return isWild(card) || colorOf(card) === this.#color || kind === top;
  }

  #jumps = (player: Player, card: Card) =>
    this.#rules.jump && this.#fresh && this.#holder !== player && !isWild(card) && card.slice(0, 2) === this.#top().slice(0, 2);

  #playable(player: Player): Card[] {
    if (this.#phase !== "turn" || player.role !== "in") return [];
    if (this.#holder !== player) return player.hand.filter((card) => this.#jumps(player, card));
    return player.hand.filter((card) => (this.#drew ? card === this.#drew : this.#fits(card)));
  }

  // --- What players do ---

  on(id: string, event: string, args: any[]): void {
    const player = this.#player(id);
    // Whoever is out can still catch others
    if (!player || player.role === "watching" || this.#phase !== "turn") return;
    const holds = this.#holder === player;
    if (event === "play") this.#play(player, args[0], args[1], args[2]);
    else if (event === "call") this.#call(player);
    else if (event === "catch") this.#catch(player, args[0]);
    else if (!holds) return;
    else if (event === "draw" && !this.#drew) this.#take(player);
    else if (event === "pass" && this.#drew) this.#next();
    else if (event === "challenge" && this.#mayChallenge(player)) this.#challenge(player);
    else return;
    player.slept = 0;
    this.#update();
  }

  #play(player: Player, card: Card, color?: Color | null, target?: string | null): void {
    if (!this.#playable(player).includes(card)) return;
    const kind = kindOf(card);
    if (isWild(card) && !color) return;
    const last = player.hand.length === 1;
    const other = this.#rules.swap && kind === "7" && !last ? this.#player(target ?? "") : undefined;
    if (this.#rules.swap && kind === "7" && !last && (!other || other === player || other.role !== "in")) return;

    const jump = this.#holder !== player;
    // Only a +4 that answers nothing can be a bluff
    this.#four = kind === "f" && !this.#penalty
      ? { player, bluff: player.hand.some((one) => colorOf(one) === this.#color) }
      : undefined;
    this.#holder = player;
    player.hand.splice(player.hand.indexOf(card), 1);
    this.#pile.push(card);
    this.#color = isWild(card) ? color! : (colorOf(card) as Color);
    this.#fresh = true;
    this.#stuck = 0;
    this.#say({ type: "play", id: player.id, card, jump });
    if (kind === "d") this.#penalty += 2;
    if (kind === "f") this.#penalty += 4;
    if (last) this.#goOut(player);
    else if (player.hand.length === 1 && !player.called && this.#rules.call) this.#forget(player);

    if (last && (this.#rules.ending !== "places" || this.#in().length < 2)) {
      // The last card still counts against the next player
      if (this.#penalty && this.#in().length) this.#give(this.#after(player), this.#penalty, "penalty");
      return this.#endRound();
    }
    if (this.#rules.swap && !last && (other || kind === "0")) this.#swap(player, other);

    if (kind === "r") this.#direction = this.#direction === 1 ? -1 : 1;
    // With two players there is nobody to turn to, so a reverse skips
    const skip = kind === "s" || (kind === "r" && this.#in().length === 2 && !last);
    let next = this.#after(player);
    if (this.#penalty && this.#rules.stacking === "none" && !this.#mayChallenge(next, true)) {
      this.#give(next, this.#penalty, "penalty");
      this.#penalty = 0;
      this.#begin(this.#after(next));
      return;
    }
    if (skip) {
      this.#say({ type: "skip", id: next.id });
      next = this.#after(next);
    }
    this.#begin(next);
  }

  /** Swaps two hands, or passes all of them along. */
  #swap(player: Player, other: Player | undefined): void {
    if (other) {
      [player.hand, other.hand] = [other.hand, player.hand];
      this.#say({ type: "swap", id: player.id, other: other.id });
    } else {
      const hands = this.#in().map((one) => [this.#after(one), one.hand] as const);
      for (const [to, hand] of hands) to.hand = hand;
      this.#say({ type: "around", id: player.id });
    }
    // Nobody has to say anything about cards they were given
    this.#hush();
    for (const one of this.#in()) one.called = one.hand.length === 1;
  }

  /** Draws what the turn costs, and ends it if the card cannot be played at once. */
  #take(player: Player): void {
    this.#fresh = false;
    this.#four = undefined;
    if (this.#penalty) {
      this.#give(player, this.#penalty, "penalty");
      this.#penalty = 0;
      return this.#next();
    }
    const drawn: Card[] = [];
    do {
      const card = this.#draw();
      if (card === undefined) break;
      drawn.push(card);
    } while (this.#rules.drawing === "until" && !this.#fits(drawn.at(-1)!));
    this.#receive(player, drawn, "turn");
    const card = drawn.at(-1);
    this.#stuck = card === undefined ? this.#stuck + 1 : 0;
    if (this.#stuck >= this.#in().length) return this.#endRound();
    if (card !== undefined && this.#rules.drawing !== "one" && this.#fits(card)) {
      this.#drew = card;
      return this.#startClock();
    }
    this.#next();
  }

  // --- "Last card!" ---

  #mayCall = (player: Player) =>
    this.#rules.call && this.#phase === "turn" && player.role === "in" && !player.called &&
    (player.hand.length === 1 || (player.hand.length === 2 && this.#holder === player));

  #call(player: Player): void {
    if (!this.#mayCall(player)) return;
    player.called = true;
    if (this.#silent?.player === player) this.#hush();
    this.#say({ type: "call", id: player.id });
  }

  #forget(player: Player): void {
    this.#hush();
    const silent = {
      player, turn: this.#turn, until: Date.now() + this.#timing.grace + this.#timing.catch, open: false,
      timer: setTimeout(() => {
        silent.open = true;
        this.#update();
      }, this.#timing.grace),
    };
    this.#silent = silent;
  }

  #hush(): void {
    clearTimeout(this.#silent?.timer);
    this.#silent = undefined;
  }

  #catch(by: Player, id: string): void {
    const silent = this.#silent;
    if (!silent?.open || silent.player.id !== id || silent.player === by) return;
    this.#say({ type: "catch", id, by: by.id });
    this.#give(silent.player, CAUGHT, "caught");
    this.#hush();
  }

  // --- Challenging a +4 ---

  /** `next`: whether they may once it is their turn. */
  #mayChallenge = (player: Player, next = false) =>
    this.#rules.challenge && this.#four !== undefined && this.#four.player.role === "in" && this.#penalty > 0 && (next || this.#holder === player);

  #challenge(player: Player): void {
    const { player: accused, bluff } = this.#four!;
    const cost = this.#penalty;
    this.#penalty = 0;
    this.#four = undefined;
    this.#fresh = false;
    if (!bluff) {
      this.#give(player, cost + WRONG, "wrong");
      return this.#next();
    }
    this.#give(accused, cost, "bluff");
    this.#startClock();
  }

  // --- What players get to see ---

  #say(news: News): void {
    this.#count += 1;
    this.#moves = [...this.#moves, { n: this.#count, ...news } as Move].slice(-MOVES);
  }

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.#players) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    const me = this.#player(you);
    const holds = me !== undefined && this.#holder === me;
    return {
      you,
      phase: this.#phase,
      players: this.#players.map((player) => {
        const place = this.#out.indexOf(player) + 1;
        const { id, name, avatar, online, role, hand, called, points } = player;
        return {
          id, name, avatar, online, role, cards: hand.length, called, points,
          open: this.#silent?.open === true && this.#silent.player === player,
          ...(place && { place }),
        };
      }),
      rules: this.#rules,
      round: this.#round,
      turn: this.#turn,
      holder: this.#holder?.id ?? null,
      direction: this.#direction,
      top: this.#pile.at(-1) ?? null,
      color: this.#color,
      deck: this.#deck.length,
      penalty: this.#penalty,
      hand: me ? sorted(me.hand) : [],
      playable: me ? this.#playable(me) : [],
      drew: holds ? this.#drew : null,
      mayChallenge: me !== undefined && this.#phase === "turn" && this.#mayChallenge(me),
      mayCall: me !== undefined && this.#mayCall(me),
      moves: this.#moves,
      ...(this.#phase === "turn" && { left: Math.max(0, this.#endsAt - Date.now()), total: this.#total }),
      ...((this.#phase === "score" || this.#phase === "end") && { results: this.#results ?? [] }),
    };
  }
}
