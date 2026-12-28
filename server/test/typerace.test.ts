import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io } from "socket.io-client";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import type { Person } from "../src/rooms.ts";
import Game, { TIMING } from "../src/typerace/game.ts";
import { flags, fold, reach } from "../src/typerace/match.ts";
import { changeTypeRace, defaultTypeRace, KINDS, LENGTHS, type TypeRaceSettings } from "../src/typerace/settings.ts";
import * as de from "../src/typerace/texts-de.ts";
import * as en from "../src/typerace/texts-en.ts";
import { LEAST, plain, text } from "../src/typerace/texts.ts";

const TEXT = "The fat cat sat on the red hat. Then it ran off with a very old green boot. Nobody knows why it did."; // 100 characters
const WORDS = TEXT.split(" ");
const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });

/** A game under a fake clock. */
function setup(t: TestContext, names: string[], change: Partial<TypeRaceSettings> = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const game = new Game(names.map(person), {
    language: "en", settings: { ...defaultTypeRace(), ...change }, timing: TIMING, text: () => TEXT,
    wins: (id) => wins[id] ?? 0, won: (id) => void (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  });
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  // In small steps, because timers that begin during a jump would start at its end
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const race = () => game.state("").race;
  const type = (id: string, from: number, words: string[], partial = "", mistakes = 0, ms = game.state("").elapsed) =>
    game.on(id, "type", [race(), from, words, partial, mistakes, ms]);
  const finish = (id: string, mistakes = 0) => type(id, 0, WORDS, "", mistakes);
  const see = (id: string) => game.state("").players.find((p) => p.id === id)!;
  const last = (event: string, id?: string) => sent.filter((m) => m.event === event && (!id || m.id === id)).at(-1)?.data;
  /** One race in which these people finish a second apart, and nobody else does. */
  const run = (...ids: string[]) => {
    while (game.phase === "countdown") pass(100);
    pass(10_000);
    for (const id of ids) {
      finish(id);
      pass(1000);
    }
    while (game.phase === "race") pass(100);
  };
  return { game, sent, pass, type, finish, see, last, run, wins, over: () => over };
}

test("typing counts from the green light on, word by word", (t) => {
  const { game, pass, type, see, last } = setup(t, ["Ann", "Bob"]);
  assert.equal(game.state("ann").text, TEXT, "the text is there to read before the start");
  type("ann", 0, ["The"]);
  assert.equal(see("ann").at, 0);
  pass(TIMING.first);
  assert.equal(game.phase, "race");
  pass(2000);
  type("ann", 0, ["The", "fat"], "ca");
  assert.equal(see("ann").at, 10);
  type("ann", 2, [], "cax");
  assert.equal(see("ann").at, 10, "only what is right counts");
  type("ann", 2, ["dog"]);
  assert.deepEqual(last("sync", "ann"), { race: 1, words: 2 });
  type("ann", 5, ["the"]);
  assert.equal(last("sync", "ann").words, 2, "words in between are missing");
  type("ann", 1, ["fat", "cat"], "s");
  assert.equal(see("ann").at, 13, "words sent twice do not matter");
  pass(200);
  assert.deepEqual(last("run", "bob"), { race: 1, at: { ann: 13 } });
  game.on("ann", "type", [7, 3, ["sat"], "", 0, 100]);
  assert.equal(see("ann").at, 13, "another race");
});

test("nobody gets to be faster than a human", (t) => {
  const { pass, finish, see, last } = setup(t, ["Ann", "Bob"]);
  pass(TIMING.first);
  finish("ann");
  assert.equal(see("ann").time, null);
  assert.ok(see("ann").at <= 15);
  assert.equal(last("sync", "ann").words, 3);
  pass(3000);
  finish("ann");
  assert.equal(see("ann").time, null);
  pass(1500);
  finish("ann");
  assert.equal(see("ann").time, 4500, "the rest counts once it is possible");
});

test("the server's clock decides, with a little allowance for slow connections", (t) => {
  const { pass, type, see } = setup(t, ["Ann", "Bob", "Cat"]);
  pass(TIMING.first + 10_000);
  type("ann", 0, WORDS, "", 0, 9800);
  type("bob", 0, WORDS, "", 0, 100);
  type("cat", 0, WORDS, "", 0, 99_999);
  assert.deepEqual(["ann", "bob", "cat"].map((id) => [see(id).time, see(id).place]), [[9800, 2], [9500, 1], [10_000, 3]]);
  assert.equal(see("cat").wpm, 120);
});

test("a cup: points by place, a tie goes to the faster one, and one win is counted", (t) => {
  const { game, run, pass, see, finish, wins, over, last } = setup(t, ["Ann", "Bob", "Cat"], { races: 2 });
  run("ann", "bob", "cat");
  assert.equal(game.phase, "result");
  assert.deepEqual(last("state").players.map((p: any) => [p.id, p.points, p.gained]), [["ann", 10, 10], ["bob", 8, 8], ["cat", 6, 6]]);
  pass(TIMING.result);
  assert.equal(game.phase, "countdown");
  assert.equal(see("ann").at, 0);
  pass(TIMING.countdown + 30_000);
  finish("bob", 25);
  pass(1000);
  finish("ann");
  assert.equal(see("bob").accuracy!.toFixed(2), "0.80");
  pass(1000);
  assert.equal(game.phase, "race", "cat still has time");
  pass(30_000);
  assert.equal(game.phase, "result");
  assert.equal(see("cat").gained, 0);
  pass(TIMING.result);
  assert.equal(game.phase, "end");
  assert.deepEqual(game.state("").players.map((p) => p.points), [18, 18, 6]);
  assert.equal(game.state("").winner, "ann", "faster on average");
  assert.deepEqual(wins, { ann: 1 });
  assert.equal(over(), 0);
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("the others get as long as the host chose", (t) => {
  const { game, pass, finish } = setup(t, ["Ann", "Bob"], { grace: 10 });
  pass(TIMING.first + 20_000);
  assert.equal(game.state("").left, null);
  finish("ann");
  assert.equal(game.state("").left, 10_000);
  pass(9900);
  assert.equal(game.phase, "race");
  pass(100);
  assert.equal(game.phase, "result");
});

test("everyone being ready skips the rest of the result", (t) => {
  const { game, run } = setup(t, ["Ann", "Bob"]);
  run("ann", "bob");
  game.on("ann", "ready", [1]);
  assert.equal(game.phase, "result");
  game.on("bob", "ready", [1]);
  assert.equal(game.phase, "countdown");
  assert.equal(game.state("").race, 2);
});

test("a race without anyone typing ends", (t) => {
  const { game, pass, wins } = setup(t, ["Ann", "Bob"], { races: 1 });
  pass(TIMING.first + TIMING.idle);
  assert.equal(game.phase, "result");
  pass(TIMING.result);
  assert.equal(game.state("").winner, null, "no points, no winner");
  assert.deepEqual(wins, {});
});

test("sudden death: a mistake sends you back to the last flag", (t) => {
  const { game, pass, type, see } = setup(t, ["Ann", "Bob"], { mode: "sudden" });
  assert.deepEqual(game.state("ann").flags, flags(WORDS));
  assert.ok(game.state("ann").flags.includes(8));
  pass(TIMING.first + 20_000);
  type("ann", 0, WORDS.slice(0, 11), "of");
  assert.equal(see("ann").at, WORDS.slice(0, 11).join(" ").length + 3);
  type("ann", 11, [], "ox", 1);
  assert.equal(game.state("ann").mine.words, 8);
  assert.equal(see("ann").at, WORDS.slice(0, 8).join(" ").length + 1);
  type("ann", 8, WORDS.slice(8), "", 1);
  assert.ok(see("ann").time);
});

test("knockout: the slowest drops out until one is left", (t) => {
  const { game, run, pass, see, wins } = setup(t, ["Ann", "Bob", "Cat", "Dan"], { mode: "knockout", races: 10 });
  assert.equal(game.state("").races, 3);
  assert.equal(game.state("").drops, 1);
  run("cat", "ann", "bob", "dan");
  assert.equal(see("dan").out, 1);
  assert.equal(game.state("").races, 3);
  pass(TIMING.result);
  assert.equal(see("dan").runs, false);
  game.join(person("Eve"), true);
  assert.equal(see("eve").out, 0, "late people watch");
  run("bob", "cat");
  assert.equal(see("ann").out, 2);
  pass(TIMING.result);
  run("cat", "bob");
  pass(TIMING.result);
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { cat: 1 });
  assert.deepEqual(game.state("").players.map((p) => p.id), ["cat", "bob", "ann", "dan", "eve"]);
});

test("a big knockout still fits into the chosen number of races", (t) => {
  const { game, run, pass, wins } = setup(t, Array.from({ length: 24 }, (_, i) => `P${i}`), { mode: "knockout", races: 4 });
  for (let i = 1; i <= 4; i++) {
    assert.equal(game.state("").races, 4);
    run(...game.state("").players.filter((p) => p.runs).map((p) => p.id));
    pass(TIMING.result);
  }
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { p0: 1 });
});

test("joining, leaving, dropping out and coming back", (t) => {
  const { game, pass, type, finish, see, last } = setup(t, ["Ann", "Bob", "Cat"]);
  game.join(person("Dan"), true);
  assert.equal(see("dan").runs, true, "in time for the first race");
  pass(TIMING.first + 10_000);
  game.join(person("Eve"), true);
  assert.equal(see("eve").runs, false);
  finish("eve");
  assert.equal(see("eve").time, null);
  type("bob", 0, WORDS.slice(0, 5), "", 2);
  game.setOnline("bob", false);
  game.setOnline("bob", true);
  assert.deepEqual(last("state", "bob").mine, { words: 5, mistakes: 2 });
  assert.equal(last("state", "bob").elapsed, 10_000);
  game.leave("dan");
  game.setOnline("cat", false);
  finish("ann");
  finish("bob");
  pass(2000);
  assert.equal(game.phase, "race", "cat may come back");
  while (game.phase === "race") pass(100);
  pass(TIMING.result);
  assert.equal(see("eve").runs, true);
});

test("nobody waits long for someone who is away", (t) => {
  const { game, pass, finish } = setup(t, ["Ann", "Bob"], { grace: 120 });
  pass(TIMING.first + 10_000);
  game.setOnline("bob", false);
  finish("ann");
  pass(TIMING.away + TIMING.linger);
  assert.equal(game.phase, "result");
});

test("the last one left ends the game", (t) => {
  const { game, run, pass, wins, over } = setup(t, ["Ann", "Bob"]);
  run("ann", "bob");
  pass(TIMING.result);
  game.leave("bob");
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { ann: 1 });
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("phones and foreign keyboards may write things their own way", () => {
  assert.equal(fold("don’t"), fold("don't"));
  assert.equal(fold("„Größe“"), fold('"Groesse"'));
  assert.equal(fold("a\u0308"), fold("ä"), "letters put together from two parts");
  assert.notEqual(fold("Uhr"), fold("uhr"));
  assert.equal(reach("Größe", "Groe"), 3);
  assert.equal(reach("Größe", "Gro"), 2);
  assert.equal(reach("house", "hoXse"), 2);
});

test("settings", () => {
  const settings = defaultTypeRace();
  assert.equal(changeTypeRace(settings, { mode: "knockout", races: 3, grace: 30, marks: false }), undefined);
  assert.deepEqual(settings, { mode: "knockout", races: 3, length: "medium", kind: "mix", marks: false, grace: 30 });
  for (const bad of [{ races: 0 }, { races: 11 }, { grace: 7 }, { kind: "code" }, { other: 1 }, null]) assert.ok(changeTypeRace(settings, bad));
});

test("the texts are plenty, of the right length, and easy to type", () => {
  const most = { short: 140, medium: 300, long: 520 };
  for (const [language, set, allowed] of [["en", en, /^[A-Za-z0-9 .,:!?'-]+$/], ["de", de, /^[A-Za-z0-9ÄÖÜäöüß .,:!?-]+$/]] as const) {
    const all = [...Object.values(set.stories), ...Object.values(set.facts)].flat();
    assert.ok(all.length >= 90, `${language}: ${all.length}`);
    assert.equal(new Set(all).size, all.length);
    for (const one of [...all, ...set.twisters, ...set.words, ...set.things]) {
      assert.match(one, allowed);
      assert.ok(!/ {2}|^ | $/.test(one), one);
    }
    assert.equal(new Set(set.words).size, set.words.length);
    for (const length of LENGTHS) {
      for (const one of [...set.stories[length], ...set.facts[length]]) {
        assert.ok(one.length >= LEAST[length] - 4 && one.length <= most[length], `${language} ${length} ${one.length}: ${one}`);
      }
      for (const kind of KINDS) for (const marks of [true, false]) {
        const one = text(language, { kind, length, marks });
        assert.ok(one.length >= 50 && one.length < 620, `${kind} ${length} ${one.length}`);
        assert.ok(one.split(" ").every((word) => word && word.length <= 40), one);
        if (!marks) assert.equal(one, one.toLowerCase());
      }
    }
  }
  assert.equal(plain("Don't stop - it is 8:45, half-way!"), "don't stop it is 845 half way");
});

test("a race over real sockets", async (t) => {
  const app = createApp({ ...loadConfig({ SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32) }), behindCloudflare: true });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const stop = new AbortController();
  const sockets: ReturnType<typeof io>[] = [];
  t.after(() => {
    stop.abort();
    for (const socket of sockets) socket.close();
    app.rooms.close();
    const { geobingo, scribble, beatguess, fuse, wordhints, luegen, poker, golf, geoduel } = app;
    for (const game of [geobingo, scribble, beatguess, fuse, wordhints, luegen, poker, golf, geoduel, ...Object.values(app.more)]) game.close();
    app.server.closeAllConnections();
    app.server.close();
  });
  const post = (path: string, body: object, cookie = "") =>
    fetch(`${base}/api/${path}`, { method: "POST", headers: { "content-type": "application/json", origin: base, cookie }, body: JSON.stringify(body) });
  const cookies = await Promise.all(["Ann", "Bob"].map(async (name) =>
    (await post("login", { name, password: "correct horse" })).headers.get("set-cookie")!.split(";")[0]!));
  const { code } = (await (await post("rooms", {}, cookies[0])).json()) as { code: string };
  for (const cookie of cookies) await fetch(`${base}/api/rooms/${code}/events`, { headers: { cookie }, signal: stop.signal });
  await post(`rooms/${code}/choose`, { game: "typerace" }, cookies[0]);
  assert.equal((await post(`rooms/${code}/settings`, { races: 1 }, cookies[0])).status, 200);
  assert.equal((await post(`rooms/${code}/start`, {}, cookies[0])).status, 200);
  const states = await Promise.all(cookies.map(async (cookie) => {
    const socket = io(base, { path: "/typerace/socket.io", transports: ["websocket"], extraHeaders: { cookie, origin: base } });
    sockets.push(socket);
    return (await once(socket as any, "state"))[0];
  }));
  assert.equal(states[0].text, states[1].text);
  assert.equal(states[0].phase, "countdown");
  assert.notEqual(states[0].you, states[1].you);
  assert.equal((await fetch(`${base}/typerace/`, { headers: { cookie: cookies[0]! } })).status, 200);
});
