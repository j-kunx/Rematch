import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import type { Language } from "../geobingo/words.ts";
import type { Person } from "../rooms.ts";
import { isSameOrigin, RateLimiter } from "../security.ts";
import type { Sessions } from "../session.ts";
import Game, { TIMING, type Timing } from "./game.ts";
import type { ScribbleSettings } from "./settings.ts";
import { WORDS } from "./words.ts";

const color = z.int().min(0).max(25);
// Lines may leave the canvas, because the pointer does.
const at = z.int().min(-2000).max(3000);
const opsSchema = z.array(z.union([
  z.tuple([z.literal(0)]),
  z.tuple([z.literal(1), color, z.int().min(4).max(40), at, at, at, at]),
  z.tuple([z.literal(2), color, z.int().min(0).max(799), z.int().min(0).max(599)]),
  z.tuple([z.literal(3)]),
])).min(1).max(300);

/** The room decides who is in, so votes to kick someone go there. */
type RoomActions = { ended(code: string): void; kick(code: string, id: string): boolean };

export function attachScribble(server: HttpServer, sessions: Sessions, room: RoomActions, timing: Timing = TIMING) {
  const games = new Map<string, Game>();
  /** Final scores, for the lobby. */
  const scores = new Map<string, Record<string, number>>();
  const sockets = new Map<string, Set<Socket>>();
  const codes = new Map<string, string>();
  const eventLimiter = new RateLimiter(500, 5000);
  const chatLimiter = new RateLimiter(10, 5000);

  const io = new Server(server, {
    path: "/scribble/socket.io",
    serveClient: false,
    maxHttpBufferSize: 32 * 1024,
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
    const game = gameOf(id);
    // First, so that this page gets the drawing before any news about it.
    if (game) socket.emit("canvas", game.canvas);
    else socket.emit("gone");
    mine.add(socket);
    game?.setOnline(id, true);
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
    /** Checks every message before it reaches the game and keeps errors from stopping the server. */
    const on = <T extends z.ZodTuple>(event: string, schema: T, handler: (game: Game, args: z.output<T>) => void) => {
      socket.on(event, (...raw: unknown[]) => {
        if (!eventLimiter.hit(socket.id)) return;
        const game = gameOf(id);
        const args = schema.safeParse(raw);
        if (!game || !args.success) return;
        try {
          handler(game, args.data);
        } catch (e) {
          console.error(`Scribble ${event} failed:`, e);
        }
      });
    };
    on("choose", z.tuple([z.int().min(0).max(4)]), (game, [index]) => game.choose(id, index));
    on("chat", z.tuple([z.string().max(1000)]), (game, [text]) => {
      if (chatLimiter.hit(id)) game.chat(id, text);
      else socket.emit("chat", { kind: "info", text: "You are writing too fast." });
    });
    on("draw", z.tuple([opsSchema]), (game, [ops]) => game.draw(id, ops));
    on("undo", z.tuple([]), (game) => game.undo(id));
    on("rate", z.tuple([z.boolean()]), (game, [good]) => game.rate(id, good));
    on("votekick", z.tuple([z.string().max(64)]), (game, [target]) => game.votekick(id, target));
  }

  const remove = (code: string, id: string, action: "leave" | "kick") => {
    if (codes.get(id) !== code) return;
    codes.delete(id);
    games.get(code)?.[action](id);
    emit(id, "gone");
  };
  /** Ends a game and keeps its scores. */
  const stop = (code: string) => {
    const game = games.get(code);
    if (!game) return;
    game.close();
    games.delete(code);
    scores.set(code, game.points());
    for (const { id } of game.players) {
      codes.delete(id);
      emit(id, "gone");
    }
  };

  return {
    /** Begins a game right away with everyone in the room. Returns a message if that did not work. */
    start(code: string, people: Iterable<Person>, hostId: string, language: Language, settings: ScribbleSettings): string | undefined {
      const all = [...people];
      if (all.length < 2) return "Scribble needs at least 2 players.";
      stop(code);
      for (const { id } of all) {
        const old = codes.get(id);
        if (old !== undefined) remove(old, id, "leave");
        codes.set(id, code);
      }
      const game = new Game(all, hostId, language, settings, {
        words: WORDS,
        timing,
        send: (id, event, data) => emit(id, event, data),
        kick: (id) => room.kick(code, id),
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
      if (old !== undefined && old !== code) remove(old, person.id, "leave");
      codes.set(person.id, code);
      emit(person.id, "canvas", game.canvas);
      game.join(person, sockets.has(person.id));
    },
    leave: (code: string, id: string): void => remove(code, id, "leave"),
    kick: (code: string, id: string): void => remove(code, id, "kick"),
    setHost: (code: string, id: string): void => games.get(code)?.setHost(id),
    /** Shows a new name or character. */
    update: (person: Person): void => gameOf(person.id)?.rename(person),
    /** The points of the running or the last game. */
    points: (code: string): Record<string, number> | undefined => games.get(code)?.points() ?? scores.get(code),
    closeRoom(code: string): void {
      stop(code);
      scores.delete(code);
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
