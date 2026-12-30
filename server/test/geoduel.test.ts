import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import Game, { TIMING } from "../src/geoduel/game.ts";
import { boundsOf, candidates, codeAt, distance, isArea, isInArea, points, scaleOf, type Point } from "../src/geoduel/places.ts";
import { changeGeoDuel, defaultGeoDuel, type GeoDuelSettings } from "../src/geoduel/settings.ts";
import type { Person } from "../src/rooms.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });

/** A game under a fake clock. Names alternate between the teams, and browsers find a place at once unless told not to. */
function setup(t: TestContext, names: string[], change: Partial<GeoDuelSettings> = {}, finds = true) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: string[] = [];
  let over = 0;
  const queue: [string, any][] = [];
  const game = new Game(names.map(person), new Map(names.map((name, i) => [name.toLowerCase(), i % 2])), { ...defaultGeoDuel(), ...change }, {
    timing: TIMING, won: (id) => wins.push(id), ended: () => over++,
    send(id, event, data) {
      sent.push({ id, event, data: structuredClone(data) });
      if (event === "find") queue.push([id, data]);
    },
  });
  t.after(() => game.close());
  const answer = () => {
    for (const [id, { id: search, points: [point] }] of queue.splice(0)) game.found(id, search, { pano: `p${search}`, heading: 0, ...point });
  };
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  if (finds) answer();
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) {
      t.mock.timers.tick(100);
      if (finds) answer();
    }
  };
  const state = (id = names[0]!.toLowerCase()) => game.state(id);
  /** The place of this round, which only the test may know. */
  const places: Point[] = [];
  const found = game.found.bind(game);
  game.found = (id, search, place) => {
    if (place) places.push({ lat: place.lat, lng: place.lng });
    found(id, search, place);
  };
  return { game, sent, wins, pass, state, queue, answer, places, over: () => over };
}

test("points fall with distance, and small maps are stricter", () => {
  assert.equal(points(0, 14_917), 5000);
  assert.equal(points(1492.7, 14_917), 1838);
  assert.equal(points(20_000, 14_917), 0);
  assert.ok(points(100, scaleOf("DE")) < points(100, scaleOf("c:EU")));
  assert.ok(points(100, scaleOf("c:EU")) < points(100, scaleOf("world")));
  assert.equal(Math.round(distance({ lat: 52.52, lng: 13.405 }, { lat: 48.137, lng: 11.575 })), 504);
});

test("places are on land in the chosen area", () => {
  assert.ok(!isArea("XX") && isArea("c:SA"));
  for (const area of ["DE", "c:SA", "US", "NZ", "SG"]) {
    const list = candidates(area, 6);
    assert.ok(list.length, area);
    for (const point of list) assert.ok(isInArea(area, point), `${area} ${JSON.stringify(point)} ${codeAt(point)}`);
    const { west, east } = boundsOf(area);
    assert.ok(east > west && east - west < 200, area);
  }
  assert.ok(isInArea("c:SA", { lat: -23.5, lng: -46.6 }) && !isInArea("c:SA", { lat: 48.8, lng: 2.3 }));
});

test("the first guess starts the short clock, and the better team deals the difference", (t) => {
  const { game, pass, state } = setup(t, ["Ann", "Bob"], { growth: "winner" });
  assert.equal(state().phase, "intro");
  pass(4000);
  assert.equal(state().phase, "play");
  assert.equal(state().left, 120_000);
  game.guess("ann");
  assert.equal(state().rush, false, "no pin, no guess");
  game.pin("ann", 10, 10);
  game.guess("ann");
  assert.equal(state().left, 15_000);
  assert.ok(state().rush);
  game.pin("ann", 0, 0);
  assert.deepEqual(state().players[0]!.pin, { lat: 10, lng: 10 }, "a guess is final");
  pass(15_000);
  assert.equal(state().phase, "result");
  const [round] = state().rounds;
  assert.equal(round!.points[1], 0, "Bob had no pin");
  assert.equal(round!.damage, round!.points[0]);
  assert.equal(state().teams[1].health, 6000 - round!.damage);
  assert.equal(state().teams[0].multiplier, round!.damage ? 1.5 : 1);
  assert.equal(state().teams[1].multiplier, 1);
  pass(11_000);
  assert.equal(state().phase, "intro");
  assert.equal(state().round, 2);
  assert.equal(state().players[0]!.pin, null);
});

test("the round ends once everyone has guessed, and the best guess of a team counts", (t) => {
  const { game, pass, state, places } = setup(t, ["Ann", "Bob", "Cat", "Dan"], { seconds: 0 });
  // The first place was found during the setup, so this looks at the second round.
  pass(4000);
  assert.equal(state().left, null);
  const all = (pins: Record<string, Point>) => Object.entries(pins).forEach(([id, { lat, lng }]) => {
    game.pin(id, lat, lng);
    game.guess(id);
  });
  const same = { lat: 1, lng: 1 };
  all({ ann: same, bob: same, cat: same, dan: same });
  assert.equal(state().phase, "result");
  assert.equal(state().rounds[0]!.winner, null);
  assert.equal(state().rounds[0]!.damage, 0);
  pass(15_000);
  const place = places[0]!;
  const off = { lat: -place.lat, lng: place.lng > 0 ? place.lng - 180 : place.lng + 180 };
  all({ ann: off, bob: off, cat: place, dan: off });
  const round = state().rounds[1]!;
  assert.deepEqual(round.points, [5000, 0]);
  assert.equal(round.best[0], "cat");
  assert.equal(state().teams[1].health, 1000);
});

