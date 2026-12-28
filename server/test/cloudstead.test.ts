import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createLayout, edgeEndpoints, edgeVertices, G, hexCenter, hexCorners, hexEdges, hexVertices, R, verify, vertexPosition } from "../public/assets/cloudstead-geometry.js";
import { makeBoard } from "../src/cloudstead/board.ts";
import Game, { TIMING } from "../src/cloudstead/game.ts";
import module from "../src/cloudstead/index.ts";
import { GOODS, type Good, type Goods } from "../src/cloudstead/protocol.ts";
import { changeCloudstead, defaultCloudstead, MAPS, type CloudsteadSettings } from "../src/cloudstead/settings.ts";
import type { Person } from "../src/rooms.ts";

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;

test("neighbouring hexes agree on their vertices and edges", () => {
  const { x, y } = hexCenter(0, 0);
  hexVertices(0, 0).forEach((id, i) => {
    const corner = hexCorners(0, 0)[i]!;
    const spot = vertexPosition(id);
    // On the ray from the middle through the tile's corner, half a gap further out
    assert.ok(Math.abs(Math.hypot(spot.x - x, spot.y - y) - R - G / Math.sqrt(3)) < 1e-6);
    assert.ok(Math.abs(Math.atan2(spot.y - y, spot.x - x) - Math.atan2(corner.y - y, corner.x - x)) < 1e-6);
  });
  hexEdges(0, 0).forEach((id, i) => {
    const ends = edgeEndpoints(id);
    const wanted = [hexVertices(0, 0)[i]!, hexVertices(0, 0)[(i + 1) % 6]!].map(vertexPosition);
    assert.ok(wanted.every((one) => ends.some((end) => near(one, end))), id);
  });
  assert.ok(hexEdges(0, 0).includes(hexEdges(1, 0)[4]!), "one id for the edge between two hexes");
  const layout = createLayout([[0, 0], [1, 0]]);
  assert.equal(layout.vertices.length, 10);
  assert.equal(layout.edges.length, 11);
  assert.equal(layout.coast.length, 10);
  assert.throws(() => layout.portAnchor("0,0,E"), /not on the coast/);
});

test("every map keeps the promises of the geometry", () => {
  for (const map of MAPS) for (const players of [4, 6]) for (let i = 0; i < 15; i++) {
    const board = makeBoard(map, players);
    const layout = createLayout(board.isles.map(({ q, r }) => [q, r]));
    for (const { name, ok, detail } of verify(layout, board.docks.map((dock) => dock.edge))) assert.ok(ok, `${map} for ${players}: ${name} (${detail})`);
    assert.ok(board.docks.length >= 5, `${map} for ${players} has ${board.docks.length} harbours`);
    assert.equal(board.isles.filter((isle) => !isle.good).length, 1);
  }
});

test("the usual map has 19 hexes", () => {
  const rows = Map.groupBy(makeBoard("plateau", 4).isles, (isle) => isle.r);
  assert.deepEqual([...rows.values()].map((row) => row.length), [3, 4, 5, 4, 3]);
});

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
const goods = (some: Partial<Goods> = {}): Goods => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0, ...some });
/** Numbers that look random and are the same every time. */
const seeded = (seed: number) => (max: number) => {
  seed = (seed * 48271) % 2147483647;
  return seed % max;
};

/** A game under a fake clock. `next` can decide what the next dice show. */
function setup(t: TestContext, names = ["Ann", "Bob", "Cat"], change: Partial<CloudsteadSettings> = {}, seed = 7) {
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const wins: string[] = [];
  let over = 0;
  const forced: number[] = [];
  const random = seeded(seed);
  const game = new Game({
    people: names.map(person), host: names[0]!.toLowerCase(), language: "en", teams: new Map(),
    settings: { ...defaultCloudstead(), ...change }, wins: () => 0, won: (id) => void wins.push(id), ended: () => over++, send: () => {},
  }, TIMING, (max) => (max === 6 && forced.length ? forced.shift()! - 1 : random(max)));
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const state = (id = "") => game.state(id);
  const act = (id: string, event: string, ...args: unknown[]) => game.on(id, event, args);
  /** Everyone places their first houses, on the first free vertices with three isles. */
  const settle = () => {
    pass(TIMING.ready);
    while (state().phase === "setup") {
      const id = state().holder!;
      const { can } = state(id);
      can.house.length ? act(id, "place", "house", can.house.find((v) => state().board.isles.filter((isle) => hexVertices(isle.q, isle.r).includes(v)).length === 3) ?? can.house[0]) : act(id, "place", "bridge", can.bridge[0]);
    }
  };
  const roll = (a: number, b: number) => {
    forced.push(a, b);
    act(state().holder!, "roll");
  };
  return { game, pass, state, act, settle, roll, wins, over: () => over };
}

