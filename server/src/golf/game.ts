import type { Person } from "../rooms.ts";
import { holesOf, type CourseHole } from "./courses.ts";
import { STEP, tricksOf, World, type Ball } from "./physics.ts";
import type { Fx, HoleEvent, Move, Phase, SideView, State } from "./protocol.ts";
import { smallest, TEAMS, type GolfSettings, type Teams } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  intro: 3500,
  score: 7000,
  end: 14_000,
  /** One second of the time for a hole. */
  second: 1000,
  /** How often balls move, and how often everyone hears about it. */
  tick: 25,
  send: 50,
  /** How long someone may take with a shared ball before it is the next one's turn. */
  turn: 20_000,
};
export type Timing = typeof TIMING;

type Player = Person & { team: number | null; online: boolean };
type Played = {
  key: number;
  ball: Ball;
  owners: string[];
  /** Whose turn it is, as a place in `owners`. */
  turn: number;
  turnSince: number;
  strokes: number;
  chips: number;
  done: boolean;
  /** Balls on the tee do not touch each other. */
  ghost: boolean;
};
type Side = { id: string; team: number | null; scores: (number | null)[] };
type Deps = {
  timing: Timing;
  holes?: CourseHole[];
  won(id: string): void;
  send(id: string, event: "state" | "hole" | "move" | "fx", data: unknown): void;
  /** The game is over by itself, after the winner was shown. */
  ended(): void;
};

/** Chips for each ball on each hole. */
const CHIPS = 1;
const round = (n: number) => Math.round(n * 1000) / 1000;

export default class Game {
  readonly players: Player[] = [];
  readonly #settings: GolfSettings;
  readonly #deps: Deps;
  readonly #holes: CourseHole[];
  /** Everyone who has scored, also people who left and may return. */
  readonly #sides = new Map<string, Side>();
  readonly #left = new Map<string, number | null>();

  phase: Phase = "intro";
  #index = 0;
  #world: World;
  #balls: Played[] = [];
  #keys = 0;
  #winners: string[] = [];
  /** Who does not want to look at the scores any longer. */
  readonly #ready = new Set<string>();
  #next: (() => void) | undefined;
  #timer: NodeJS.Timeout | undefined;
  #loop: NodeJS.Timeout;
  #endsAt = 0;
  #startedAt = 0;
  /** Steps done since the hole began. */
  #steps = 0;
  #lastSent = 0;
  #moving = false;
  #closed = false;

