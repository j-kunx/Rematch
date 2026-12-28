import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io } from "socket.io-client";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import type { Language } from "../src/geobingo/words.ts";
import type { Person } from "../src/rooms.ts";
import Game, { MAX_SIZE, MAX_TEXT, TIMING } from "../src/sketchphone/game.ts";
import module from "../src/sketchphone/index.ts";
import { passing } from "../src/sketchphone/passing.ts";
import { changeSketch, defaultSketch, type SketchSettings } from "../src/sketchphone/settings.ts";
import { SUGGESTIONS } from "../src/sketchphone/suggestions.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
const LINE = [0, 13, 10, 100, 100, 200, 200];

/** A game under a fake clock. Ann is the host. */
function setup(t: TestContext, names: string[], change: Partial<SketchSettings> = {}, language: Language = "en") {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const game = new Game({
    people: names.map(person), host: names[0]!.toLowerCase(), language, teams: new Map(), settings: { ...defaultSketch(), ...change }, timing: TIMING,
    wins: (id) => wins[id] ?? 0, won: (id) => void (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, event, data) => void sent.push({ id, event, data: structuredClone(data) }),
  });
  const ids = names.map((name) => name.toLowerCase());
  for (const id of ids) game.setOnline(id, true);
  t.after(() => game.close());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const last = (event: string, id: string) => sent.filter((m) => m.event === event && m.id === id).at(-1)?.data;
  /** Everyone fills their page and says so. Texts tell who wrote them and when. */
  const work = (who = ids) => {
    const { step, phase } = game.state("");
    for (const id of who) {
      if (phase === "draw") game.on(id, "draw", [step, [LINE]]);
      else game.on(id, "text", [step, `${id} in step ${step}`]);
    }
    for (const id of who) game.on(id, "done", [step, true]);
  };
  const next = () => {
    const { book, shown } = game.state("ann").album!;
    game.on("ann", "next", [book, shown]);
  };
  return { game, sent, pass, last, work, next, wins, ids, over: () => over };
}

test("nobody gets a book back, and people hand their books to as many others as possible", () => {
  for (let players = 3; players <= 24; players++) {
    for (let steps = 2; steps <= Math.min(12, players); steps++) {
      const places = passing(players, steps);
      assert.equal(places.length, steps);
      assert.equal(new Set(places).size, steps, `${players} players, ${steps} steps`);
      const distances = places.slice(1).map((place, i) => (place - places[i]! + players) % players);
      // Going around completely cannot work without a repeat if the number of players is odd.
      assert.equal(steps - 1 - new Set(distances).size, steps === players && players % 2 ? 1 : 0, `${players} players, ${steps} steps`);
    }
  }
});

test("there are enough different ideas in both languages", () => {
  for (const list of Object.values(SUGGESTIONS)) {
    assert.ok(list.length >= 150);
    assert.equal(new Set(list).size, list.length);
    assert.ok(list.every((idea) => idea.trim() === idea && idea && idea.length <= MAX_TEXT));
  }
});

