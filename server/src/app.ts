import express, { type NextFunction, type Request, type Response } from "express";
import { readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { attachBeatGuess, type LoadTrack } from "./beatguess/index.ts";
import { loadTrack } from "./beatguess/previews.ts";
import { changeBeatGuess } from "./beatguess/settings.ts";
import type { Config } from "./config.ts";
import { countryAreas, countryMap } from "./geobingo/countries.ts";
import { attachGolf } from "./golf/index.ts";
import { changeGolf, fillTeams, shuffleTeams } from "./golf/settings.ts";
import { attachFuse } from "./fuse/index.ts";
import { changeFuse } from "./fuse/settings.ts";
import { attachGeoBingo } from "./geobingo/index.ts";
import { LANGUAGES } from "./geobingo/words.ts";
import { attachGeoDuel } from "./geoduel/index.ts";
import { areaCodes } from "./geoduel/places.ts";
import { changeGeoDuel } from "./geoduel/settings.ts";
import { attachLuegen } from "./luegen/index.ts";
import { changeLuegen } from "./luegen/settings.ts";
import { attachGame, type GameModule } from "./module.ts";
import { MODULE_IDS, MODULES, type ModuleId } from "./modules.ts";
import { GAMES, isModule, Rooms, teamsOf, type GameId, type Room } from "./rooms.ts";
import { attachPoker } from "./poker/index.ts";
import { changePoker } from "./poker/settings.ts";
import { attachScribble } from "./scribble/index.ts";
import { changeScribble, splitWords } from "./scribble/settings.ts";
import { attachWordhints } from "./wordhints/index.ts";
import { changeWordhints } from "./wordhints/settings.ts";
import { isSameOrigin, RateLimiter, safeNext } from "./security.ts";
import { cleanAvatar, cleanName, Sessions, type Session } from "./session.ts";

const root = path.join(import.meta.dirname, "../..");
const publicDir = path.join(root, "server/public");
const geobingoDir = path.join(root, "games/geobingo/build");
const fonts: Record<string, string> = {
  bagel: "@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2",
  schibsted: "@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2",
};

const HUB_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
// Google's documented allowlist for the Maps JavaScript API, plus OpenStreetMap tiles.
const GEOBINGO_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.ggpht.com https://*.googleusercontent.com blob:",
  "img-src 'self' https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com https://*.ggpht.com https://tile.openstreetmap.org data: blob:",
  "frame-src https://www.google.com",
  "connect-src 'self' https://*.googleapis.com https://*.google.com https://*.gstatic.com data: blob:",
  "font-src 'self' https://fonts.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
].join("; ");

