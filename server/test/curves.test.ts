import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io } from "socket.io-client";
import Field from "../src/curves/field.ts";
import Game from "../src/curves/game.ts";
import curves from "../src/curves/index.ts";
import { FLAG, type FieldEvent, type Frame, KINDS, type Round, type State } from "../src/curves/protocol.ts";
import { changeCurves, type CurvesSettings, defaultCurves } from "../src/curves/settings.ts";
import { loadConfig } from "../src/config.ts";
import { attachGame } from "../src/module.ts";
import type { Person } from "../src/rooms.ts";
import { Sessions } from "../src/session.ts";

// The page's own code. In a variable, because the type check only knows the server's files.
const motion = "../public/assets/curves-motion.js";
const { Track } = await import(motion);
const NO_PEN = { segment() {}, crash() {}, clear() {} };

/** The same "random" numbers in every run. */
function dice(seed = 7) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 2 ** 32;
  };
}
/** A field without a countdown and items, with lines where the test wants them. */
function field(places: Partial<Field["lines"][number]>[], options = {}) {
  const one = new Field(places.map((_, i) => ({ id: String(i), team: i })), { speed: 1, powerups: "off", random: dice(), count: 0, ...options });
  places.forEach((place, i) => Object.assign(one.lines[i]!, { gapAt: 1e6 }, place));
  return one;
}
const run = (one: Field, ticks: number) => {
  for (let i = 0; i < ticks; i++) one.step();
};
const crashes = (one: Field) => one.log.filter((event) => event[0] === "crash");
/** Places an item right on a line's end. */
const give = (one: Field, i: number, kind: (typeof KINDS)[number]) => {
  one.put(kind, one.lines[i]!.x, one.lines[i]!.y);
  one.step();
};

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
/** A game under a fake clock. */
function setup(t: TestContext, names: string[], change: Partial<CurvesSettings> = {}, teams: number[] = []) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const game = new Game({
    people: names.map(person), host: names[0]!.toLowerCase(), language: "en", settings: { ...defaultCurves(), powerups: "off", ...change },
    teams: new Map(teams.map((team, i) => [names[i]!.toLowerCase(), team])),
    wins: (id) => wins[id] ?? 0, won: (id) => void (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  }, undefined, dice());
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  const line = (id: string) => game.field.lines.find((one) => one.id === id)!;
  /** Time passes. Pages confirm what they get, except those in `asleep`. */
  const pass = (ms: number, asleep: string[] = []) => {
    for (let i = 0; i < ms; i += 10) {
      t.mock.timers.tick(10);
      if (i % 500 === 0) for (const { id } of game.players) if (!asleep.includes(id)) game.on(id, "ping", [1, 1e9]);
    }
  };
  /** Someone drives into the wall now. */
  const crash = (...ids: string[]) => {
    for (const id of ids) Object.assign(line(id), { x: 3, y: 100 + 20 * ids.indexOf(id), angle: Math.PI, turn: 0 });
    pass(50);
  };
  const score = (id: string) => game.players.find((one) => one.id === id)!.score;
  const of = (id: string, event: string) => sent.filter((one) => one.id === id && one.event === event);
  return { game, sent, pass, crash, score, line, of, wins, over: () => over };
}

test("lines crash into walls, into others and into themselves", () => {
  const wall = field([{ x: 10, y: 100, angle: Math.PI }, { x: 300, y: 300, angle: 0 }]);
  run(wall, 20);
  assert.deepEqual(crashes(wall).map(([, , i, , , by]) => [i, by]), [[0, -1]]);

  const cross = field([{ x: 100, y: 100, angle: 0 }, { x: 130, y: 50, angle: Math.PI / 2 }]);
  run(cross, 100);
  assert.deepEqual(crashes(cross).map(([, , i, , , by]) => [i, by]), [[1, 0]], "the one that comes later runs into the line");

  const loop = field([{ x: 300, y: 300, angle: 0, turn: 1 }]);
  run(loop, 200);
  const [crash] = crashes(loop);
  assert.equal(crash![5], 0);
  assert.ok(crash![1] > 100, "a full circle, and not its own fresh end");

  const head = field([{ x: 100, y: 100, angle: 0 }, { x: 200, y: 100, angle: Math.PI }]);
  run(head, 60);
  assert.equal(crashes(head).length, 2);
  assert.equal(crashes(head)[0]![1], crashes(head)[1]![1], "both at the same time");
});

