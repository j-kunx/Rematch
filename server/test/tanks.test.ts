import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io, type Socket } from "socket.io-client";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import type { Person } from "../src/rooms.ts";
import Game, { MAX_TANKS, RUST, TIMING } from "../src/tanks/game.ts";
import module from "../src/tanks/index.ts";
import { drive, settle, simulate, type Body } from "../src/tanks/physics.ts";
import type { State } from "../src/tanks/protocol.ts";
import { changeTanks, defaultTanks, type TanksSettings } from "../src/tanks/settings.ts";
import { landscape, Terrain } from "../src/tanks/terrain.ts";
import { WEAPONS } from "../src/tanks/weapons.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
/** The same numbers on every run. */
function dice(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A game under a fake clock without wind. */
function setup(t: TestContext, names: string[], change: Partial<TanksSettings> = {}, teams: number[] = [], seed = 1) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const game = new Game({
    people: names.map(person), host: names[0]!.toLowerCase(), language: "en", settings: { ...defaultTanks(), wind: "none", ...change },
    teams: new Map(teams.map((team, i) => [names[i]!.toLowerCase(), team])),
    wins: (id) => wins[id] ?? 0, won: (id) => (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  }, TIMING, dice(seed));
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  // In small steps, because timers that begin during a jump would start at its end
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const until = (phase: string) => {
    for (let i = 0; i < 1000 && game.phase !== phase; i++) pass(100);
    assert.equal(game.phase, phase);
  };
  const last = (event: string, id?: string) => sent.filter((m) => m.event === event && (!id || m.id === id)).at(-1)?.data;
  return { game, sent, pass, until, last, wins, over: () => over };
}
const tankOf = (game: Game, id: string) => game.tanks.find(({ crew }) => crew.includes(id))!;

// --- Physics ---

/** Flat ground at y 300. */
function plain(): Terrain {
  const terrain = new Terrain(1000, 420);
  for (let x = 0; x < 1000; x++) terrain.fill(x, 300, 420);
  return terrain;
}
const body = (id: number, x: number, y = 300): Body => ({ id, side: id, x, y, hp: 100, shield: 0 });

test("shots dig, hurt by distance, and the same shot always does the same", () => {
  const run = () => {
    const terrain = plain();
    const bodies = [body(0, 200), body(1, 600), body(2, 640)];
    return { terrain, bodies, shots: simulate(terrain, bodies, [{ tank: 0, weapon: "fat", angle: 45, power: 45.5 }], 0) };
  };
  const { terrain, bodies, shots } = run();
  assert.deepEqual(run().shots, shots);
  assert.equal(shots.booms.length, 1);
  assert.ok(bodies[1]!.hp < bodies[2]!.hp && bodies[2]!.hp < 100, `${bodies.map(({ hp }) => hp)}`);
  assert.equal(bodies[0]!.hp, 100);
  assert.ok(!terrain.solid(shots.booms[0]!.x, 320));
  assert.ok(bodies[1]!.y > 300, "it stands in the crater");
  assert.ok(terrain.solid(600, 419), "the rock stays");
});

test("wind carries shots, but not the needle", () => {
  const where = (weapon: "shell" | "needle", wind: number) => {
    const terrain = plain();
    return simulate(terrain, [body(0, 100)], [{ tank: 0, weapon, angle: weapon === "shell" ? 60 : -5, power: 60 }], wind).booms[0]!.x;
  };
  assert.ok(where("shell", 50) > where("shell", 0) + 40);
  assert.ok(where("shell", -50) < where("shell", 0) - 40);
  assert.equal(where("needle", 50), where("needle", -50));
});

test("tanks fall, and far falls hurt", () => {
  const terrain = plain();
  const bodies = [body(0, 200, 280), body(1, 600, 150)];
  const { hits, moves } = simulate(terrain, bodies, [], 0);
  assert.deepEqual(bodies.map(({ y }) => y), [300, 300]);
  assert.equal(moves.length, 2);
  assert.deepEqual(hits.map(({ tank, by }) => [tank, by]), [[1, -1]]);
});

test("a tank that is hit when it has little left blows up, and that hurts those beside it", () => {
  const bodies = [body(0, 100), { ...body(1, 500), hp: 5 }, body(2, 540)];
  const { dead } = simulate(plain(), bodies, [{ tank: 0, weapon: "needle", angle: 0.7, power: 100 }], 0);
  assert.deepEqual(dead.map(({ tank, by }) => [tank, by]), [[1, 0]]);
  assert.equal(bodies[1]!.hp, 0);
  assert.ok(bodies[2]!.hp < 100);
});

test("every special weapon does what it says", () => {
  const fire = (weapon: (typeof WEAPONS)[number], more: Partial<{ angle: number; power: number }> = {}, change = (_: Terrain) => {}) => {
    const terrain = plain();
    change(terrain);
    const bodies = [body(0, 200), body(1, 700)];
    const shots = simulate(terrain, bodies, [{ tank: 0, weapon, angle: 45, power: 50, ...more }], 0);
    assert.ok(shots.ms < 15_000, weapon);
    return { terrain, bodies, shots };
  };
  assert.equal(fire("triple").shots.booms.length, 3);
  assert.equal(fire("popcorn").shots.booms.length, 7);
  assert.ok(fire("bounce", { angle: 80 }).shots.flights[0]!.until > fire("shell", { angle: 80 }).shots.flights[0]!.until + 500);
  // Rolls down a slope
  const bowl = fire("bowl", { angle: 70 }, (terrain) => {
    for (let x = 300; x < 660; x++) terrain.fill(x, 200 + (x - 300) / 4, 300);
  });
  assert.ok(bowl.shots.booms[0]!.x > fire("shell", { angle: 70 }).shots.booms[0]!.x + 60);
  // Goes through a wall
  const wall = (terrain: Terrain) => { for (let x = 500; x < 560; x++) terrain.fill(x, 100, 300); };
  assert.ok(fire("shell", { angle: 20, power: 90 }, wall).shots.booms[0]!.x < 510);
  assert.ok(fire("mole", { angle: 20, power: 90 }, wall).shots.booms[0]!.x > 560);
  const dirt = fire("dirt");
  const at = dirt.shots.digs[1]!;
  assert.ok(dirt.terrain.solid(at, 270));
  assert.deepEqual(dirt.shots.hits, []);
  assert.ok(fire("pigeon", { angle: 80, power: 60 }).bodies[1]!.hp < 100, "finds the enemy");
  assert.equal(fire("umbrella").bodies[0]!.shield, 45);
  const van = fire("van");
  assert.ok(van.bodies[0]!.x > 500);
  assert.equal(van.bodies[0]!.hp, 100);
});

test("an umbrella catches damage first", () => {
  const terrain = plain();
  const bodies = [body(0, 100), { ...body(1, 500), shield: 45 }];
  simulate(terrain, bodies, [{ tank: 0, weapon: "needle", angle: 0.7, power: 100 }], 0);
  assert.ok(bodies[1]!.shield < 10);
  simulate(terrain, bodies, [{ tank: 0, weapon: "needle", angle: 0.7, power: 100 }], 0);
  assert.equal(bodies[1]!.shield, 0);
  assert.ok(bodies[1]!.hp < 80 && bodies[1]!.hp > 40);
});

test("tanks drive over hills, but not up walls or out of the field", () => {
  const terrain = plain();
  for (let x = 400; x < 420; x++) terrain.fill(x, 250, 300);
  for (let x = 300; x < 340; x++) terrain.fill(x, 300 - (x - 300), 300);
  const tank = body(0, 380);
  assert.ok(drive(terrain, tank, 1, 200).moved < 20);
  const climber = body(1, 280);
  drive(terrain, climber, 1, 50);
  assert.ok(climber.y < 275);
  const edge = body(2, 60);
  drive(terrain, edge, -1, 500);
  assert.equal(edge.x, 17);
});

test("landscapes have room for everyone, and nobody starts on a slope that slides", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const count = 2 + (seed % 11);
    const { terrain, spots } = landscape(count, dice(seed));
    const bodies = spots.map((x, id) => body(id, x, terrain.ground(x, terrain.height * 0.36)));
    for (const one of bodies) settle(terrain, one);
    const before = structuredClone(bodies);
    simulate(terrain, bodies, [], 0);
    assert.deepEqual(bodies, before, `seed ${seed}`);
    for (const [i, x] of spots.entries()) if (i) assert.ok(x - spots[i - 1]! > 60);
  }
});

