import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import Arena from "../src/turf/arena.ts";
import Game from "../src/turf/game.ts";
import turf from "../src/turf/index.ts";
import type { LandView, State, Tick } from "../src/turf/protocol.ts";
import { changeTurf, defaultTurf, type TurfSettings } from "../src/turf/settings.ts";
import { ANGLE, emptyLand, OUTSIDE, unpack } from "../public/assets/turf-rules.js";
import type { Person } from "../src/rooms.ts";

/** The same "random" numbers in every run. */
function dice(seed = 7) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
const SPEED = 0.5;
type Place = { x: number; y: number; side?: number };
/** People at these places, everyone awake. */
function arena(places: Place[], teams = false) {
  const one = new Arena({ radius: 50, speed: SPEED, teams, random: dice() });
  places.forEach(({ x, y, side }, slot) => {
    one.spawn(slot, side ?? slot + 1, { x, y });
    one.steer(slot, 0, 0);
  });
  one.take();
  return one;
}
const RIGHT = 0;
const DOWN = Math.PI / 2;
const LEFT = Math.PI;
const UP = -Math.PI / 2;
/** Someone walks this way for some cells, at once or in a curve. The others stand still. */
function walk(one: Arena, slot: number, goal: number, cells: number, curve = false) {
  for (const actor of one.actors.values()) actor.awake = false;
  if (!curve) one.actors.get(slot)!.angle = goal;
  one.steer(slot, one.tick + 1, Math.round(goal * ANGLE));
  for (let i = 0; i < cells / SPEED; i++) one.next();
}
const outs = (one: Arena) => one.events.filter(([type]) => type === "out").map(([, slot, by, why]) => [slot, by, why]);

test("a closed loop becomes land, with everything inside", () => {
  const one = arena([{ x: 0, y: 0 }]);
  const before = one.counts[1]!;
  walk(one, 0, RIGHT, 20);
  assert.ok(one.actors.get(0)!.trail.length > 10);
  assert.equal(one.counts[1], before, "nothing before the loop is closed");
  walk(one, 0, DOWN, 20);
  walk(one, 0, LEFT, 20);
  walk(one, 0, UP, 20);
  assert.equal(one.actors.get(0)!.trail.length, 0);
  assert.ok(one.counts[1]! > 300 && one.counts[1]! < 600, `${one.counts[1]} cells`);
  assert.equal(one.at(10, 10), 1);
  assert.equal(one.at(-10, 10), 0);
  assert.deepEqual(outs(one), []);
});

test("cutting a trail catches its owner, whose land is free again", () => {
  const one = arena([{ x: -20, y: 0 }, { x: 0, y: 10 }]);
  walk(one, 0, RIGHT, 30);
  walk(one, 1, UP, 16);
  assert.deepEqual(outs(one), [[0, 1, "cut"]]);
  assert.equal(one.counts[1], 0);
  assert.ok(one.counts[2]);
});

test("one's own trail is dangerous too, but not in a sharp turn", () => {
  const one = arena([{ x: 0, y: 0 }]);
  walk(one, 0, RIGHT, 25);
  walk(one, 0, 3.1, 10, true);
  assert.deepEqual(outs(one), []);
  walk(one, 0, UP, 12);
  assert.deepEqual(outs(one), [[0, 0, "own"]]);
});

test("on their own land people are safe, and outside both are out", () => {
  const home = arena([{ x: 0, y: 0 }, { x: 12, y: 0 }]);
  walk(home, 0, RIGHT, 14);
  assert.deepEqual(outs(home), [[0, 1, "crash"]]);

  const open = arena([{ x: -10, y: 0 }, { x: 10, y: 0 }]);
  for (let i = 0; i < 30; i++) {
    open.steer(0, open.tick + 1, 0);
    open.steer(1, open.tick + 1, Math.round(LEFT * ANGLE));
    open.next();
  }
  assert.deepEqual(outs(open).map(([slot]) => slot).sort(), [0, 1]);
});

