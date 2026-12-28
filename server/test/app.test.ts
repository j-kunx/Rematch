import assert from "node:assert/strict";
import { once } from "node:events";
import http, { type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { PassThrough } from "node:stream";
import { after, before, test } from "node:test";
import { io, type Socket } from "socket.io-client";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { Rooms } from "../src/rooms.ts";
import { safeNext } from "../src/security.ts";
import { cleanName, PARTS, Sessions } from "../src/session.ts";

const env = { SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32), GOOGLE_MAPS_API_KEY: "test-maps-key" };
const config = { ...loadConfig(env), behindCloudflare: true };
const app = createApp(config);
let base = "";
let ip = 0;

before(async () => {
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
after(() => {
  app.rooms.close();
  app.geobingo.close();
  app.scribble.close();
  app.server.closeAllConnections();
  app.server.close();
});

const post = (path: string, body: object, headers: Record<string, string> = {}) =>
  fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, "cf-connecting-ip": `ip${++ip}`, ...headers },
    body: JSON.stringify(body),
  });
async function login(name: string): Promise<string> {
  const res = await post("/api/login", { name, password: env.SITE_PASSWORD });
  assert.equal(res.status, 200);
  return res.headers.get("set-cookie")!.split(";")[0]!;
}
async function connect(cookie: string, origin = base, game = "geobingo"): Promise<Socket> {
  const socket = io(base, {
    path: `/${game}/socket.io`,
    transports: ["websocket"],
    reconnection: false,
    forceNew: true,
    extraHeaders: { cookie, origin },
  });
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  return socket;
}
type State = {
  code: string; you: string; host: string; game: string; language: string;
  members: { id: string; name: string; avatar: number[]; online: boolean }[];
  playing: null | { game: string; url: string };
  lobby: any;
};
/** Opens a room the way the room page does and remembers the newest state. */
async function enter(cookie: string, code: string) {
  const abort = new AbortController();
  const res = await fetch(`${base}/api/rooms/${code}/events`, { headers: { cookie }, signal: abort.signal });
  assert.equal(res.status, 200);
  const page = { state: undefined as unknown as State, gone: "", close: () => abort.abort(), when };
  void (async () => {
    let text = "";
    for await (const chunk of res.body!.pipeThrough(new TextDecoderStream())) {
      text += chunk;
      for (let end; (end = text.indexOf("\n\n")) >= 0; text = text.slice(end + 2)) {
        const [, event, data] = /^event: (\w+)\ndata: (.*)$/.exec(text.slice(0, end)) ?? [];
        if (event === "state") page.state = JSON.parse(data!);
        if (event === "gone") page.gone = JSON.parse(data!).message;
      }
    }
  })().catch(() => {});
  async function when(check: (state: State) => boolean): Promise<State> {
    for (let i = 0; i < 300; i++) {
      if (page.state && check(page.state)) return page.state;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error("Room state never matched: " + JSON.stringify(page.state));
  }
  await when(() => true);
  return page;
}
async function createRoom(cookie: string): Promise<string> {
  const res = await post("/api/rooms", {}, { cookie, "accept-language": "de-DE,de;q=0.9" });
  const { code } = (await res.json()) as { code: string };
  assert.match(code, /^[A-Z]{4}$/);
  return code;
}
const act = async (cookie: string, code: string, action: string, body = {}) =>
  (await post(`/api/rooms/${code}/${action}`, body, { cookie })).status;

async function until(socket: Socket, check: (state: any) => boolean): Promise<any> {
  for (;;) {
    const [state] = await once(socket as any, "update", { signal: AbortSignal.timeout(3000) });
    if (check(state)) return state;
  }
}

test("the server refuses to start without a real password and secret", () => {
  assert.throws(() => loadConfig({}), /SITE_PASSWORD/);
  assert.throws(() => loadConfig({ SITE_PASSWORD: "short" }), /SITE_PASSWORD/);
  assert.throws(() => loadConfig({ SITE_PASSWORD: "long enough" }), /SESSION_SECRET/);
});

test("nothing but the login is reachable from outside", async () => {
  for (const path of ["/geobingo/", "/geobingo/config.js", "/scribble/", "/api/me", "/room/ABCD", "/api/rooms/ABCD", "/api/rooms/ABCD/events"]) {
    const res = await fetch(base + path, { redirect: "manual" });
    assert.equal(res.status, 401, path);
    assert.ok(!(await res.text()).includes("test-maps-key"));
  }
  const page = await fetch(`${base}/room/ABCD`, { redirect: "manual", headers: { accept: "text/html" } });
  assert.equal(page.headers.get("location"), "/?next=%2Froom%2FABCD");
  assert.match(await (await fetch(base)).text(), /Password/);
});

test("login checks the password, the name and the origin, and limits attempts", async () => {
  assert.equal((await post("/api/login", { name: "Ann", password: "nope" })).status, 401);
  assert.equal((await post("/api/login", { name: "Ann" })).status, 401);
  assert.equal((await post("/api/login", { name: "A", password: env.SITE_PASSWORD })).status, 400);
  assert.equal((await post("/api/login", { name: "Ann", password: env.SITE_PASSWORD }, { origin: "https://evil.example" })).status, 403);
  const from = { "cf-connecting-ip": "attacker" };
  for (let i = 0; i < 10; i++) await post("/api/login", { name: "Ann", password: "nope" }, from);
  assert.equal((await post("/api/login", { name: "Ann", password: env.SITE_PASSWORD }, from)).status, 429);
});

test("forged, altered, expired and old-password logins are rejected", async () => {
  const cookie = await login("Ann");
  const status = async (value: string) => (await fetch(`${base}/api/me`, { headers: { cookie: value } })).status;
  assert.equal(await status(cookie), 200);
  assert.equal(await status(cookie.slice(0, -2) + "xx"), 401);
  assert.equal(await status("rematch=e30.e30"), 401);
  const cookieFrom = (sessions: Sessions, exp: number) =>
    sessions.cookieFor({ id: "x", name: "Ann", avatar: [0, 0, 0, 0], exp }).split(";")[0]!;
  assert.equal(await status(cookieFrom(app.sessions, Date.now() - 1)), 401);
  const other = new Sessions({ ...config, sitePassword: "a new password" });
  assert.equal(await status(cookieFrom(other, Date.now() + 1000)), 401);
});

test("an invite signs a friend in but is not itself a login", async () => {
  const { invite } = (await (await post("/api/invite", {}, { cookie: await login("Ann") })).json()) as { invite: string };
  assert.equal((await post("/api/login", { name: "Bob", invite })).status, 200);
  assert.equal((await fetch(`${base}/api/me`, { headers: { cookie: `rematch=${invite}` } })).status, 401);
});

test("names and redirect targets are cleaned", () => {
  assert.equal(cleanName("  Jürgen\u202e \n B "), "Jürgen B");
  assert.equal(cleanName("x"), undefined);
  assert.equal(cleanName("x".repeat(25)), undefined);
  assert.equal(safeNext("/geobingo/?code=a"), "/geobingo/?code=a");
  for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", undefined]) assert.equal(safeNext(bad), "/");
});

test("signed-in players get the maps key, outsiders' sockets are refused", async () => {
  const cookie = await login("Ann");
  assert.match(await (await fetch(`${base}/geobingo/config.js`, { headers: { cookie } })).text(), /test-maps-key/);
  await assert.rejects(connect("rematch=nope"));
  await assert.rejects(connect(cookie, "https://evil.example"));
});

test("two players play a round, and only the host is in charge", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const annPage = await enter(annCookie, code);
  assert.equal(await act(annCookie, code, "start"), 200);
  assert.equal((await annPage.when((s) => s.playing !== null)).playing?.url, "/geobingo/");
  const ann = await connect(annCookie);
  const bobPage = await enter(bobCookie, code); // Joins while the game is already open
  const bob = await connect(bobCookie);
  const me = { id: annPage.state.you };
  const bobId = bobPage.state.you;

  bob.emit("kick", me.id);
  bob.emit("makeHost", bobId);
  bob.emit("endGame");
  // Broken messages used to crash the server for everyone.
  for (const junk of [null, {}, [], -1, "x", { pano: null }]) {
    ann.emit("capture", junk, junk);
    ann.emit("removeCapture", junk, junk);
    ann.emit("setCaptureIndex", junk);
  }
  assert.equal(await act(annCookie, code, "words", { op: "add" }), 400, "words are fixed during a round");
  // Starting in the room starts the round, with nothing in between.
  const [, game] = (await bob.emitWithAck("init")).playerAndGame;
  assert.deepEqual([game.gamePhase, game.host.name], ["ingame", "Ann"]);

  const pano = { pano: { pano: "secret-place", pov: { heading: 0, pitch: 0, zoom: 1 } }, position: { lat: 1, long: 2 } };
  const seen = until(ann, ([, g]) => g?.captures?.length === 1);
  assert.deepEqual(await bob.emitWithAck("capture", 0, pano), {});
  assert.ok(!JSON.stringify(await seen).includes("secret-place"));

  const voting = until(bob, ([, g]) => g?.gamePhase === "gameover");
  ann.emit("endGame");
  await voting;
  const voted = until(ann, ([, g]) => g?.captures?.[0]?.voting.keep.length === 1);
  bob.emit("vote", "keep", 0);
  await voted;
  const scored = until(bob, ([, g]) => g?.gamePhase === "score");
  ann.emit("score");
  assert.equal((await scored)[1].score[bobId].points, 1);

  const next = until(ann, ([, g]) => g?.gamePhase === "lobby");
  ann.emit("nextRound");
  await next;
  const back = await bobPage.when((s) => s.playing === null);
  assert.deepEqual(back.lobby.points, { [bobId]: 1 }, "the room is back in its lobby and knows the points");
  assert.equal(await act(annCookie, code, "start"), 200);

  // Host changes inside the game count for the room, and the other way round.
  ann.emit("makeHost", bobId);
  await bobPage.when((s) => s.host === bobId);
  const removed = until(ann, ([, g]) => g === undefined || g === null);
  bob.emit("kick", me.id);
  await removed;
  await bobPage.when((s) => s.members.length === 1);
  assert.match(annPage.gone, /removed you/);
  assert.match((await enterGone(annCookie, code)), /removed you/);
  for (const open of [ann, bob, annPage, bobPage]) open.close();
});