test("gaps let others through, and thick or slow lines do not crash into their own end", () => {
  const gap = field([{ x: 100, y: 100, angle: 0, gapAt: 60 }, { x: 171, y: 20, angle: Math.PI / 2 }]);
  run(gap, 160);
  assert.equal(crashes(gap).length, 0);

  for (const turn of [1, -1] as const) {
    const thick = field([{ x: 400, y: 300, turn }, { x: 100, y: 500, angle: 0 }]);
    for (const kind of ["thickOthers", "slowOthers", "slowOthers"] as const) give(thick, 1, kind);
    assert.equal(thick.lines[0]!.radius, 5);
    run(thick, 60);
    assert.equal(crashes(thick).length, 0);
  }
});

test("steering in square turns, reversed, and through open walls", () => {
  const one = field([{ x: 100, y: 100, angle: 0 }, { x: 500, y: 300, angle: 0 }]);
  give(one, 0, "sharpSelf");
  one.steer("0", 1, 0, 1);
  run(one, 10);
  assert.ok(Math.abs(one.lines[0]!.angle - Math.PI / 2) < 0.001);
  one.steer("0", 0, 0, 2);
  one.steer("0", -1, 0, 3);
  run(one, 1);
  assert.ok(Math.abs(one.lines[0]!.angle) < 0.001);
  give(one, 0, "reverseOthers");
  assert.equal(one.lines[1]!.flags & FLAG.reverse, FLAG.reverse);
  assert.equal(one.lines[0]!.flags & FLAG.reverse, 0);
  one.steer("1", 1, 0, 1);
  run(one, 5);
  assert.ok(one.lines[1]!.angle < 0, "right is left");

  const open = field([{ x: 40, y: 100, angle: Math.PI }, { x: 300, y: 300, angle: 0 }]);
  give(open, 0, "wallsSelf");
  run(open, 60);
  assert.equal(crashes(open).length, 0);
  assert.ok(open.lines[0]!.x > open.width / 2);
});

test("flying passes over lines, and clearing removes them", () => {
  const places = [{ x: 100, y: 100, angle: 0 }, { x: 180, y: 40, angle: Math.PI / 2 }];
  const fly = field(places);
  give(fly, 1, "flySelf");
  run(fly, 80);
  assert.equal(crashes(fly).length, 0);

  const clear = field([places[0]!, { x: 180, y: 20, angle: Math.PI / 2 }]);
  run(clear, 50);
  give(clear, 0, "clearAll");
  assert.ok(!clear.log.some((event) => event[1] < 51), "the log begins anew");
  clear.lines[0]!.y = 400;
  run(clear, 60);
  assert.equal(crashes(clear).length, 0);
});

test("the page works out exactly what the server does", () => {
  const kinds = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    const random = dice(seed);
    const one = new Field(Array.from({ length: 8 }, (_, i) => ({ id: String(i), team: i })), { speed: 1.35, powerups: "many", random, count: 60 });
    const copy = (data: unknown) => JSON.parse(JSON.stringify(data));
    const start = (tick: number): Round => copy({ frame: 0, tick, width: one.width, height: one.height, bend: one.bend, line: one.lines.map(({ id }) => id), events: one.log });
    const live = new Track(start(-60), NO_PEN);
    for (let i = 1; i <= 900; i++) {
      for (const line of one.lines) if (random() < 0.08) one.steer(line.id, (Math.floor(random() * 3) - 1) as -1 | 0 | 1, one.tick + 3, i);
      const lucky = one.lines.find(({ alive }) => alive);
      if (lucky && i % 50 === 0) one.put(KINDS[Math.floor(random() * KINDS.length)]!, lucky.x, lucky.y);
      one.step();
      if (i % 3) continue;
      const events = one.take();
      for (const event of events) if (event[0] === "pick") kinds.add(event[4]);
      live.receive(one.tick, copy(events));
      // Someone who comes in later ends up with the same
      for (const track of i % 90 ? [live] : [live, new Track(start(one.tick), NO_PEN)]) {
        one.lines.forEach((line, n) => {
          assert.equal(track.lines[n].alive, line.alive);
          if (line.alive) assert.ok(Math.hypot(track.lines[n].x - line.x, track.lines[n].y - line.y) < 0.02);
        });
        assert.equal(track.items.size, one.items.length);
      }
    }
  }
  assert.ok(kinds.size > 9, [...kinds].join());
});

