import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io } from "socket.io-client";
import { attachGame } from "../src/module.ts";
import type { Person } from "../src/rooms.ts";
import Game, { TIMING } from "../src/stadtlandfluss/game.ts";
import module from "../src/stadtlandfluss/index.ts";
import { CATEGORIES, filled, forms } from "../src/stadtlandfluss/shared.ts";
import { changeStadtLandFluss, checkStadtLandFluss, defaultStadtLandFluss, type StadtLandFlussSettings } from "../src/stadtlandfluss/settings.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });

/** A game under a fake clock with three categories and only the letter B. */
function setup(t: TestContext, names: string[], change: Partial<StadtLandFlussSettings> = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: string[] = [];
  let over = 0;
  const settings = { ...defaultStadtLandFluss(), categories: ["city", "animal", "own:Colour"], letters: "B", rounds: 1, ...change };
  const game = new Game({
    people: names.map(person), host: "ann", language: "en", settings, teams: new Map(),
    wins: (id) => wins.filter((other) => other === id).length, won: (id) => wins.push(id), ended: () => over++,
    send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  }, TIMING);
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const state = (id = "ann") => game.state(id);
  const write = (id: string, ...answers: string[]) => answers.forEach((text, i) => game.on(id, "write", [state().round, i, text]));
  const step = (id: string, event: string, ...args: unknown[]) => game.on(id, event, [state().step, ...args]);
  const answer = (text: string) => state().answers!.find((a) => a.text === text)!;
  const scores = () => Object.fromEntries(state().players.map((p) => [p.id, p.score]));
  /** Through the draw, and with these sheets to the review. */
  const play = (sheets: Record<string, string[]>) => {
    pass(TIMING.draw);
    for (const [id, answers] of Object.entries(sheets)) write(id, ...answers);
    pass(settings.seconds * 1000 + TIMING.collect);
    assert.equal(state().phase, "review");
  };
  return { game, sent, wins, over: () => over, pass, state, write, step, answer, scores, play };
}

test("answers are compared without case, accents, articles and umlaut spelling", () => {
  const same = (a: string, b: string) => forms(a).some((form) => forms(b).includes(form));
  for (const [a, b] of [["Köln", "koeln"], ["Köln", "KOLN"], ["Straße", "strasse"], ["São Paulo", "sao-paulo"], ["der Hund", "Hund"], [" An  Apple ", "apple"]] as const) {
    assert.ok(same(a, b), `${a} = ${b}`);
  }
  assert.ok(!same("Poet", "Pot"));
  assert.deepEqual(forms("?!  "), ["", ""]);
  assert.ok(filled("b") && filled("Hamburg") && !filled("") && !filled("?!"));
});

test("settings", () => {
  const settings = defaultStadtLandFluss();
  assert.equal(checkStadtLandFluss(settings), undefined);
  assert.ok(!/[QXY]/.test(settings.letters));
  const change = (body: unknown) => changeStadtLandFluss(settings, body);
  assert.equal(change({ category: { id: "job", on: false } }), undefined);
  assert.equal(change({ own: "Dino; todesursache, dino,  mein   Ding" }), undefined);
  assert.deepEqual(settings.categories, ["city", "country", "river", "name", "animal", "own:Dino", "death", "own:Mein Ding"]);
  assert.equal(change({ surprise: ["film", "late"] }), undefined);
  assert.deepEqual(settings.categories, ["film", "late", "own:Dino", "own:Mein Ding"]);
  assert.match(change({ surprise: Object.keys(CATEGORIES).slice(0, 10) })!, /up to 10/);
  assert.match(change({ own: "x".repeat(40) })!, /32/);
  assert.equal(change({ category: { id: "own:Dino", on: false } }), undefined);
  assert.equal(change({ category: { id: "film", on: false } }), undefined);
  assert.match(checkStadtLandFluss(settings)!, /at least 3/);
  assert.equal(change({ letter: { id: "Q", on: true } }), undefined);
  assert.ok(settings.letters.includes("PQR"));
  settings.letters = "Q";
  assert.ok(change({ letter: { id: "Q", on: false } }));
  for (const bad of [null, { rounds: 0 }, { seconds: 7 }, { letter: { id: "q", on: true } }, { surprise: ["nope"] }, { surprise: ["toString"] }, { category: { id: "nope", on: true } }, { x: 1 }]) {
    assert.ok(change(bad), JSON.stringify(bad));
  }
});

