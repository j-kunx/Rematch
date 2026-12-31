import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import type { z } from "zod";
import type { Language } from "./geobingo/words.ts";
import type { Teams } from "./golf/settings.ts";
import type { Person } from "./rooms.ts";
import { isSameOrigin, RateLimiter } from "./security.ts";
import type { Sessions } from "./session.ts";

/** What a game gets when it starts. */
export type Deps<S> = {
  people: Person[];
  /** Id of the room's host at the start. `setHost` tells about changes. */
  host: string;
  language: Language;
  /** A copy, so changes in the lobby do not reach a running game. */
  settings: S;
  /** Everyone's team, counted from 0. Empty in games without teams. */
  teams: ReadonlyMap<string, number>;
  /** Games won in this room so far. */
  wins(id: string): number;
  /** Counts a won game. The lobby shows it as points. */
  won(id: string): void;
  /** Sends an event to every open page of one person. `live` ones, such as voices, are skipped for pages that cannot keep up. */
  send(id: string, event: string, data?: unknown, live?: boolean): void;
  /** The game is over by itself, after the result was shown. Everyone goes back to the lobby. */
  ended(): void;
};

/** A running game. */
export interface Playing {
  /** Someone came into the room during the game. Also called for people who are already in it. */
  join(person: Person, connected: boolean): void;
  leave(id: string): void;
  /** Called with true when someone's page connects. It has to get the whole state then. */
  setOnline(id: string, online: boolean): void;
  /** A new name or character. */
  rename(person: Person): void;
  setHost?(id: string): void;
  /** A checked message from a player's page. */
  on(id: string, event: string, args: any[]): void;
  /** Stops all timers. Nothing may be sent afterwards. */
  close(): void;
}

export type GameModule<S extends object> = {
  id: string;
  name: string;
  minPlayers: number;
  defaults(): S;
  /** Changes some settings. Returns a message if that did not work. */
  change(settings: S, body: unknown): string | undefined;
  /** How many teams there are with these settings. 0: none. */
  teams?(settings: S): number;
  /** The settings as people see them in the lobby, if not all of them are for everyone. */
  view?(settings: S, isHost: boolean): object;
  /** Returns a message if the game cannot start with these people and settings. */
  check?(people: Person[], settings: S, teams: ReadonlyMap<string, number>): string | undefined;
  /** What pages may send: the name of each event and its arguments as a tuple. */
  events: Record<string, z.ZodType<unknown[]>>;
  /** Largest message in bytes. */
  maxMessage?: number;
  /** Most messages from one page in 5 seconds. */
  rate?: number;
  /** `seen` belongs to the room and outlasts the game, to keep songs or pictures from coming twice. */
  create(deps: Deps<S>, seen: Set<unknown>): Playing;
};

/** Messages that may wait for a slow page before live ones are skipped. */
const MAX_WAITING = 60;