test("teams share land and cannot catch each other", () => {
  const one = arena([{ x: -20, y: 0, side: 1 }, { x: 0, y: 10, side: 1 }, { x: 40, y: 0, side: 2 }], true);
  walk(one, 0, RIGHT, 20);
  walk(one, 1, UP, 20);
  assert.deepEqual(outs(one), []);
  // The first one gets home on the land of the second
  walk(one, 0, DOWN, 12);
  assert.equal(one.actors.get(0)!.trail.length, 0);
  // Their land stays when they are caught
  const had = one.counts[1]!;
  one.out(one.actors.get(0)!, 2, "cut");
  assert.equal(one.counts[1], had);
  const back = one.spawn(0, 1);
  assert.equal(one.at(back.x, back.y), 1);
  assert.equal(one.counts[1], had);
});

test("whoever loses all land is out, and land around newcomers does not swallow them", () => {
  const one = arena([{ x: 0, y: 0 }, { x: 14, y: 12 }]);
  walk(one, 0, UP, 1);
  // Around the second one
  walk(one, 0, RIGHT, 26);
  walk(one, 0, DOWN, 26);
  walk(one, 0, LEFT, 27);
  walk(one, 0, UP, 26);
  assert.deepEqual(outs(one), [[1, 0, "land"]]);
  one.take();
  // Someone new in the middle of this land stays when a loop is closed elsewhere
  one.spawn(1, 2, { x: 14, y: 12 });
  walk(one, 0, LEFT, 10);
  walk(one, 0, UP, 10);
  walk(one, 0, RIGHT, 12);
  walk(one, 0, DOWN, 12);
  assert.ok(one.events.some(([type, slot]) => type === "take" && slot === 0));
  assert.deepEqual(outs(one), []);
  assert.ok(one.counts[2]);
});

test("a few cells that are left over do not keep anyone in", () => {
  const one = arena([{ x: 0, y: 0 }, { x: 12, y: 3 }]);
  // Past the far side of the second one, and back below
  walk(one, 0, RIGHT, 14);
  walk(one, 0, DOWN, 9);
  walk(one, 0, LEFT, 14);
  walk(one, 0, UP, 9);
  assert.deepEqual(outs(one), [[1, 0, "land"]]);
  assert.equal(one.counts[2], 0);
});

test("a loop along the edge has no gaps, and nobody leaves the land", () => {
  const one = arena([{ x: 40, y: 0 }]);
  walk(one, 0, DOWN, 15);
  // Against the edge and along it to the other side
  walk(one, 0, 0.3, 25);
  walk(one, 0, -0.6, 60);
  const { x, y } = one.actors.get(0)!;
  assert.ok(Math.hypot(x, y) > 49 && Math.hypot(x, y) <= 50 && y < -10, `${x}, ${y}`);
  walk(one, 0, LEFT, x - 40);
  walk(one, 0, DOWN, 15);
  assert.equal(one.actors.get(0)!.trail.length, 0);
  for (let row = -9.5; row < 10; row++) for (let column = 42.5; column < 51; column++) assert.ok(one.at(column, row), `${column}, ${row}`);
  const cells = emptyLand(50);
  assert.ok(one.land.every((side, cell) => (side === OUTSIDE) === (cells[cell] === OUTSIDE)));
});

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
/** A game under a fake clock. */
function setup(t: TestContext, names: string[], change: Partial<TurfSettings> = {}, teams: number[] = []) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const game = new Game({
    people: names.map(person), host: names[0]!.toLowerCase(), language: "en", settings: { ...defaultTurf(), ...change },
    teams: new Map(teams.map((team, i) => [names[i]!.toLowerCase(), team])),
    wins: (id) => wins[id] ?? 0, won: (id) => void (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  }, undefined, dice());
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 10) t.mock.timers.tick(10);
  };
  const actor = (id: string) => game.arena.actors.get(game.people.find((one) => one.id === id)!.slot)!;
  const state = (id = names[0]!.toLowerCase()) => sent.filter((one) => one.id === id && one.event === "state").at(-1)!.data as State;
  return { game, sent, pass, actor, state, wins, over: () => over };
}

