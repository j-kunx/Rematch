import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io } from "socket.io-client";
import { ANGLE, layBody, LEAST, lengthOf, PLACE, radiusOf, START, step } from "../public/assets/curves-rules.js";
import { loadConfig } from "../src/config.ts";
import Arena from "../src/curves/arena.ts";
import Game from "../src/curves/game.ts";
import curves from "../src/curves/index.ts";
import type { ArenaView, State, Tick } from "../src/curves/protocol.ts";
import { changeCurves, type CurvesSettings, defaultCurves } from "../src/curves/settings.ts";
import { attachGame } from "../src/module.ts";
import type { Person } from "../src/rooms.ts";
import { Sessions } from "../src/session.ts";

/** The same "random" numbers in every run. */
function dice(seed = 7) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
const SPEED = 0.4;
const RIGHT = 0;
const DOWN = Math.PI / 2;
const LEFT = Math.PI;
type Place = { x: number; y: number; to: number; side?: number; mass?: number; awake?: boolean };
/** Snakes at these places, without any food. */
function arena(...places: Place[]) {
  const one = new Arena({ radius: 60, speed: SPEED, food: false, random: dice() });
  places.forEach(({ x, y, to, side, mass = START, awake = true }, slot) => {
    const snake = one.spawn(slot, side ?? slot + 1, { x, y });
    const body = layBody({ x, y, angle: to, mass });
    Object.assign(snake, { angle: to, goal: to, mass, awake, body, long: lengthOf(mass) });
  });
  return one;
}
const run = (one: Arena, ticks: number) => {
  for (let i = 0; i < ticks; i++) one.next();
};

test("whoever runs into a body is out, and the other one is not", () => {
  const one = arena({ x: 0, y: -6, to: DOWN }, { x: 6, y: 0, to: RIGHT, awake: false });
  run(one, 30);
  assert.deepEqual(one.take().events, [[0, 1, "body"]]);
  assert.ok(one.snakes.get(1)!.alive);
});

test("two heads that meet are both out, and the edge is deadly", () => {
  const heads = arena({ x: -8, y: 0, to: RIGHT }, { x: 8, y: 0, to: LEFT });
  run(heads, 40);
  assert.deepEqual(heads.take().events, [[0, 1, "head"], [1, 0, "head"]]);

  const edge = arena({ x: 50, y: 0, to: RIGHT });
  run(edge, 40);
  assert.deepEqual(edge.take().events, [[0, -1, "edge"]]);
});

test("one's own body and teammates are no danger", () => {
  const one = arena({ x: 0, y: 0, to: RIGHT, mass: 400 });
  for (let i = 0; i < 200; i++) {
    one.steer(0, one.tick + 1, Math.round(Math.atan2(Math.sin(i / 5), Math.cos(i / 5)) * ANGLE), false);
    one.next();
  }
  assert.deepEqual(one.take().events, []);
  const team = arena({ x: 0, y: -6, to: DOWN, side: 1 }, { x: 6, y: 0, to: RIGHT, side: 1, awake: false });
  run(team, 60);
  assert.deepEqual(team.take().events, []);
});

test("eating makes a snake longer and wider", () => {
  const one = arena({ x: 0, y: 0, to: RIGHT });
  for (let x = 3; x < 13; x++) one.put(x, 0.5, 5);
  const far = one.food.size;
  one.put(5, 20, 5);
  run(one, 40);
  const snake = one.snakes.get(0)!;
  assert.equal(snake.mass, START + 50);
  assert.equal(one.food.size, 1);
  assert.equal(one.take().eaten.length, far * 2);
  run(one, 60);
  assert.ok(Math.abs(snake.long - lengthOf(snake.mass)) < 1, `${snake.long}`);
  assert.ok(radiusOf(snake.mass) > radiusOf(START));
  assert.ok(lengthOf(snake.mass) > lengthOf(START) + 5);
});

test("a sprint is faster, costs length and leaves food behind", () => {
  const one = arena({ x: -50, y: 0, to: RIGHT, mass: 40 }, { x: -50, y: 20, to: RIGHT, mass: 40 });
  one.steer(0, 1, 0, true);
  run(one, 60);
  const [fast, slow] = [one.snakes.get(0)!, one.snakes.get(1)!];
  assert.ok(fast.x - slow.x > 15);
  assert.ok(fast.mass < 35);
  assert.equal(slow.mass, 40);
  assert.ok(one.food.size > 5);
  fast.mass = LEAST;
  const { x } = fast;
  run(one, 10);
  assert.ok(Math.abs(fast.x - x - 10 * SPEED) < 0.01, "too small to sprint");
  assert.equal(fast.mass, LEAST);
});