const enterGone = async (cookie: string, code: string) =>
  await (await fetch(`${base}/api/rooms/${code}/events`, { headers: { cookie } })).text();

test("friends meet in a room, and only the host decides", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const ann = await enter(annCookie, code);
  assert.equal(ann.state.language, "de");
  assert.equal(await act(bobCookie, code, "leave"), 403, "not in the room yet");
  const bob = await enter(bobCookie, code.toLowerCase());
  await ann.when((s) => s.members.length === 2);

  for (const action of ["choose", "language", "settings", "words", "start", "stop", "host", "kick"]) {
    assert.equal(await act(bobCookie, code, action, { game: "scribble", id: ann.state.you }), 403, action);
  }
  assert.equal(await act(annCookie, code, "choose", { game: "chess" }), 400);
  assert.equal(await act(annCookie, code, "kick", { id: ann.state.you }), 400);
  assert.equal(await act(annCookie, code, "choose", { game: "scribble" }), 200);
  await bob.when((s) => s.game === "scribble");
  assert.equal((await post("/api/me", { name: "Bobby" }, { cookie: bobCookie })).status, 200);
  await ann.when((s) => s.members.some((m) => m.name === "Bobby"));

  assert.equal(await act(annCookie, code, "leave"), 200);
  await bob.when((s) => s.members.length === 1 && s.host === bob.state.you);
  assert.ok(ann.gone);

  const second = await enter(bobCookie, await createRoom(bobCookie));
  assert.match(await new Promise<string>((r) => setTimeout(() => r(bob.gone), 50)), /another room/);
  for (const page of [ann, bob, second]) page.close();
});