test("points for everyone you outlive, and a lead of 2 to win", (t) => {
  const { game, pass, crash, score, wins, over, of } = setup(t, ["Ann", "Bob", "Cat"], { target: 5 });
  assert.ok(game.field.tick < 0);
  pass(3600);
  assert.ok(game.field.tick > 0);
  crash("cat");
  assert.deepEqual(["ann", "bob", "cat"].map(score), [1, 1, 0]);
  crash("bob");
  assert.deepEqual(["ann", "bob", "cat"].map(score), [2, 1, 0]);
  assert.equal(game.phase, "scores");
  assert.deepEqual(game.state("ann").survivors, ["ann"]);
  // 2:1:0, 3:3:0, 4:5:0. That is enough points, but not enough ahead.
  for (const last of ["ann", "ann"]) {
    pass(3500 + 3600);
    crash("cat");
    crash(last);
  }
  assert.deepEqual(["ann", "bob", "cat"].map(score), [4, 5, 0]);
  pass(3500);
  assert.equal(game.phase, "round");
  pass(3600);
  crash("ann", "cat");
  assert.equal(score("bob"), 7, "two at once");
  pass(3500);
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { bob: 1 });
  assert.deepEqual(of("ann", "state").at(-1)!.data.winners, ["bob"]);
  pass(9900);
  assert.equal(over(), 0);
  pass(200);
  assert.equal(over(), 1);
});

test("teams add up their points and win together", (t) => {
  const { game, pass, crash, wins } = setup(t, ["Ann", "Bob", "Cat", "Dan"], { teams: 2, target: 5 }, [0, 0, 1, 1]);
  pass(3600);
  crash("bob");
  assert.deepEqual(game.state("ann").scores, [0, 2]);
  assert.equal(game.players[0]!.score, 0, "nothing for outliving a teammate");
  crash("cat", "dan");
  assert.equal(game.phase, "scores");
  assert.deepEqual(game.state("ann").scores, [2, 2]);
  pass(3500 + 3600);
  crash("cat", "dan");
  assert.deepEqual(game.state("ann").scores, [6, 2]);
  game.join(person("Eve"), true);
  assert.equal(game.players.at(-1)!.team, 0);
  pass(3500);
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { ann: 1, bob: 1, eve: 1 });
});

test("the target fits the number of players", (t) => {
  assert.equal(setup(t, ["Ann", "Bob", "Cat", "Dan"]).game.state("").target, 15);
  t.mock.timers.reset();
  assert.equal(setup(t, ["Ann", "Bob"]).game.state("").target, 5);
  t.mock.timers.reset();
  assert.equal(setup(t, ["A", "B", "C", "D", "E", "F"], { teams: 2 }, [0, 0, 0, 1, 1, 1]).game.state("").target, 45);
});

test("leaving, returning and coming late", (t) => {
  const { game, pass, crash, score, of } = setup(t, ["Ann", "Bob", "Cat"]);
  pass(3600);
  crash("cat");
  game.leave("bob");
  assert.equal(score("ann"), 2);
  assert.equal(game.phase, "scores");
  game.join(person("Bob"), true);
  assert.equal(score("bob"), 1, "keeps the points");
  game.join(person("Dan"), true);
  assert.equal(of("dan", "round").length, 1);
  assert.equal(new Set(game.players.map(({ color }) => color)).size, 4);
  pass(3500);
  assert.ok(game.field.lines.some(({ id }) => id === "dan"));
  game.join(person("Eve"), true);
  assert.equal(game.state("eve").players.at(-1)!.plays, false, "watches this round");
  // A reload brings the whole field, and nothing comes twice.
  pass(3700);
  game.setOnline("ann", false);
  pass(20);
  game.setOnline("ann", true);
  const round: Round = of("ann", "round").at(-1)!.data;
  const at = of("ann", "round").length;
  const track = new Track(round, NO_PEN);
  pass(500);
  assert.equal(of("ann", "round").length, at);
  const frames: Frame[] = of("ann", "frame").map(({ data }) => data).filter(([n]) => n > round.frame);
  assert.equal(frames[0]![0], round.frame + 1);
  for (const [, tick, events] of frames) track.receive(tick, events);
  game.field.lines.forEach((line, i) => line.alive && assert.ok(Math.hypot(track.lines[i].x - line.x, track.lines[i].y - line.y) < 6));
});