test("a whole game: write, draw, describe, look at the album, and the favourites win", (t) => {
  const { game, sent, last, work, next, wins, ids, pass, over } = setup(t, ["Ann", "Bob", "Cat", "Dan"]);
  assert.equal(game.phase, "write");
  assert.equal(game.state("ann").steps, 4);
  work();
  assert.equal(game.phase, "draw");
  for (const id of ids) assert.match(game.state(id).task!.sentence!, /in step 0$/);
  for (const id of ids) assert.ok(!game.state(id).task!.sentence!.startsWith(id), "not your own");
  work();
  assert.equal(game.phase, "describe");
  assert.equal(game.state("ann").task!.suggestion, undefined);
  assert.deepEqual(last("source", "ann"), { step: 2, strokes: [LINE] });
  work();
  assert.equal(game.phase, "draw");
  assert.equal(sent.filter((m) => m.event === "book").length, 0);
  work();
  assert.equal(game.phase, "album");

  const authors: string[][] = [];
  for (let book = 0; book < 4; book++) {
    for (let page = 1; page <= 4; page++) {
      const { album } = game.state("ann");
      assert.deepEqual([album!.book, album!.shown, album!.books, album!.pages], [book, page, 4, 4]);
      const seen = page === 1 ? last("book", "bob").pages[0] : last("page", "bob").page;
      assert.equal(seen.kind, page % 2 ? "text" : "drawing");
      if (page === 1) authors.push([]);
      authors.at(-1)!.push(seen.author.name);
      if (seen.kind === "text") assert.ok(seen.text.startsWith(seen.author.name.toLowerCase()));
      // Everyone likes what Cat does, also Cat, but that does not count.
      if (seen.author.name === "Cat") for (const id of ids) game.on(id, "like", [book, page - 1, true]);
      next();
    }
  }
  for (const book of authors) assert.equal(new Set(book).size, 4, "each book saw everyone once");
  assert.equal(game.phase, "end");
  const { drawing, sentence } = last("best", "ann");
  assert.deepEqual([drawing.author.name, drawing.likes, sentence.author.name, sentence.likes], ["Cat", 3, "Cat", 3]);
  assert.deepEqual(wins, { cat: 1 }, "one win for both");
  assert.equal(over(), 0);
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("nobody learns anything about others' pages before the album", (t) => {
  const { game, sent, ids } = setup(t, ["Ann", "Bob", "Cat"]);
  for (const id of ids) game.on(id, "text", [0, `secret of ${id}`]);
  game.on("ann", "done", [0, true]);
  for (const { id, event, data } of sent) {
    assert.equal(event, "state");
    for (const other of ids) if (other !== id) assert.ok(!JSON.stringify(data).includes(`secret of ${other}`));
  }
  game.on("bob", "done", [0, true]);
  game.on("cat", "done", [0, true]);
  const state = game.state("ann");
  assert.match(state.task!.sentence!, /^secret of/);
  // The list of people is in the order of the room, not in the order of the books, and only says who is done.
  assert.deepEqual(state.players.map(({ id }) => id), ids);
  assert.deepEqual(Object.keys(state.players[0]!).sort(), ["avatar", "done", "id", "name", "online", "plays"]);
  assert.ok(!sent.some(({ event }) => event === "book" || event === "page"));
});

test("a step lasts until its time is up, and takes what is there", (t) => {
  const { game, pass, last } = setup(t, ["Ann", "Bob", "Cat"], { writeSeconds: 20, drawSeconds: 30 });
  game.on("ann", "text", [0, "  half a sen "]);
  const offered = game.state("bob").task!.suggestion!;
  game.on("cat", "done", [0, true]);
  game.on("cat", "text", [0, "too late"]);
  game.on("cat", "done", [0, false]);
  game.on("cat", "text", [0, "Cat\nchanged\u0007 it"]);
  pass(20_000);
  assert.equal(game.phase, "write", "a moment for what is on its way");
  pass(TIMING.grace);
  assert.equal(game.phase, "draw");
  const sentences = ["ann", "bob", "cat"].map((id) => game.state(id).task!.sentence).sort();
  assert.deepEqual(sentences, ["half a sen", offered, "Cat changed it"].sort());
  game.on("ann", "draw", [0, [LINE]]);
  game.setOnline("ann", true);
  assert.deepEqual(last("canvas", "ann"), { step: 1, strokes: [] }, "a message for an old step");
  game.on("ann", "draw", [1, [LINE.slice(0, 5), [1, 7, 8]]]);
  game.on("ann", "text", [1, "not now"]);
  pass(30_000 + TIMING.grace);
  assert.equal(game.phase, "describe");
  const free = ["ann", "bob", "cat"].filter((id) => game.state(id).task!.free);
  assert.equal(free.length, 2, "two pages stayed empty");
  assert.ok(game.state(free[0]!).task!.suggestion);
});

test("drawings survive a reload, can be undone, and have a limit", (t) => {
  const { game, last, work } = setup(t, ["Ann", "Bob", "Cat"]);
  work();
  const saved = () => {
    game.setOnline("ann", false);
    game.setOnline("ann", true);
    return last("canvas", "ann").strokes;
  };
  game.on("ann", "draw", [1, [[1, 5, 5]]]);
  assert.deepEqual(saved(), [], "a line has to begin first");
  game.on("ann", "draw", [1, [LINE, [1, 300, 300], [2, 5, 1, 1]]]);
  assert.deepEqual(saved(), [[...LINE, 300, 300], [2, 5, 1, 1]]);
  game.on("ann", "draw", [1, [[1, 5, 5]]]);
  game.on("ann", "undo", [1]);
  assert.deepEqual(saved(), [[...LINE, 300, 300]]);
  const long = [1, ...Array.from({ length: 398 }, () => 9)];
  for (let i = 0; i < 100; i++) game.on("ann", "draw", [1, [long]]);
  const { length } = saved()[0];
  assert.ok(length <= MAX_SIZE && length > MAX_SIZE - 400);
  game.on("ann", "draw", [1, [[4], LINE]]);
  assert.deepEqual(saved(), [LINE]);
});

test("in memory mode the sentence disappears, also after a reload", (t) => {
  const { game, pass, work, last } = setup(t, ["Ann", "Bob", "Cat"], { mode: "memory" });
  work();
  assert.ok(game.state("ann").task!.sentence);
  pass(TIMING.memory);
  game.setOnline("ann", true);
  const { task } = last("state", "ann");
  assert.equal(task.sentence, undefined);
  assert.equal(task.free, false);
});

test("whoever leaves leaves empty pages, and the others go on", (t) => {
  const { game, work, next, last, wins } = setup(t, ["Ann", "Bob", "Cat", "Dan"]);
  work(["ann", "bob", "cat"]);
  assert.equal(game.phase, "write");
  game.leave("dan");
  assert.equal(game.phase, "draw", "nobody waits for Dan");
  assert.equal(["ann", "bob", "cat"].filter((id) => game.state(id).task!.free).length, 1);
  work(["ann", "bob", "cat"]);
  work(["ann", "bob", "cat"]);
  assert.equal(game.state("ann").step, 3);
  game.join(person("Dan"), true);
  assert.equal(game.state("dan").task!.done, false, "Dan may go on");
  work();
  assert.equal(game.phase, "album");
  const pages = [];
  for (let i = 0; i < 16; i++) {
    const { shown } = game.state("ann").album!;
    pages.push(shown === 1 ? last("book", "ann").pages[0] : last("page", "ann").page);
    next();
  }
  assert.equal(pages.filter((page) => page.empty).length, 3);
  assert.ok(pages.filter((page) => page.empty).every((page) => page.author.name === "Dan"));
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, {}, "nobody liked anything");
});

test("with one person left, the album shows what there is", (t) => {
  const { game, work, over, pass } = setup(t, ["Ann", "Bob", "Cat"]);
  work();
  game.leave("bob");
  assert.equal(game.phase, "draw");
  game.leave("cat");
  assert.equal(game.phase, "album");
  assert.equal(game.state("ann").album!.books, 3);
  pass(6 * TIMING.idle + TIMING.end);
  assert.equal(over(), 1);
});

test("the game ends if everyone else goes before anything was made", (t) => {
  const { game, over, pass } = setup(t, ["Ann", "Bob", "Cat"]);
  game.leave("bob");
  game.leave("cat");
  assert.equal(game.phase, "end");
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("nobody waits for people who are away for long, and latecomers watch", (t) => {
  const { game, work, pass } = setup(t, ["Ann", "Bob", "Cat"]);
  game.setOnline("cat", false);
  game.join(person("Eve"), true);
  assert.equal(game.state("eve").task, undefined);
  game.on("eve", "text", [0, "hello"]);
  game.on("eve", "done", [0, true]);
  work(["ann", "bob"]);
  assert.equal(game.phase, "write");
  pass(TIMING.away);
  assert.equal(game.phase, "draw");
  assert.equal(["ann", "bob", "cat"].filter((id) => game.state(id).task!.free).length, 1, "no idea is taken for someone who is away");
});

test("names stay hidden until the end of a book", (t) => {
  const { game, work, next, last, sent } = setup(t, ["Ann", "Bob", "Cat"], { anonymous: true });
  for (let i = 0; i < 3; i++) work();
  assert.equal(game.state("ann").album!.owner, undefined);
  next();
  assert.ok(sent.filter(({ event }) => event === "book").every(({ data }) => !data.pages.some((page: any) => page.author)));
  assert.equal(last("page", "ann").page.author, undefined);
  game.setOnline("bob", true);
  assert.ok(last("book", "bob").pages.every((page: any) => !page.author));
  next();
  assert.ok(game.state("ann").album!.owner);
  assert.equal(last("book", "ann").pages.filter((page: any) => page.author).length, 3);
});

test("only the host turns pages, but the album does not wait forever", (t) => {
  const { game, work, pass } = setup(t, ["Ann", "Bob", "Cat"]);
  for (let i = 0; i < 3; i++) work();
  const at = () => [game.state("ann").album!.book, game.state("ann").album!.shown];
  game.on("bob", "next", [0, 1]);
  assert.deepEqual(at(), [0, 1]);
  game.on("ann", "next", [0, 1]);
  game.on("ann", "next", [0, 1]);
  assert.deepEqual(at(), [0, 2], "a double click opens one page");
  pass(TIMING.idle);
  assert.deepEqual(at(), [0, 3]);
  game.setHost("bob");
  game.on("bob", "next", [0, 3]);
  assert.deepEqual(at(), [1, 1]);
  game.on("bob", "like", [1, 2, true]);
  assert.deepEqual(game.state("ann").album!.likes, [0], "that page is still closed");
});

test("the album can turn its own pages", (t) => {
  const { game, work, pass } = setup(t, ["Ann", "Bob", "Cat"], { autoplay: true });
  for (let i = 0; i < 3; i++) work();
  pass(TIMING.auto.text);
  assert.equal(game.state("ann").album!.shown, 2);
  pass(TIMING.auto.drawing);
  assert.equal(game.state("ann").album!.shown, 3);
});

test("settings and messages are checked", () => {
  const settings = defaultSketch();
  assert.equal(changeSketch(settings, { pages: 5, mode: "memory" }), undefined);
  assert.equal(settings.pages, 5);
  for (const bad of [{ pages: 2 }, { drawSeconds: 1000 }, { mode: "x" }, { other: 1 }, null]) assert.ok(changeSketch(settings, bad));
  const ok = (...ops: unknown[]) => module.events.draw!.safeParse([1, ops]).success;
  assert.ok(ok(LINE, [1, 5, 5], [2, 0, 799, 599], [3], [4]));
  for (const bad of [[0, 13, 10, 1], [0, 13, 10, 1, 2, 3], [0, 26, 10, 1, 2], [0, 1, 99, 1, 2], [1], [1, 2], [1, 2, 3.5], [2, 1, 800, 1], [5], [3, 1], "x", [1, ...Array(500).fill(1)]]) {
    assert.ok(!ok(bad), JSON.stringify(bad).slice(0, 40));
  }
});

test("it runs over real connections", async (t) => {
  const app = createApp(loadConfig({ SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32), GOOGLE_MAPS_API_KEY: "k" }));
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const post = async (path: string, body: object, cookie = "") => {
    const res = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base, cookie }, body: JSON.stringify(body) });
    assert.equal(res.status < 300, true, `${path} ${res.status}`);
    return res;
  };
  const sockets: ReturnType<typeof io>[] = [];
  const pages: AbortController[] = [];
  t.after(() => {
    for (const socket of sockets) socket.close();
    for (const page of pages) page.abort();
    for (const game of [app.rooms, app.geobingo, app.scribble, app.beatguess, app.fuse, app.wordhints, app.luegen, app.poker, app.golf, app.geoduel, ...Object.values(app.more)]) game.close();
    app.server.closeAllConnections();
    app.server.close();
  });
  const cookies: string[] = [];
  let code = "";
  for (const name of ["Ann", "Bob", "Cat"]) {
    const cookie = (await post("/api/login", { name, password: "correct horse" })).headers.get("set-cookie")!.split(";")[0]!;
    cookies.push(cookie);
    if (!code) ({ code } = (await (await post("/api/rooms", {}, cookie)).json()) as { code: string });
    const page = new AbortController();
    pages.push(page);
    await fetch(`${base}/api/rooms/${code}/events`, { headers: { cookie }, signal: page.signal });
  }
  await post(`/api/rooms/${code}/choose`, { game: "sketchphone" }, cookies[0]);
  await post(`/api/rooms/${code}/start`, {}, cookies[0]);
  const albums = await Promise.all(cookies.map((cookie) => new Promise<any>((resolve) => {
    const socket = io(base, { path: "/sketchphone/socket.io", transports: ["websocket"], forceNew: true, extraHeaders: { cookie, origin: base } });
    sockets.push(socket);
    let step = -1;
    socket.on("state", (state) => {
      if (!state.task || state.step === step) return;
      ({ step } = state);
      if (state.phase === "draw") socket.emit("draw", step, [LINE]);
      else socket.emit("text", step, `text ${step}`);
      socket.emit("done", step, true);
    });
    socket.on("book", resolve);
  })));
  for (const { pages } of albums) assert.equal(pages[0].text, "text 0");
});
