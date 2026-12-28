import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import type { Person } from "../rooms.ts";
import { isSameOrigin, RateLimiter } from "../security.ts";
import type { Sessions } from "../session.ts";
import Game, { MAX_SEATS, shuffled, TIMING, type Timing } from "./game.ts";
import type { LuegenSettings } from "./settings.ts";

export function attachLuegen(
  server: HttpServer, sessions: Sessions, room: { ended(code: string): void },
  timing: Timing = TIMING,
) {
  const games = new Map<string, Game>();
  /** Games won in each room. */
  const wins = new Map<string, Record<string, number>>();
  /** Who had to watch the last game in each room. They get a seat first. */
  const watched = new Map<string, Set<string>>();
  const sockets = new Map<string, Set<Socket>>();
  const codes = new Map<string, string>();
  const eventLimiter = new RateLimiter(200, 5000);

  const io = new Server(server, {
    path: "/luegen/socket.io",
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
    const on = <T>(event: string, schema: z.ZodType<T>, action: (args: T) => void) =>
      socket.on(event, (...raw: unknown[]) => {
        if (!eventLimiter.hit(socket.id)) return;
        const args = schema.safeParse(raw);
        if (!args.success) return;
        try {
          action(args.data);
        } catch (e) {
          console.error(`Lügen ${event} failed:`, e);
        }
      });
    on("lay", z.tuple([z.array(z.string().max(4)).min(1).max(4), z.string().max(2).optional()]), ([cards, rank]) => gameOf(id)?.lay(id, cards, rank));
    on("call", z.tuple([]), () => gameOf(id)?.call(id));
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
    /** Begins a game right away with everyone in the room. Returns a message if that did not work. */
    start(code: string, people: Iterable<Person>, settings: LuegenSettings): string | undefined {
      const all = [...people];
      if (all.length < 2) return "Lügen needs at least 2 players.";
      stop(code);
      for (const { id } of all) {
        const old = codes.get(id);
        if (old !== undefined) leave(old, id);
        codes.set(id, code);
      }
      const waited = watched.get(code);
      const seated = shuffled(all).sort((a, b) => Number(waited?.has(b.id) ?? false) - Number(waited?.has(a.id) ?? false));
      watched.set(code, new Set(seated.slice(MAX_SEATS).map(({ id }) => id)));
      const won = wins.get(code) ?? {};
      wins.set(code, won);
      const game = new Game(seated, settings, {
        timing,
        wins: (id) => won[id] ?? 0,
        won: (id) => void (won[id] = (won[id] ?? 0) + 1),
        send: emit,
        ended() {
          stop(code);
          room.ended(code);
        },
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
    /** The host has no special role in this game. */
    setHost(_code: string, _id: string): void {},
    /** Shows a new name or character. */
    update: (person: Person): void => gameOf(person.id)?.rename(person),
    /** Games won, as points for the lobby. */
    points: (code: string): Record<string, number> | undefined => wins.get(code),
    closeRoom(code: string): void {
      stop(code);
      wins.delete(code);
      watched.delete(code);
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
