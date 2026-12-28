import type { Deps as SiteDeps, Playing } from "../module.ts";
import type { Person } from "../rooms.ts";
import { Deck, shuffled } from "./prompts.ts";
import type { Duel as DuelView, Face, Finale, Phase, Place, Side, State } from "./protocol.ts";
import { splitPrompts, TWO_EACH, type PunchlineSettings } from "./settings.ts";

/** All times in milliseconds. */
export const TIMING = {
  intro: 5000,
  /** One second of the times in the settings. */
  second: 1000,
  /** The prompt and then both answers appear. */
  show: 4200,
  reveal: 7000,
  jinx: 5000,
  /** Extra time in the last vote for each answer there is to read. */
  read: 1500,
  podium: 13_000,
  scores: 8000,
  end: 12_000,
  /** How long someone may be offline before nobody waits for them. */
  away: 15_000,
};
export type Timing = typeof TIMING;

export const MIN_PLAYERS = 3;
export const MAX_ANSWER = 60;
/** Points for all votes of a duel in the first round. */
const DUEL = 1000;
/** On top for getting every vote, if there are at least two. */
const SWEEP = 250;
/** Points for gold from everyone, times the number of rounds. */
const FINAL = 2000;
const MEDALS = [3, 2, 1];

type Player = Person & {
  online: boolean;
  /** Offline for so long that nobody waits any more. */
  away: boolean;
  timer?: NodeJS.Timeout | undefined;
  score: number;
  /** The score when the round began. */
  before: number;
  /** Had an extra prompt because of an odd number. */
  extra: boolean;
  best?: { prompt: string; text: string; share: number; votes: number };
};
type Answer = { player: Player; prompt: string; text: string; draft: string; kind: Side["kind"] };
type Duel = { prompt: string; answers: [Answer, Answer]; votes: Map<Player, 0 | 1>; jinx: boolean; sides?: [Side, Side] };
type Deps = Pick<SiteDeps<PunchlineSettings>, "people" | "language" | "settings" | "wins" | "won" | "ended"> & {
  timing: Timing;
  /** The prompts this room has seen. */
  seen: Set<string>;
  send(id: string, event: "state", data: State): void;
};

const clean = (text: string) => text.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, MAX_ANSWER).trim();
/** Two answers are the same if only case, spaces or punctuation differ. */
const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") || text;
const face = ({ id, name, avatar }: Person): Face => ({ id, name, avatar });
const round10 = (points: number) => Math.round(points / 10) * 10;

export default class Game implements Playing {
  players: Player[] = [];
  /** People who left, so that they get their points back if they return. */
  readonly #gone = new Map<string, Player>();
  readonly #deps: Deps;
  readonly #settings: PunchlineSettings;
  readonly #deck: Deck;

  phase: Phase = "intro";
  #timer: NodeJS.Timeout | undefined;
  #until = 0;
  #total = 0;
  #closed = false;
  #round = 0;
  #two = true;
  #answers: Answer[] = [];
  #duels: Duel[] = [];
  /** Which duel is on stage. */
  #at = 0;
  #medals = new Map<Player, number[]>();
  #places: Place[] = [];
  #winners: Player[] = [];

  constructor(deps: Deps) {
    this.#deps = deps;
    this.#settings = deps.settings;
    this.#deck = new Deck(deps.language, splitPrompts(this.#settings.ownPrompts), this.#settings.ownPromptsOnly, deps.seen);
    for (const person of deps.people) this.#add(person, false);
    this.#intro();
  }

