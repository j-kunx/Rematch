import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io, type Socket } from "socket.io-client";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import Bomb, { COLORS, DIAL, kindsOf, MAX_STRIKES, type Part, SYMBOLS, VALVE } from "../src/crosswired/bomb.ts";
import Game, { MAX_TALK, TIMING } from "../src/crosswired/game.ts";
import crosswired from "../src/crosswired/index.ts";
import { type Action, MAX_PACKET, type State } from "../src/crosswired/protocol.ts";
import { changeCrosswired, checkRoles, type CrosswiredSettings, defaultCrosswired, PACES } from "../src/crosswired/settings.ts";
import type { Person } from "../src/rooms.ts";

/** The same random numbers in every run. */
const dice = (seed: number) => (n: number) => {
  seed = (seed * 48271) % 2147483647;
  return seed % n;
};
const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });

type Do = (part: number, what: Action, n: number) => void;
/** Solves everything the way three people do: only with what Blind feels, Deaf sees and Mute reads. */
function defuse(look: () => { felt: State["felt"]; seen: NonNullable<State["seen"]>["parts"] | undefined; manual: State["manual"] }, act: Do): void {
  const count = look().seen!.length;
  for (let i = 0; i < count; i++) {
    const { manual } = look();
    const seen = () => look().seen![i]!;
    const felt = () => look().felt![i]!;
    const part = seen();
    if (part.kind === "cables") {
      const color = manual!.cables!.find((row) => row.lamp === part.lamp)!.cut[part.colors.length - 3]!;
      assert.equal(part.colors.filter((one) => one === color).length, 1);
      act(i, "cut", part.colors.indexOf(color));
    }
    if (part.kind === "levers") {
      part.colors.forEach((color, n) => {
        act(i, "touch", n);
        const now = felt() as Extract<ReturnType<typeof felt>, { kind: "levers" }>;
        const up = manual!.levers!.find((row) => row.color === color)!.up[now.bumps[n]! - 1]!;
        if (now.up[n] !== up) act(i, "flip", n);
      });
      act(i, "set", 0);
    }
    if (part.kind === "dial") {
      act(i, "touch", 0);
      const { bumps } = felt() as Extract<ReturnType<typeof felt>, { kind: "dial" }>;
      const to = manual!.dial!.find((row) => row.lamp === part.lamp)!.to[bumps! - 1]!;
      for (let turns = 0; (seen() as typeof part).at !== to; turns++) {
        assert.ok(turns < DIAL);
        act(i, "turn", 1);
      }
      act(i, "set", 0);
    }
    if (part.kind === "keypad") {
      for (const symbol of manual!.keypad!.filter((one) => part.symbols.includes(one))) act(i, "press", part.symbols.indexOf(symbol));
    }
    if (part.kind === "valve") act(i, "pump", 0);
  }
}

test("every bomb can be defused with what the three know together", () => {
  for (let seed = 1; seed <= 500; seed++) {
    const bomb = new Bomb(kindsOf(1 + (seed % 5)), 0, dice(seed * 7919));
    assert.equal(bomb.solved, 0);
    defuse(() => ({ felt: bomb.felt(), seen: bomb.seen(0), manual: bomb.manual }), (part, what, n) => assert.ok(bomb.act(part, what, n, 0), what));
    assert.deepEqual([bomb.solved, bomb.strikes], [bomb.count, 0]);
  }
});

test("bombs grow, and the manual only has what is on them", () => {
  const counts = [1, 2, 3, 4, 5].map((n) => new Bomb(kindsOf(n), 0).count);
  assert.deepEqual(counts, [2, 3, 3, 4, 5]);
  assert.deepEqual(Object.keys(new Bomb(kindsOf(1), 0).manual).sort(), ["cables", "dial"]);
  for (let i = 0; i < 100; i++) for (const part of new Bomb(kindsOf(5), 0).parts) {
    if (part.kind === "keypad") assert.ok(part.symbols.every((symbol) => symbol < SYMBOLS));
    if (part.kind === "cables") assert.ok(part.colors.length >= 3 && part.colors.length <= 5 && COLORS.includes(part.colors[part.answer] as any));
    if (part.kind === "dial") assert.notEqual(part.at, part.answer);
    if (part.kind === "levers") assert.notDeepEqual(part.up, part.answer);
  }
});