test("only teammates see pins during a round", (t) => {
  const { game, pass, state, sent } = setup(t, ["Ann", "Bob", "Cat"]);
  pass(4000);
  sent.length = 0;
  game.pin("ann", 10, 20);
  assert.deepEqual(sent, [{ id: "cat", event: "pin", data: { id: "ann", lat: 10, lng: 20 } }]);
  assert.deepEqual(state("cat").players[0]!.pin, { lat: 10, lng: 20 });
  assert.equal(state("bob").players[0]!.pin, null);
  assert.equal(state("bob").rounds.length, 0, "nothing about the answer");
  pass(120_000);
  assert.equal(state("bob").phase, "result");
  assert.deepEqual(state("bob").players[0]!.pin, { lat: 10, lng: 20 }, "a pin counts without a guess");
});

test("a ping reaches only teammates, during a round, and leaves the pin alone", (t) => {
  const { game, pass, state, sent } = setup(t, ["Ann", "Bob", "Cat", "Dan"]);
  const pings = () => sent.filter(({ event }) => event === "ping");
  game.ping("ann", 1, 2);
  assert.equal(pings().length, 0, "not before the round");
  pass(4000);
  game.pin("ann", 10, 20);
  game.guess("ann");
  game.ping("ann", 1, 2);
  assert.deepEqual(pings(), [{ id: "cat", event: "ping", data: { id: "ann", lat: 1, lng: 2 } }]);
  assert.deepEqual(state().players[0]!.pin, { lat: 10, lng: 20 });
  pass(15_000);
  game.ping("ann", 1, 2);
  assert.equal(pings().length, 1, "not after the round");
});

test("a team without health loses, and then the room gets its turn back", (t) => {
  const { game, pass, state, wins, places, over } = setup(t, ["Ann", "Bob"], { health: 5000 });
  pass(4000 + 120_000 + 11_000 + 4000);
  assert.equal(state().round, 2);
  game.pin("bob", places[0]!.lat, places[0]!.lng);
  game.guess("bob");
  pass(15_000);
  assert.equal(state().teams[0].health, 0);
  pass(11_000);
  assert.equal(state().phase, "end");
  assert.equal(state().winner, 1);
  assert.deepEqual(wins, ["bob"]);
  pass(25_000);
  assert.equal(over(), 1);
});

test("by default, both teams hit harder from the fifth on", (t) => {
  const { pass, state } = setup(t, ["Ann", "Bob"], { seconds: 10 });
  const seen: number[] = [];
  for (let i = 0; i < 6; i++) {
    seen.push(state().teams[0].multiplier);
    pass(4000 + 10_000 + 11_000);
  }
  assert.deepEqual(seen, [1, 1, 1, 1, 1.5, 2]);
});

test("another browser looks when one fails, and wrong places are refused", (t) => {
  const { game, queue, pass, state } = setup(t, ["Ann", "Bob"], { area: "DE" }, false);
  const [first, find] = queue.at(-1)!;
  game.found(first, find.id, { pano: "x", heading: 0, lat: 0, lng: 0 });
  const [second, next] = queue.at(-1)!;
  assert.notEqual(second, first);
  assert.ok(next.radius > find.radius);
  game.found(first, find.id, { pano: "x", heading: 0, ...find.points[0] });
  assert.equal(state().phase, "search", "too late");
  pass(8000);
  const [third, last] = queue.at(-1)!;
  assert.notEqual(last.id, next.id);
  game.setOnline(third, false);
  const [fourth, now] = queue.at(-1)!;
  assert.notEqual(fourth, third);
  game.found(fourth, now.id, { pano: "x", heading: 0, ...now.points[0] });
  assert.equal(state().phase, "intro");
});

test("browsers that never find anything are not asked without end", (t) => {
  const { game, queue, pass, state } = setup(t, ["Ann", "Bob"], {}, false);
  const refuse = () => {
    for (const [id, { id: search }] of queue.splice(0)) game.found(id, search, null);
  };
  for (let i = 0; i < 20; i++) refuse();
  assert.equal(queue.length, 0, "a pause begins");
  let asked = 0;
  for (let i = 0; i < 100; i++) {
    pass(100);
    asked += queue.length;
    refuse();
  }
  assert.ok(asked >= 5 && asked <= 7, String(asked));
  pass(1500);
  const [id, { id: search, points: [point] }] = queue[0]!;
  game.found(id, search, { pano: "x", heading: 0, ...point });
  assert.equal(state().phase, "intro");
});

test("people who leave return to their team, and an empty team loses", (t) => {
  const { game, pass, state } = setup(t, ["Ann", "Bob", "Cat"]);
  pass(4000);
  game.pin("ann", 1, 1);
  game.guess("ann");
  game.leave("cat");
  assert.equal(state().phase, "play");
  game.join(person("Cat"), true);
  assert.equal(state().players.find(({ id }) => id === "cat")!.team, 0);
  game.leave("bob");
  assert.equal(state().phase, "end");
  assert.equal(state().winner, 0);
});

test("settings are checked", () => {
  const settings = defaultGeoDuel();
  assert.equal(changeGeoDuel(settings, { area: "c:EU", seconds: 0, rush: 20 }), undefined);
  assert.equal(settings.area, "c:EU");
  for (const bad of [{ seconds: 5 }, { area: "moon" }, { growth: "x" }, { extra: 1 }, { health: 1250 }]) assert.ok(changeGeoDuel(settings, bad));
});