test("people come back after they were caught, and the most land wins", (t) => {
  const { game, pass, actor, state, wins, over } = setup(t, ["Ann", "Bob"], { minutes: 1 });
  assert.equal(state().phase, "ready");
  pass(5100);
  assert.equal(state().phase, "play");
  game.arena.out(actor("bob"), actor("ann").slot, "cut");
  pass(100);
  assert.equal(state().people[1]!.alive, false);
  assert.equal(state().people[0]!.hits, 1);
  assert.equal(game.arena.counts[2], 0);
  pass(3100);
  assert.equal(state().people[1]!.alive, true);
  assert.ok(game.arena.counts[2]);
  game.arena.out(actor("bob"), -1, "own");
  pass(1000);
  game.people[1]!.back = null;
  pass(58_000);
  assert.equal(state().phase, "over");
  assert.deepEqual(wins, { ann: 1 });
  pass(16_000);
  assert.equal(over(), 1);
});

test("without comebacks the last team wins, also for those who are out", (t) => {
  const { game, pass, actor, state, wins } = setup(t, ["Ann", "Bob", "Cem", "Dia"], { comeback: false, teams: 2 }, [0, 0, 1, 1]);
  pass(5100);
  game.arena.out(actor("ann"), actor("cem").slot, "cut");
  pass(5000);
  assert.equal(state().people[0]!.alive, false);
  assert.equal(state().phase, "play");
  // Leaving and coming back is no way around it
  game.leave("ann");
  game.join(person("Ann"), true);
  assert.equal(state().people.find(({ id }) => id === "ann")!.alive, false);
  game.arena.out(actor("cem"), -1, "own");
  game.arena.out(actor("dia"), -1, "own");
  pass(100);
  assert.equal(state().phase, "over");
  assert.deepEqual(state().winners, [1]);
  assert.deepEqual(wins, { ann: 1, bob: 1 });
});

test("pages that connect later see the same land as everyone else", (t) => {
  const { game, sent, pass, actor } = setup(t, ["Ann", "Bob"]);
  pass(5100);
  for (const goal of [0.5, 2, 3.5, 5, 0.5, 2.2]) {
    for (const id of ["ann", "bob"]) game.on(id, "steer", [game.arena.tick + 1, Math.round(Math.atan2(Math.sin(goal), Math.cos(goal)) * ANGLE)]);
    pass(900);
  }
  game.join(person("Cem"), true);
  pass(500);
  game.setOnline("bob", true);
  const land = emptyLand(game.arena.radius);
  const set = (cells: number[]) => unpack(cells, (cell, side) => (land[cell] = side));
  for (const { id, event, data } of sent) {
    if (id !== "ann") continue;
    if (event === "land") set((data as LandView).cells);
    if (event === "tick") set((data as Tick)[3]);
  }
  assert.deepEqual(land, game.arena.land);
  const late = emptyLand(game.arena.radius);
  const view = sent.filter((one) => one.id === "bob" && one.event === "land").at(-1)!.data as LandView;
  unpack(view.cells, (cell, side) => (late[cell] = side));
  assert.deepEqual(late, game.arena.land);
  assert.ok(actor("cem").alive);
});

test("nobody waits for people who are gone", (t) => {
  const { game, pass, state, wins } = setup(t, ["Ann", "Bob", "Cem"]);
  pass(5100);
  game.setOnline("bob", false);
  pass(20_100);
  assert.equal(state().people[1]!.alive, false);
  assert.equal(state().phase, "play");
  game.setOnline("bob", true);
  assert.equal(state().people[1]!.alive, true);
  game.leave("cem");
  assert.equal(game.arena.counts[3], 0);
  game.leave("bob");
  assert.equal(state().phase, "over");
  assert.deepEqual(wins, { ann: 1 });
});

test("settings and messages are checked", () => {
  const settings = defaultTurf();
  assert.equal(changeTurf(settings, { teams: 3, size: "large", comeback: false }), undefined);
  assert.deepEqual(settings, { minutes: 3, speed: "normal", size: "large", comeback: false, teams: 3 });
  for (const bad of [{ speed: "warp" }, { teams: 1 }, { minutes: 0 }, { other: 1 }, null]) assert.ok(changeTurf(settings, bad));
  assert.ok(turf.check!([], settings, new Map([["ann", 0], ["bob", 0]])));
  assert.ok(!turf.events.steer!.safeParse([1, 9999]).success);
  assert.ok(!turf.events.steer!.safeParse([0.5, 0]).success);
  assert.ok(turf.events.steer!.safeParse([1, -3142]).success);
});
