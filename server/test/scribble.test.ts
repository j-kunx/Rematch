import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io, type Socket } from "socket.io-client";
import { loadConfig } from "../src/config.ts";
import type { Person } from "../src/rooms.ts";
import Game, { compare, TIMING, type Timing } from "../src/scribble/game.ts";
import { attachScribble } from "../src/scribble/index.ts";
import type { ChatLine, Op, State } from "../src/scribble/protocol.ts";
import { defaultScribble, type ScribbleSettings } from "../src/scribble/settings.ts";
import { Sessions } from "../src/session.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
const WORDS = Array.from({ length: 40 }, (_, i) => ({ en: `secret ${"abcdefgh"[i % 8]}${i}`, de: `geheim ${i}` }));

/** A game under a fake clock. `sent` holds what each player has received. */
function setup(t: TestContext, names: string[], change: Partial<ScribbleSettings> = {}, kick = (_id: string) => true) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: Record<string, { event: string; data: any }[]> = {};
  let over = 0;
  const game = new Game(names.map(person), names[0]!.toLowerCase(), "en", { ...defaultScribble(), hints: 0, ...change }, {
    words: WORDS, timing: TIMING, kick, ended: () => over++,
    send: (id, event, data) => (sent[id] ??= []).push({ event, data: structuredClone(data) }),
  });
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  const pass = (seconds: number) => t.mock.timers.tick(seconds * 1000);
  /** Goes from the round screen or the last turn to drawing, and returns the word. */
  const draw = () => {
    for (let i = 0; game.phase !== "choosing" && i < 40; i++) pass(1);
    const { drawer } = game.state("");
    game.choose(drawer!, 0);
    return { word: game.state(drawer!).word!, drawer: drawer! };
  };
  const lines = (id: string) => (sent[id] ?? []).filter((m) => m.event === "chat").map((m) => m.data as ChatLine);
  return { game, sent, pass, draw, lines, over: () => over };
}
const scores = (game: Game) => game.state("").players.map((p) => p.score);

test("guesses forgive case, spaces, hyphens and accents, and one wrong letter is close", () => {
  const right: [string, string][] = [
    ["  ICE   cream ", "Ice cream"], ["t shirt", "T-Shirt"], ["cafe", "Café"], ["bar", "Bär"], ["Baer", "Bär"], ["bär", "Baer"],
    ["strasse", "Straße"], ["dog car", "Dog + Car"], ["dog+car", "Dog + Car"],
  ];
  for (const [guess, word] of right) assert.equal(compare(guess, word), "right", guess);
  for (const guess of ["huse", "hous", "houses", "xhouse", "hpuse"]) assert.equal(compare(guess, "house"), "close", guess);
  assert.equal(compare("blu", "Blue"), "close");
  assert.equal(compare("mouse!!", "house"), "wrong");
  assert.equal(compare("ox", "ax"), "wrong", "too short to be close");
});

test("everyone draws once per round, latecomers included, and then the room gets its turn back", (t) => {
  const { game, pass, draw, over } = setup(t, ["Ann", "Bob"], { rounds: 2 });
  const order: string[] = [];
  const turn = () => {
    const { word, drawer } = draw();
    order.push(drawer);
    for (const { id } of game.players) if (id !== drawer) game.chat(id, word);
    assert.equal(game.phase, "reveal");
  };
  turn();
  game.join(person("Cat"), true);
  for (let i = 0; i < 5; i++) turn();
  assert.deepEqual(order, ["ann", "bob", "cat", "ann", "bob", "cat"]);
  pass(5);
  assert.equal(game.phase, "end");
  assert.equal(over(), 0);
  pass(8);
  assert.equal(over(), 1);
});