test("mistakes count, and what is not possible does nothing", () => {
  const bomb = new Bomb(kindsOf(4), 0, dice(11));
  const find = <K extends Part["kind"]>(kind: K) => {
    const i = bomb.parts.findIndex((part) => part.kind === kind);
    return [i, bomb.parts[i] as Extract<Part, { kind: K }>] as const;
  };
  const [[c, cables], [k, keypad], [d], [l], [v]] = [find("cables"), find("keypad"), find("dial"), find("levers"), find("valve")];
  const act = (part: number, what: Action, n: number) => bomb.act(part, what, n, 0);
  const wrong = cables.answer === 0 ? 1 : 0;
  assert.equal(act(c, "cut", wrong), true);
  assert.equal(act(c, "cut", wrong), false);
  assert.equal(act(k, "press", keypad.order[0]!), true);
  assert.equal(act(k, "press", keypad.order[0]!), false);
  assert.equal(act(k, "press", keypad.order[2]!), true);
  assert.deepEqual(keypad.pressed, []);
  act(d, "set", 0);
  act(l, "set", 0);
  assert.equal(bomb.strikes, 4);
  for (const [part, what, n] of [[c, "press", 0], [c, "cut", -1], [c, "touch", 0], [k, "press", -1], [k, "press", 5], [d, "turn", 0], [d, "turn", 3], [l, "flip", 4], [v, "set", 0], [5, "set", 0]] as const) {
    assert.equal(act(part, what, n), false, `${what} ${n}`);
  }
  act(c, "cut", cables.answer);
  assert.equal(cables.solved, true);
  assert.equal(act(c, "cut", 2), false);
});

function setup(t: TestContext, roles: Record<string, number>, change: Partial<CrosswiredSettings> = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const names = Object.keys(roles);
  const sent: { id: string; event: string; data: any }[] = [];
  const won: string[] = [];
  let over = 0;
  const game = new Game({
    people: names.map(person), host: names[0]!.toLowerCase(), language: "en", settings: { ...defaultCrosswired(), ...change },
    teams: new Map(names.map((name) => [name.toLowerCase(), roles[name]!])),
    wins: () => 0, won: (id) => void won.push(id), ended: () => void over++,
    send: (id, event, data) => void sent.push({ id, event, data }),
  });
  t.after(() => game.close());
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  const ready = () => names.forEach((name) => game.on(name.toLowerCase(), "ready", [true]));
  const act: Do = (...args) => game.on("ann", "act", args);
  const solve = () => defuse(() => ({ felt: game.state("ann").felt, seen: game.state("bob").seen?.parts, manual: game.state("cem").manual }), act);
  const mistake = () => {
    const i = game.bomb!.parts.findIndex((part) => part.kind === "dial" && !part.solved);
    const part = game.bomb!.parts[i] as Extract<Part, { kind: "dial" }>;
    assert.notEqual(part.at, part.answer);
    act(i, "set", 0);
  };
  const next = () => {
    t.mock.timers.tick(2000);
    game.on("bob", "next", []);
  };
  return { game, sent, won, ready, act, solve, mistake, next, tick: (ms: number) => t.mock.timers.tick(ms), over: () => over };
}
const THREE = { Ann: 0, Bob: 1, Cem: 2 };

test("everyone only gets what their role may know", (t) => {
  const { game, ready, act } = setup(t, THREE);
  const secrets = (id: string) => (["felt", "seen", "manual"] as const).filter((key) => key in game.state(id));
  assert.equal(game.phase, "ready");
  for (const id of ["ann", "bob", "cem"]) assert.deepEqual(secrets(id), []);
  ready();
  assert.equal(game.phase, "play");
  assert.deepEqual(["ann", "bob", "cem"].map(secrets), [["felt"], ["seen"], ["manual"]]);

  const d = game.bomb!.parts.findIndex(({ kind }) => kind === "dial");
  assert.equal((game.state("ann").felt![d] as any).bumps, null);
  act(d, "touch", 0);
  assert.ok((game.state("ann").felt![d] as any).bumps > 0);
  assert.doesNotMatch(JSON.stringify(game.state("ann").felt), /color|red|blue|yellow|green|symbol|lamp|answer|"at"|order/);
  assert.doesNotMatch(JSON.stringify(game.state("bob").seen), /bumps|answer|order|touched/);
});