/** `loadMusic` finds the clips for Beat Guess. Tests bring their own. */
export function createApp(config: Config, loadMusic: LoadTrack = loadTrack) {
  const app = express();
  const server = http.createServer(app);
  server.setMaxListeners(60); // Every game adds its own
  const sessions = new Sessions(config);
  const gameEvents = (game: GameId) => ({
    kick(code: string, id: string): boolean {
      const room = rooms.get(code);
      return room !== undefined && kick(room, id);
    },
    ended(code: string): void {
      const room = rooms.get(code);
      if (room?.playing?.game !== game) return;
      room.playing = null;
      rooms.update(room);
    },
  });
  const geobingo = attachGeoBingo(server, config, sessions, {
    ...gameEvents("geobingo"),
    makeHost(code, id) {
      const room = rooms.get(code);
      if (room) rooms.makeHost(room, id);
    },
  });
  const scribble = attachScribble(server, sessions, gameEvents("scribble"));
  const beatguess = attachBeatGuess(server, sessions, gameEvents("beatguess"), loadMusic);
  const fuse = attachFuse(server, sessions, gameEvents("fuse"));
  const golf = attachGolf(server, sessions, gameEvents("golf"));
  const luegen = attachLuegen(server, sessions, gameEvents("luegen"));
  const poker = attachPoker(server, sessions, gameEvents("poker"));
  const wordhints = attachWordhints(server, sessions);
  const geoduel = attachGeoDuel(server, config.googleMapsKey, sessions, gameEvents("geoduel"));
  const more = Object.fromEntries(MODULE_IDS.map((id) =>
    [id, attachGame(MODULES[id] as GameModule<any>, server, sessions, gameEvents(id))])) as Record<ModuleId, ReturnType<typeof attachGame<any>>>;
  const games = { ...more, geobingo, scribble, beatguess, fuse, golf, wordhints, geoduel, luegen, poker };
  const rooms = new Rooms({
    created: (room, host) => geobingo.open(room.code, host, room.language),
    joined(room, person) {
      if (room.playing) games[room.playing.game].join(room.code, person);
    },
    left(room, id) {
      for (const game of Object.values(games)) {
        game.leave(room.code, id);
        if (!room.members.size) game.stop(room.code);
      }
    },
    hostChanged(room) {
      for (const game of Object.values(games)) game.setHost(room.code, room.host);
    },
    closed(room) {
      for (const game of Object.values(games)) game.closeRoom(room.code);
    },
    lobby(room, isHost) {
      if (room.game === "geobingo") return geobingo.lobby(room.code);
      if (isModule(room.game)) {
        const module: GameModule<any> = MODULES[room.game];
        const settings = room.more[room.game];
        const teams = teamsOf(room);
        fillTeams(room.teams, room.members.keys(), teams);
        return {
          ...(module.view?.(settings, isHost) ?? settings),
          ...(teams && { picks: Object.fromEntries(room.teams) }),
          points: more[room.game].points(room.code),
        };
      }
      if (room.game === "beatguess") return { ...room.beatguess, points: beatguess.points(room.code) };
      if (room.game === "fuse") return { ...room.fuse, points: fuse.points(room.code) };
      if (room.game === "golf") {
        fillTeams(room.teams, room.members.keys(), room.golf.teams);
        return { ...room.golf, picks: Object.fromEntries(room.teams), points: golf.points(room.code) };
      }
      if (room.game === "geoduel") {
        fillTeams(room.teams, room.members.keys(), teamsOf(room));
        return { ...room.geoduel, picks: Object.fromEntries(room.teams), points: geoduel.points(room.code) };
      }
      if (room.game === "luegen") return { ...room.luegen, points: luegen.points(room.code) };
      if (room.game === "poker") return { ...room.poker, points: poker.points(room.code) };
      if (room.game === "wordhints") {
        const { ownWords, ...settings } = room.wordhints;
        return {
          ...settings,
          ownWordCount: splitWords(ownWords).length,
          points: wordhints.points(room.code),
          ...(isHost && { ownWords }),
        };
      }
      const { ownWords, ...settings } = room.scribble;
      // Reading the words in advance would spoil the guessing.
      return {
        ...settings,
        ownWordCount: splitWords(ownWords).length,
        points: scribble.points(room.code),
        ...(isHost && { ownWords }),
      };
    },
  });
  const kick = (room: Room, id: string) => {
    if (id === room.host || !room.members.has(id)) return false;
    // Before the player leaves the room, or Scribble's chat would say they left by themselves.
    scribble.kick(room.code, id);
    rooms.kick(room, id);
    geobingo.kick(room.code, id);
    return true;
  };
  const loginLimiter = new RateLimiter(10, 15 * 60 * 1000);

  const clientIp = (req: Request) => {
    const header = config.behindCloudflare ? req.headers["cf-connecting-ip"] : undefined;
    return (typeof header === "string" && header) || req.socket.remoteAddress || "unknown";
  };
  const sessionOf = (res: Response) => res.locals.session as Session;

  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Permissions-Policy", "camera=(), microphone=()"); // Only pages with voice chat may ask for the microphone
    if (config.production) res.setHeader("Strict-Transport-Security", "max-age=31536000");
    next();
  });
  app.get("/healthz", (_req, res) => void res.send("ok"));

  const requireSession = (req: Request, res: Response, next: NextFunction) => {
    const session = sessions.read(req);
    if (session) {
      res.locals.session = session;
      return next();
    }
    if (req.method === "GET" && req.accepts(["json", "html"]) === "html") {
      return res.redirect(`/?next=${encodeURIComponent(req.originalUrl)}`);
    }
    res.status(401).json({ error: "Sign in first." });
  };
  const requireSameOrigin = (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "GET" || req.method === "HEAD" || isSameOrigin(req)) return next();
    res.status(403).json({ error: "This request came from another website." });
  };

  // --- Hub ---
  const hub = (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Content-Security-Policy", HUB_CSP);
    next();
  };
  const json = express.json({ limit: "100kb" }); // Room for a long list of own words
  const api = express.Router();
  api.use(requireSameOrigin, json, (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  const me = (session: Session) => ({
    name: session.name,
    avatar: session.avatar,
    sourceUrl: config.sourceUrl,
    regions: Boolean(config.regionKey),
    /** Countries that Geo Duel can be played in. */
    areas: areaCodes,
  });

  api.post("/login", (req, res) => {
    const ip = clientIp(req);
    if (!loginLimiter.hit(ip)) {
      return void res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });
    }
    const { password, invite, next, avatar } = req.body ?? {};
    if (!sessions.checkInvite(invite) && !sessions.checkPassword(password)) {
      const error = invite && !password
        ? "This invite has expired. Enter the password instead."
        : "That password is wrong.";
      return void res.status(401).json({ error });
    }
    const name = cleanName(req.body?.name);
    if (!name) return void res.status(400).json({ error: "Pick a nickname with 2 to 24 characters." });
    loginLimiter.reset(ip);
    res.setHeader("Set-Cookie", sessions.cookieFor(sessions.create(name, cleanAvatar(avatar))));
    res.json({ next: safeNext(next) });
  });
  api.use(requireSession);
  api.get("/me", (_req, res) => void res.json(me(sessionOf(res))));
  /** Changes the nickname, the character or both. */
  api.post("/me", (req, res) => {
    const old = sessionOf(res);
    const { name: newName = old.name, avatar: newAvatar = old.avatar } = req.body ?? {};
    const name = cleanName(newName);
    const avatar = cleanAvatar(newAvatar);
    if (!avatar) return void res.status(400).json({ error: "This character does not exist." });
    if (!name) return void res.status(400).json({ error: "Pick a nickname with 2 to 24 characters." });
    const session = sessions.create(name, avatar, old.id);
    res.setHeader("Set-Cookie", sessions.cookieFor(session));
    geobingo.rename(session.id, name);
    scribble.update(session);
    beatguess.update(session);
    fuse.update(session);
    wordhints.update(session);
    luegen.update(session);
    poker.update(session);
    golf.update(session);
    geoduel.update(session);
    for (const game of Object.values(more)) game.update(session);
    rooms.updatePerson(session);
    res.json(me(session));
  });
  api.get("/countries", (_req, res) => {
    res.setHeader("Cache-Control", "private, no-cache");
    res.json(countryMap);
  });
  api.post("/invite", (_req, res) => void res.json({ invite: sessions.createInvite() }));
  api.post("/logout", (_req, res) => {
    rooms.leaveAll(sessionOf(res).id);
    for (const game of Object.values(games)) game.disconnect(sessionOf(res).id);
    res.setHeader("Set-Cookie", sessions.clearCookie());
    res.json({});
  });

  // --- Rooms ---
  api.post("/rooms", (req, res) => {
    const room = rooms.create(sessionOf(res), LANGUAGES.find((l) => l === req.acceptsLanguages(...LANGUAGES)) ?? "en");
    if (!room) return void res.status(503).json({ error: "There are too many rooms right now. Try again later." });
    res.json({ code: room.code });
  });
  const roomApi = express.Router({ mergeParams: true });
  api.use("/rooms/:code", (req, res, next) => {
    const room = rooms.get(req.params.code);
    if (!room) return void res.status(404).json({ error: "There is no room with this code." });
    res.locals.room = room;
    next();
  }, roomApi);
  const roomOf = (res: Response) => res.locals.room as Room;

  roomApi.get("/", (_req, res) => void res.json({ code: roomOf(res).code }));
  roomApi.get("/events", (_req, res) => rooms.connect(roomOf(res), sessionOf(res), res));
  roomApi.use((_req, res, next) => {
    if (roomOf(res).members.has(sessionOf(res).id)) return next();
    res.status(403).json({ error: "You are not in this room." });
  });
  roomApi.post("/leave", (_req, res) => {
    rooms.leave(roomOf(res), sessionOf(res).id);
    res.json({});
  });
  /** Runs an action on the room. It returns an error message if it did not work. */
  const roomAction = (name: string, action: (room: Room, body: Record<string, unknown>) => string | undefined) =>
    roomApi.post(`/${name}`, (req, res) => {
      const error = action(roomOf(res), req.body ?? {});
      if (error) return void res.status(400).json({ error });
      rooms.update(roomOf(res));
      res.json({});
    });
  const requireHost = (_req: Request, res: Response, next: NextFunction) => {
    if (roomOf(res).host === sessionOf(res).id) return next();
    res.status(403).json({ error: "Only the host can do this." });
  };
  // The host can let everyone change the words. All other actions below are only for the host.
  roomApi.use("/words", (req, res, next) => (geobingo.guestWords(roomOf(res).code) ? next() : requireHost(req, res, next)));
  roomAction("words", (room, body) => (room.playing ? "End the current game first." : geobingo.words(room.code, body)));
  // Everyone picks their own team. The host can move others too.
  roomApi.post("/team", (req, res) => {
    const room = roomOf(res);
    const you = sessionOf(res).id;
    const { id = you, team } = req.body ?? {};
    if (id !== you && room.host !== you) return void res.status(403).json({ error: "Only the host can do this." });
    const error = room.playing ? "End the current game first."
      : !room.members.has(id) ? "This player is not in the room."
        : !Number.isInteger(team) || team < 0 || team >= teamsOf(room) ? "This team does not exist." : undefined;
    if (error) return void res.status(400).json({ error });
    room.teams.set(id, team);
    rooms.update(room);
    res.json({});
  });
  // Guests propose one game at a time. No game takes the proposal back.
  roomApi.post("/propose", (req, res) => {
    const room = roomOf(res);
    const you = sessionOf(res).id;
    const { game = null } = req.body ?? {};
    const id = GAMES.find((g) => g === game);
    const error = room.host === you ? "You are the host, so you can pick the game yourself."
      : game !== null && !id ? "This game does not exist."
        : id === room.game ? "This game is already picked." : undefined;
    if (error) return void res.status(400).json({ error });
    if (room.proposals.get(you) !== id) {
      room.proposals.delete(you); // So that the newest one comes last
      if (id) room.proposals.set(you, id);
      rooms.update(room);
    }
    res.json({});
  });
  roomApi.use(requireHost);
  roomAction("choose", (room, { game }) => {
    const id = GAMES.find((g) => g === game);
    if (!id) return "This game does not exist.";
    if (room.playing) return "End the current game first.";
    room.game = id;
    for (const [person, proposed] of room.proposals) if (proposed === id) room.proposals.delete(person);
  });
  roomAction("language", (room, { language }) => {
    const lang = LANGUAGES.find((l) => l === language);
    if (!lang) return "This language is not available.";
    room.language = lang;
    geobingo.setLanguage(room.code, lang);
  });
  roomAction("settings", (room, body) => {
    if (room.playing) return "End the current game first.";
    if (room.game === "geobingo") return geobingo.change(room.code, body);
    if (isModule(room.game)) return (MODULES[room.game] as GameModule<any>).change(room.more[room.game], body);
    if (room.game === "beatguess") return changeBeatGuess(room.beatguess, body);
    if (room.game === "luegen") return changeLuegen(room.luegen, body);
    if (room.game === "poker") return changePoker(room.poker, body);
    if (room.game === "wordhints") return changeWordhints(room.wordhints, body);
    if (room.game === "geoduel") return changeGeoDuel(room.geoduel, body);
    if (room.game === "golf") return changeGolf(room.golf, body);
    return room.game === "fuse" ? changeFuse(room.fuse, body) : changeScribble(room.scribble, body);
  });
  roomAction("shuffle", (room) => {
    if (room.playing) return "End the current game first.";
    shuffleTeams(room.teams, room.members.keys(), teamsOf(room));
  });
  roomAction("stop", (room) => {
    if (room.playing) games[room.playing.game].stop(room.code);
    room.playing = null;
  });
  roomAction("host", (room, { id }) => (rooms.makeHost(room, String(id)) ? undefined : "This player is not in the room."));
  roomAction("kick", (room, { id }) => (kick(room, String(id)) ? undefined : "This player cannot be removed."));
  roomAction("start", (room) => {
    if (room.playing) return;
    const people = [...room.members.values()];
    fillTeams(room.teams, room.members.keys(), teamsOf(room));
    const error = room.game === "geobingo"
      ? geobingo.start(room.code, people, room.host)
      : isModule(room.game)
        ? more[room.game].start(room.code, people, room.host, room.language, room.more[room.game], room.teams)
      : room.game === "beatguess"
        ? beatguess.start(room.code, people, room.beatguess)
      : room.game === "luegen"
        ? luegen.start(room.code, people, room.luegen)
      : room.game === "poker"
        ? poker.start(room.code, people, room.poker)
      : room.game === "wordhints"
        ? wordhints.start(room.code, people, room.host, room.language, room.wordhints)
      : room.game === "fuse"
        ? fuse.start(room.code, people, room.language, room.fuse)
        : room.game === "golf"
          ? golf.start(room.code, people, room.teams, room.golf)
          : room.game === "geoduel"
            ? geoduel.start(room.code, people, room.teams, room.geoduel)
          : scribble.start(room.code, people, room.host, room.language, room.scribble);
    if (!error) room.playing = { game: room.game, url: `/${room.game}/` };
    return error;
  });
  app.use("/api", api);

  app.get("/", hub, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(path.join(publicDir, sessions.read(req) ? "home.html" : "login.html"));
  });
  const socketIo = fileURLToPath(new URL("client-dist/socket.io.esm.min.js", import.meta.resolve("socket.io/package.json")));
  app.get("/assets/socket.io.js", (_req, res) => res.sendFile(socketIo));
  const three = path.dirname(fileURLToPath(import.meta.resolve("three")));
  for (const file of ["three.module.js", "three.core.js"]) {
    let zipped: Buffer | undefined; // A fifth of the size
    app.get(`/assets/${file}`, (req, res) => {
      res.vary("Accept-Encoding");
      if (!req.acceptsEncodings("gzip")) return void res.sendFile(path.join(three, file), { maxAge: "1d" });
      zipped ??= gzipSync(readFileSync(path.join(three, file)));
      res.set({ "Content-Encoding": "gzip", "Cache-Control": "public, max-age=86400" }).type("js").send(zipped);
    });
  }
  app.use("/assets", hub, express.static(path.join(publicDir, "assets")));
  /** For a game with voice chat, and for the room page that has it in a frame. No other website gets it. */
  const allowMicrophone = (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Permissions-Policy", "camera=(), microphone=(self)");
    next();
  };
  app.use("/crosswired", allowMicrophone);
  app.get("/room/:code", hub, allowMicrophone, requireSession, (req, res) => {
    const room = rooms.get(req.params.code);
    if (!room) return void res.redirect(`/?missing=${encodeURIComponent(String(req.params.code).slice(0, 8))}`);
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(path.join(publicDir, "room.html"));
  });
  for (const [name, file] of Object.entries(fonts)) {
    const target = fileURLToPath(import.meta.resolve(file));
    app.get(`/fonts/${name}.woff2`, (_req, res) => res.sendFile(target, { maxAge: "30d" }));
  }
  // Games run in a frame on the room page, which is part of this site.
  app.use(["/geobingo", "/scribble", "/beatguess", "/fuse", "/golf", "/wordhints", "/geoduel", "/luegen", "/poker", ...MODULE_IDS.map((id) => `/${id}`)], (_req, res, next) => {
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    next();
  });

  // --- GeoBingo ---
  const geo = express.Router();
  geo.use(requireSession, (_req, res, next) => {
    res.setHeader("Content-Security-Policy", GEOBINGO_CSP);
    next();
  });
  // The key only goes to people who are signed in and is never part of the build or the repo.
  geo.get("/config.js", (_req, res) => {
    const settings = {
      mapsKey: config.googleMapsKey,
      regions: Boolean(config.regionKey),
      sourceUrl: config.sourceUrl,
    };
    res.setHeader("Cache-Control", "no-store");
    res.type("js").send(`window.GEOBINGO=${JSON.stringify(settings).replaceAll("<", "\\u003c")};`);
  });
  geo.get("/borders.json", (req, res) => {
    res.setHeader("Cache-Control", "private, no-cache");
    res.json(countryAreas(String(req.query.codes ?? "").split(",")));
  });
  geo.use("/_app/immutable", express.static(path.join(geobingoDir, "_app/immutable"), { immutable: true, maxAge: "1y" }));
  geo.use(express.static(geobingoDir, { cacheControl: false, setHeaders: (res) => res.setHeader("Cache-Control", "private, no-cache") }));
  app.use("/geobingo", geo);

  // --- Geo Duel ---
  app.get("/geoduel/", requireSession, (_req, res) => {
    res.setHeader("Content-Security-Policy", GEOBINGO_CSP); // It needs Google Maps too
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(path.join(publicDir, "geoduel.html"));
  });

  // --- Beat Guess ---
  app.get("/beatguess/media/:name", requireSession, (req, res) => {
    const file = beatguess.file(String(req.params.name));
    if (!file) return void res.status(404).send("Page not found.");
    res.set("Cache-Control", "no-store").type(file.type).send(file.body);
  });

  // --- All games that need nothing but this site ---
  for (const game of ["scribble", "beatguess", "fuse", "golf", "wordhints", "luegen", "poker", ...MODULE_IDS]) {
    app.get(`/${game}/`, requireSession, (_req, res) => {
      res.setHeader("Content-Security-Policy", HUB_CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
      res.setHeader("Cache-Control", "no-store");
      res.sendFile(path.join(publicDir, `${game}.html`));
    });
  }

  app.use((_req, res) => void res.status(404).send("Page not found."));
  app.use((err: { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    if (res.headersSent) return void res.destroy();
    res.status(status).json({ error: status === 500 ? "Something broke on the server." : "Invalid request." });
  });

  server.on("upgrade", (req, socket) => {
    const { pathname } = new URL(req.url ?? "/", "http://site.invalid");
    // Socket.IO checks its own connections.
    if (GAMES.some((game) => pathname.startsWith(`/${game}/socket.io/`))) return;
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
  });

  return { server, more, poker, luegen, geoduel, wordhints, scribble, beatguess, fuse, golf, geobingo, rooms, sessions };
}