test("the host sets up both games in the lobby", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const ann = await enter(annCookie, code);
  const bob = await enter(bobCookie, code);
  const words = () => ann.state.lobby.words as { id: string; text: string }[];
  const kept = words()[0]!;
  assert.equal(words().length, 5);

  assert.equal(await act(annCookie, code, "settings", { minutes: 25, anonVoting: true }), 200);
  assert.equal(await act(annCookie, code, "words", { op: "add", text: "Döner; Uncle Bob" }), 200);
  assert.equal(await act(annCookie, code, "words", { op: "shuffle", keep: [kept.id] }), 200);
  await bob.when((s) => s.lobby.minutes === 25 && s.lobby.anonVoting && s.lobby.words.length === 7);
  assert.deepEqual(words()[0], kept);
  assert.equal(await act(annCookie, code, "words", { op: "edit", id: kept.id, text: "Blimp" }), 200);
  await bob.when((s) => s.lobby.words[0].text === "Blimp");
  for (const body of [{ minutes: 0 }, { minutes: 61 }, { host: "x" }, { restriction: { key: "countryCode", val: "DE" } }]) {
    assert.equal(await act(annCookie, code, "settings", body), 400, JSON.stringify(body));
  }
  assert.equal(await act(annCookie, code, "words", { op: "edit", id: kept.id, text: " " }), 400);
  for (const { id } of [...words()]) await act(annCookie, code, "words", { op: "remove", id });
  assert.equal(await act(annCookie, code, "start"), 400, "nothing to look for");

  assert.equal(await act(annCookie, code, "choose", { game: "scribble" }), 200);
  assert.equal(await act(annCookie, code, "settings", { seconds: 90, mode: "hidden", ownWords: "Döner; Beamer\ndöner" }), 200);
  assert.equal(await act(annCookie, code, "settings", { seconds: 59 }), 400);
  await ann.when((s) => s.lobby.ownWords === "Döner, Beamer");
  const guest = await bob.when((s) => s.lobby.seconds === 90 && s.lobby.ownWordCount === 2);
  assert.ok(!JSON.stringify(guest).includes("Beamer"), "guests cannot read the words in advance");
  for (const page of [ann, bob]) page.close();
});