  close(): void {
    this.#closed = true;
    clearTimeout(this.#timer);
    for (const player of this.players) clearTimeout(player.timer);
  }

  #player = (id: string) => this.players.find((player) => player.id === id);
  get #final(): boolean {
    return this.#round > this.#settings.rounds;
  }
  get #worth(): number {
    return this.#final ? FINAL * (this.#settings.rounds + 1) : DUEL * this.#round;
  }

  // --- People ---

  #add(person: Person, connected: boolean): void {
    const player: Player = this.#gone.get(person.id) ?? { ...person, online: true, away: false, score: 0, before: 0, extra: false };
    this.#gone.delete(person.id);
    Object.assign(player, person, { online: true, away: false });
    this.players.push(player);
    if (!connected) this.#waitFor(player);
  }

  #waitFor(player: Player): void {
    clearTimeout(player.timer);
    if (this.#closed) return;
    player.timer = setTimeout(() => {
      Object.assign(player, { online: false, away: true });
      this.#hurry();
      this.#update();
    }, this.#deps.timing.away);
  }

  /** Whoever comes while others write can vote at once, and writes from the next round on. */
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
    clearTimeout(player.timer);
    this.players = this.players.filter((other) => other !== player);
    this.#gone.set(id, player);
    if (this.phase !== "end" && this.players.length < MIN_PLAYERS) return this.#finish();
    this.#hurry();
    this.#update();
  }

  setOnline(id: string, online: boolean): void {
    const player = this.#player(id);
    if (!player) return;
    player.online = online;
    clearTimeout(player.timer);
    if (online) player.away = false;
    else this.#waitFor(player);
    this.#update();
  }

  // --- The course of a game ---

  #enter(phase: Phase, ms: number, next: () => void): void {
    clearTimeout(this.#timer);
    if (this.#closed) return;
    this.phase = phase;
    this.#total = ms;
    this.#until = Date.now() + ms;
    this.#timer = setTimeout(next, ms);
    this.#update();
  }

  #present = () => this.players.filter((player) => !player.away);

  #intro(): void {
    this.#round += 1;
    this.#answers = [];
    this.#duels = [];
    this.#medals.clear();
    this.#places = [];
    for (const player of this.players) player.before = player.score;
    this.#two = this.players.length <= TWO_EACH;
    this.#enter("intro", this.#deps.timing.intro, () => this.#write());
  }

  #write(): void {
    const writers = shuffled(this.#present());
    if (writers.length < MIN_PLAYERS) return this.#finish();
    const answer = (player: Player, prompt: string): Answer => ({ player, prompt, text: "", draft: "", kind: "written" });
    this.#two = writers.length <= TWO_EACH;
    if (this.#final) {
      const prompt = this.#deck.final();
      this.#answers = writers.map((player) => answer(player, prompt));
    } else {
      const pairs = this.#two
        // In a circle, so that everyone meets both neighbours
        ? writers.map((player, i) => [player, writers[(i + 1) % writers.length]!] as const)
        : this.#couples(writers);
      this.#duels = shuffled(pairs.map((pair): Duel => {
        const prompt = this.#deck.prompt();
        const [a, b] = shuffled(pair);
        return { prompt, answers: [answer(a!, prompt), answer(b!, prompt)], votes: new Map(), jinx: false };
      }));
      this.#answers = this.#duels.flatMap((duel) => duel.answers);
    }
    this.#at = -1;
    const odd = writers.length % 2;
    // Whoever has to write the extra one gets some more time, too
    const each = this.#final ? 1 : this.#two ? 2 : odd ? 1.5 : 1;
    this.#enter("write", this.#settings.answerSeconds * each * this.#deps.timing.second, () => this.#collect());
  }

  /** One prompt each. With an odd number someone who has not had two before gets a second one. */
  #couples(writers: Player[]): (readonly [Player, Player])[] {
    const pairs: (readonly [Player, Player])[] = [];
    let i = 0;
    for (; i + 1 < writers.length; i += 2) pairs.push([writers[i]!, writers[i + 1]!]);
    if (i < writers.length) {
      const others = writers.slice(0, i);
      const second = others.find((player) => !player.extra) ?? others[0]!;
      second.extra = true;
      pairs.push([writers[i]!, second]);
    }
    return pairs;
  }

  /** The time to write is over. */
  #collect(): void {
    for (const answer of this.#answers) if (!answer.text) answer.text = clean(answer.draft);
    if (this.#final) {
      this.#answers = shuffled(this.#answers.filter((answer) => answer.text));
      if (this.#answers.length < 2) return this.#rank();
      const { timing } = this.#deps;
      return this.#enter("medals", this.#settings.voteSeconds * 2 * timing.second + this.#answers.length * timing.read, () => this.#rank());
    }
    // One of our answers stands in for a missing one, so that the other author still gets a duel.
    this.#duels = this.#duels.filter(({ answers }) => answers.some((answer) => answer.text));
    for (const { answers } of this.#duels) {
      for (const answer of answers) if (!answer.text) Object.assign(answer, { text: this.#deck.stock(), kind: "missed" });
    }
    this.#next();
  }

  #next(): void {
    this.#at += 1;
    const duel = this.#duels[this.#at];
    if (!duel) return this.#enter("scores", this.#deps.timing.scores, () => this.#intro());
    duel.jinx = bare(duel.answers[0].text) === bare(duel.answers[1].text);
    this.#enter("show", this.#deps.timing.show, () => {
      if (duel.jinx) return this.#reveal(duel);
      this.#enter("vote", this.#settings.voteSeconds * this.#deps.timing.second, () => this.#reveal(duel));
      this.#hurry();
    });
  }

  #reveal(duel: Duel): void {
    const total = duel.votes.size;
    duel.sides = duel.answers.map((answer, side): Side => {
      const { player, kind, prompt, text } = answer;
      const voters = [...duel.votes].filter(([, vote]) => vote === side).map(([voter]) => face(voter));
      const share = total ? voters.length / total : 0;
      const sweep = share === 1 && total > 1;
      let points = kind === "missed" ? 0 : this.#worth * share + (sweep ? SWEEP * this.#round : 0);
      if (kind === "stock") points /= 2;
      points = round10(points);
      if (kind === "written" && voters.length) this.#remember(player, { prompt, text, share, votes: voters.length });
      player.score += points;
      return { author: face(player), kind, voters, points, sweep: sweep && kind !== "missed" };
    }) as [Side, Side];
    this.#enter("reveal", duel.jinx ? this.#deps.timing.jinx : this.#deps.timing.reveal, () => this.#next());
  }

  #remember(player: Player, answer: NonNullable<Player["best"]>): void {
    const { best } = player;
    if (!best || answer.share > best.share || (answer.share === best.share && answer.votes > best.votes)) player.best = answer;
  }

  /** Counts the medals. */
  #rank(): void {
    this.#places = this.#answers.map(({ player, prompt, text, kind }, i): Place => {
      const medals: Place["medals"] = [0, 0, 0];
      let possible = 0;
      for (const [voter, picks] of this.#medals) {
        if (!picks.length || voter === player) continue;
        possible += MEDALS[0]!;
        const medal = picks.indexOf(i);
        if (medal >= 0) medals[medal]! += 1;
      }
      const share = possible ? medals.reduce((sum, count, medal) => sum + count * MEDALS[medal]!, 0) / possible : 0;
      const points = round10((this.#worth * share) / (kind === "stock" ? 2 : 1));
      const votes = medals[0] + medals[1] + medals[2];
      if (kind === "written" && votes) this.#remember(player, { prompt, text, share, votes });
      player.score += points;
      return { text, author: face(player), stock: kind === "stock", medals, points };
    }).sort((a, b) => b.points - a.points || b.medals[0] - a.medals[0]);
    if (!this.#places.length) return this.#finish();
    this.#enter("podium", this.#deps.timing.podium, () => this.#finish());
  }

  #finish(): void {
    if (this.phase === "end") return;
    const top = Math.max(1, ...this.players.map((player) => player.score));
    this.#winners = this.players.filter((player) => player.score === top);
    for (const { id } of this.#winners) this.#deps.won(id);
    this.#enter("end", this.#deps.timing.end, () => this.#deps.ended());
  }

  // --- What players do ---

  on(id: string, event: string, args: any[]): void {
    const player = this.#player(id);
    if (!player) return;
    if (event === "vote") return this.#vote(player, args[0]);
    if (event === "medals") return this.#award(player, args[0]);
    if (this.phase !== "write") return;
    const answer = this.#answers.filter((one) => one.player === player)[args[0]];
    if (!answer || answer.text) return;
    if (event === "draft") return void (answer.draft = args[1].slice(0, MAX_ANSWER));
    if (event === "stock") Object.assign(answer, { text: this.#deck.stock(), kind: "stock" });
    else answer.text = clean(args[1]);
    if (!answer.text) return;
    this.#hurry();
    this.#update();
  }

  #isAuthor = (duel: Duel, player: Player) => duel.answers.some((answer) => answer.player === player && answer.kind !== "missed");

  #vote(player: Player, side: 0 | 1): void {
    const duel = this.#duels[this.#at];
    if (this.phase !== "vote" || !duel || this.#isAuthor(duel, player)) return;
    duel.votes.set(player, side);
    this.#hurry();
    this.#update();
  }

  #choices = (player: Player) => Math.min(MEDALS.length, this.#answers.filter((answer) => answer.player !== player).length);

  #award(player: Player, picks: number[]): void {
    if (this.phase !== "medals" || picks.length > this.#choices(player) || new Set(picks).size < picks.length) return;
    if (picks.some((i) => !this.#answers[i] || this.#answers[i]!.player === player)) return;
    this.#medals.set(player, picks);
    this.#hurry();
    this.#update();
  }

  #wrote = (player: Player) => this.#answers.every((answer) => answer.player !== player || answer.text);
  #awarded = (player: Player) => this.#medals.get(player)?.length === this.#choices(player);

  /** Goes on early if there is nobody left to wait for. */
  #hurry(): void {
    const waiting = (busy: (player: Player) => boolean) => this.#present().some(busy);
    if (this.phase === "write") {
      if (!waiting((player) => !this.#wrote(player))) this.#collect();
    } else if (this.phase === "medals") {
      if (!waiting((player) => !this.#awarded(player))) this.#rank();
    } else if (this.phase === "vote") {
      const duel = this.#duels[this.#at]!;
      if (!waiting((player) => !this.#isAuthor(duel, player) && !duel.votes.has(player))) this.#reveal(duel);
    }
  }

  // --- What players get to see ---

  #update(): void {
    if (this.#closed) return;
    for (const { id } of this.players) this.#deps.send(id, "state", this.state(id));
  }

  #duelView(duel: Duel, you: string): DuelView {
    const yours = duel.answers.findIndex((answer) => answer.player.id === you && answer.kind !== "missed");
    const vote = [...duel.votes].find(([player]) => player.id === you)?.[1];
    return {
      number: this.#at + 1,
      of: this.#duels.length,
      prompt: duel.prompt,
      answers: [duel.answers[0].text, duel.answers[1].text],
      yours: yours < 0 ? null : (yours as 0 | 1),
      vote: vote ?? null,
      votes: duel.votes.size,
      ...(this.phase === "reveal" && duel.sides && { jinx: duel.jinx, sides: duel.sides }),
    };
  }

  #finaleView(player: Player | undefined): Finale {
    const yours = this.#answers.findIndex((answer) => answer.player === player);
    return {
      prompt: this.#answers[0]?.prompt ?? "",
      answers: this.#answers.map((answer) => answer.text),
      yours: yours < 0 ? null : yours,
      picks: (player && this.#medals.get(player)) ?? [],
      medals: player ? this.#choices(player) : 0,
      votes: this.players.filter(this.#awarded).length,
      ...(this.phase === "podium" && { places: this.#places }),
    };
  }

  state(you: string): State {
    const { phase } = this;
    const player = this.#player(you);
    const duel = this.#duels[this.#at];
    return {
      you,
      language: this.#deps.language,
      phase,
      left: Math.max(0, this.#until - Date.now()),
      total: this.#total,
      round: this.#round,
      rounds: this.#settings.rounds + 1,
      final: this.#final,
      worth: this.#worth,
      two: this.#two,
      players: this.players.map((one) => ({
        ...face(one), online: one.online, score: one.score, gain: one.score - one.before, wins: this.#deps.wins(one.id),
        ...(phase === "write" && this.#answers.some((answer) => answer.player === one) && { done: this.#wrote(one) }),
      })),
      ...(phase === "write" && {
        tasks: this.#answers.filter((answer) => answer.player === player)
          .map(({ prompt, draft, text }) => ({ prompt, draft, answer: text || null })),
      }),
      ...(duel && ["show", "vote", "reveal"].includes(phase) && { duel: this.#duelView(duel, you) }),
      ...((phase === "medals" || phase === "podium") && { finale: this.#finaleView(player) }),
      ...(phase === "end" && {
        winners: this.#winners.map(({ id }) => id),
        best: this.#winners.map(({ best }) => (best ? { prompt: best.prompt, text: best.text } : null)),
      }),
    };
  }
}