// --- The game ---

test("everyone aims at once: shots wait for all and stay secret until then", (t) => {
  const { game, until, last, sent } = setup(t, ["Ann", "Bob", "Cat"]);
  until("aim");
  game.on("ann", "aim", [77, 88, "shell"]);
  game.on("ann", "fire", [77, 88, "shell"]);
  assert.equal(game.phase, "aim");
  const seen: State = last("state", "bob");
  const ann = tankOf(game, "ann");
  assert.equal(seen.tanks[ann.id]!.locked, true);
  assert.notEqual(seen.tanks[ann.id]!.angle, 77);
  assert.equal(seen.mine!.tank, tankOf(game, "bob").id);
  assert.equal(last("state", "ann").tanks[ann.id].angle, 77);
  assert.ok(!sent.some(({ event }) => event === "aimed"));
  game.on("ann", "fire", [10, 10, "shell"]);
  assert.equal(ann.angle, 77, "locked in");
  game.on("bob", "fire", [90, 50, "shell"]);
  game.on("cat", "fire", [90, 50, "shell"]);
  assert.equal(game.phase, "fly");
  assert.equal(last("shots").flights.length, 3);
  until("aim");
  assert.equal(game.round, 2);
});

test("time runs out: whoever has aimed still fires", (t) => {
  const { game, pass, until, last } = setup(t, ["Ann", "Bob"], { seconds: 20 });
  until("aim");
  game.on("ann", "aim", [70, 60, "shell"]);
  pass(19_900);
  assert.equal(game.phase, "aim");
  pass(200);
  assert.equal(game.phase, "fly");
  assert.equal(last("shots").flights.length, 1);
  until("aim");
  pass(20_000);
  assert.equal(game.round, 3, "nobody aimed, so the next round begins");
});