test("the time decides the points, and they show only after the turn", (t) => {
  const { game, pass, draw } = setup(t, ["Ann", "Bob", "Cat", "Dan"], { seconds: 80 });
  const { word } = draw();
  game.chat("bob", word); // 100 + 350 + 50
  pass(40);
  game.chat("cat", word); // 100 + 175 + 50 * 2/3 = 308
  assert.deepEqual(scores(game), [0, 0, 0, 0]);
  pass(40);
  const { result, word: shown, players } = game.state("dan");
  assert.equal(shown, word);
  assert.deepEqual(result, { reason: "time", points: { ann: 135, bob: 500, cat: 310, dan: 0 } });
  assert.deepEqual(players.map((p) => [p.score, p.rank]), [[135, 3], [500, 1], [310, 2], [0, 4]]);

  draw();
  pass(80);
  assert.deepEqual(scores(game), [135, 500, 310, 0], "nobody guessed, nobody gets points");
});

test("only those who know the word can see it", (t) => {
  const { game, sent, pass, draw, lines } = setup(t, ["Ann", "Bob", "Cat"], { choices: 5 });
  pass(2);
  assert.equal(game.state("ann").choices?.length, 5);
  assert.ok(!JSON.stringify(sent.bob).includes("secret"));
  const { word } = draw();
  assert.equal(game.state("bob").mask, word.replace(/[^ ]/g, "_"));
  game.chat("ann", "psst " + word);
  game.chat("bob", word);
  game.chat("bob", "easy: " + word);
  assert.ok(!JSON.stringify(sent.cat).includes(word));
  assert.deepEqual(lines("cat").at(-1), { kind: "guessed", id: "bob", name: "Bob", text: "Bob guessed the word!" });
  assert.equal(lines("ann").at(-1)?.kind, "secret");
  assert.equal(game.state("bob").word, word);

  game.chat("cat", word.slice(0, -1) + "x");
  assert.equal(lines("cat").at(-1)?.kind, "close");
  assert.equal(lines("bob").at(-1)?.kind, "chat", "others do not learn that it was close");
});

test("hints come one by one and never give away the last letter", (t) => {
  const { game, pass, draw } = setup(t, ["Ann", "Bob"], { hints: 5, seconds: 60, ownWords: "Cat", ownWordsOnly: true });
  draw();
  const hidden = () => game.state("bob").mask!.split("_").length - 1;
  assert.equal(hidden(), 3);
  pass(20);
  assert.equal(hidden(), 2);
  pass(20);
  assert.equal(hidden(), 1);
  pass(19);
  assert.equal(hidden(), 1);
});

test("hidden and combination modes", (t) => {
  const hidden = setup(t, ["Ann", "Bob"], { mode: "hidden", hints: 3 });
  hidden.draw();
  assert.equal(hidden.game.state("bob").mask, undefined);
  t.mock.timers.reset();
  const { game, draw } = setup(t, ["Ann", "Bob"], { mode: "combination", ownWords: "Dog, Car", ownWordsOnly: true });
  const { word } = draw();
  assert.match(word, /^(Dog \+ Car|Car \+ Dog)$/);
  assert.equal(game.state("bob").mask, "___ + ___");
  game.chat("bob", word.replace(" + ", " ").toLowerCase());
  assert.equal(game.phase, "reveal");
});

test("words do not come back before all were offered", (t) => {
  const { game, pass } = setup(t, ["Ann", "Bob"], { rounds: 5, choices: 4 });
  const seen: string[] = [];
  for (let i = 0; i < 10; i++) {
    while (game.phase !== "choosing") pass(1);
    seen.push(...game.state(game.state("").drawer!).choices!);
    pass(15); // Nobody chose
    assert.equal(game.phase, "drawing");
  }
  assert.equal(new Set(seen).size, 40);
});