test("only Blind acts, and Blind does not see Mute's hands", (t) => {
  const { game, sent, ready, tick } = setup(t, THREE);
  const got = (event: string) => sent.filter((one) => one.event === event).map(({ id, data }) => [id, data]);
  ready();
  const before = JSON.stringify(game.bomb!.parts);
  const d = game.bomb!.parts.findIndex(({ kind }) => kind === "dial");
  game.on("bob", "act", [d, "turn", 1]);
  game.on("cem", "act", [d, "turn", 1]);
  assert.equal(JSON.stringify(game.bomb!.parts), before);
  const pose = [0, 0, 0, 1, 0, 0, 0, 0, 1];
  game.on("cem", "pose", [pose, 3]);
  assert.deepEqual(got("pose"), [["ann", ["cem", [0, 0], 0]], ["bob", ["cem", pose, 3]]]);
  game.on("bob", "pose", [pose, 2]);
  assert.deepEqual(got("pose").slice(2), [["ann", ["bob", pose, 2]], ["cem", ["bob", pose, 2]]]);
  game.on("cem", "gesture", [4]);
  assert.deepEqual(got("gesture"), [["bob", ["cem", 4]]]);
  game.on("bob", "gesture", [4]);
  assert.deepEqual(got("gesture").slice(1).map(([id]) => id), ["ann", "cem"]);
  game.on("cem", "duck", ["bob"]);
  assert.deepEqual(got("duck"), ["ann", "bob", "cem"].map((id) => [id, ["cem", "bob"]]));
  game.on("cem", "duck", ["ann"]); // Too soon
  tick(2000);
  game.on("cem", "duck", ["cem"]);
  assert.equal(got("duck").length, 3);
  game.on("cem", "duck", ["ann"]);
  assert.deepEqual(got("duck").slice(3).map(([id]) => id), ["ann", "bob", "cem"]);
});

test("a valve bursts if nobody pumps", (t) => {
  const { game, ready, act, solve, next, tick } = setup(t, THREE, { bombs: 3 });
  for (let i = 0; i < 2; i++) {
    ready();
    solve();
    next();
  }
  ready();
  const v = game.bomb!.parts.findIndex(({ kind }) => kind === "valve");
  tick(VALVE - 1);
  act(v, "pump", 0);
  tick(VALVE - 1);
  assert.equal(game.state("ann").strikes, 0);
  tick(1);
  assert.equal(game.state("ann").strikes, 1);
  tick(VALVE);
  tick(VALVE);
  assert.equal(game.state("ann").result!.why, "strikes");
});

test("a whole game: a boom repeats the step, and defusing everything counts as won", (t) => {
  const { game, ready, solve, mistake, next, won, tick, over } = setup(t, THREE, { bombs: 2 });
  ready();
  for (let i = 0; i < MAX_STRIKES; i++) mistake();
  assert.equal(game.phase, "after");
  assert.equal(game.state("ann").result!.why, "strikes");
  game.on("bob", "next", []);
  assert.equal(game.phase, "after"); // Too early, that click was still meant for the bomb
  next();
  assert.deepEqual([game.phase, game.state("ann").bomb, game.state("ann").people.some((p) => p.ready)], ["ready", 1, false]);
  ready();
  tick(10_000);
  solve();
  const { result } = game.state("ann");
  assert.deepEqual(result, { defused: true, why: "defused", left: 30_000 + 2 * PACES.normal * 1000 - 10_000 });
  next();
  ready();
  assert.equal(game.bomb!.count, 3);
  solve();
  next();
  assert.equal(game.phase, "end");
  assert.deepEqual(game.state("ann").total, { ms: 10_000, strikes: 3, booms: 1 });
  assert.deepEqual(won, ["ann", "bob", "cem"]);
  next();
  assert.equal(over(), 1);
});

test("the clock runs faster after a mistake", (t) => {
  const { game, ready, mistake, tick } = setup(t, THREE, { pace: "tight" });
  ready();
  tick(20_000);
  mistake();
  assert.deepEqual([game.state("bob").seen!.left, game.state("bob").rate], [110_000, 1.25]);
  tick(87_000);
  assert.equal(game.phase, "play");
  tick(1000);
  assert.equal(game.state("bob").result!.why, "time");
});

test("a bomb stops when a role is gone, and goes on when someone takes it", (t) => {
  const { game, ready, tick, over } = setup(t, THREE);
  ready();
  game.setOnline("cem", false);
  tick(TIMING.away - 1);
  assert.equal(game.phase, "play"); // Just a reload
  tick(1);
  assert.deepEqual([game.phase, game.state("ann").missing], ["ready", ["mute"]]);
  game.on("ann", "ready", [true]);
  game.on("bob", "ready", [true]);
  assert.equal(game.phase, "ready");
  game.join(person("Dora"), true);
  assert.equal(game.state("dora").people.at(-1)!.role, "mute");
  game.on("dora", "ready", [true]);
  assert.equal(game.phase, "play");
  game.join(person("Eli"), true);
  assert.equal(game.state("eli").people.at(-1)!.role, null);
  assert.equal(["felt", "seen", "manual"].some((key) => key in game.state("eli")), false);
  game.leave("eli");
  game.leave("dora");
  tick(TIMING.missing);
  assert.deepEqual([game.phase, game.state("ann").complete], ["end", false]);
  tick(TIMING.end);
  assert.equal(over(), 1);
});