test("nobody sees the letter early or the answers of others before the review", (t) => {
  const { game, sent, pass, state, write } = setup(t, ["Ann", "Bob"]);
  assert.equal(state().letter, "");
  write("ann", "Berlin");
  pass(TIMING.draw);
  assert.equal(state().letter, "B");
  assert.deepEqual(state().mine, ["", "", ""], "nothing can be written before the letter is there");
  write("ann", "Berlin", "Bear");
  assert.deepEqual(state().mine, ["Berlin", "Bear", ""], "drafts survive a reload");
  assert.equal(state("bob").players[0]!.filled, 2);
  game.on("bob", "done", [1, true]);
  pass(TIMING.second * 120);
  assert.equal(state().phase, "collect");
  write("ann", "Berlin", "Beaver");
  assert.ok(!/Berlin|Bea/.test(JSON.stringify(sent.filter((m) => m.id === "bob"))));
  pass(TIMING.collect);
  assert.equal(state("bob").answers!.map((a) => a.text).join(), "Berlin,Beaver", "all categories at once");
});

test("only a full sheet stops the clock, and the others get a few seconds", (t) => {
  const { game, pass, state, write } = setup(t, ["Ann", "Bob", "Cat"], { grace: 10 });
  pass(TIMING.draw);
  write("ann", "Berlin", "Bear", " ?");
  game.on("ann", "stop", [1]);
  assert.equal(state().stoppedBy, null);
  write("ann", "Berlin", "Bear", "Red");
  game.on("ann", "stop", [1]);
  assert.equal(state().stoppedBy, "ann", "the letter is up to the players");
  assert.equal(state().left, 10_000);
  write("ann", "Bonn");
  assert.equal(state().mine![0], "Berlin", "handed in");
  write("bob", "Bern", "Bee", "Brown");
  game.on("bob", "stop", [1]);
  assert.equal(state().left, 10_000);
  assert.equal(state().stoppedBy, "ann");
  pass(9900);
  assert.equal(state().phase, "write");
  pass(100 + TIMING.collect);
  assert.equal(state().phase, "review");
});

test("without extra time the stop ends it at once, and so does everyone being done", (t) => {
  const { game, pass, state, write } = setup(t, ["Ann", "Bob"], { grace: 0, rounds: 2 });
  pass(TIMING.draw);
  game.on("ann", "done", [1, true]);
  write("ann", "Berlin", "Bear", "Blue");
  game.on("bob", "done", [1, true]);
  assert.equal(state().phase, "write", "whoever writes again is not done");
  game.on("ann", "stop", [1]);
  assert.equal(state().phase, "collect");
  pass(TIMING.collect);
  game.on("ann", "next", [state().step]);
  assert.equal(state().phase, "scores");
  game.on("ann", "next", [state().step]);
  pass(TIMING.draw);
  assert.equal(state().round, 2);
  assert.deepEqual(state().mine, ["", "", ""]);
  game.on("ann", "write", [1, 0, "Late"]);
  assert.equal(state().mine![0], "", "from the last round");
  game.on("ann", "done", [2, true]);
  game.on("bob", "done", [2, true]);
  assert.equal(state().phase, "collect");
});