test("everyone starts with two houses, two bridges and goods for the second house", (t) => {
  const { state, settle, act, pass } = setup(t);
  pass(TIMING.ready);
  const first = state().holder!;
  const other = state().players.find((one) => one.id !== first)!.id;
  act(other, "place", "house", state(first).can.house[0]);
  assert.equal(state().buildings.length, 0, "not their turn");
  const spot = state(first).can.house[0]!;
  act(first, "place", "house", spot);
  assert.equal(state(first).can.house.length, 0);
  assert.ok(state(first).can.bridge.every((edge) => edgeVertices(edge).includes(spot)), "the bridge starts at the new house");
  act(first, "place", "bridge", state(first).can.bridge[0]);
  const near = new Set(state().board.isles.flatMap((isle) => hexEdges(isle.q, isle.r)).filter((edge) => edgeVertices(edge).includes(spot)).flatMap(edgeVertices));
  assert.ok(state(state().holder!).can.house.every((vertex) => !near.has(vertex)), "no house right next to another");
  settle();
  assert.equal(state().phase, "roll");
  assert.equal(state().holder, first, "the first one also begins");
  for (const { id, stars, goods: count } of state().players) {
    assert.equal(state().buildings.filter((one) => one.id === id).length, 2);
    assert.equal(state().bridges.filter((one) => one.id === id).length, 2);
    assert.equal(stars, 2);
    assert.ok(count >= 2 && count <= 3);
  }
});

test("a roll gives goods to houses at that number, and a breeze to everyone else", (t) => {
  const { state, settle, roll } = setup(t);
  settle();
  const before = Object.fromEntries(state().players.map((one) => [one.id, one.goods]));
  const { board, buildings, storm } = state();
  const wanted = Object.fromEntries(state().players.map(({ id }) => [id, buildings.filter((one) => one.id === id).flatMap((one) => board.isles.filter((isle, i) => i !== storm && isle.number === 6 && hexVertices(isle.q, isle.r).includes(one.vertex))).length]));
  roll(2, 4);
  for (const { id, goods: now, breezes } of state().players) {
    assert.equal(now - before[id]!, wanted[id]);
    assert.equal(breezes, wanted[id] ? 0 : 1);
  }
  assert.equal(state().phase, "build");
});

test("a seven moves the storm, which takes a good and blocks its isle", (t) => {
  const { state, settle, roll, act } = setup(t);
  settle();
  const me = state().holder!;
  roll(3, 4);
  assert.equal(state().phase, "storm");
  const { board, buildings, storm } = state();
  act(me, "storm", storm, null);
  assert.equal(state().phase, "storm", "it has to move");
  const victim = state().players.find((one) => one.id !== me && one.goods)!.id;
  const isle = board.isles.findIndex((one, i) => i !== storm && buildings.some((b) => b.id === victim && hexVertices(one.q, one.r).includes(b.vertex)));
  const total = state().players.reduce((sum, one) => sum + one.goods, 0);
  const mine = state(me).players.find((one) => one.id === me)!.goods;
  act(me, "storm", isle, victim);
  assert.equal(state().storm, isle);
  assert.equal(state().phase, "build");
  assert.equal(state().players.find((one) => one.id === me)!.goods, mine + 1);
  assert.equal(state().players.reduce((sum, one) => sum + one.goods, 0), total);
});

test("trades need a yes, and both have to own what they give", (t) => {
  const { state, settle, roll, act } = setup(t);
  settle();
  const me = state().holder!;
  const [bob, cat] = state().players.filter((one) => one.id !== me).map((one) => one.id) as [string, string];
  roll(1, 1);
  const [give] = Object.entries(state(me).goods).find(([, count]) => count)! as [Good, number];
  const [want] = Object.entries(state(bob).goods).find(([good, count]) => count && good !== give)! as [Good, number];
  act(me, "offer", goods({ [give]: 9 }), goods({ [want]: 1 }));
  assert.equal(state(me).offers.length, 0, "more than they have");
  act(me, "offer", goods({ [give]: 1 }), goods({ [want]: 1 }));
  assert.equal(state(cat).offers.length, 1);
  act(me, "deal", bob);
  const before = [state(me).goods, state(bob).goods];
  act(bob, "answer", true);
  act(bob, "deal", me);
  assert.deepEqual([state(me).goods, state(bob).goods], before, "only the holder closes it");
  act(me, "deal", bob);
  assert.equal(state(me).goods[want], before[0]![want] + 1);
  assert.equal(state(bob).goods[give], before[1]![give] + 1);
  assert.equal(state().offers.length, 0);
  // Someone else can make the holder an offer, which nobody else sees
  act(bob, "offer", goods({ [give]: 1 }), goods({ [want]: 1 }));
  assert.equal(state(me).offers.length, 1);
  assert.equal(state(cat).offers.length, 0);
  act(cat, "decline", bob);
  assert.equal(state(bob).offers.length, 1, "only the holder says no");
  act(me, "decline", bob);
  assert.equal(state(bob).offers.length, 0);
  act(bob, "offer", goods({ [give]: 1 }), goods({ [want]: 1 }));
  act(me, "deal", bob);
  assert.deepEqual([state(me).goods, state(bob).goods], before);
});