test("one after another: only the current tank may act, and the others see its barrel", (t) => {
  const { game, until, last } = setup(t, ["Ann", "Bob", "Cat"], { together: false });
  const order: string[] = [];
  for (let i = 0; i < 6; i++) {
    until("aim");
    const id = game.tanks[game.state("").current!]!.crew[0]!;
    order.push(id);
    const other = ["ann", "bob", "cat"].find((one) => one !== id)!;
    const { x } = tankOf(game, other);
    game.on(other, "drive", [1]);
    game.on(other, "fire", [90, 50, "shell"]);
    assert.equal(tankOf(game, other).x, x);
    assert.equal(game.phase, "aim");
    game.on(id, "aim", [91, 20, "shell"]);
    assert.deepEqual(last("aimed", other), { tank: tankOf(game, id).id, angle: 91 });
    game.on(id, "fire", [91, 100, "umbrella"]);
    assert.equal(game.phase, tankOf(game, id).weapon === "umbrella" ? "fly" : game.phase);
    if (game.phase === "aim") game.on(id, "fire", [i % 2 ? 100 : 80, 100, "shell"]);
    until("fly");
  }
  assert.equal(new Set(order.slice(0, 3)).size, 3);
  assert.deepEqual(order.slice(3), order.slice(0, 3));
});