test("points: 20 alone, 10 unique, 5 shared, and nothing is checked", (t) => {
  const { step, scores, play, answer, state, wins, over, pass } = setup(t, ["Ann", "Bob", "Cat"]);
  play({ ann: ["Köln", "the bear", "Blue"], bob: ["", "BEAR"], cat: ["", "Bee"] });
  assert.equal(answer("Köln").points, 20, "a wrong letter counts until it is voted out");
  assert.equal(answer("the bear").points, 5);
  assert.equal(answer("BEAR").points, 5);
  assert.equal(answer("Bee").points, 10);
  step("bob", "next");
  assert.equal(state().phase, "review", "only the host");
  for (const id of ["ann", "bob", "cat"]) step(id, "ready");
  assert.deepEqual(scores(), { ann: 45, bob: 5, cat: 10 });
  assert.deepEqual(wins, ["ann"]);
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("the vote has no time limit", (t) => {
  const { step, play, state, pass } = setup(t, ["Ann", "Bob"], { rounds: 2 });
  play({ ann: ["Berlin"] });
  assert.equal(state().left, null);
  pass(3_600_000);
  assert.equal(state().phase, "review");
  step("ann", "ready");
  assert.equal(state().phase, "review");
  step("bob", "ready");
  assert.equal(state().phase, "scores");
});

test("more than half of the others strike an answer", (t) => {
  const { game, step, answer, play, scores, pass } = setup(t, ["Ann", "Bob", "Cat", "Dan", "Eve"]);
  play({ ann: ["Bxyz"], bob: ["Berlin"], cat: ["berlin"] });
  const { id } = answer("Bxyz");
  assert.equal(answer("Bxyz").needed, 3);
  step("ann", "vote", id, false);
  assert.equal(answer("Bxyz").down, 0, "not on your own answer");
  step("bob", "vote", id, false);
  step("bob", "vote", id, false);
  step("cat", "vote", id, false);
  step("dan", "vote", id, true);
  assert.deepEqual([answer("Bxyz").down, answer("Bxyz").up, answer("Bxyz").struck], [2, 1, false]);
  step("dan", "vote", id, false);
  assert.deepEqual([answer("Bxyz").down, answer("Bxyz").up, answer("Bxyz").struck, answer("Bxyz").points], [3, 0, true, 0]);
  step("dan", "vote", id, null);
  assert.equal(answer("Bxyz").struck, false, "a vote can be taken back");
  game.setOnline("eve", false);
  game.setOnline("dan", false);
  pass(TIMING.away);
  assert.equal(answer("Bxyz").needed, 2, "whoever is gone does not count");
  assert.equal(answer("Bxyz").struck, true);
  for (const voter of ["ann", "bob"]) step(voter, "vote", answer("berlin").id, false);
  assert.equal(answer("Berlin").points, 20, "the only one left");
  step("ann", "next");
  assert.deepEqual(scores(), { ann: 0, bob: 20, cat: 0, dan: 0, eve: 0 });
});

test("thumbs up give bonus points, but only a few", (t) => {
  const { step, answer, play, scores, state } = setup(t, ["Ann", "Bob", "Cat"]);
  play({ ann: ["Berlin", "Bear", "Blue"], bob: ["Bonn", "Bee"] });
  assert.equal(state("cat").likes, 3);
  for (const text of ["Berlin", "Bear", "Blue", "Bonn"]) step("cat", "vote", answer(text).id, true);
  assert.equal(state("cat").likes, 0);
  assert.equal(answer("Bonn").up, 0, "none left");
  step("cat", "vote", answer("Berlin").id, true);
  assert.deepEqual([answer("Berlin").up, answer("Berlin").points, answer("Berlin").bonus], [1, 10, 5]);
  step("cat", "vote", answer("Blue").id, null);
  step("cat", "vote", answer("Bonn").id, true);
  assert.equal(answer("Bonn").bonus, 5, "one taken back can be given again");
  step("bob", "vote", answer("Bear").id, false);
  step("cat", "vote", answer("Bear").id, false);
  assert.equal(state("cat").likes, 1);
  step("ann", "vote", answer("Bee").id, true);
  step("ann", "next");
  assert.deepEqual(scores(), { ann: 35, bob: 40, cat: 0 });
});

test("struck answers get no bonus", (t) => {
  const { step, answer, play, scores } = setup(t, ["Ann", "Bob", "Cat", "Dan"]);
  play({ ann: ["Berlin"] });
  const { id } = answer("Berlin");
  step("bob", "vote", id, true);
  assert.equal(answer("Berlin").bonus, 5);
  step("cat", "vote", id, false);
  step("dan", "vote", id, false);
  assert.deepEqual([answer("Berlin").struck, answer("Berlin").bonus], [true, 0]);
  step("ann", "next");
  assert.equal(scores().ann, 0);
});

test("letters do not repeat until all were drawn", (t) => {
  const { step, pass, state } = setup(t, ["Ann", "Bob"], { letters: "ABCD", rounds: 9 });
  const drawn: string[] = [];
  for (let i = 0; i < 9; i++) {
    pass(TIMING.draw);
    drawn.push(state().letter);
    pass(120_000 + TIMING.collect);
    for (let j = 0; j < 2 && state().phase !== "end"; j++) step("ann", "next");
  }
  assert.equal(new Set(drawn.slice(0, 4)).size, 4);
  assert.equal(new Set(drawn.slice(4, 8)).size, 4);
  assert.ok(drawn.every((letter, i) => letter !== drawn[i - 1]));
});

test("people come, go, lose their connection and return", (t) => {
  const { game, pass, state, write, step, scores, wins, over } = setup(t, ["Ann", "Bob", "Cat"], { rounds: 2 });
  pass(TIMING.draw);
  write("cat", "Bonn");
  write("bob", "Berlin");
  game.join(person("Dan"), true);
  write("dan", "Bern");
  game.setOnline("cat", false);
  for (const id of ["ann", "bob", "dan"]) game.on(id, "done", [1, true]);
  assert.equal(state().phase, "write", "a reload is waited for");
  pass(TIMING.away + TIMING.collect);
  assert.equal(state().phase, "review", "but not for long");
  assert.equal(state().answers!.length, 3);
  game.leave("dan");
  assert.equal(state().answers!.length, 2);
  step("ann", "next");
  assert.deepEqual(scores(), { ann: 0, bob: 10, cat: 10 });
  game.leave("bob");
  game.join(person("Bob"), true);
  assert.equal(scores().bob, 10, "the score is kept");
  game.setHost("bob");
  step("bob", "next");
  assert.equal(state().phase, "draw");
  game.leave("ann");
  game.leave("bob");
  assert.equal(game.state("cat").phase, "end");
  assert.deepEqual(wins, ["cat"]);
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("the module takes only well-formed messages", () => {
  assert.ok(module.events.write!.safeParse([1, 2, "Berlin"]).success);
  for (const bad of [[1, 10, "x"], [1, 2, "x".repeat(201)], [1, 2], [1, 2, "x", 3], ["1", 2, "x"]]) assert.ok(!module.events.write!.safeParse(bad).success);
  assert.ok(module.events.vote!.safeParse([1, 0, null]).success);
});

test("over real sockets, junk does no harm and drafts arrive", async (t) => {
  const server = createServer();
  // Whoever has a cookie is signed in with it as their id.
  const sessions = { read: (req: { headers: { cookie?: string } }) => (req.headers.cookie ? { id: req.headers.cookie } : undefined) };
  const games = attachGame(module, server, sessions as any, { ended() {} });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const states: Record<string, any> = {};
  const sockets = ["ann", "bob"].map((id) => {
    const socket = io(base, { path: "/stadtlandfluss/socket.io", transports: ["websocket"], forceNew: true, extraHeaders: { cookie: id, origin: base } });
    socket.on("state", (state) => (states[id] = state));
    socket.on("filled", (filled) => (states.filled = filled));
    return socket;
  });
  t.after(() => {
    for (const socket of sockets) socket.close();
    games.close();
    server.close();
  });
  const when = async (check: () => boolean) => {
    for (let i = 0; i < 500 && !check(); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(check(), JSON.stringify(states));
  };
  await Promise.all(sockets.map((socket) => once(socket as any, "gone")));
  assert.equal(games.start("ABCD", [person("Ann"), person("Bob")], "ann", "de", { ...defaultStadtLandFluss(), letters: "B" }, new Map()), undefined);
  await when(() => states.ann?.phase === "write" && states.bob?.phase === "write");
  assert.equal(states.ann.categories[0], "Stadt");
  for (const junk of [null, {}, -1, "x".repeat(500)]) for (const event of ["write", "stop", "vote", "ready"]) sockets[0]!.emit(event, junk, junk, junk);
  sockets[0]!.emit("write", 1, 0, "Berlin");
  await when(() => states.filled);
  assert.deepEqual(states.filled, { id: "ann", filled: 1 });
  games.leave("ABCD", "bob");
  await when(() => states.ann.phase === "end");
});
