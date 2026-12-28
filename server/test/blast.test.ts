import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io } from "socket.io-client";
import { BOMB, CRATE, DIRS, FLOOR, FLAME, KICK, PILLAR, SKULL, spiral, step, TILE, WALL } from "../public/assets/blast-rules.js";
import { createApp } from "../src/app.ts";
import Arena, { spots } from "../src/blast/arena.ts";
import Game, { TIMING } from "../src/blast/game.ts";
import blast from "../src/blast/index.ts";
import { changeBlast, defaultBlast, type BlastSettings } from "../src/blast/settings.ts";
import { loadConfig } from "../src/config.ts";
import type { Person } from "../src/rooms.ts";

/** Numbers that look random but are the same in every run. */
function dice(seed = 7) {
  return (max: number) => (seed = (seed * 48271) % 2147483647) % max;
}
const [NONE, UP, RIGHT, DOWN, LEFT] = [0, 1, 2, 3, 4];
const DROP = 8, ACT = 16;

/** An arena without crates. People stand where they begin: the first top left, the second bottom right, or the other way. */
function field(names: string[], change: Partial<BlastSettings> = {}, sides = names) {
  const arena = new Arena(names.map((id, i) => ({ id, side: sides[i]! })), { ...defaultBlast(), ...change }, dice());
  arena.cells.forEach((cell, i) => cell === CRATE && (arena.cells[i] = FLOOR));
  const put = (who: number, x: number, y: number) => Object.assign(arena.actors[who]!, { x: x * TILE, y: y * TILE });
  const go = (who: number, ...commands: number[]) => {
    const actor = arena.actors[who]!;
    for (const command of commands) {
      arena.go(actor, actor.received + 1, [command]);
      arena.next();
    }
  };
  const pass = (ticks: number) => {
    for (let i = 0; i < ticks; i++) arena.next();
  };
  const at = (who: number) => [arena.actors[who]!.x / TILE, arena.actors[who]!.y / TILE];
  const cell = (x: number, y: number) => y * arena.w + x;
  return { arena, put, go, pass, at, cell };
}
const walk = (dir: number, tiles: number) => Array<number>(tiles * 10).fill(dir);

test("people walk along rows and columns and are led around corners", () => {
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < 5 && y < 5 && !(x % 2 && y % 2);
  assert.deepEqual(step(0, 0, RIGHT, 20, free), { x: 20, y: 0 });
  assert.deepEqual(step(0, 0, LEFT, 20, free), { x: 0, y: 0, hit: [-1, 0] });
  assert.deepEqual(step(TILE, 0, DOWN, 20, free), { x: TILE, y: 0, hit: [1, 1] }, "right in front of a pillar");
  assert.deepEqual(step(150, 0, DOWN, 20, free), { x: 130, y: 0 }, "slides to the column on the left");
  assert.deepEqual(step(10, 0, DOWN, 20, free), { x: 0, y: 10 }, "and uses the rest of the step to turn");
  let at = { x: 0, y: 0 };
  // Whatever people press, they stay on the lines and out of the pillars.
  const random = dice();
  for (let i = 0; i < 20_000; i++) {
    at = step(at.x, at.y, random(5), 17 + random(40), free);
    assert.ok(at.x % TILE === 0 || at.y % TILE === 0);
    assert.ok(free(Math.round(at.x / TILE), Math.round(at.y / TILE)));
  }
});

test("everyone begins on their own free spot, in every size", () => {
  for (let count = 2; count <= 12; count++) {
    const arena = new Arena(Array.from({ length: count }, (_, i) => ({ id: `${i}`, side: `${i}` })), { ...defaultBlast(), crates: "many" }, dice(count));
    const places = spots(arena.w, arena.h, count);
    assert.equal(new Set(places.map(String)).size, count);
    for (const [x, y] of places) {
      const near = DIRS.slice(1).filter(([dx, dy]) => {
        const [a, b] = [x + dx, y + dy];
        return a >= 0 && b >= 0 && a < arena.w && b < arena.h && arena.cells[b * arena.w + a] === FLOOR;
      });
      assert.equal(arena.cells[y * arena.w + x], FLOOR);
      assert.ok(near.length >= 2, `${count}: ${x},${y}`);
    }
    for (const a of places) for (const b of places) assert.ok(a === b || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) >= 4);
  }
});