test("a crash turns the snake into food where its body was", () => {
  const one = arena({ x: 50, y: 0, to: RIGHT, mass: 300 });
  run(one, 40);
  const food = [...one.food.values()];
  const worth = food.reduce((sum, piece) => sum + piece.worth, 0);
  assert.ok(worth > 180 && worth < 300, `${worth}`);
  assert.ok(food.every(({ x, y, side }) => side === 1 && Math.abs(y) < 2 && Math.hypot(x, y) < 60));
  assert.ok(food.some(({ x }) => x < 20));
});

test("the page moves a snake exactly like the server", () => {
  const one = arena({ x: 0, y: 0, to: RIGHT, mass: 100 });
  const copy = { x: 0, y: 0, angle: RIGHT, goal: RIGHT, mass: 100, boost: false };
  one.steer(0, 5, 2000, false);
  for (let tick = 1; tick <= 40; tick++) {
    one.next();
    if (tick === 5) copy.goal = 2;
    step(copy, SPEED);
  }
  const snake = one.snakes.get(0)!;
  assert.ok(Math.hypot(copy.x - snake.x, copy.y - snake.y) < 1e-9);
  assert.equal(one.places()[1], Math.round(snake.x * PLACE));
});

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
/** A game under a fake clock. */
function setup(t: TestContext, names: string[], change: Partial<CurvesSettings> = {}, teams: number[] = []) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const game = new Game({
    people: names.map(person), host: names[0]!.toLowerCase(), language: "en", settings: { ...defaultCurves(), bots: 0, ...change },
    teams: new Map(teams.map((team, i) => [names[i]!.toLowerCase(), team])),
    wins: (id) => wins[id] ?? 0, won: (id) => void (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  }, undefined, dice());
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 10) t.mock.timers.tick(10);
  };
  const snake = (id: string) => game.arena.snakes.get(game.state("").people.find((one) => one.id === id)!.slot)!;
  const crash = (id: string, by = -1) => game.arena.out(snake(id), by, by < 0 ? "edge" : "body");
  const of = (id: string, event: string) => sent.filter((one) => one.id === id && one.event === event);
  return { game, sent, pass, snake, crash, of, wins, over: () => over };
}

test("the longest snake wins when the time is up", (t) => {
  const { game, pass, snake, crash, wins, over } = setup(t, ["Ann", "Bob"], { minutes: 1 });
  assert.equal(game.phase, "ready");
  pass(5100);
  assert.equal(game.phase, "play");
  snake("ann").mass = 90;
  crash("ann", snake("bob").slot);
  pass(100);
  const { people } = game.state("ann");
  assert.ok(!people[0]!.alive && people[0]!.back! > 0);
  assert.equal(people[1]!.hits, 1);
  pass(3100);
  assert.ok(snake("ann").alive);
  assert.equal(snake("ann").mass, START, "back to the start");
  snake("bob").mass = 70;
  pass(57_000);
  assert.equal(game.phase, "over");
  assert.deepEqual(wins, { bob: 1 });
  pass(4100);
  assert.equal(game.phase, "end");
  pass(11_100);
  assert.equal(over(), 1);
});

test("without coming back the last one wins, and the computer's snakes do not count", (t) => {
  const { game, pass, crash, wins } = setup(t, ["Ann", "Bob", "Cat"], { comeback: false, bots: 4 });
  pass(5100);
  crash("cat");
  pass(100);
  assert.equal(game.phase, "play");
  game.leave("cat");
  game.join(person("Cat"), true);
  assert.ok(!game.state("cat").people.find(({ id }) => id === "cat")!.alive, "not by leaving either");
  crash("ann");
  pass(100);
  assert.equal(game.phase, "over");
  assert.deepEqual(wins, { bob: 1 });
});

test("teams add up their lengths", (t) => {
  const { game, pass, snake, wins } = setup(t, ["Ann", "Bob", "Cat", "Dan"], { teams: 2, minutes: 1, bots: 2 }, [0, 0, 1, 1]);
  assert.deepEqual(game.people.map(({ side }) => side), [1, 1, 2, 2]);
  assert.ok(game.bots.every(({ side }) => side > 4));
  pass(64_800);
  for (const [id, mass] of [["ann", 100], ["bob", 100], ["cat", 150], ["dan", 20]] as const) {
    if (!snake(id).alive) game.arena.spawn(snake(id).slot, snake(id).side);
    snake(id).mass = mass;
  }
  for (const { slot } of game.bots) game.arena.snakes.get(slot)!.mass = 900;
  pass(300);
  assert.equal(game.phase, "over");
  assert.deepEqual(wins, { ann: 1, bob: 1 });
});

