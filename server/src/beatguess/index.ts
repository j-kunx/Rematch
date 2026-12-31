import { randomBytes } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import type { Person } from "../rooms.ts";
import { isSameOrigin, RateLimiter } from "../security.ts";
import type { Sessions } from "../session.ts";
import Game, { TIMING, type Clip, type Timing } from "./game.ts";
import type { File, Track } from "./previews.ts";
import type { BeatGuessSettings } from "./settings.ts";
import { songsFor, type Song } from "./songs.ts";

export type LoadTrack = (song: Song) => Promise<Track | undefined>;

export function attachBeatGuess(
  server: HttpServer, sessions: Sessions, room: { ended(code: string): void }, load: LoadTrack, timing: Timing = TIMING,
) {
  const games = new Map<string, Game>();
  /** Final scores, for the lobby. */
  const scores = new Map<string, Record<string, number>>();
  const heard = new Map<string, Set<Song>>();
  const sockets = new Map<string, Set<Socket>>();
  const codes = new Map<string, string>();
  const chatLimiter = new RateLimiter(10, 5000);
  /** Clips and covers of the running games. Their random names do not give the song away. */
  const files = new Map<string, File>();

  const keep = (file: File) => {
    const name = randomBytes(12).toString("hex");
    files.set(name, file);
    return `/beatguess/media/${name}`;
  };
  const forget = (url?: string) => files.delete(url?.split("/").at(-1) ?? "");
  const drop = (clip: Clip) => {
    forget(clip.audio);
    forget(clip.cover);
  };

  const io = new Server(server, {
    path: "/beatguess/socket.io",
    serveClient: false,
    maxHttpBufferSize: 8 * 1024,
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

    socket.on("chat", (...raw: unknown[]) => {
      const args = z.tuple([z.string().max(1000)]).safeParse(raw);
      const running = gameOf(id);
      if (!args.success || !running) return;
      if (!chatLimiter.hit(id)) return void socket.emit("chat", { kind: "info", text: "You are writing too fast." });
      try {
        running.chat(id, args.data[0]);
      } catch (e) {
        console.error("Beat Guess chat failed:", e);
      }
    });
    socket.on("disconnect", () => {
      mine.delete(socket);
      if (mine.size) return;
      if (sockets.get(id) === mine) sockets.delete(id);
      gameOf(id)?.setOnline(id, false);
    });
  });

  const leave = (code: string, id: string) => {
    if (codes.get(id) !== code) return;
    codes.delete(id);
    games.get(code)?.leave(id);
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
    start(code: string, people: Iterable<Person>, settings: BeatGuessSettings): string | undefined {
      const all = [...people];
      if (all.length < 2) return "Beat Guess needs at least 2 players.";
      const songs = songsFor(settings.packs, settings.genres);
      const count = songs.flat().length;
      if (count < settings.songs) return `Only ${count} ${count === 1 ? "song fits" : "songs fit"} your choice. Turn on more music or play fewer songs.`;
      stop(code);
      for (const { id } of all) {
        const old = codes.get(id);
        if (old !== undefined) leave(old, id);
        codes.set(id, code);
      }
      if (!heard.has(code)) heard.set(code, new Set());
      const game = new Game(all, settings, {
        songs,
        heard: heard.get(code)!,
        timing,
        async load(song) {
          const track = await load(song);
          return track && { audio: keep(track.audio), cover: track.cover && keep(track.cover), link: track.link };
        },
        drop,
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
    setHost(): void {}, // The host has no special part in it
    /** Shows a new name or character. */
    update: (person: Person): void => gameOf(person.id)?.rename(person),
    /** The points of the running or the last game. */
    points: (code: string): Record<string, number> | undefined => games.get(code)?.points() ?? scores.get(code),
    /** A clip or cover of a running game. */
    file: (name: string): File | undefined => files.get(name),
    closeRoom(code: string): void {
      stop(code);
      scores.delete(code);
      heard.delete(code);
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
