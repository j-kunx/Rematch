import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, type TestContext } from "node:test";
import { holesOf } from "../src/golf/courses.ts";
import Game, { TIMING } from "../src/golf/game.ts";
import { inside, newBall, STEP, tricksOf, World, type Hole } from "../src/golf/physics.ts";
import { changeGolf, defaultGolf, fillTeams, shuffleTeams, type GolfSettings, type Teams } from "../src/golf/settings.ts";
import { ace, type Shot } from "../src/golf/solve.ts";
import type { Person } from "../src/rooms.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
const LANE: Hole = {
  name: "Lane", par: 2, tee: [0, 0], cup: [0, -10],
  floors: [{ pts: [[-2, -12], [2, -12], [2, 2], [-2, 2]], y: 0, gx: 0, gz: 0, ox: 0, oz: 0 }],
};
const AHEAD = -Math.PI / 2;

/** A game under a fake clock on straight lanes. */
function setup(t: TestContext, names: string[], change: Partial<GolfSettings> = {}, teams: Teams = new Map(), holes = 2, hole = LANE) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: string[] = [];
  let over = 0;
  const game = new Game(names.map(person), teams, { ...defaultGolf(), ...change }, {
    timing: TIMING, holes: Array.from({ length: holes }, () => ({ course: "allotment", hole })),
    won: (id) => wins.push(id), ended: () => over++, send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  });
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 25) t.mock.timers.tick(25);
  };
  const ball = (id: string) => game.state("").balls.find((b) => b.owners.includes(id))!;
  const side = (id: string) => game.state("").sides.find((s) => s.id === id)!;
  return { game, sent, wins, pass, ball, side, over: () => over };
}
const SINK = 0.26;

test("known holes in one still go in, and most holes have one", () => {
  const shots = JSON.parse(readFileSync(new URL("golf-aces.json", import.meta.url), "utf8")) as Record<string, Shot[]>;
  const holes = holesOf("all");
  assert.equal(holes.length, 27);
  const tricks = new Set<string>();
  for (const { hole } of holes) {
    assert.ok(shots[hole.name], `${hole.name} was checked with scripts/golf-aces.mts`);
    for (const shot of shots[hole.name]!) {
      const ball = ace(hole, shot);
      assert.ok(ball, `${hole.name}: ${JSON.stringify(shot)}`);
      for (const trick of tricksOf(ball.feats, 1)) tricks.add(trick);
    }
  }
  assert.ok(holes.filter(({ hole }) => shots[hole.name]!.length).length >= 20);
  for (const trick of ["Dunk", "Spring shot", "Underground", "Big air", "Bank shot", "Pinball"]) assert.ok(tricks.has(trick), trick);
});

test("a full shot on level grass rolls for 7.4 seconds", () => {
  const world = new World({ ...LANE, cup: [90, 90], floors: [{ ...LANE.floors[0]!, pts: [[-99, -400], [99, -400], [99, 99], [-99, 99]] }] });
  const ball = world.tee();
  world.shoot(ball, AHEAD, 1);
  let t = 0;
  while (!ball.resting) world.step(ball, (t += STEP));
  assert.ok(Math.abs(t - 7.4) < 0.15, String(t));
});

test("every block on every hole stops a ball", () => {
  let hits = 0;
  for (const { hole } of holesOf("all")) {
    const world = new World({ ...hole, zones: [], movers: [], bumpers: [], tunnels: [], cup: [999, 999] });
    for (const block of hole.floors.filter((floor) => floor.block)) {
      const middle = [0, 1].map((i) => block.pts.reduce((sum, p) => sum + p[i]!, 0) / block.pts.length);
      block.pts.forEach((a, i) => {
        const b = block.pts[(i + 1) % block.pts.length]!;
        const at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let out = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
        if ((at[0]! - middle[0]!) * out[0]! + (at[1]! - middle[1]!) * out[1]! < 0) out = out.map((n) => -n);
        const [x, z] = [at[0]! + out[0]! * 1.2, at[1]! + out[1]! * 1.2];
        const ground = world.ground(x, z, block.y - 0.3);
        if (!ground || ground.floor.block) return; // This side stands against a rail.
        for (const power of [0.15, 1]) {
          const ball = newBall(x, ground.h, z);
          world.shoot(ball, Math.atan2(-out[1]!, -out[0]!), power);
          for (let t = 0; t < 0.4; t += STEP) {
            world.step(ball, t);
            assert.ok(!inside(block.pts, ball.x, ball.z), `${hole.name}: a ball is inside a block`);
          }
          hits += 1;
        }
      });
    }
  }
  assert.ok(hits > 40, String(hits));
});