/** Connects a game to the site: its sockets, who plays where, and the games won. */
export function attachGame<S extends object>(
  module: GameModule<S>, server: HttpServer, sessions: Sessions, room: { ended(code: string): void },
) {
  type Running = { game: Playing; people: Set<string> };
  const games = new Map<string, Running>();
  const wins = new Map<string, Record<string, number>>();
  const seen = new Map<string, Set<unknown>>();
  const sockets = new Map<string, Set<Socket>>();
  const codes = new Map<string, string>();
  const limiter = new RateLimiter(module.rate ?? 200, 5000);

  const io = new Server(server, {
    path: `/${module.id}/socket.io`,
    serveClient: false,
    maxHttpBufferSize: module.maxMessage ?? 4 * 1024,
    destroyUpgrade: false,
    transports: ["websocket"],
    allowRequest: (req, done) => {
      const ok = isSameOrigin(req) && sessions.read(req) !== undefined;
      done(ok ? null : "Sign in first", ok);
    },
  });

  const emit = (id: string, event: string, data?: unknown, live = false) => {
    for (const socket of sockets.get(id) ?? []) {
      // Late voices are useless, and would pile up in memory.
      if (live && socket.conn["writeBuffer"].length > MAX_WAITING) continue;
      data === undefined ? socket.emit(event) : socket.emit(event, data);
    }
  };
  const gameOf = (id: string) => games.get(codes.get(id) ?? "")?.game;

  io.on("connection", (socket) => {
    const session = sessions.read(socket.request);
    if (!session) return void socket.disconnect(true);
    const { id } = session;
    const mine = sockets.get(id) ?? new Set();
    sockets.set(id, mine);
    mine.add(socket);
    for (const [event, schema] of Object.entries(module.events)) {
      socket.on(event, (...raw: unknown[]) => {
        if (!limiter.hit(socket.id)) return;
        const args = schema.safeParse(raw);
        if (!args.success) return;
        try {
          gameOf(id)?.on(id, event, args.data);
        } catch (e) {
          console.error(`${module.name} ${event} failed:`, e);
        }
      });
    }
    socket.on("disconnect", () => {
      limiter.reset(socket.id);
      mine.delete(socket);
      if (mine.size) return;
      if (sockets.get(id) === mine) sockets.delete(id);
      gameOf(id)?.setOnline(id, false);
    });
    const game = gameOf(id);
    if (game) game.setOnline(id, true);
    else socket.emit("gone");
  });

  const leave = (code: string, id: string) => {
    if (codes.get(id) !== code) return;
    codes.delete(id);
    const running = games.get(code);
    running?.people.delete(id);
    running?.game.leave(id);
    emit(id, "gone");
  };
  const stop = (code: string) => {
    const running = games.get(code);
    if (!running) return;
    running.game.close();
    games.delete(code);
    for (const id of running.people) {
      codes.delete(id);
      emit(id, "gone");
    }
  };

  return {
    /** Begins a game with everyone in the room. Returns a message if that did not work. */
    start(code: string, people: Iterable<Person>, host: string, language: Language, settings: S, teams: Teams): string | undefined {
      const all = [...people].map(({ id, name, avatar }) => ({ id, name, avatar }));
      if (all.length < module.minPlayers) return `${module.name} needs at least ${module.minPlayers} players.`;
      const count = module.teams?.(settings) ?? 0;
      const sides = new Map(count ? all.map(({ id }) => [id, teams.get(id) ?? 0]) : []);
      const error = module.check?.(all, settings, sides);
      if (error) return error;
      stop(code);
      for (const { id } of all) {
        const old = codes.get(id);
        if (old !== undefined) leave(old, id);
        codes.set(id, code);
      }
      const won = wins.get(code) ?? {};
      wins.set(code, won);
      if (!seen.has(code)) seen.set(code, new Set());
      const game = module.create({
        people: all, host, language, settings: structuredClone(settings), teams: sides,
        wins: (id) => won[id] ?? 0,
        won: (id) => void (won[id] = (won[id] ?? 0) + 1),
        send: emit,
        ended() {
          if (games.get(code)?.game !== game) return;
          stop(code);
          room.ended(code);
        },
      }, seen.get(code)!);
      games.set(code, { game, people: new Set(all.map(({ id }) => id)) });
      for (const { id } of all) if (sockets.has(id)) game.setOnline(id, true);
    },
    stop,
    join(code: string, { id, name, avatar }: Person): void {
      const running = games.get(code);
      if (!running) return;
      const old = codes.get(id);
      if (old !== undefined && old !== code) leave(old, id);
      codes.set(id, code);
      running.people.add(id);
      running.game.join({ id, name, avatar }, sockets.has(id));
    },
    leave,
    setHost: (code: string, id: string): void => games.get(code)?.game.setHost?.(id),
    /** Shows a new name or character. */
    update: ({ id, name, avatar }: Person): void => gameOf(id)?.rename({ id, name, avatar }),
    /** Games won, as points for the lobby. */
    points: (code: string): Record<string, number> | undefined => wins.get(code),
    closeRoom(code: string): void {
      stop(code);
      wins.delete(code);
      seen.delete(code);
    },
    disconnect(id: string): void {
      for (const socket of [...(sockets.get(id) ?? [])]) socket.disconnect(true);
    },
    close(): void {
      for (const { game } of games.values()) game.close();
      void io.close();
    },
  };
}