test("with two people in a role the game goes on without one of them", (t) => {
  const { game, ready, act } = setup(t, { ...THREE, Dora: 0, Eli: 1, Finn: 2 });
  ready();
  assert.ok(game.state("dora").felt && game.state("eli").seen && game.state("finn").manual);
  game.leave("dora");
  assert.equal(game.phase, "play");
  act(0, "cut", 0);
});

test("roles and settings are checked", () => {
  const people = ["A", "B", "C", "D", "E", "F", "G"].map(person);
  const roles = (...all: number[]) => new Map(all.map((role, i) => [people[i]!.id, role]));
  assert.equal(checkRoles(people.slice(0, 3), roles(0, 1, 2)), undefined);
  assert.equal(checkRoles(people.slice(0, 6), roles(0, 1, 2, 0, 1, 2)), undefined);
  assert.match(checkRoles(people.slice(0, 3), roles(0, 0, 2))!, /has to be Deaf/);
  assert.match(checkRoles(people.slice(0, 5), roles(0, 0, 0, 1, 2))!, /Only 2 people can be Blind/);
  assert.match(checkRoles(people, roles(0, 1, 2, 0, 1, 2, 0))!, /up to 6/);

  const settings = defaultCrosswired();
  assert.equal(changeCrosswired(settings, { bombs: 5, pace: "tight" }), undefined);
  assert.deepEqual(settings, { bombs: 5, pace: "tight", voice: "game" });
  for (const bad of [{ bombs: 0 }, { pace: "slow" }, { nope: 1 }, null]) assert.match(changeCrosswired(settings, bad)!, /not possible/);
  assert.equal(crosswired.events.pose!.safeParse([[1, 2], 0]).success, false);
  assert.equal(crosswired.events.act!.safeParse([0, "cut", 1.5]).success, false);
});

test("the server decides who hears whom", (t) => {
  const { game, sent, ready, tick, mistake } = setup(t, { Ann: 0, Bob: 1, Cem: 2, Dan: 1 });
  const speech = new Uint8Array([1, 2, 3]);
  const hears = (from: string) => {
    const before = sent.length;
    game.on(from, "talk", [speech]);
    return sent.slice(before).map(({ id, event, data }) => {
      assert.deepEqual([event, data], ["talk", [from, speech]]);
      return id;
    });
  };
  const all = ["ann", "bob", "cem", "dan"];
  assert.deepEqual(all.flatMap(hears), []); // Nobody is in the voice chat yet
  for (const id of all.slice(0, 3)) game.on(id, "voice", [true]);
  assert.deepEqual(all.map(hears), [["bob", "cem"], ["ann", "cem"], ["ann", "bob"], []]);
  game.on("dan", "voice", [true]);
  game.join(person("Eve"), true); // Watches
  game.on("eve", "voice", [true]);
  assert.deepEqual(hears("eve"), all);
  ready();
  assert.equal(game.phase, "play");
  assert.deepEqual([...all, "eve"].map(hears), [["cem", "eve"], ["ann", "cem", "eve"], [], ["ann", "cem", "eve"], []]);
  for (let i = 0; i < 3; i++) mistake();
  assert.equal(game.phase, "after");
  assert.deepEqual(hears("cem"), ["ann", "bob", "dan", "eve"]);
  // Whoever leaves or loses the connection neither hears nor is heard
  game.on("bob", "voice", [false]);
  game.setOnline("dan", false);
  assert.deepEqual(hears("cem"), ["ann", "eve"]);
  assert.deepEqual([hears("bob"), hears("dan"), hears("stranger")], [[], [], []]);
  tick(5000);
  let heard = 0;
  for (let i = 0; i < MAX_TALK * 2; i++) heard += hears("ann").length;
  assert.equal(heard, MAX_TALK * 2); // Two listeners, and nothing above the limit
});