test("balls never leave a closed lane, however hard they are hit", () => {
  const world = new World(LANE);
  for (let i = 0; i < 200; i++) {
    const ball = world.tee();
    world.shoot(ball, i * 0.0314, 1);
    let event;
    for (let t = 0; !ball.resting && !event; t += STEP) event = world.step(ball, t);
    assert.notEqual(event, "out");
    assert.ok(Math.abs(ball.x) <= 2 && ball.z <= 2 && ball.z >= -12, `${ball.x} ${ball.z}`);
  }
});

test("a ball that falls off comes back to where it was", (t) => {
  const open: Hole = { ...LANE, floors: [{ ...LANE.floors[0]!, open: [1] }] };
  const { game, sent, pass, ball } = setup(t, ["Ann"], {}, new Map(), 2, open);
  pass(3500);
  game.shoot("ann", 0, 0.8);
  pass(4000);
  assert.ok(sent.some((m) => m.event === "fx" && m.data.type === "out"));
  assert.equal(ball("ann").strokes, 1);
  assert.deepEqual(sent.filter((m) => m.event === "move").at(-1)!.data.balls[0].slice(1, 4), [0, 0, 0]);
});

test("everyone alone: the fewest strokes win, and the room gets its turn back", (t) => {
  const { game, pass, side, wins, over } = setup(t, ["Ann", "Bob"], { limit: 5 });
  for (let hole = 0; hole < 2; hole++) {
    pass(3500);
    assert.equal(game.phase, "play");
    game.shoot("bob", Math.PI / 2, 0.03);
    pass(3000);
    for (const id of ["ann", "bob"]) game.shoot(id, AHEAD, SINK);
    pass(6000);
    assert.equal(game.state("").phase, hole ? "end" : "score");
    if (!hole) pass(7000);
  }
  assert.equal(game.phase, "end");
  assert.deepEqual([side("ann").total, side("bob").total > 2], [2, true]);
  assert.deepEqual(wins, ["ann"]);
  pass(14_000);
  assert.equal(over(), 1);
});

test("the intro and the scores can be skipped", (t) => {
  const { game, pass, ball, over } = setup(t, ["Ann", "Bob"]);
  for (const id of ["ann", "bob"]) game.shoot(id, AHEAD, SINK);
  assert.equal(ball("ann").strokes, 1, "nobody has to wait for the intro");
  pass(3400);
  assert.equal(game.phase, "intro");
  pass(3000);
  assert.deepEqual([game.phase, game.state("").next], ["score", "Lane"]);
  game.ready("ann", 1);
  assert.deepEqual(game.state("").ready, [], "meant for another hole");
  game.ready("ann", 0);
  assert.deepEqual([game.phase, game.state("").ready], ["score", ["ann"]]);
  game.setOnline("bob", false);
  assert.equal(game.phase, "intro", "nobody else is here");
  assert.deepEqual([game.state("").next, game.state("").ready], [null, []]);
  game.shoot("ann", AHEAD, SINK);
  pass(7000);
  assert.equal(game.phase, "end");
  game.ready("ann", 1);
  assert.equal(over(), 1);
});

test("who runs out of time or strokes gets one more than the limit", (t) => {
  const { game, pass, side, ball } = setup(t, ["Ann", "Bob"], { limit: 5, seconds: 60 });
  pass(3500);
  for (let i = 0; i < 6; i++) {
    game.shoot("ann", i % 2 ? AHEAD : -AHEAD, 0.03);
    pass(2500);
  }
  assert.deepEqual([ball("ann").strokes, ball("ann").done], [5, true]);
  assert.equal(game.phase, "play", "Bob still has time");
  pass(60_000);
  assert.deepEqual([side("ann").holes[0], side("bob").holes[0]], [6, 6]);
});