test("a character comes along from signing in to every room", async () => {
  const { PARTS: drawn } = await import(new URL("../public/assets/character.js", import.meta.url).href);
  assert.deepEqual(PARTS, drawn, "the server knows every drawn part");

  const res = await post("/api/login", { name: "Cat", password: env.SITE_PASSWORD, avatar: [3, 1, 4, 11] });
  const first = res.headers.getSetCookie()[0]!.split(";")[0]!;
  const cat = await enter(first, await createRoom(first));
  assert.deepEqual(cat.state.members[0]!.avatar, [3, 1, 4, 11]);

  const changed = await post("/api/me", { avatar: [0, 9, 2, 5] }, { cookie: first });
  await cat.when((s) => String(s.members[0]!.avatar) === "0,9,2,5" && s.members[0]!.name === "Cat");
  const cookie = changed.headers.getSetCookie()[0]!.split(";")[0]!;
  const next = await enter(cookie, await createRoom(cookie));
  assert.deepEqual(next.state.members[0]!.avatar, [0, 9, 2, 5]);

  for (const avatar of [[10, 0, 0, 0], [0, 0, 0], [0, 0, 0, -1], [0.5, 0, 0, 0], "0,0,0,0", null]) {
    assert.equal((await post("/api/me", { avatar }, { cookie })).status, 400, JSON.stringify(avatar));
  }
  for (const page of [cat, next]) page.close();
});

