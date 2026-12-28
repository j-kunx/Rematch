import express, { type NextFunction, type Request, type Response } from "express";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Config } from "./config.ts";
import { attachGeoBingo } from "./geobingo/index.ts";
import { LANGUAGES } from "./geobingo/words.ts";
import { GAMES, Rooms, type Room } from "./rooms.ts";
import { Scribble } from "./scribble.ts";
import { isSameOrigin, RateLimiter, safeNext } from "./security.ts";
import { cleanName, Sessions, type Session } from "./session.ts";

const root = path.join(import.meta.dirname, "../..");
const publicDir = path.join(root, "server/public");
const geobingoDir = path.join(root, "games/geobingo/build");
const fonts: Record<string, string> = {
  bagel: "@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2",
  brush: "@fontsource/caveat-brush/files/caveat-brush-latin-400-normal.woff2",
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

export function createApp(config: Config) {
  const app = express();
  const server = http.createServer(app);
  const sessions = new Sessions(config);
  const scribble = new Scribble();
  const geobingo = attachGeoBingo(server, config, sessions, {
    makeHost: (code, id) => withRoom(code, (room) => rooms.makeHost(room, id)),
    kick: (code, id) => withRoom(code, (room) => kick(room, id)),
  });
  const rooms = new Rooms({
    joined(room, person) {
      if (room.playing?.game === "geobingo") geobingo.join(room.code, person);
    },
    left: (room, id) => geobingo.leave(room.code, id),
    hostChanged: (room) => geobingo.setHost(room.code, room.host),
    closed: (room) => geobingo.closeRoom(room.code),
  });
  const withRoom = (code: string, action: (room: Room) => unknown) => {
    const room = rooms.get(code);
    if (room) action(room);
  };
  const kick = (room: Room, id: string) => {
    const done = rooms.kick(room, id);
    if (done) geobingo.kick(room.code, id);
    return done;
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
  const json = express.json({ limit: "4kb" });
  const api = express.Router();
  api.use(requireSameOrigin, json, (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  const me = (session: Session) => ({
    name: session.name,
    sourceUrl: config.sourceUrl,
    games: { geobingo: true, scribble: scribble.available },
  });

  api.post("/login", (req, res) => {
    const ip = clientIp(req);
    if (!loginLimiter.hit(ip)) {
      return void res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });
    }
    const { password, invite, next } = req.body ?? {};
    if (!sessions.checkInvite(invite) && !sessions.checkPassword(password)) {
      const error = invite && !password
        ? "This invite has expired. Enter the password instead."
        : "That password is wrong.";
      return void res.status(401).json({ error });
    }
    const name = cleanName(req.body?.name);
    if (!name) return void res.status(400).json({ error: "Pick a nickname with 2 to 24 characters." });
    loginLimiter.reset(ip);
    res.setHeader("Set-Cookie", sessions.cookieFor(sessions.create(name)));
    res.json({ next: safeNext(next) });
  });
  api.use(requireSession);
  api.get("/me", (_req, res) => void res.json(me(sessionOf(res))));
  api.post("/name", (req, res) => {
    const name = cleanName(req.body?.name);
    if (!name) return void res.status(400).json({ error: "Pick a nickname with 2 to 24 characters." });
    const session = sessions.create(name, sessionOf(res).id);
    res.setHeader("Set-Cookie", sessions.cookieFor(session));
    geobingo.rename(session.id, name);
    rooms.rename(session.id, name);
    res.json(me(session));
  });
  api.post("/invite", (_req, res) => void res.json({ invite: sessions.createInvite() }));
  api.post("/logout", (_req, res) => {
    rooms.leaveAll(sessionOf(res).id);
    geobingo.disconnect(sessionOf(res).id);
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
  roomApi.post("/avatar", (_req, res) => {
    rooms.nextAvatar(roomOf(res), sessionOf(res).id);
    res.json({});
  });
  roomApi.use((_req, res, next) => {
    if (roomOf(res).host === sessionOf(res).id) return next();
    res.status(403).json({ error: "Only the host can do this." });
  });
  /** Runs a host action. It returns an error message if it did not work. */
  const hostAction = (name: string, action: (room: Room, body: Record<string, unknown>) => string | undefined) =>
    roomApi.post(`/${name}`, (req, res) => {
      const error = action(roomOf(res), req.body ?? {});
      if (error) return void res.status(400).json({ error });
      rooms.update(roomOf(res));
      res.json({});
    });
  hostAction("choose", (room, { game }) => {
    const id = GAMES.find((g) => g === game);
    if (!id) return "This game does not exist.";
    if (room.playing) return "End the current game first.";
    room.game = id;
  });
  hostAction("language", (room, { language }) => {
    const lang = LANGUAGES.find((l) => l === language);
    if (!lang) return "This language is not available.";
    room.language = lang;
    geobingo.setLanguage(room.code, lang);
  });
  hostAction("stop", (room) => void (room.playing = null));
  hostAction("host", (room, { id }) => (rooms.makeHost(room, String(id)) ? undefined : "This player is not in the room."));
  hostAction("kick", (room, { id }) => (kick(room, String(id)) ? undefined : "This player cannot be removed."));
  roomApi.post("/start", async (_req, res) => {
    const room = roomOf(res);
    const host = sessionOf(res);
    if (room.playing) return void res.json({});
    if (room.game === "geobingo") {
      geobingo.open(room.code, host, room.language);
      for (const member of room.members.values()) geobingo.join(room.code, member);
      geobingo.setHost(room.code, room.host);
      room.playing = { game: "geobingo", url: "/geobingo/" };
    } else {
      if (!scribble.available) return void res.status(503).json({ error: "Scribble is not installed on this server." });
      try {
        const { url, cookies } = await scribble.createLobby(host, room.language);
        if (room.playing) return void res.json({}); // Two quick clicks
        for (const cookie of cookies) res.append("Set-Cookie", cookie);
        room.playing = { game: "scribble", url };
      } catch (e) {
        console.error(e);
        return void res.status(503).json({ error: "Scribble is not ready yet. Try again in a few seconds." });
      }
    }
    res.json({});
    rooms.update(room);
  });
  app.use("/api", api);

  app.get("/", hub, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(path.join(publicDir, sessions.read(req) ? "home.html" : "login.html"));
  });
  app.use("/assets", hub, express.static(path.join(publicDir, "assets")));
  app.get("/room/:code", hub, requireSession, (req, res) => {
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
  app.use(["/geobingo", "/draw"], (_req, res, next) => {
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
  geo.use("/_app/immutable", express.static(path.join(geobingoDir, "_app/immutable"), { immutable: true, maxAge: "1y" }));
  geo.use(express.static(geobingoDir, { cacheControl: false, setHeaders: (res) => res.setHeader("Cache-Control", "private, no-cache") }));
  app.use("/geobingo", geo);

  // --- Scribble.rs ---
  app.use("/draw", requireSession, requireSameOrigin, (req, res) => {
    if (!scribble.available) return void res.status(503).send("The drawing game is not installed.");
    // Games are opened by rooms, so Scribble's own start page and lobby list stay closed.
    if (req.path === "/") return void res.type("html").send("<!DOCTYPE html><title>Scribble</title><p>You are not in a drawing game.</p>");
    if (/^\/(lobby|v1\/(lobby|stats|metrics))\/*$/.test(req.path) && req.method !== "PATCH") return void res.status(404).send("Page not found.");
    req.url = req.originalUrl;
    scribble.handle(req, res, sessionOf(res), sessions.cookieName);
  });

  app.use((_req, res) => void res.status(404).send("Page not found."));
  app.use((err: { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    if (res.headersSent) return void res.destroy();
    res.status(status).json({ error: status === 500 ? "Something broke on the server." : "Invalid request." });
  });

  server.on("upgrade", (req, socket, head) => {
    const { pathname } = new URL(req.url ?? "/", "http://site.invalid");
    if (pathname.startsWith("/geobingo/socket.io/")) return; // Socket.IO checks this itself
    const session = sessions.read(req);
    if (!session || !isSameOrigin(req) || !pathname.startsWith("/draw/") || !scribble.available) {
      return void socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    }
    scribble.handleUpgrade(req, socket, head, session, sessions.cookieName);
  });

  return { server, scribble, geobingo, rooms, sessions };
}
