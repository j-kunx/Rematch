import assert from "node:assert/strict";
import { once } from "node:events";
import http, { type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { PassThrough } from "node:stream";
import { after, before, test } from "node:test";
import { io, type Socket } from "socket.io-client";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { countryAreas, countryAt, countryMap } from "../src/geobingo/countries.ts";
import { MODULE_IDS } from "../src/modules.ts";
import { Rooms } from "../src/rooms.ts";
import { safeNext } from "../src/security.ts";
import { cleanName, PARTS, Sessions } from "../src/session.ts";

const env = { SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32), GOOGLE_MAPS_API_KEY: "test-maps-key" };
const config = { ...loadConfig(env), behindCloudflare: true };
/** Beat Guess's music, without asking anyone on the internet. */
const app = createApp(config, async () => ({ audio: { type: "audio/mpeg", body: Buffer.from("music") }, link: "https://www.deezer.com/track/1" }));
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
  app.beatguess.close();
  app.fuse.close();
  app.wordhints.close();
  app.luegen.close();
  app.poker.close();
  app.golf.close();
  app.geoduel.close();
  for (const game of Object.values(app.more)) game.close();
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
  proposals: Record<string, string>;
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
  for (const path of ["/geobingo/", "/geobingo/config.js", "/scribble/", "/beatguess/", "/beatguess/media/abc", "/wordhints/", "/fuse/", "/golf/", "/geoduel/", "/luegen/", "/poker/", ...MODULE_IDS.map((id) => `/${id}/`), "/api/me", "/room/ABCD", "/api/rooms/ABCD", "/api/rooms/ABCD/events"]) {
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

test("guests propose games and the host picks one", async () => {
  const [annCookie, bobCookie, cemCookie] = [await login("Ann"), await login("Bob"), await login("Cem")];
  const code = await createRoom(annCookie);
  const ann = await enter(annCookie, code);
  assert.equal(await act(bobCookie, code, "propose", { game: "golf" }), 403, "only people in the room");
  const bob = await enter(bobCookie, code);
  const cem = await enter(cemCookie, code);
  const [bobId, cemId] = [bob.state.you, cem.state.you];
  const proposals = async (expected: object) => {
    await ann.when((s) => JSON.stringify(s.proposals) === JSON.stringify(expected));
  };

  assert.equal(await act(annCookie, code, "propose", { game: "golf" }), 400, "the host just picks");
  assert.equal(await act(bobCookie, code, "propose", { game: "chess" }), 400);
  assert.equal(await act(bobCookie, code, "propose", { game: "geobingo" }), 400, "already picked");
  assert.equal(await act(bobCookie, code, "choose", { game: "golf" }), 403);
  assert.equal(await act(bobCookie, code, "propose", { game: "golf" }), 200);
  assert.equal(await act(bobCookie, code, "propose", { game: "poker" }), 200);
  assert.equal(await act(cemCookie, code, "propose", { game: "blast" }), 200);
  await proposals({ [bobId]: "poker", [cemId]: "blast" });
  assert.equal(ann.state.game, "geobingo");

  assert.equal(await act(annCookie, code, "choose", { game: "poker" }), 200);
  await proposals({ [cemId]: "blast" });
  assert.equal(await act(cemCookie, code, "propose", { game: null }), 200);
  await proposals({});

  await act(bobCookie, code, "propose", { game: "golf" });
  await act(cemCookie, code, "propose", { game: "golf" });
  await act(cemCookie, code, "leave");
  await proposals({ [bobId]: "golf" });
  await act(annCookie, code, "host", { id: bobId });
  await proposals({});
  for (const page of [ann, bob, cem]) page.close();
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

test("guests change words only while the host allows it", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const ann = await enter(annCookie, code);
  const add = { op: "add", text: "Blimp" };
  assert.equal(await act(bobCookie, code, "words", add), 403, "not in the room yet");
  const bob = await enter(bobCookie, code);
  assert.equal(await act(bobCookie, code, "words", add), 403);
  assert.equal(await act(annCookie, code, "settings", { guestWords: true }), 200);
  assert.equal(await act(bobCookie, code, "words", add), 200);
  await ann.when((s) => s.lobby.guestWords && s.lobby.words.at(-1).text === "Blimp");
  assert.equal(await act(bobCookie, code, "settings", { minutes: 5 }), 403, "only the words are shared");
  assert.equal(await act(bobCookie, code, "start"), 403);
  assert.equal(await act(annCookie, code, "settings", { guestWords: false }), 200);
  assert.equal(await act(bobCookie, code, "words", add), 403);
  for (const page of [ann, bob]) page.close();
});

test("photos from excluded countries do not count", async () => {
  // Overseas places follow the map in the lobby: drawn on their own, or part of their country.
  const places: [number, number, string | undefined][] = [
    [52.52, 13.4, "DE"], [64.18, -51.7, "GL"], [55.68, 12.57, "DK"], [-21.1, 55.5, "FR"], [28.1, -15.4, "ES"],
    [42.66, 21.16, "XK"], [35.25, 33.3, "CY"], [27.1, -13.2, "MA"], [40.7, -74, "US"], [40, -40, undefined],
  ];
  for (const [lat, long, code] of places) assert.equal(countryAt(lat, long), code, `${lat}, ${long}`);
  for (const { code, name } of countryMap.countries) assert.ok(countryAreas([code]).features.length, `${name} has borders`);

  const cookie = await login("Ann");
  const code = await createRoom(cookie);
  const page = await enter(cookie, code);
  assert.equal(await act(cookie, code, "settings", { excluded: ["XX"] }), 400);
  assert.equal(await act(cookie, code, "settings", { excluded: ["DE", "FR", "DE"] }), 200);
  assert.deepEqual((await page.when((s) => s.lobby.excluded.length > 0)).lobby.excluded, ["DE", "FR"]);
  assert.equal(await act(cookie, code, "start"), 200);
  const socket = await connect(cookie);
  const at = (lat: number, long: number) => ({ pano: { pano: "p", pov: { heading: 0, pitch: 0 } }, position: { lat, long } });
  assert.match((await socket.emitWithAck("capture", 0, at(52.52, 13.4))).error, /Germany/);
  assert.deepEqual(await socket.emitWithAck("capture", 0, at(52.23, 21)), {});
  assert.deepEqual(await socket.emitWithAck("capture", 0, at(52.52, 13.4)), {}, "taking a photo back works anywhere");
  const [, game] = (await socket.emitWithAck("init")).playerAndGame;
  assert.deepEqual([game.excluded, game.captures], [["DE", "FR"], []]);
  socket.close();
  page.close();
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

test("Short Fuse runs from the lobby to a passed bomb", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const ann = await enter(annCookie, code);
  assert.equal(await act(annCookie, code, "choose", { game: "fuse" }), 200);
  assert.equal(await act(annCookie, code, "settings", { lives: 1, level: "easy" }), 200);
  assert.equal(await act(annCookie, code, "settings", { lives: 9 }), 400);
  assert.equal(await act(annCookie, code, "language", { language: "en" }), 200);
  assert.equal(await act(annCookie, code, "start"), 400, "nobody to pass it to");
  const bob = await enter(bobCookie, code);
  await bob.when((s) => s.lobby.lives === 1 && s.lobby.level === "easy");
  await assert.rejects(connect("rematch=nope", base, "fuse"));
  await assert.rejects(connect(annCookie, "https://evil.example", "fuse"));
  const sockets = [await connect(annCookie, base, "fuse"), await connect(bobCookie, base, "fuse")];
  let state: any;
  sockets[0]!.on("state", (next) => (state = next));
  const when = async (check: () => boolean) => {
    for (let i = 0; i < 600 && !(state && check()); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(state && check(), JSON.stringify(state));
  };
  assert.equal(await act(annCookie, code, "start"), 200);
  assert.deepEqual((await bob.when((s) => s.playing !== null)).playing, { game: "fuse", url: "/fuse/" });
  await when(() => state.phase === "turn");
  const holder = state.holder === ann.state.you ? 0 : 1;
  for (const junk of [null, {}, 5, "x".repeat(500)]) sockets[holder]!.emit("word", junk);
  const { dictionary } = await import("../src/fuse/dictionary.ts");
  sockets[holder]!.emit("word", dictionary("en").example(state.prompt, new Set()));
  await when(() => state.turn === 2);
  assert.equal(await act(annCookie, code, "kick", { id: bob.state.you }), 200);
  await when(() => state.phase === "end");
  assert.equal(state.winner, ann.state.you);
  assert.equal(await act(annCookie, code, "stop"), 200);
  const lobby = await ann.when((s) => s.playing === null);
  assert.equal(lobby.lobby.points[ann.state.you], 1);
  const page = await fetch(`${base}/fuse/`, { headers: { cookie: annCookie } });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");
  for (const socket of sockets) socket.close();
  for (const open of [ann, bob]) open.close();
});

test("Geo Duel starts with two teams and asks a browser for a place", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const [ann, bob] = [await enter(annCookie, code), await enter(bobCookie, code)];
  assert.equal(await act(annCookie, code, "choose", { game: "geoduel" }), 200);
  for (const [body, status] of [[{ area: "DE", movement: "still" }, 200], [{ area: "XX" }, 400], [{ health: 1 }, 400]] as const) {
    assert.equal(await act(annCookie, code, "settings", body), status);
  }
  const { picks } = (await bob.when((s) => s.lobby.area === "DE")).lobby;
  assert.notEqual(picks[ann.state.you], picks[bob.state.you]);
  assert.equal(await act(bobCookie, code, "team", { team: 2 }), 400);
  assert.equal(await act(bobCookie, code, "team", { team: picks[ann.state.you] }), 200);
  assert.equal(await act(annCookie, code, "start"), 400, "nobody to play against");
  assert.equal(await act(annCookie, code, "shuffle"), 200);

  const socket = await connect(bobCookie, base, "geoduel");
  const find = once(socket as any, "find");
  assert.equal(await act(annCookie, code, "start"), 200);
  const { id, points: [point] } = (await find)[0];
  for (const junk of [null, {}, "x", Infinity]) for (const event of ["pin", "guess", "found"]) socket.emit(event, junk, junk);
  const intro = new Promise<any>((resolve) => socket.on("state", (s) => s.phase === "intro" && resolve(s)));
  socket.emit("found", id, { pano: "abc", heading: 90, ...point });
  assert.deepEqual((await intro).place, { pano: "abc", heading: 90 });
  await assert.rejects(connect("rematch=nope", base, "geoduel"));
  const page = await fetch(`${base}/geoduel/`, { headers: { cookie: annCookie } });
  assert.match(page.headers.get("content-security-policy")!, /googleapis\.com.*frame-ancestors 'self'/);
  assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");
  socket.close();
  for (const open of [ann, bob]) open.close();
});

test("Mini Golf starts with the teams from the lobby", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const [ann, bob] = [await enter(annCookie, code), await enter(bobCookie, code)];
  const [annId, bobId] = [ann.state.you, bob.state.you];
  assert.equal(await act(annCookie, code, "choose", { game: "golf" }), 200);
  assert.equal(await act(annCookie, code, "settings", { teams: 2, format: "shared" }), 200);
  assert.equal(await act(annCookie, code, "settings", { teams: 5 }), 400);
  const { picks } = (await bob.when((s) => s.lobby.teams === 2)).lobby;
  assert.notEqual(picks[annId], picks[bobId], "new teams are even");

  assert.equal(await act(bobCookie, code, "team", { team: picks[annId] }), 200);
  assert.equal(await act(annCookie, code, "start"), 400, "nobody to play against");
  assert.equal(await act(bobCookie, code, "team", { id: annId, team: 1 }), 403, "guests only move themselves");
  assert.equal(await act(bobCookie, code, "shuffle"), 403);
  assert.equal(await act(bobCookie, code, "team", { team: 2 }), 400);
  assert.equal(await act(annCookie, code, "team", { id: bobId, team: picks[bobId] }), 200);

  const socket = await connect(bobCookie, base, "golf");
  const hole = once(socket as any, "hole");
  const state = once(socket as any, "state");
  assert.equal(await act(annCookie, code, "start"), 200);
  assert.equal((await hole)[0].hole.name, "Garden Gate");
  assert.equal((await state)[0].sides.length, 2);
  for (const junk of [null, {}, "x", Infinity]) socket.emit("shoot", junk, junk, junk);
  assert.equal(await act(bobCookie, code, "team", { team: 0 }), 400, "teams are fixed during a game");
  assert.equal(await act(annCookie, code, "stop"), 200);
  await bob.when((s) => s.playing === null);
  await assert.rejects(connect("rematch=nope", base, "golf"));
  const page = await fetch(`${base}/golf/`, { headers: { cookie: annCookie } });
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy")!, /frame-ancestors 'self'/);
  const three = await fetch(`${base}/assets/three.module.js`);
  assert.match(await three.text(), /from ?["']\.\/three\.core\.js["']/);
  socket.close();
  for (const open of [ann, bob]) open.close();
});

test("Word Hints runs from the lobby to the first dig, in German", async () => {
  const cookies = [await login("Ann"), await login("Bob")];
  const code = await createRoom(cookies[0]!);
  const ann = await enter(cookies[0]!, code);
  assert.equal(await act(cookies[0]!, code, "choose", { game: "wordhints" }), 200);
  assert.equal(await act(cookies[0]!, code, "start"), 400, "nobody to give hints to");
  const bob = await enter(cookies[1]!, code);
  assert.equal(await act(cookies[0]!, code, "settings", { ownWords: "Geheim", nests: 2 }), 200);
  const lobby = (await bob.when((s) => s.lobby.nests === 2)).lobby;
  assert.deepEqual([lobby.ownWordCount, lobby.ownWords], [1, undefined]);
  await assert.rejects(connect("rematch=nope", base, "wordhints"));
  const sockets = [await connect(cookies[0]!, base, "wordhints"), await connect(cookies[1]!, base, "wordhints")];
  const states: any[] = [];
  sockets.forEach((socket, i) => socket.on("state", (next) => (states[i] = next)));
  const when = async (check: () => boolean) => {
    for (let i = 0; i < 300 && !(states[0] && states[1] && check()); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(check(), JSON.stringify(states));
  };
  assert.equal(await act(cookies[0]!, code, "start"), 200);
  await when(() => states[0].phase === "seats");
  sockets[1]!.emit("begin");
  sockets[0]!.emit("begin");
  await when(() => states[1].phase === "hint");
  assert.equal(states[0].language, "de");
  const scout = states[0].plots[0].find === undefined ? 1 : 0;
  const digger = 1 - scout;
  for (const junk of [[], [5, 5], ["x".repeat(500), 1], ["Wort", 99]]) sockets[scout]!.emit("hint", ...junk);
  sockets[scout]!.emit("hint", "Qwxyz", 1);
  await when(() => states[digger].phase === "dig");
  assert.equal(states[digger].plots[0].find, undefined);
  const at = states[scout].plots.findIndex((plot: any) => plot.find === 0);
  sockets[digger]!.emit("mark", at);
  await when(() => states[scout].plots[at].marks.length === 1);
  sockets[digger]!.emit("dig", at, states[digger].step);
  await when(() => states[digger].plots[at].find === 0 && states[digger].left[0] === 8);
  const page = await fetch(`${base}/wordhints/`, { headers: { cookie: cookies[0]! } });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");
  for (const socket of sockets) socket.close();
  for (const open of [ann, bob]) open.close();
});

test("Beat Guess runs from the lobby to a clip that only players can fetch", async () => {
  const cookies = [await login("Ann"), await login("Bob")];
  const code = await createRoom(cookies[0]!);
  const ann = await enter(cookies[0]!, code);
  assert.equal(await act(cookies[0]!, code, "choose", { game: "beatguess" }), 200);
  assert.equal(await act(cookies[0]!, code, "settings", { packs: ["german"] }), 200);
  assert.equal(await act(cookies[0]!, code, "settings", { packs: [] }), 400);
  assert.equal(await act(cookies[0]!, code, "start"), 400, "nobody to play against");
  const bob = await enter(cookies[1]!, code);
  assert.deepEqual((await bob.when((s) => s.lobby.packs)).lobby.packs, ["german"]);
  await assert.rejects(connect("rematch=nope", base, "beatguess"));
  const socket = await connect(cookies[1]!, base, "beatguess");
  let state: any;
  const lines: any[] = [];
  socket.on("state", (next) => (state = next));
  socket.on("chat", (line) => lines.push(line));
  await act(cookies[0]!, code, "settings", { genres: ["country"] });
  assert.equal(await act(cookies[0]!, code, "start"), 400, "too few songs");
  await act(cookies[0]!, code, "settings", { genres: ["rock", "hiphop"] });
  assert.equal(await act(cookies[0]!, code, "start"), 200);
  for (let i = 0; i < 300 && !(state?.audio && state.endsAt); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(state.phase, "ready");
  const clip = await fetch(base + state.audio, { headers: { cookie: cookies[1]! } });
  assert.equal(clip.headers.get("content-type"), "audio/mpeg");
  assert.equal(await clip.text(), "music");
  assert.equal((await fetch(base + state.audio)).status, 401);
  for (const junk of [[], [5], ["x".repeat(5000)]]) socket.emit("chat", ...junk);
  socket.emit("chat", "hello");
  for (let i = 0; i < 300 && !lines.length; i++) await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(lines.map((line) => line.text), ["hello"]);
  assert.equal(await act(cookies[0]!, code, "stop"), 200);
  assert.equal((await fetch(base + state.audio, { headers: { cookie: cookies[1]! } })).status, 404, "clips are gone after the game");
  const page = await fetch(`${base}/beatguess/`, { headers: { cookie: cookies[0]! } });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");
  socket.close();
  for (const open of [ann, bob]) open.close();
});

test("Lügen runs from the lobby to a doubted card", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const ann = await enter(annCookie, code);
  assert.equal(await act(annCookie, code, "choose", { game: "luegen" }), 200);
  assert.equal(await act(annCookie, code, "settings", { deck: 52 }), 200);
  assert.equal(await act(annCookie, code, "settings", { deck: 9 }), 400);
  assert.equal(await act(annCookie, code, "start"), 400, "nobody to lie to");
  const bob = await enter(bobCookie, code);
  await bob.when((s) => s.lobby.deck === 52);
  await assert.rejects(connect("rematch=nope", base, "luegen"));
  await assert.rejects(connect(annCookie, "https://evil.example", "luegen"));
  const sockets = [await connect(annCookie, base, "luegen"), await connect(bobCookie, base, "luegen")];
  const states: any[] = [];
  sockets.forEach((socket, i) => socket.on("state", (next) => (states[i] = next)));
  const when = async (check: () => boolean) => {
    for (let i = 0; i < 600 && !(states[0] && states[1] && check()); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(check(), JSON.stringify(states));
  };
  assert.equal(await act(annCookie, code, "start"), 200);
  assert.deepEqual((await bob.when((s) => s.playing !== null)).playing, { game: "luegen", url: "/luegen/" });
  await when(() => states.every((s) => s.phase === "turn"));
  const first = states[0].holder === ann.state.you ? 0 : 1;
  for (const junk of [null, {}, 5, [], ["x"], ["As0", 3]]) sockets[first]!.emit("lay", junk, "K");
  const card = states[first].hand[0];
  sockets[first]!.emit("lay", [card], card.slice(0, -2));
  await when(() => states.every((s) => s.turn === 2 && s.pile === 1));
  assert.ok(!JSON.stringify(states[1 - first]).includes(`"${card}"`), "the other player does not learn the card");
  sockets[1 - first]!.emit("call");
  await when(() => states.every((s) => s.phase === "reveal"));
  assert.deepEqual([states[0].reveal.cards, states[0].reveal.lie], [[card], false]);
  assert.equal(await act(annCookie, code, "kick", { id: bob.state.you }), 200);
  await when(() => states[0].phase === "end");
  assert.equal(states[0].winner, ann.state.you);
  assert.equal(await act(annCookie, code, "stop"), 200);
  assert.equal((await ann.when((s) => s.playing === null)).lobby.points[ann.state.you], 1);
  const page = await fetch(`${base}/luegen/`, { headers: { cookie: annCookie } });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");
  for (const socket of sockets) socket.close();
  for (const open of [ann, bob]) open.close();
});

test("poker runs from the lobby to a won pot", async () => {
  const [annCookie, bobCookie] = [await login("Ann"), await login("Bob")];
  const code = await createRoom(annCookie);
  const ann = await enter(annCookie, code);
  assert.equal(await act(annCookie, code, "choose", { game: "poker" }), 200);
  assert.equal(await act(annCookie, code, "settings", { stack: 1000 }), 200);
  assert.equal(await act(annCookie, code, "settings", { stack: 7 }), 400);
  assert.equal(await act(annCookie, code, "start"), 400, "nobody to play against");
  const bob = await enter(bobCookie, code);
  await assert.rejects(connect("rematch=nope", base, "poker"));
  await assert.rejects(connect(annCookie, "https://evil.example", "poker"));
  const sockets = [await connect(annCookie, base, "poker"), await connect(bobCookie, base, "poker")];
  const states: any[] = [];
  sockets.forEach((socket, i) => socket.on("state", (next) => (states[i] = next)));
  const when = async (check: () => boolean) => {
    for (let i = 0; i < 800 && !(states[0] && states[1] && check()); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(check(), JSON.stringify(states));
  };
  assert.equal(await act(annCookie, code, "start"), 200);
  assert.deepEqual((await bob.when((s) => s.playing !== null)).playing, { game: "poker", url: "/poker/" });
  await when(() => states.every((s) => s.phase === "turn"));
  const first = states[0].holder === ann.state.you ? 0 : 1;
  for (const junk of [[], ["fold"], ["steal", 1, 1], ["raise", -5, 1], ["raise", 0.5, 1]]) sockets[first]!.emit("act", ...junk);
  sockets[first]!.emit("act", "raise", 100, states[first].turn);
  await when(() => states.every((s) => s.turn === 2));
  const cards = states[first].players.find((p: any) => p.id === states[first].you).cards;
  assert.equal(cards.length, 2);
  for (const card of cards) assert.ok(!JSON.stringify(states[1 - first]).includes(`"${card}"`), "the other player does not learn the cards");
  sockets[1 - first]!.emit("act", "fold", 0, 2);
  await when(() => states.every((s) => s.phase === "result"));
  assert.equal(states[0].players.find((p: any) => p.won).won, 40);
  assert.equal(await act(annCookie, code, "stop"), 200);
  const page = await fetch(`${base}/poker/`, { headers: { cookie: annCookie } });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");
  for (const socket of sockets) socket.close();
  for (const open of [ann, bob]) open.close();
});