test("a short reload changes nothing, a drawer who stays away ends the turn", (t) => {
  const { game, sent, pass, draw, lines } = setup(t, ["Ann", "Bob", "Cat"]);
  const { word } = draw();
  game.draw("ann", [[0], [1, 3, 10, 0, 0, 5, 5]]);
  game.setOnline("ann", false);
  pass(7);
  game.setOnline("ann", true);
  pass(7);
  assert.equal(game.phase, "drawing");
  assert.equal(game.canvas.length, 2);
  assert.deepEqual(game.players.map((p) => p.id), ["ann", "bob", "cat"]);
  assert.equal(sent.ann!.at(-1)!.data.word, word);
  game.chat("bob", word);
  game.setOnline("ann", false);
  pass(8);
  const { result } = game.state("cat");
  assert.equal(result?.reason, "left");
  assert.equal(result?.points.ann, 0);
  assert.ok(result!.points.bob! > 0);

  draw(); // Bob
  game.leave("bob");
  assert.equal(lines("cat").at(-1)?.kind, "word");
  assert.equal(game.state("cat").result?.reason, "left");
  const { bob } = game.points();
  game.join(person("Bob"), true);
  assert.equal(game.players.at(-1)!.score, bob, "points are back after returning");
});

test("a turn does not wait for people who are gone, and a lonely game ends", (t) => {
  const { game, pass, draw } = setup(t, ["Ann", "Bob", "Cat"]);
  const { word } = draw();
  game.chat("bob", word);
  game.setOnline("cat", false);
  assert.equal(game.phase, "drawing", "might be a reload");
  pass(8);
  assert.equal(game.phase, "reveal");
  game.setOnline("bob", false);
  pass(9);
  assert.notEqual(game.phase, "end");
  pass(1);
  assert.equal(game.phase, "end");
});

test("only the drawer draws, and undo removes the last stroke", (t) => {
  const { game, sent, draw } = setup(t, ["Ann", "Bob"]);
  draw();
  const stroke: Op[] = [[0], [1, 0, 4, 1, 1, 2, 2]];
  game.draw("bob", stroke);
  game.draw("ann", [[3]]);
  assert.deepEqual(game.canvas, [], "a drawing begins with a stroke");
  game.draw("ann", stroke);
  game.draw("ann", [[0], [2, 5, 10, 10]]);
  game.undo("bob");
  game.undo("ann");
  assert.deepEqual(game.canvas, stroke);
  assert.deepEqual(sent.bob!.filter((m) => /draw|undo/.test(m.event)).map((m) => m.event), ["draw", "draw", "undo"]);
  assert.ok(!sent.ann!.some((m) => /draw|undo/.test(m.event)));
  game.undo("ann");
  game.undo("ann");
  assert.deepEqual(game.canvas, []);
});

test("ratings count once, and enough votes kick someone, but never the host", (t) => {
  const kicked: string[] = [];
  const { game, draw, lines } = setup(t, ["Ann", "Bob", "Cat", "Dan", "Eve"], {}, (id) => {
    kicked.push(id);
    game.leave(id);
    return true;
  });
  draw();
  game.rate("ann", true);
  game.rate("bob", true);
  game.rate("bob", false);
  assert.deepEqual(lines("cat").slice(1).map((l) => l.text), ["Bob liked the drawing!"]);
  for (const voter of ["bob", "bob", "cat"]) game.votekick(voter, "dan");
  for (const voter of ["bob", "cat", "dan"]) game.votekick(voter, "ann");
  game.votekick("dan", "dan");
  assert.deepEqual(kicked, []);
  assert.equal(lines("ann").at(-1)?.text, "Cat wants to kick Dan (2/3)");
  game.votekick("ann", "dan");
  assert.deepEqual(kicked, ["dan"]);
  assert.equal(lines("ann").at(-1)?.text, "Dan was kicked!");
});