test("people who are away do not stop the game, and the last one left wins", (t) => {
  const { game, pass, wins, over } = setup(t, ["Ann", "Bob", "Cat"]);
  game.setOnline("bob", false);
  game.setOnline("cat", false);
  for (let i = 0; i < 100 && game.phase !== "end"; i++) pass(1000);
  assert.equal(game.phase, "end");
  assert.deepEqual(wins, { ann: 1 });
  pass(10_000);
  assert.equal(over(), 1);

  t.mock.timers.reset();
  const other = setup(t, ["Ann", "Bob"]);
  other.game.leave("bob");
  other.pass(3600);
  assert.equal(other.game.phase, "end");
  other.game.leave("ann");
  other.pass(10_000);
  assert.equal(other.over(), 1);
});

test("a page that falls behind gets nothing more until it has caught up", (t) => {
  const { game, pass, of, line } = setup(t, ["Ann", "Bob"]);
  // Round and round in open space, so that the round goes on
  const safe = () => ["ann", "bob"].forEach((id, i) => Object.assign(line(id), { x: 200 + 300 * i, y: 200, turn: 0, angle: 0 }));
  pass(1000, ["bob"]);
  const early = of("bob", "frame").length;
  assert.ok(early > 15);
  pass(3000, ["bob"]);
  const late = of("bob", "frame").length;
  assert.ok(late <= 41, `${late} messages`);
  safe();
  pass(500, ["bob"]);
  assert.equal(of("bob", "frame").length, late);
  assert.ok(of("ann", "frame").length > late + 20);
  const [newest] = of("bob", "frame").at(-1)!.data;
  game.on("bob", "ping", [1, newest - 5]);
  assert.equal(of("bob", "round").length, 1, "still working on old messages");
  game.on("bob", "ping", [2, newest]);
  assert.equal(of("bob", "round").length, 2);
  safe();
  pass(200);
  assert.ok(of("bob", "frame").length > late);
});

test("settings and messages are checked", () => {
  const settings = defaultCurves();
  assert.equal(changeCurves(settings, { speed: "fast", teams: 3, target: 50 }), undefined);
  assert.deepEqual(settings, { speed: "fast", powerups: "few", target: 50, teams: 3 });
  for (const bad of [{ speed: "warp" }, { teams: 1 }, { target: -5 }, { other: 1 }, null]) assert.ok(changeCurves(settings, bad));
  assert.ok(curves.check!([], settings, new Map([["ann", 0], ["bob", 0]])));
  assert.ok(!curves.events.steer!.safeParse([2, 0, 0]).success);
  assert.ok(!curves.events.steer!.safeParse([1, 0.5, 0]).success);
  assert.ok(curves.events.steer!.safeParse([1, -4, 7]).success);
});

test("two people steer over real sockets", { timeout: 9000 }, async (t) => {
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
  assert.equal(host.start("ABCD", people, people[0]!.id, "en", defaultCurves(), new Map()), undefined);
  const [ann, bob] = people.map(({ cookie }) => io(base, { path: "/curves/socket.io", transports: ["websocket"], forceNew: true, extraHeaders: { cookie, origin: base } }));
  t.after(() => [ann, bob].forEach((socket) => socket!.close()));
  const [[round], [state]] = await Promise.all([once(ann as any, "round"), once(bob as any, "state")]) as [[Round], [State]];
  for (const socket of [ann!, bob!]) socket.on("frame", ([n]: Frame) => socket.emit("ping", 1, n));
  assert.equal(round.line.length, 2);
  assert.equal(state.players.length, 2);
  await new Promise<void>((done) => ann!.on("frame", ([, tick]: Frame) => tick >= 0 && done()));
  ann!.emit("steer", 1, 0, 42);
  await new Promise<void>((done) => bob!.on("frame", ([, , events]: Frame) => {
    if (events.some((event: FieldEvent) => event[0] === "line" && round.line[event[2]] === people[0]!.id && event[6] === 1 && event[10] === 42)) done();
  }));
});