test("fuel and special weapons run out", (t) => {
  const { game, until } = setup(t, ["Ann", "Bob"], { weapons: "some" });
  until("aim");
  const ann = tankOf(game, "ann");
  const bob = tankOf(game, "bob");
  assert.equal(Object.keys(ann.ammo).length, 3);
  assert.deepEqual(ann.ammo, bob.ammo);
  for (let i = 0; i < 100; i++) game.on("ann", "drive", [i < 50 ? 1 : -1]);
  assert.ok(ann.fuel < 130 && ann.fuel >= 0);
  const mine = Object.keys(ann.ammo)[0]!;
  const missing = WEAPONS.find((weapon) => weapon !== "shell" && !(weapon in ann.ammo))!;
  game.on("ann", "fire", [90, 100, missing]);
  assert.equal(ann.locked, false);
  game.on("ann", "fire", [90, 100, mine]);
  game.on("bob", "aim", [90, 100, "shell"]);
  until("fly");
  assert.ok(!(mine in ann.ammo));
  assert.equal(ann.weapon, "shell");
});

test("a whole game: the last tank wins, once, and then the lobby comes back", (t) => {
  const { game, until, pass, wins, over, last } = setup(t, ["Ann", "Bob", "Cat"], { health: 50, weapons: "none" });
  for (let i = 0; i < 40 && game.phase !== "end"; i++) {
    until("aim");
    // Ann shoots herself, Bob only straight up, Cat waits
    if (tankOf(game, "ann").hp) game.on("ann", "fire", [270, 50, "shell"]);
    if (tankOf(game, "bob").hp) game.on("bob", "fire", [270, 50, "shell"]);
    if (tankOf(game, "cat").hp) game.on("cat", "fire", [tankOf(game, "cat").x > 600 ? 170 : 10, 100, "shell"]);
    pass(100);
    while (game.phase === "fly") pass(100);
  }
  assert.equal(game.phase, "end");
  const { winners } = last("state") as State;
  assert.deepEqual(wins, Object.fromEntries(winners!.flatMap((id) => game.tanks[id]!.crew).map((id) => [id, 1])));
  assert.equal(over(), 0);
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("rust ends games in which nobody does anything", (t) => {
  const { game, until, wins } = setup(t, ["Ann", "Bob"], { seconds: 10 });
  tankOf(game, "ann").hp = 90;
  for (let i = 0; i < 40 && game.phase !== "end"; i++) {
    until("aim");
    t.mock.timers.tick(10_000);
  }
  assert.equal(game.phase, "end");
  assert.ok(game.round > RUST);
  assert.deepEqual(wins, { bob: 1 });
});

test("teams: small ones get stronger tanks, the whole team wins, and friendly fire counts", (t) => {
  const { game, until, wins } = setup(t, ["Ann", "Bob", "Cat", "Dan"], { teams: 2 }, [0, 0, 0, 1]);
  until("aim");
  assert.equal(tankOf(game, "dan").max, 300);
  assert.equal(tankOf(game, "ann").max, 100);
  assert.equal(new Set(["ann", "bob", "cat"].map((id) => tankOf(game, id).side)).size, 1);
  tankOf(game, "ann").hp = 0;
  game.leave("dan");
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { ann: 1, bob: 1, cat: 1 });
});

test("more than twelve people share tanks and take turns", (t) => {
  const names = Array.from({ length: 20 }, (_, i) => `P${i}`);
  const { game, until } = setup(t, names, { seconds: 10 });
  assert.equal(game.tanks.length, MAX_TANKS);
  assert.equal(new Set(game.tanks.flatMap(({ crew }) => crew)).size, 20);
  until("aim");
  const tank = game.tanks.find(({ crew }) => crew.length === 2)!;
  const first = tank.gunner!;
  const second = tank.crew.find((id) => id !== first)!;
  game.on(second, "aim", [90, 90, "shell"]);
  assert.equal(tank.aimed, false);
  t.mock.timers.tick(10_000);
  assert.equal(tank.gunner, second);
  game.leave(second);
  assert.equal(tank.gunner, first);
  assert.ok(tank.hp > 0);
});

test("leaving, reloading, being away and coming late", (t) => {
  const { game, until, pass, sent, wins, last } = setup(t, ["Ann", "Bob", "Cat"], { together: false });
  until("aim");
  game.join(person("Eve"), true);
  assert.equal((last("state", "eve") as State).mine, undefined);
  assert.equal(last("field", "eve").now.length, last("field", "eve").width);
  const first = game.tanks[game.state("").current!]!.crew[0]!;
  game.on(first, "drive", [1]);
  sent.length = 0;
  game.setOnline(first, false);
  pass(5000);
  game.setOnline(first, true);
  assert.deepEqual(sent.filter((m) => m.id === first).map((m) => m.event).slice(-2), ["field", "state"]);
  assert.equal(game.state("").current, tankOf(game, first).id, "a reload costs nothing but time");
  game.setOnline(first, false);
  pass(TIMING.away);
  assert.notEqual(game.state("").current, tankOf(game, first).id);
  const next = game.tanks[game.state("").current!]!.crew[0]!;
  game.leave(next);
  const third = game.tanks[game.state("").current!]!.crew[0]!;
  assert.ok(third !== next && third !== first);
  game.leave(first);
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { [third]: 1 });
});