test("someone who drops out is removed after a while, and a returning host is host again", async () => {
  const log: string[] = [];
  const rooms = new Rooms({ joined() {}, left: (_r, id) => log.push(id), hostChanged() {}, closed() {}, created() {}, lobby: () => undefined }, 30);
  const stream = () => Object.assign(new PassThrough(), { writeHead() {} }).resume() as unknown as ServerResponse;
  const [ann, bob] = [{ id: "a", name: "Ann", avatar: [0, 0, 0, 0] }, { id: "b", name: "Bob", avatar: [1, 1, 1, 1] }];
  const room = rooms.create(ann, "en")!;
  const first = stream();
  rooms.connect(room, ann, first);
  rooms.connect(room, bob, stream());
  first.destroy();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(room.members.size, 2, "a short reload changes nothing");
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual([log, room.host], [["a"], "b"]);
  rooms.connect(room, ann, stream());
  assert.equal(room.host, "a");
  rooms.close();
});

test("room pages lead to the room or explain what is wrong, and only this site may frame games", async () => {
  const cookie = await login("Ann");
  const open = (path: string) => fetch(base + path, { redirect: "manual", headers: { cookie, accept: "text/html" } });
  assert.equal((await open(`/room/${await createRoom(cookie)}`)).status, 200);
  assert.equal((await open("/room/AAAA")).headers.get("location"), "/?missing=AAAA");
  assert.equal((await open("/")).headers.get("x-frame-options"), "DENY");
  const game = await open("/geobingo/");
  assert.equal(game.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.match(game.headers.get("content-security-policy")!, /frame-ancestors 'self'/);
  for (const font of ["bagel", "schibsted"]) assert.equal((await open(`/fonts/${font}.woff2`)).status, 200);
});

test("a new nickname reaches a running game", async () => {
  const cookie = await login("Ann");
  const socket = await connect(cookie);
  const renamed = until(socket, ([me]) => me.name === "Anna");
  assert.equal((await post("/api/me", { name: "Anna" }, { cookie })).status, 200);
  await renamed;
  socket.close();
});

test("Scribble starts from its room, and its page and connection are protected", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const ann = await enter(annCookie, code);
  await act(annCookie, code, "choose", { game: "scribble" });
  assert.equal(await act(annCookie, code, "start"), 400, "nobody to guess");
  const bob = await enter(bobCookie, code);
  assert.equal(await act(annCookie, code, "start"), 200);
  assert.deepEqual((await bob.when((s) => s.playing !== null)).playing, { game: "scribble", url: "/scribble/" });
  assert.equal(await act(annCookie, code, "settings", { rounds: 2 }), 400, "settings are fixed during a game");
  assert.equal(await act(annCookie, code, "stop"), 200);
  await bob.when((s) => s.playing === null);
  for (const page of [ann, bob]) page.close();

  const page = await fetch(`${base}/scribble/`, { headers: { cookie: annCookie } });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.match(page.headers.get("content-security-policy")!, /script-src 'self'.*frame-ancestors 'self'/);
  assert.match(await (await fetch(`${base}/assets/socket.io.js`)).text(), /export\{/);

  await assert.rejects(connect("rematch=nope", base, "scribble"));
  await assert.rejects(connect(annCookie, "https://evil.example", "scribble"));
  (await connect(annCookie, base, "scribble")).close();
  const upgrade = await new Promise<number>((resolve, reject) => {
    const headers = {
      cookie: annCookie, origin: base, connection: "Upgrade", upgrade: "websocket",
      "sec-websocket-version": "13", "sec-websocket-key": Buffer.from("0123456789abcdef").toString("base64"),
    };
    http.get(`${base}/elsewhere/ws`, { headers }, (res) => resolve(res.resume().statusCode!)).on("error", reject);
  });
  assert.equal(upgrade, 403);
});
