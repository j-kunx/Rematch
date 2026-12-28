import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import type { Language } from "../geobingo/words.ts";
import type { Person } from "../rooms.ts";
import { isSameOrigin, RateLimiter } from "../security.ts";
import type { Sessions } from "../session.ts";
import Game, { PLOTS } from "./game.ts";
import { splitWords, type WordhintsSettings } from "./settings.ts";
import { WORDS } from "./words.ts";

/** What the rooms remember between games. */
type Memory = { points: Record<string, number>; wins: [number, number]; used: Set<string> };

const plot = z.int().min(0).max(24);
const step = z.int().min(0);
const crew = z.union([z.literal(0), z.literal(1)]);
const schemas = {
  seat: z.tuple([crew.nullable(), z.enum(["scout", "digger"])]),
  mix: z.tuple([]),
  begin: z.tuple([]),
  hint: z.tuple([z.string().max(200), z.int().min(0).max(9).nullable()]),
  mark: z.tuple([plot]),
  dig: z.tuple([plot, step]),
  pass: z.tuple([step]),
};

export function attachWordhints(server: HttpServer, sessions: Sessions) {
  const games = new Map<string, Game>();
  const memories = new Map<string, Memory>();
  const sockets = new Map<string, Set<Socket>>();
  const codes = new Map<string, string>();
  const eventLimiter = new RateLimiter(200, 5000);

  const io = new Server(server, {
    path: "/wordhints/socket.io",
    serveClient: false,
    maxHttpBufferSize: 4 * 1024,
    destroyUpgrade: false,
    transports: ["websocket"],
    allowRequest: (req, done) => {
      const ok = isSameOrigin(req) && sessions.read(req) !== undefined;
      done(ok ? null : "Sign in first", ok);
    },
  });

  const emit = (id: string, event: string, data?: unknown) => {
    for (const socket of sockets.get(id) ?? []) data === undefined ? socket.emit(event) : socket.emit(event, data);
  };
  const gameOf = (id: string) => games.get(codes.get(id) ?? "");

  io.on("connection", (socket) => {
    const session = sessions.read(socket.request);
    if (!session) return void socket.disconnect(true);
    const { id } = session;
    const mine = sockets.get(id) ?? new Set();
    sockets.set(id, mine);
    mine.add(socket);
    const game = gameOf(id);
    if (game) game.setOnline(id, true);
    else socket.emit("gone");
    listen(socket, id);

    socket.on("disconnect", () => {
      eventLimiter.reset(socket.id);
      mine.delete(socket);
      if (mine.size) return;
      if (sockets.get(id) === mine) sockets.delete(id);
      gameOf(id)?.setOnline(id, false);
    });
  });

  function listen(socket: Socket, id: string): void {
    for (const event of Object.keys(schemas) as (keyof typeof schemas)[]) {
      socket.on(event, (...raw: unknown[]) => {
        if (!eventLimiter.hit(socket.id)) return;
        const args = schemas[event].safeParse(raw);
        if (!args.success) return;
        try {
          const game = gameOf(id);
          (game?.[event] as ((id: string, ...args: unknown[]) => void) | undefined)?.call(game, id, ...args.data);
        } catch (e) {
          console.error(`Word Hints ${event} failed:`, e);
        }
      });
    }
  }

  const leave = (code: string, id: string) => {
    if (codes.get(id) !== code) return;
    codes.delete(id);
    games.get(code)?.leave(id);
    emit(id, "gone");
  };
  const stop = (code: string) => {
    const game = games.get(code);
    if (!game) return;
    game.close();
    games.delete(code);
    for (const { id } of game.players) {
      codes.delete(id);
      emit(id, "gone");
    }
  };

  return {
    /** Opens the game for everyone in the room. The rounds begin in the game. */
    start(code: string, people: Iterable<Person>, host: string, language: Language, settings: WordhintsSettings): string | undefined {
      const all = [...people];
      if (all.length < 2) return "Word Hints needs at least 2 players.";
      if (settings.ownWordsOnly && settings.ownWords && splitWords(settings.ownWords).length < PLOTS) {
        return `A field needs at least ${PLOTS} words. Add more, or mix them with ours.`;
      }
      stop(code);
      for (const { id } of all) {
        const old = codes.get(id);
        if (old !== undefined) leave(old, id);
        codes.set(id, code);
      }
      const memory: Memory = memories.get(code) ?? { points: {}, wins: [0, 0], used: new Set() };
      memories.set(code, memory);
      const game = new Game(all, host, language, settings, {
        words: WORDS[language],
        used: memory.used,
        wins: memory.wins,
        won(ids) {
          for (const id of ids) memory.points[id] = (memory.points[id] ?? 0) + 1;
        },
        send: emit,
      });
      games.set(code, game);
      for (const { id } of all) if (sockets.has(id)) game.setOnline(id, true);
    },
    stop,
    join(code: string, person: Person): void {
      const game = games.get(code);
      if (!game) return;
      const old = codes.get(person.id);
      if (old !== undefined && old !== code) leave(old, person.id);
      codes.set(person.id, code);
      game.join(person, sockets.has(person.id));
    },
    leave,
    setHost: (code: string, id: string): void => games.get(code)?.setHost(id),
    /** Shows a new name or character. */
    update: (person: Person): void => gameOf(person.id)?.rename(person),
    /** Rounds won, as points for the lobby. */
    points: (code: string): Record<string, number> | undefined => memories.get(code)?.points,
    closeRoom(code: string): void {
      stop(code);
      memories.delete(code);
    },
    disconnect(id: string): void {
      for (const socket of [...(sockets.get(id) ?? [])]) socket.disconnect(true);
    },
    close(): void {
      for (const game of games.values()) game.close();
      void io.close();
    },
  };
}