test("settings are checked", () => {
  const settings = defaultTanks();
  assert.equal(changeTanks(settings, { health: 150, wind: "storm", together: false, teams: 3 }), undefined);
  assert.equal(settings.health, 150);
  for (const body of [{ health: 5 }, { seconds: 500 }, { wind: "x" }, { teams: 1 }, { other: 1 }, null]) assert.ok(changeTanks(settings, body));
  assert.ok(module.check!([], settings, new Map([["a", 1], ["b", 1]])));
  assert.equal(module.check!([], settings, new Map([["a", 0], ["b", 1]])), undefined);
  assert.ok(!module.events.fire!.safeParse([Number.NaN, 5, "shell"]).success);
  assert.ok(!module.events.drive!.safeParse([5]).success);
});

test("over real sockets", async (t) => {
  const app = createApp(loadConfig({ SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32) }));
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const sockets: Socket[] = [];
  const abort = new AbortController();
  t.after(() => {
    abort.abort();
    for (const socket of sockets) socket.close();
    app.rooms.close();
    for (const game of [app.geobingo, app.scribble, app.beatguess, app.fuse, app.wordhints, app.luegen, app.poker, app.golf, app.geoduel, ...Object.values(app.more)]) game.close();
    app.server.closeAllConnections();
    app.server.close();
  });
  const post = async (path: string, body: object, cookie = "") => {
    const res = await fetch(`${base}/api/${path}`, { method: "POST", headers: { "content-type": "application/json", origin: base, cookie }, body: JSON.stringify(body) });
    assert.equal(res.status, 200, path);
    return { cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "", data: await res.json() as any };
  };
  const cookies: string[] = [];
  let code = "";
  for (const name of ["Ann", "Bob"]) {
    const { cookie } = await post("login", { name, password: "correct horse" });
    cookies.push(cookie);
    code ||= (await post("rooms", {}, cookie)).data.code;
    const res = await fetch(`${base}/api/rooms/${code}/events`, { headers: { cookie }, signal: abort.signal });
    void res.body!.pipeTo(new WritableStream()).catch(() => {});
  }
  await post(`rooms/${code}/choose`, { game: "tanks" }, cookies[0]);
  await post(`rooms/${code}/start`, {}, cookies[0]);
  const states = await Promise.all(cookies.map((cookie) => new Promise<State>((resolve) => {
    const socket = io(base, { path: "/tanks/socket.io", transports: ["websocket"], extraHeaders: { cookie, origin: base } });
    sockets.push(socket);
    let field = false;
    socket.on("field", ({ now, width }) => (field = now.length === width));
    socket.on("state", (state) => field && resolve(state));
  })));
  assert.deepEqual(states.map((state) => state.tanks.length), [2, 2]);
  assert.notEqual(states[0]!.mine!.tank, states[1]!.mine!.tank);
});