test("coming late, being away and leaving", (t) => {
  const { game, pass, snake, of } = setup(t, ["Ann", "Bob"], { bots: 3 });
  pass(6000);
  game.join(person("Cat"), true);
  assert.ok(snake("cat").alive);
  const view: ArenaView = of("cat", "arena").at(-1)!.data;
  assert.equal(view.snakes.length / 7, 5, "their own snake comes with the next news");
  assert.equal(view.food.length / 5, game.arena.food.size);
  assert.equal(new Set(game.state("").people.map(({ slot }) => slot)).size, 6);
  // Afterwards the news lead to the same food
  const food = new Set(view.food.filter((_, i) => i % 5 === 0));
  const before = of("cat", "tick").length;
  pass(2000);
  game.setOnline("ann", true);
  for (const { data } of of("cat", "tick").slice(before) as { data: Tick }[]) {
    data[3].forEach((id, i) => i % 5 === 0 && food.add(id));
    data[4].forEach((id, i) => i % 2 === 0 && assert.ok(food.delete(id)));
  }
  assert.deepEqual([...food].sort(), [...game.arena.food.keys()].sort());
  game.setOnline("bob", false);
  pass(20_100);
  assert.ok(!snake("bob").alive);
  game.leave("cat");
  game.leave("bob");
  assert.equal(game.phase, "over");
});

test("the computer's snakes stay alive for a while and grow, and a full arena is fast enough", (t) => {
  const names = Array.from({ length: 16 }, (_, i) => `P${i}`);
  const { game, pass } = setup(t, names, { bots: 15 });
  let longest = 0;
  let crashes = 0;
  const { onOut } = game.arena;
  const isBot = (slot: number) => game.bots.some((bot) => bot.slot === slot);
  game.arena.onOut = (slot, by) => {
    if (isBot(slot)) crashes++;
    onOut(slot, by);
  };
  pass(5000);
  const start = performance.now();
  for (let i = 0; i < 120; i++) {
    pass(1000);
    for (const { slot } of game.bots) longest = Math.max(longest, game.arena.snakes.get(slot)!.mass);
  }
  const each = (performance.now() - start) / (120 * 30);
  t.diagnostic(`longest ${Math.round(longest)}, ${crashes} crashes of 15 in 2 minutes, ${each.toFixed(2)} ms for each tick`);
  assert.ok(longest > 150, `${longest}`);
  assert.ok(crashes < 60, `${crashes}`);
  assert.ok(each < 15, `${each}`);
});

test("settings and messages are checked", () => {
  const settings = defaultCurves();
  assert.equal(changeCurves(settings, { speed: "fast", teams: 3, bots: 0 }), undefined);
  assert.deepEqual(settings, { ...defaultCurves(), speed: "fast", teams: 3, bots: 0 });
  for (const bad of [{ speed: "warp" }, { teams: 1 }, { bots: 99 }, { minutes: 0 }, { other: 1 }, null]) assert.ok(changeCurves(settings, bad));
  assert.ok(curves.check!([], settings, new Map([["ann", 0], ["bob", 0]])));
  const { steer } = curves.events;
  assert.ok(steer!.safeParse([1, -3141, 1]).success);
  for (const bad of [[1, 0], [1, 0, 2], [1, 0.5, 0], [-1, 0, 0], [1, 9999, 0]]) assert.ok(!steer!.safeParse(bad).success);
});

test("two people steer over real sockets", { timeout: 15_000 }, async (t) => {
  const sessions = new Sessions(loadConfig({ SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32) }));
  const server = http.createServer();
  const host = attachGame(curves, server, sessions, { ended() {} });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(() => {
    host.close();
    server.closeAllConnections();
    server.close();
  });
  const people = ["Ann", "Bob"].map((name) => {
    const session = sessions.create(name, [0, 0, 0, 0]);
    return { ...session, cookie: sessions.cookieFor(session).split(";")[0]! };
  });
  assert.equal(host.start("ABCD", people, people[0]!.id, "en", { ...defaultCurves(), bots: 0 }, new Map()), undefined);
  const [ann, bob] = people.map(({ cookie }) => io(base, { path: "/curves/socket.io", transports: ["websocket"], forceNew: true, extraHeaders: { cookie, origin: base } }));
  t.after(() => [ann, bob].forEach((socket) => socket!.close()));
  const [[view], [state]] = await Promise.all([once(ann as any, "arena"), once(bob as any, "state")]) as [[ArenaView], [State]];
  assert.equal(view.bodies.length, 2);
  assert.equal(state.people.length, 2);
  ann!.emit("steer", 1, 1234, 1);
  await new Promise<void>((done) => bob!.on("tick", ([tick, , snakes]: Tick) => {
    if (tick > 1 && snakes[0] === 0 && snakes[4] === 1234 && snakes[6] === 3) done();
  }));
});