test("a bomb goes off in a cross, breaks crates and sets off other bombs", () => {
  const { arena, put, go, pass, cell } = field(["ann", "bob"]);
  put(0, 2, 2);
  put(1, 10, 8);
  arena.actors[0]!.bombs = 2;
  arena.cells[cell(2, 4)] = CRATE;
  arena.cells[cell(4, 1)] = CRATE;
  go(0, DROP, ...walk(RIGHT, 2), DROP, DROP);
  assert.equal(arena.bombs.size, 2, "two bombs, and only one on a tile");
  go(0, ...walk(DOWN, 2), ...walk(RIGHT, 1));
  pass(100 - 1 - 21 - 31 + 21);
  const { changes } = arena.take();
  const blasts = changes.filter((change) => change[0] === "blast");
  assert.deepEqual(blasts.map((change) => change.slice(2)), [
    [2, 2, 2, 2, 1, 2, [cell(2, 4)]], // The crate stops it below
    [4, 2, 0, 2, 2, 2, [cell(4, 1)]], // Set off by the first one
  ]);
  assert.equal(arena.actors[0]!.life, 1, "around the corner");
  pass(FLAME + 1);
  assert.equal(arena.cells[cell(2, 4)], FLOOR);
  assert.equal(arena.view().blasts.length, 0);
});

test("flames, also your own, and flames that still burn take people out", () => {
  const { arena, put, go, pass } = field(["ann", "bob"], { revenge: false });
  const outs: number[][] = [];
  arena.onOut = (...out) => outs.push(out);
  put(0, 2, 2);
  put(1, 4, 0);
  go(0, DROP, ...walk(DOWN, 2), ...walk(RIGHT, 2));
  pass(100 - 1 - 40);
  assert.deepEqual(outs, []);
  assert.equal(arena.bombs.size, 0);
  go(1, ...walk(LEFT, 1), ...walk(LEFT, 1));
  assert.deepEqual(outs, [[1, 0]]);
  assert.deepEqual([...arena.sides()], ["ann"]);
  assert.equal(arena.actors[1]!.life, 0);
});

test("kicked bombs roll, thrown ones fly over things, remote ones wait", () => {
  const { arena, put, go, pass, at } = field(["ann", "bob"]);
  put(1, 10, 8);
  put(0, 0, 0);
  const ann = arena.actors[0]!;
  go(0, DROP, ...walk(DOWN, 1), ...walk(UP, 1));
  assert.deepEqual(at(0), [0, 1], "your own bomb is in the way");
  ann.kick = true;
  put(0, 0, 2);
  const [bomb] = arena.bombs.values();
  Object.assign(bomb!, { x: 0, y: 3 * TILE, fuse: 100 });
  go(0, DOWN);
  pass(40);
  assert.equal(bomb!.y, 8 * TILE, "it rolls to the edge");
  arena.bombs.clear();

  ann.glove = true;
  put(0, 0, 0);
  arena.cells[3] = CRATE;
  arena.cells[4] = CRATE;
  go(0, DROP);
  ann.face = RIGHT;
  go(0, ACT);
  assert.equal([...arena.bombs.values()][0]!.x, 5 * TILE, "over both crates");
  arena.bombs.clear();

  Object.assign(ann, { glove: false, remote: true });
  put(0, 0, 0);
  go(0, DROP, ...walk(DOWN, 2), ...walk(RIGHT, 2));
  pass(150);
  assert.equal(arena.bombs.size, 1);
  go(0, ACT);
  assert.equal(arena.bombs.size, 0);
  assert.equal(ann.life, 1);
});

test("items make you stronger, and a skull curses you until you touch someone", () => {
  const { arena, put, go, pass, cell } = field(["ann", "bob"]);
  put(0, 0, 0);
  put(1, 10, 8);
  arena.items[cell(1, 0)] = BOMB;
  arena.items[cell(2, 0)] = KICK;
  arena.items[cell(3, 0)] = SKULL;
  go(0, ...walk(RIGHT, 3));
  const [ann, bob] = arena.actors as [any, any];
  assert.equal(ann.bombs, 2);
  assert.equal(ann.kick, true);
  assert.ok(ann.curse);
  const { curse } = ann;
  pass(41);
  put(1, 3, 0);
  Object.assign(ann, { x: 3 * TILE, y: 0 });
  pass(1);
  assert.deepEqual([ann.curse, bob.curse], [0, curse]);
  pass(400);
  assert.equal(bob.curse, 0);
});

test("whoever is out drops things and throws bombs from the edge", () => {
  const { arena, put, go, pass, at } = field(["ann", "bob", "cem"]);
  put(0, 4, 0);
  arena.actors[0]!.bag = [BOMB, BOMB, KICK, KICK];
  arena.out(0, 1);
  assert.equal(arena.items.filter(Boolean).length, 2);
  assert.deepEqual(at(0), [4, -1]);
  go(0, DROP);
  assert.equal(arena.bombs.size, 0, "not right away");
  pass(80);
  go(0, DROP, DROP);
  assert.equal(arena.bombs.size, 1);
  assert.deepEqual([...arena.bombs.values()].map(({ x, y }) => [x / TILE, y / TILE]), [[4, 2]]);
  go(0, ...walk(DOWN, 1));
  assert.deepEqual(at(0), [4, -1], "there is no way back");
  go(0, ...walk(LEFT, 6), ...walk(DOWN, 3));
  assert.deepEqual(at(0), [-1, 2]);
});