test("teams score by their best ball or their average", (t) => {
  const teams: Teams = new Map([["ann", 0], ["bob", 0], ["cat", 1]]);
  for (const [format, score] of [["best", 1], ["average", 3.5]] as const) {
    const { game, pass, side } = setup(t, ["Ann", "Bob", "Cat"], { teams: 2, format, limit: 5, seconds: 30 }, teams);
    pass(3500);
    game.shoot("ann", AHEAD, SINK);
    pass(31_000);
    assert.equal(side("0").holes[0], score, format);
    assert.equal(side("1").holes[0], 6);
    game.close();
    t.mock.timers.reset();
  }
});

test("one ball for a team: they take turns, and nobody has to wait for people who are away", (t) => {
  const teams: Teams = new Map([["ann", 0], ["bob", 0], ["cat", 1]]);
  const { game, pass, ball } = setup(t, ["Ann", "Bob", "Cat"], { teams: 2, format: "shared" }, teams);
  assert.equal(game.state("").balls.length, 2);
  pass(3500);
  const first = ball("ann").shooter!;
  const second = first === "ann" ? "bob" : "ann";
  game.shoot(second, AHEAD, 0.03);
  assert.equal(ball("ann").strokes, 0, "not their turn");
  game.shoot(first, AHEAD, 0.03);
  assert.deepEqual([ball("ann").strokes, ball("ann").shooter], [1, second]);
  pass(2000);
  pass(21_000);
  assert.equal(ball("ann").shooter, first, "too slow");
  game.setOnline(first, false);
  assert.equal(ball("ann").shooter, second);
  game.shoot(second, AHEAD, 0.03);
  assert.equal(ball("ann").shooter, second, "the only one here");
  game.leave(first);
  assert.deepEqual(ball("bob" === first ? "ann" : "bob").owners, [second]);
});

test("latecomers get the worst score for what they missed, and leaving does not stop the game", (t) => {
  const { game, pass, side } = setup(t, ["Ann", "Bob"], { limit: 5, seconds: 30 });
  pass(3500);
  game.shoot("ann", AHEAD, SINK);
  pass(30_000);
  game.join(person("Dan"), true);
  assert.deepEqual([side("dan").holes, side("dan").total], [[null], 6]);
  pass(7000 + 3500);
  game.leave("bob");
  game.join(person("Bob"), true);
  assert.equal(side("bob").holes[0], 6, "scores wait for people who return");
  for (const id of ["ann", "bob", "dan"]) game.leave(id);
  assert.equal(game.state("").balls.length, 0);
});

test("a ball that is hit rolls on, unless the host turned that off", (t) => {
  for (const bump of [true, false]) {
    const { game, sent, pass } = setup(t, ["Ann", "Bob"], { bump });
    pass(3500);
    game.shoot("ann", AHEAD, 0.07);
    pass(4000);
    game.shoot("bob", AHEAD, 0.5);
    pass(4000);
    assert.equal(sent.some((m) => m.event === "fx" && m.data.type === "knock"), bump);
    game.close();
    t.mock.timers.reset();
  }
});

test("settings are checked, and teams stay even", () => {
  const settings = defaultGolf();
  assert.equal(changeGolf(settings, { teams: 3, format: "average", course: "all" }), undefined);
  assert.equal(settings.teams, 3);
  for (const body of [{ teams: 1 }, { teams: 5 }, { seconds: 5 }, { course: "x" }, { other: 1 }, null]) assert.ok(changeGolf(settings, body));
  const teams: Teams = new Map([["gone", 0], ["a", 2]]);
  fillTeams(teams, ["a", "b", "c", "d"], 2);
  assert.equal(teams.has("gone"), false);
  const sizes = () => [0, 1].map((n) => [...teams.values()].filter((team) => team === n).length);
  assert.deepEqual(sizes(), [2, 2]);
  shuffleTeams(teams, ["a", "b", "c"], 2);
  assert.deepEqual(sizes(), [2, 1]);
});
