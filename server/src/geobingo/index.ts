import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import type { Config } from "../config.ts";
import { isSameOrigin, RateLimiter } from "../security.ts";
import type { Avatar, Sessions } from "../session.ts";
import { countryAt, countryName, isCountry } from "./countries.ts";
import Game, { MAX_WORD_LENGTH, MAX_WORDS } from "./game.ts";
import Player from "./player.ts";
import { lookupRegion, REGION_KEYS } from "./region.ts";
import type { Language } from "./words.ts";

const IDLE_MS = 60 * 60 * 1000;

const index = z.int().min(0).max(100_000);
const id = z.string().max(64);
const lat = z.number().min(-90).max(90);
const long = z.number().min(-180).max(180);
const panoSchema = z.object({
  pano: z.object({
    pano: z.string().min(1).max(256),
    pov: z.object({
      heading: z.number(),
      pitch: z.number(),
      zoom: z.number().min(0).max(10).default(1),
    }),
  }),
  position: z.object({ lat, long }),
});

const settingsSchema = z
  .strictObject({
    minutes: z.int().min(1).max(60),
    excluded: z.array(z.string().refine(isCountry)).max(300),
    anonVoting: z.boolean(),
    guestWords: z.boolean(),
    restriction: z.strictObject({ key: z.enum(REGION_KEYS), val: z.string().regex(/^[A-Z]{2}$/) }).nullable(),
  })
  .partial();
const wordId = z.string().max(32);
const wordsSchema = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("add"), text: z.string().max(20_000).optional() }),
  z.strictObject({ op: z.literal("edit"), id: wordId, text: z.string().trim().min(1).max(MAX_WORD_LENGTH) }),
  z.strictObject({ op: z.literal("shuffle"), keep: z.array(wordId).max(MAX_WORDS) }),
  z.strictObject({ op: z.literal("replace"), id: wordId }),
  z.strictObject({ op: z.literal("remove"), id: wordId }),
]);

type Person = { id: string; name: string; avatar: Avatar };

/** The room decides who is in and who is host, so the game asks it for both. */
type RoomActions = {
  makeHost(code: string, id: string): void;
  kick(code: string, id: string): void;
  /** The game went back to the lobby by itself. */
  ended(code: string): void;
};