test("the walls close in from the outside until nobody is left", () => {
  const order = spiral(5, 5);
  assert.deepEqual(order.slice(0, 6), [0, 1, 2, 3, 4, 9]);
  assert.equal(order.length, 25 - 4);
  assert.equal(new Set(order).size, order.length);
  assert.equal(order.at(-1), 12);
  const { arena, pass } = field(["ann", "bob"], { seconds: 30, revenge: false });
  pass(30 * 40);
  assert.equal(arena.sides().size, arena.cells[0] === WALL ? 1 : 2);
  pass(40 * 40);
  assert.equal(arena.sides().size, 0);
  assert.ok(arena.cells.every((cell) => cell === WALL || cell === PILLAR));
});

test("nobody is faster than the clock", () => {
  const { arena, put, pass, at } = field(["ann", "bob"]);
  put(0, 0, 0);
  const ann = arena.actors[0]!;
  pass(100);
  for (let i = 0; i < 5; i++) arena.go(ann, ann.received + 12, Array<number>(12).fill(RIGHT));
  pass(1);
  assert.equal(at(0)[0], 1, "ten steps to catch up at most");
  pass(100);
  assert.ok(at(0)[0]! < 2, "and the rest is lost");
  assert.equal(ann.seq, 60, "but everything counts as handled");
  arena.go(ann, 60, [RIGHT]);
  assert.equal(ann.queue.length, 0, "nothing counts twice");
  for (const bad of [[5], [7], [30], [-1], [1.5], [], Array(13).fill(1)]) assert.equal(blast.events.go!.safeParse([1, bad]).success, false);
  assert.equal(blast.events.go!.safeParse([1, [NONE, 28]]).success, true);
});

// --- The game around the rounds ---

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
function setup(t: TestContext, names: string[], change: Partial<BlastSettings> = {}, teams: number[] = []) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const people = names.map(person);
  const game = new Game({
    people, host: people[0]!.id, language: "en", settings: { ...defaultBlast(), ...change },
    teams: new Map(teams.map((team, i) => [people[i]!.id, team])),
    wins: (id) => wins[id] ?? 0, won: (id) => (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  }, TIMING, dice());
  for (const { id } of people) game.setOnline(id, true);
  t.after(() => game.close());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 25) t.mock.timers.tick(25);
  };
  const out = (...ids: string[]) => {
    for (const id of ids) game.arena!.actors.find((actor) => actor.id === id)!.burnedBy = -1;
    pass(25);
  };
  return { game, sent, wins, pass, out, over: () => over };
}

test("a whole game: rounds, a draw, and the win", (t) => {
  const { game, sent, wins, pass, out, over } = setup(t, ["Ann", "Bob", "Cem"], { rounds: 2 });
  assert.equal(game.phase, "ready");
  pass(TIMING.first);
  assert.equal(game.phase, "play");
  out("cem");
  assert.equal(game.phase, "play");
  out("bob");
  assert.equal(game.phase, "over");
  assert.equal(game.state("bob").winner, "ann");
  pass(TIMING.over);
  assert.equal(game.state("ann").round, 2);
  pass(TIMING.ready);
  out("ann", "bob", "cem");
  assert.equal(game.state("ann").winner, null, "a draw");
  pass(TIMING.over + TIMING.ready);
  out("bob", "cem");
  pass(TIMING.over);
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { ann: 1 });
  assert.deepEqual(game.state("ann").people.map((p) => p.score), [2, 0, 0]);
  pass(TIMING.end);
  assert.equal(over(), 1);
  assert.ok(sent.some(({ event }) => event === "tick"));
});

test("pages are not told what is in the crates", (t) => {
  const { game, sent } = setup(t, ["Ann", "Bob"], { items: "many" });
  const { arena } = game.state("ann");
  assert.ok(arena!.cells.includes("2"));
  assert.match(arena!.items, /^0+$/);
  assert.deepEqual(Object.keys(arena!).sort(), ["actors", "blasts", "bombs", "cells", "h", "items", "tick", "w", "walls"]);
  assert.ok(sent.every(({ event }) => event === "state"));
});

test("a team wins together, also those who were out", (t) => {
  const { game, wins, pass, out } = setup(t, ["Ann", "Bob", "Cem", "Dan"], { rounds: 1, teams: 2 }, [0, 0, 1, 1]);
  pass(TIMING.first);
  out("ann", "cem");
  assert.equal(game.phase, "play");
  out("dan");
  assert.equal(game.state("ann").winner, 0);
  pass(TIMING.over);
  assert.deepEqual(wins, { ann: 1, bob: 1 });
  assert.match(blast.check!([], { ...defaultBlast(), teams: 2 }, new Map([["a", 1], ["b", 1]]))!, /two teams/);
});