test("without voice chat in the game no speech goes through", (t) => {
  const { game, sent } = setup(t, THREE, { voice: "call" });
  for (const id of ["ann", "bob", "cem"]) game.on(id, "voice", [true]);
  game.on("ann", "talk", [new Uint8Array([1])]);
  assert.equal(sent.filter(({ event }) => event === "talk").length, 0);
  assert.equal(game.state("ann").voice, false);
  const { talk } = crosswired.events;
  for (const wrong of ["text", [1, 2], new Uint8Array(0), new Uint8Array(MAX_PACKET + 1), null]) assert.equal(talk!.safeParse([wrong]).success, false);
  assert.equal(talk!.safeParse([Buffer.alloc(MAX_PACKET)]).success, true);
});

test("speech reaches other pages, but no IP address does", async (t) => {
  const app = createApp({ ...loadConfig({ SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32) }), behindCloudflare: true });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const sockets: Socket[] = [];
  const abort = new AbortController();
  t.after(() => {
    abort.abort();
    for (const socket of sockets) socket.disconnect();
    app.rooms.close();
    for (const game of [app.geobingo, app.scribble, app.beatguess, app.fuse, app.wordhints, app.luegen, app.poker, app.golf, app.geoduel, ...Object.values(app.more)]) game.close();
    app.server.closeAllConnections();
    app.server.close();
  });
  const received: string[] = [];
  const headersOf = (n: number, cookie = "") => ({ "content-type": "application/json", origin: base, cookie, "cf-connecting-ip": `203.0.113.${n}` });
  const post = async (path: string, body: object, n: number, cookie?: string) => {
    const res = await fetch(`${base}/api/${path}`, { method: "POST", headers: headersOf(n, cookie), body: JSON.stringify(body) });
    assert.equal(res.status, 200, path);
    const data = await res.json();
    received.push(JSON.stringify(data));
    return { data: data as any, cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "" };
  };
  const cookies: string[] = [];
  let code = "";
  for (const [n, name] of ["Ann", "Bob", "Cem"].entries()) {
    const { cookie } = await post("login", { name, password: "correct horse" }, n + 1);
    cookies.push(cookie);
    code ||= (await post("rooms", {}, n + 1, cookie)).data.code;
    const res = await fetch(`${base}/api/rooms/${code}/events`, { headers: headersOf(n + 1, cookie), signal: abort.signal });
    const decoder = new TextDecoder();
    void res.body!.pipeTo(new WritableStream({ write: (bytes) => void received.push(decoder.decode(bytes)) })).catch(() => {});
  }
  await post(`rooms/${code}/choose`, { game: "crosswired" }, 1, cookies[0]);
  await post(`rooms/${code}/start`, {}, 1, cookies[0]);
  const [ann, bob] = await Promise.all(cookies.map(async (cookie, n) => {
    const socket = io(base, { path: "/crosswired/socket.io", transports: ["websocket"], forceNew: true, extraHeaders: { cookie, origin: base, "cf-connecting-ip": `203.0.113.${n + 1}` } });
    sockets.push(socket);
    socket.onAny((event, data) => received.push(`${event} ${JSON.stringify(data)}`));
    const joined = new Promise<void>((resolve) => socket.on("state", (state: State) => state.people.every((one) => one.voice) && resolve()));
    socket.emit("voice", true);
    await joined;
    return socket;
  }));
  const heard = new Promise<[string, Uint8Array]>((resolve) => bob!.once("talk", resolve));
  ann!.emit("talk", Uint8Array.of(7, 8, 9));
  assert.deepEqual([...(await heard)[1]], [7, 8, 9]);
  assert.ok(received.length > 10);
  assert.doesNotMatch(received.join("\n"), /203\.0\.113|127\.0\.0\.1|::1/);

  // Only the pages that need it may ask for the microphone
  const policy = async (path: string) => (await fetch(base + path, { headers: { cookie: cookies[0]! } })).headers.get("permissions-policy");
  for (const path of ["/crosswired/", `/room/${code}`]) assert.match((await policy(path))!, /microphone=\(self\)/, path);
  for (const path of ["/", "/geobingo/", "/curves/"]) assert.match((await policy(path))!, /microphone=\(\)/, path);
  // Without signing in, or from another website, there is no connection to listen on
  for (const extraHeaders of [{ origin: base }, { cookie: cookies[0]!, origin: "https://evil.example" }]) {
    const stranger = io(base, { path: "/crosswired/socket.io", transports: ["websocket"], forceNew: true, reconnection: false, extraHeaders: extraHeaders as Record<string, string> });
    sockets.push(stranger);
    await new Promise<void>((resolve, reject) => {
      stranger.once("connect_error", () => resolve());
      stranger.once("connect", () => reject(new Error("connected")));
    });
  }
});