export function attachGeoBingo(server: HttpServer, config: Config, sessions: Sessions, room: RoomActions) {
  const players = new Map<string, Player>();
  const lobbies = new Map<string, Game>();
  const eventLimiter = new RateLimiter(500, 5000);

  const io = new Server(server, {
    path: "/geobingo/socket.io",
    serveClient: false,
    maxHttpBufferSize: 32 * 1024,
    destroyUpgrade: false,
    // Browsers leave out Origin on same-origin polling, but always send it for WebSockets.
    transports: ["websocket"],
    allowRequest: (req, done) => {
      const ok = isSameOrigin(req) && sessions.read(req) !== undefined;
      done(ok ? null : "Sign in first", ok);
    },
  });

  const sweep = setInterval(() => {
    const cutoff = Date.now() - IDLE_MS;
    for (const [key, player] of players) {
      if (!player.online && !player.lobby && player.lastSeen < cutoff) players.delete(key);
    }
  }, 60_000);
  sweep.unref();

  io.on("connection", (socket) => {
    const session = sessions.read(socket.request);
    if (!session) return void socket.disconnect(true);

    let player = players.get(session.id);
    if (!player) players.set(session.id, (player = new Player(session.id, session.name)));
    player.name = session.name;
    player.avatar = session.avatar;
    player.sockets.add(socket);
    player.lobby?.update();
    listen(socket, player);

    socket.on("disconnect", () => {
      player.sockets.delete(socket);
      player.lastSeen = Date.now();
      eventLimiter.reset(socket.id);
      player.lobby?.update();
    });
  });

  function listen(socket: Socket, player: Player): void {
    /** Checks every message before it reaches the game and keeps errors from stopping the server. */
    const on = <T extends z.ZodTuple>(
      event: string,
      schema: T,
      handler: (args: z.output<T>, reply: (value?: unknown) => void) => unknown,
    ) => {
      socket.on(event, async (...raw: unknown[]) => {
        if (!eventLimiter.hit(socket.id)) return;
        const last = raw.at(-1);
        const reply = typeof last === "function" ? (raw.pop() as (value?: unknown) => void) : () => {};
        const args = schema.safeParse(raw);
        if (!args.success) return;
        try {
          await handler(args.data, reply);
        } catch (e) {
          console.error(`GeoBingo ${event} failed:`, e);
        }
      });
    };
    const onHost = <T extends z.ZodTuple>(
      event: string,
      schema: T,
      handler: (game: Game, args: z.output<T>) => unknown,
    ) =>
      on(event, schema, (args) => {
        if (player.lobby?.host === player) return handler(player.lobby, args);
      });
    const none = z.tuple([]);

    on("init", none, (_args, reply) => reply({ playerAndGame: player.state(), time: Date.now() }));

    onHost("makeHost", z.tuple([id]), (game, [target]) => room.makeHost(game.title, target));
    onHost("kick", z.tuple([id]), (game, [target]) => room.kick(game.title, target));

    onHost("endGame", none, (game) => game.end());
    on("capture", z.tuple([index, panoSchema]), async ([i, pano], reply) => {
      const game = player.lobby;
      if (!game || game.phase !== "ingame") return reply({ error: "No round is running." });
      // Taking a photo back is always fine.
      const adding = !game.captures.some((c) => c.word === i && c.player === player);
      const country = countryAt(pano.position.lat, pano.position.long);
      if (adding && country && game.excluded.includes(country)) {
        return reply({ error: `Photos from ${countryName(country)} do not count in this round.` });
      }
      const { restriction } = game;
      if (adding && restriction && config.regionKey) {
        // If the lookup service is down, the capture counts and the group decides by voting.
        const region = await lookupRegion(config.regionKey, pano.position.lat, pano.position.long).catch(() => undefined);
        if (region && region[restriction.key] !== restriction.val) {
          return reply({ error: "This place is outside the allowed region." });
        }
      }
      if (player.lobby !== game || !game.toggleCapture(player, pano, i)) reply({ error: "That did not count." });
      else reply({});
    });

    onHost("setCaptureIndex", z.tuple([index]), (game, [i]) => game.setCaptureIndex(i));
    on("vote", z.tuple([z.enum(["keep", "remove"]), index]), ([vote, i]) => player.lobby?.vote(player, vote, i));
    on("hideCapture", z.tuple([index]), ([i]) => player.lobby?.editCapture(i, { nsfw: true }));
    onHost("removeCapture", z.tuple([z.boolean(), index]), (game, [removed, i]) => game.editCapture(i, { removed }));
    onHost("extraPoint", z.tuple([z.boolean(), index]), (game, [extrapoint, i]) => game.editCapture(i, { extrapoint }));
    onHost("score", none, (game) => game.goToScore());
    onHost("backToVoting", none, (game) => game.backToVoting());
    onHost("nextRound", none, (game) => game.nextRound());
  }

  const playerFor = (person: Person): Player => {
    let player = players.get(person.id);
    if (!player) players.set(person.id, (player = new Player(person.id, person.name)));
    player.avatar = person.avatar;
    return player;
  };

  /** The game of a room that is in the lobby, where words and settings may change. */
  const inLobby = (code: string): Game | undefined => {
    const game = lobbies.get(code);
    return game?.phase === "lobby" ? game : undefined;
  };

  return {
    /** Prepares the game of a new room. */
    open(code: string, host: Person, language: Language): void {
      if (lobbies.has(code)) return;
      const game = new Game(playerFor(host), code, () => room.ended(code));
      game.lng = language;
      lobbies.set(code, game);
    },
    lobby: (code: string) => lobbies.get(code)?.lobby(),
    /** Whether the host lets everyone change the words. */
    guestWords: (code: string) => lobbies.get(code)?.guestWords ?? false,
    /** Changes settings. Returns a message if that did not work, like `words` and `start`. */
    change(code: string, body: unknown): string | undefined {
      const game = inLobby(code);
      if (!game) return "End the current game first.";
      const { data } = settingsSchema.safeParse(body);
      if (!data) return "This setting is not possible.";
      if (data.restriction && !config.regionKey) return "This server cannot limit places.";
      if (data.minutes !== undefined) game.time = data.minutes;
      if (data.excluded !== undefined) game.excluded = [...new Set(data.excluded)];
      if (data.anonVoting !== undefined) game.anonVoting = data.anonVoting;
      if (data.guestWords !== undefined) game.guestWords = data.guestWords;
      if (data.restriction !== undefined) game.restriction = data.restriction;
    },
    words(code: string, body: unknown): string | undefined {
      const game = inLobby(code);
      if (!game) return "End the current game first.";
      const { data } = wordsSchema.safeParse(body);
      if (!data) return `Words need 1 to ${MAX_WORD_LENGTH} characters.`;
      switch (data.op) {
        case "add":
          return game.addWords(data.text);
        case "edit":
          return void game.editWord(data.id, data.text);
        case "shuffle":
          return void game.replaceWords((id) => !data.keep.includes(id));
        case "replace":
          return void game.replaceWords((id) => id === data.id);
        case "remove":
          return void game.removeWord(data.id);
      }
    },
    /** Begins a round right away with everyone in the room. */
    start(code: string, people: Iterable<Person>, hostId: string): string | undefined {
      const game = lobbies.get(code);
      if (!game) return "This room is closed.";
      if (!game.words.length) return "Add at least one word first.";
      if (game.phase !== "lobby") game.stop();
      for (const person of people) game.join(playerFor(person));
      game.makeHost(hostId);
      game.start();
    },
    stop(code: string): void {
      lobbies.get(code)?.stop();
    },
    join(code: string, person: Person): void {
      lobbies.get(code)?.join(playerFor(person));
    },
    leave(code: string, playerId: string): void {
      const player = players.get(playerId);
      if (!player || player.lobby?.title !== code) return;
      player.lobby.leave(player);
      player.sendState();
    },
    setHost(code: string, playerId: string): void {
      lobbies.get(code)?.makeHost(playerId);
    },
    setLanguage(code: string, language: Language): void {
      const game = lobbies.get(code);
      if (!game) return;
      game.lng = language;
      game.update();
    },
    kick(code: string, playerId: string): void {
      lobbies.get(code)?.kick(playerId);
    },
    closeRoom(code: string): void {
      lobbies.get(code)?.close();
      lobbies.delete(code);
    },
    rename(playerId: string, name: string): void {
      const player = players.get(playerId);
      if (!player) return;
      player.name = name;
      player.sendState();
      player.lobby?.update();
    },
    disconnect(playerId: string): void {
      const player = players.get(playerId);
      if (!player) return;
      for (const socket of [...player.sockets]) socket.disconnect(true);
    },
    close(): void {
      clearInterval(sweep);
      for (const game of lobbies.values()) game.close();
      void io.close();
    },
  };
}