test("a game over real connections survives junk and reaches its end", async (t) => {
  const timing: Timing = { round: 20, choosing: 5000, second: 1000, reveal: 20, end: 30, away: 200, arrive: 3000, alone: 3000 };
  const sessions = new Sessions(loadConfig({ SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32) }));
  const server = http.createServer();
  const ended: string[] = [];
  const scribble = attachScribble(server, sessions, { ended: (code) => ended.push(code), kick: () => false }, timing);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const open: Socket[] = [];
  t.after(() => {
    for (const socket of open) socket.close();
    scribble.close();
    server.closeAllConnections();
    server.close();
  });
  const connect = (cookie: string, origin = base) =>
    new Promise<{ socket: Socket; log: { event: string; data: any }[]; state: State; when(check: (s: State) => boolean): Promise<State> }>((resolve, reject) => {
      const socket = io(base, { path: "/scribble/socket.io", transports: ["websocket"], reconnection: false, forceNew: true, extraHeaders: { cookie, origin } });
      open.push(socket);
      const page = {
        socket, log: [] as { event: string; data: any }[], state: undefined as unknown as State,
        async when(check: (s: State) => boolean) {
          for (let i = 0; i < 300; i++) {
            if (page.state && check(page.state)) return page.state;
            await new Promise((r) => setTimeout(r, 10));
          }
          throw new Error("State never matched: " + JSON.stringify(page.state));
        },
      };
      socket.onAny((event, data) => {
        page.log.push({ event, data });
        if (event === "state") page.state = data;
      });
      socket.once("connect", () => resolve(page));
      socket.once("connect_error", reject);
    });
  const login = (name: string) => {
    const session = sessions.create(name);
    return { ...session, cookie: sessions.cookieFor(session).split(";")[0]! };
  };
  const [annie, bobby] = [login("Ann"), login("Bob")];
  await assert.rejects(connect("rematch=nope"));
  await assert.rejects(connect(annie.cookie, "https://evil.example"));

  const settings = { ...defaultScribble(), rounds: 1 };
  assert.match(scribble.start("ABCD", [annie], annie.id, "de", settings)!, /2 players/);
  assert.equal(scribble.points("ABCD"), undefined);
  const early = await connect(annie.cookie);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(early.log[0]?.event, "gone");
  assert.equal(scribble.start("ABCD", [annie, bobby], annie.id, "de", settings), undefined);
  const bob = await connect(bobby.cookie);
  await early.when((s) => s.phase === "choosing");
  early.socket.emit("choose", 1);
  const { word } = await early.when((s) => s.phase === "drawing");
  await bob.when((s) => s.phase === "drawing");

  for (const junk of [null, {}, [], -1, "x", 1e9, [[9]], [[1, 2]], [[0], [1, 26, 10, 0, 0, 0, 0]], [[0], [2, 0, 800, 0]], [[0], [1, 1, 10, 0.5, 0, 0, 0]]]) {
    for (const event of ["draw", "choose", "chat", "undo", "rate", "votekick"]) early.socket.emit(event, junk);
  }
  early.socket.emit("draw", Array.from({ length: 301 }, () => [0]));
  early.socket.emit("draw", [[0], [1, 25, 40, -5, 0, 900, 599]]);
  while (!bob.log.some((m) => m.event === "draw")) await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(bob.log.filter((m) => m.event === "draw").map((m) => m.data), [[[0], [1, 25, 40, -5, 0, 900, 599]]]);
  assert.ok(!JSON.stringify(bob.log).includes(JSON.stringify(word)));

  bob.socket.close();
  const again = await connect(bobby.cookie); // Reloaded
  await again.when((s) => s.players.every((p) => p.online));
  assert.equal(again.log[0]?.event, "canvas");
  assert.equal(again.log[0]?.data.length, 2);
  scribble.update({ ...bobby, name: "Bobby" });
  await early.when((s) => s.players[1]!.name === "Bobby");
  again.socket.emit("chat", word);
  await again.when((s) => s.phase === "choosing" && s.drawer === bobby.id);
  again.socket.emit("choose", 0);
  const second = await again.when((s) => s.phase === "drawing");
  early.socket.emit("chat", second.word);
  await early.when((s) => s.phase === "end");
  while (!ended.length) await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(ended, ["ABCD"]);
  assert.ok(scribble.points("ABCD")![bobby.id]! > 500);
  while (early.log.at(-1)?.event !== "gone") await new Promise((r) => setTimeout(r, 5));
  scribble.closeRoom("ABCD");
  assert.equal(scribble.points("ABCD"), undefined);
});