test("goods and charms of others stay secret", (t) => {
  const { state, settle } = setup(t);
  settle();
  const { players, ...rest } = state("bob");
  assert.deepEqual(rest.goods, state("bob").goods);
  assert.ok(players.every((one) => typeof one.goods === "number" && typeof one.charms === "number"));
  assert.deepEqual(state("nobody").goods, goods());
});

test("turns go on without players who do nothing or leave", (t) => {
  const { state, pass, game, over, wins } = setup(t);
  pass(TIMING.ready + 6 * 2 * TIMING.setup);
  assert.equal(state().buildings.length, 6, "their houses are placed for them");
  const { turn } = state();
  pass(120_000);
  assert.ok(state().turn > turn);
  game.leave("ann");
  assert.equal(state().players.find((one) => one.id === "ann")!.gone, true);
  assert.notEqual(state().holder, "ann");
  game.leave("bob");
  assert.equal(state().phase, "end");
  assert.deepEqual(wins, ["cat"]);
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("complete games between simple players always end with a winner", (t) => {
  const turns: number[] = [];
  for (let seed = 1; seed <= 24; seed++) {
    const names = ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay"].slice(0, 2 + (seed % 5));
    const { state, act, settle, wins, game } = setup(t, names, { map: MAPS[seed % MAPS.length]! }, seed * 991);
    const random = seeded(seed * 77);
    const pick = <T>(list: T[]) => list[random(list.length)]!;
    settle();
    for (let i = 0; i < 20_000 && state().phase !== "end"; i++) {
      const id = state().holder!;
      const now = state(id);
      const sum = Object.values(now.goods).reduce((a, b) => a + b, 0);
      assert.equal(now.players.find((one) => one.id === id)!.goods, sum);
      for (const one of now.players) assert.ok(Object.values(state(one.id).goods).every((count) => count >= 0));
      const usable = now.charms.find((one) => one.usable);
      if (now.phase === "storm") {
        const isle = pick(now.can.storm);
        const spot = now.board.isles[isle]!;
        const there = now.buildings.filter((b) => b.id !== id && hexVertices(spot.q, spot.r).includes(b.vertex) && now.players.find((one) => one.id === b.id)!.goods);
        act(id, "storm", isle, there.length ? pick(there).id : null);
      } else if (now.can.roll) act(id, "roll");
      else if (now.can.city.length) act(id, "place", "city", pick(now.can.city));
      else if (now.can.house.length) act(id, "place", "house", pick(now.can.house));
      else if (usable) act(id, "use", usable.charm, usable.charm === "gust" ? [pick([...GOODS]), pick([...GOODS])] : usable.charm === "echo" ? [pick([...GOODS])] : []);
      else if (now.can.bridge.length && (now.free || random(3))) act(id, "place", "bridge", pick(now.can.bridge));
      else if (now.can.buy) act(id, "buy");
      else if (now.players.find((one) => one.id === id)!.breezes >= 3) act(id, "breeze", pick([...GOODS]));
      else {
        const rich = GOODS.find((good) => now.goods[good] >= now.rates[good] + 1);
        const poor = [...GOODS].sort((a, b) => now.goods[a] - now.goods[b])[0]!;
        rich && rich !== poor ? act(id, "swap", rich, poor) : act(id, "end");
      }
    }
    assert.equal(state().phase, "end", `game ${seed} with ${names.length} players`);
    assert.equal(wins.length, 1);
    const [best] = state().results!;
    assert.equal(best!.id, wins[0]);
    assert.ok(best!.stars >= 10);
    assert.equal(best!.stars, best!.houses + 2 * best!.cities + best!.charms + best!.bonuses);
    turns.push(state().turn / names.length);
    game.close();
  }
  t.diagnostic(`rounds per game: ${Math.round(Math.min(...turns))} to ${Math.round(Math.max(...turns))}, on average ${Math.round(turns.reduce((a, b) => a + b) / turns.length)}`);
});

test("settings are checked", () => {
  const settings = defaultCloudstead();
  assert.equal(changeCloudstead(settings, { target: 8, map: "eye" }), undefined);
  assert.equal(settings.target, 8);
  assert.ok(changeCloudstead(settings, { target: 50 }));
  assert.ok(changeCloudstead(settings, { map: "moon" }));
  assert.equal(module.events.place!.safeParse(["house", "0,0,N"]).success, true);
  assert.equal(module.events.offer!.safeParse([goods(), { gold: 1 }]).success, false);
});