test("people come, go and come back", (t) => {
  const { game, sent, wins, pass, out } = setup(t, ["Ann", "Bob"]);
  pass(TIMING.first);
  game.join(person("Cem"), true);
  assert.equal(game.arena!.actors.length, 2, "Cem waits for the next round");
  out("bob");
  pass(TIMING.over + TIMING.ready);
  assert.equal(game.arena!.actors.length, 3);
  const before = sent.length;
  game.setOnline("bob", false);
  game.setOnline("bob", true);
  assert.deepEqual(sent.slice(before).map(({ id, event }) => [id, event]), [["bob", "state"]], "everything again after a reload");

  // Away for long: the game goes on without them.
  game.setOnline("cem", false);
  pass(TIMING.away);
  assert.equal(game.state("ann").people.find((p) => p.id === "cem")!.online, false);
  out("bob", "cem");
  pass(TIMING.over);
  assert.equal(game.arena!.actors.length, 2);
  game.leave("cem");
  assert.equal(game.phase, "ready");
  pass(TIMING.ready);
  game.leave("bob");
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { ann: 1 });
});

test("the game waits for people who are away, but not forever", (t) => {
  const { game, pass, out, wins } = setup(t, ["Ann", "Bob"]);
  pass(TIMING.first);
  game.setOnline("bob", false);
  pass(TIMING.away);
  out("bob");
  pass(TIMING.over);
  assert.equal(game.phase, "wait");
  assert.equal(game.state("ann").arena, null);
  game.setOnline("bob", true);
  assert.equal(game.phase, "ready");
  pass(TIMING.ready);
  game.setOnline("bob", false);
  pass(TIMING.away);
  out("bob");
  pass(TIMING.over + TIMING.away);
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { ann: 1 });
});

test("with more than 12 people everyone plays about as often", (t) => {
  const names = Array.from({ length: 20 }, (_, i) => `P${i}`);
  const { game, pass, out } = setup(t, names, { rounds: 10 });
  const played: Record<string, number> = {};
  pass(TIMING.first);
  for (let round = 0; round < 5; round++) {
    const { actors } = game.arena!;
    assert.equal(actors.length, 12);
    for (const { id } of actors) played[id] = (played[id] ?? 0) + 1;
    const colors = game.state("p0").people.filter((p) => actors.some(({ id }) => id === p.id)).map((p) => p.color);
    assert.equal(new Set(colors).size, 12);
    out(...actors.map(({ id }) => id));
    pass(TIMING.over + TIMING.ready);
  }
  assert.deepEqual(new Set(names.map((name) => played[name.toLowerCase()])), new Set([3]));
});

test("settings are checked", () => {
  const settings = defaultBlast();
  assert.equal(changeBlast(settings, { rounds: 5, crates: "few", teams: 3 }), undefined);
  assert.deepEqual([settings.rounds, settings.crates, settings.teams], [5, "few", 3]);
  for (const bad of [{ rounds: 0 }, { teams: 1 }, { items: "all" }, { nope: 1 }, null]) assert.match(changeBlast(settings, bad)!, /not possible/);
});

test("two people play over real sockets", async () => {
  const app = createApp(loadConfig({ SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32) }));
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const [ann, bob] = ["Ann", "Bob"].map((name) => app.sessions.create(name, [1, 1, 1, 1]));
  const attached = app.more.blast;
  assert.equal(attached.start("ABCD", [ann!, bob!], ann!.id, "en", defaultBlast(), new Map()), undefined);
  const cookie = app.sessions.cookieFor(ann!).split(";")[0]!;
  const socket = io(base, { path: "/blast/socket.io", transports: ["websocket"], reconnection: false, extraHeaders: { cookie, origin: base } });
  try {
    const [state] = await once(socket as any, "state", { signal: AbortSignal.timeout(3000) });
    assert.equal(state.you, ann!.id);
    assert.equal(state.phase, "ready");
    socket.emit("go", 1, [99]);
    attached.stop("ABCD");
    await once(socket as any, "gone", { signal: AbortSignal.timeout(3000) });
    const page = await fetch(`${base}/blast/`, { headers: { cookie } });
    assert.match(await page.text(), /blast-game\.js/);
  } finally {
    socket.close();
    app.rooms.close();
    for (const game of [app.geobingo, app.scribble, app.beatguess, app.fuse, app.wordhints, app.luegen, app.poker, app.golf, app.geoduel, ...Object.values(app.more)]) game.close();
    app.server.closeAllConnections();
    app.server.close();
  }
});