  constructor(people: Person[], teams: Teams, settings: GolfSettings, deps: Deps) {
    this.#settings = { ...settings };
    this.#deps = deps;
    this.#holes = deps.holes ?? holesOf(settings.course);
    this.#world = new World(this.#holes[0]!.hole);
    for (const person of people) this.#add(person, teams.get(person.id), false);
    this.#open(0);
    this.#loop = setInterval(() => this.#tick(), deps.timing.tick);
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearInterval(this.#loop);
  }

  #player = (id: string) => this.players.find((player) => player.id === id);
  #shares = () => this.#settings.teams > 0 && this.#settings.format === "shared";

  // --- People ---

  #add({ id, name, avatar }: Person, wanted: number | null | undefined, online: boolean): void {
    const { teams } = this.#settings;
    const team = teams ? (wanted ?? smallest(this.players.map((p) => p.team ?? 0), teams)) : null;
    this.players.push({ id, name, avatar, team, online });
    const side = team === null ? id : String(team);
    if (!this.#sides.has(side)) this.#sides.set(side, { id: side, team, scores: [] });
  }

  join(person: Person, online: boolean): void {
    if (this.#player(person.id)) return this.rename(person);
    this.#add(person, this.#left.get(person.id), online);
    if (this.phase === "intro" || this.phase === "play") this.#giveBall(this.#player(person.id)!);
    this.#sendHole(person.id);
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
    for (const played of this.#balls) {
      const at = played.owners.indexOf(id);
      if (at < 0) continue;
      played.owners.splice(at, 1);
      if (at < played.turn) played.turn -= 1;
      if (played.turn >= played.owners.length) played.turn = 0;
      if (at === played.turn) played.turnSince = Date.now();
    }
    this.#balls = this.#balls.filter((played) => played.owners.length);
    this.#ready.delete(id);
    if (this.#goOn()) return;
    this.#check();
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    player.online = online;
    if (online) this.#sendHole(id);
    for (const played of this.#balls) if (played.owners.includes(id)) this.#skipAway(played);
    if (this.#goOn()) return;
    this.#check();
    this.#update();
  }

  // --- Holes ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#endsAt = Date.now() + ms;
    this.#ready.clear();
    this.#next = next;
    this.#timer = setTimeout(next, ms);
  }

  #open(index: number): void {
    this.#index = index;
    this.#world = new World(this.#holes[index]!.hole);
    this.#balls = [];
    this.#startedAt = Date.now();
    this.#steps = 0;
    this.#lastSent = 0;
    for (const player of this.players) this.#giveBall(player);
    // With a shared ball, someone else begins on every hole.
    for (const played of this.#balls) {
      played.turn = index % played.owners.length;
      this.#skipAway(played);
    }
    this.#enter("intro", this.#deps.timing.intro, () => {
      this.#enter("play", this.#settings.seconds * this.#deps.timing.second, () => this.#finish());
      for (const played of this.#balls) played.turnSince = Date.now();
      this.#check(); // Whoever skips the intro may be done already.
      this.#update();
    });
    for (const { id } of this.players) this.#sendHole(id);
    this.#update();
  }

  #giveBall(player: Player): void {
    const team = this.#shares() ? this.#balls.find((b) => this.#player(b.owners[0]!)?.team === player.team) : undefined;
    if (team) return void team.owners.push(player.id);
    this.#balls.push({
      key: ++this.#keys, ball: this.#world.tee(), owners: [player.id], turn: 0, turnSince: Date.now(), strokes: 0, chips: CHIPS, done: false, ghost: true,
    });
  }

  /** The hole is over once nobody who is here can still play. */
  #check(): void {
    if (this.phase !== "play" || !this.players.length) return;
    const online = (id: string) => this.#player(id)?.online;
    const waiting = this.#balls.some((b) => !b.done && (b.owners.some(online) || !b.ball.resting));
    if (!waiting && this.#balls.some((b) => b.done)) this.#finish();
  }

  #finish(): void {
    if (this.phase !== "play") return;
    const failed = this.#settings.limit + 1;
    const scores = new Map<string, number[]>();
    for (const { ball, strokes, owners } of this.#balls) {
      const player = this.#player(owners[0]!)!;
      const side = player.team === null ? player.id : String(player.team);
      scores.set(side, [...(scores.get(side) ?? []), ball.holed ? strokes : failed]);
    }
    for (const side of this.#sides.values()) {
      const all = scores.get(side.id);
      if (!all) continue;
      side.scores[this.#index] = this.#settings.format === "average" && side.team !== null
        ? all.reduce((a, b) => a + b, 0) / all.length
        : Math.min(...all);
    }
    const last = this.#index === this.#holes.length - 1;
    if (last) {
      const [best, second] = this.#ranking();
      if (best && second) {
        this.#winners = this.#ranking().filter((side) => side.total === best.total).map((side) => side.id);
        for (const side of this.#ranking()) if (this.#winners.includes(side.id)) for (const id of side.members) this.#deps.won(id);
      }
      this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
    } else this.#enter("score", this.#deps.timing.score, () => this.#open(this.#index + 1));
    this.#update();
  }

  /** Ends the scores of a hole early for this player. It goes on once everyone who is here agrees. */
  ready(id: string, index: number): void {
    if ((this.phase !== "score" && this.phase !== "end") || index !== this.#index || !this.#player(id)) return;
    this.#ready.add(id);
    if (!this.#goOn()) this.#update();
  }
  #goOn(): boolean {
    if (this.phase !== "score" && this.phase !== "end") return false;
    const here = this.players.filter((player) => player.online);
    if (!here.length || !here.every(({ id }) => this.#ready.has(id))) return false;
    clearTimeout(this.#timer);
    this.#next?.();
    return true;
  }

  /** Everyone who is still here, best first. */
  #ranking(): SideView[] {
    const played = this.#scoredNow() ? this.#index + 1 : this.#index;
    // Holes someone missed count as much as the worst score there, so coming late is no advantage.
    const worst = Array.from({ length: played }, (_, i) => Math.max(0, ...[...this.#sides.values()].map((side) => side.scores[i] ?? 0)));
    return [...this.#sides.values()].flatMap((side) => {
      const members = this.players.filter((p) => (side.team === null ? p.id === side.id : p.team === side.team));
      if (!members.length) return [];
      const holes = worst.map((_, i) => side.scores[i] ?? null);
      return [{
        id: side.id, team: side.team, holes,
        name: side.team === null ? members[0]!.name : `Team ${TEAMS[side.team]}`,
        members: members.map((p) => p.id),
        total: round(holes.reduce<number>((sum, score, i) => sum + (score ?? worst[i]!), 0)),
      }];
    }).sort((a, b) => a.total - b.total);
  }
  #scoredNow = () => [...this.#sides.values()].some((side) => side.scores[this.#index] !== undefined);

  // --- Playing ---

  /** The one whose turn it is. */
  #shooter = (played: Played) => played.owners[played.turn] ?? null;

  /** Moves on to the next teammate who is here. */
  #nextTurn(played: Played): void {
    played.turnSince = Date.now();
    for (let i = 0; i < played.owners.length; i++) {
      played.turn = (played.turn + 1) % played.owners.length;
      if (this.#player(this.#shooter(played)!)?.online) return;
    }
  }
  #skipAway(played: Played): void {
    if (!this.#player(this.#shooter(played)!)?.online) this.#nextTurn(played);
  }

  shoot(id: string, angle: number, power: number, chip = false): void {
    if (this.phase !== "play" && this.phase !== "intro") return;
    const played = this.#balls.find((b) => this.#shooter(b) === id);
    if (!played || played.done || !played.ball.resting || (chip && !played.chips)) return;
    if (chip) played.chips -= 1;
    played.strokes += 1;
    this.#world.shoot(played.ball, angle, power, chip);
    this.#fx("putt", played);
    if (played.owners.length > 1) this.#nextTurn(played);
    this.#update();
  }

  #fx(type: Fx["type"], { key }: Played, tricks?: string[]): void {
    this.#toAll("fx", { type, ball: key, ...(tricks && { tricks }) } satisfies Fx);
  }

  #tick(): void {
    const now = Date.now();
    // After a pause of the server, time goes on without jumping.
    const due = Math.floor((now - this.#startedAt) / 1000 / STEP);
    if (due - this.#steps > 0.25 / STEP) this.#startedAt += (due - this.#steps - 0.25 / STEP) * STEP * 1000;
    const until = Math.floor((now - this.#startedAt) / 1000 / STEP);
    let changed = false;
    for (; this.#steps < until; this.#steps++) changed = this.#step((this.#steps + 1) * STEP) || changed;

    if (this.phase === "play" && this.#shares()) {
      for (const played of this.#balls) {
        if (!played.ball.resting) played.turnSince = now;
        else if (!played.done && played.owners.length > 1 && now - played.turnSince > this.#deps.timing.turn) {
          this.#nextTurn(played);
          changed = true;
        }
      }
    }
    if (changed) {
      this.#check();
      this.#update();
    }
    const moving = this.#balls.some((b) => !b.ball.resting);
    // While nothing rolls, a sign now and then keeps all clocks together.
    if (now - this.#lastSent >= (moving || this.#moving ? this.#deps.timing.send : 1000)) {
      this.#lastSent = now;
      this.#moving = moving;
      this.#toAll("move", this.#move());
    }
  }

  /** Returns whether something happened that everyone has to know. */
  #step(t: number): boolean {
    let changed = false;
    for (const played of this.#balls) {
      const { ball } = played;
      if (ball.holed) continue;
      const wasResting = ball.resting;
      const event = this.#world.step(ball, t);
      if (event === "cup") {
        played.done = true;
        changed = true;
        this.#fx("cup", played, tricksOf(ball.feats, played.strokes));
      } else if (event) {
        this.#world.reset(ball);
        this.#fx(event, played);
      }
      if (wasResting || !ball.resting) continue;
      changed = true;
      if (!ball.holed && played.strokes >= this.#settings.limit) played.done = true;
    }
    for (const played of this.#balls) if (played.ghost && played.strokes) {
      // It counts as gone from the tee once it has rolled away.
      const [x, z] = this.#world.hole.tee;
      if (Math.hypot(played.ball.x - x, played.ball.z - z) > 1) played.ghost = false;
    }
    if (this.#settings.bump) {
      const loose = this.#balls.filter((b) => !b.ghost && !(b.done && !b.ball.holed));
      for (let i = 0; i < loose.length; i++) {
        for (let j = i + 1; j < loose.length; j++) {
          const [a, b] = [loose[i]!, loose[j]!];
          if (a.ball.resting && b.ball.resting) continue;
          const [ra, rb] = [a.ball.resting, b.ball.resting];
          if (!this.#world.knock(a.ball, b.ball)) continue;
          this.#fx("knock", a);
          if (ra || rb) changed = true;
        }
      }
    }
    return changed;
  }

  // --- What players get to see ---

  #toAll(event: "move" | "fx", data: unknown): void {
    for (const { id, online } of this.players) if (online) this.#deps.send(id, event, data);
  }

  #move = (): Move => ({
    t: round(this.#steps * STEP),
    balls: this.#balls.map(({ key, ball }) => [key, round(ball.x), round(ball.y), round(ball.z), ball.holed || ball.tunnel ? 1 : 0]),
  });

  #sendHole(id: string): void {
    const { course, hole } = this.#holes[this.#index]!;
    this.#deps.send(id, "hole", { index: this.#index, pars: this.#holes.map((h) => h.hole.par), course, hole, walls: this.#world.walls } satisfies HoleEvent);
    this.#deps.send(id, "move", this.#move());
  }

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  state(you: string): State {
    return {
      you,
      phase: this.phase,
      left: Math.max(0, this.#endsAt - Date.now()),
      limit: this.#settings.limit,
      format: this.#settings.teams ? this.#settings.format : null,
      players: this.players.map(({ id, name, avatar, team, online }) => ({ id, name, avatar, team, online })),
      balls: this.#balls.map((b) => ({
        key: b.key, owners: [...b.owners], shooter: b.done ? null : this.#shooter(b), strokes: b.strokes, chips: b.chips, done: b.done, holed: b.ball.holed,
      })),
      sides: this.#ranking(),
      winners: this.#winners,
      next: this.#holes[this.#index + 1]?.hole.name ?? null,
      ready: [...this.#ready],
    };
  }
}
