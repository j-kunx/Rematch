import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io, type Socket } from "socket.io-client";
import { attachGame } from "../src/module.ts";
import Game, { MAX_ANSWER, TIMING } from "../src/punchline/game.ts";
import module from "../src/punchline/index.ts";
import { CONTENT, Deck } from "../src/punchline/prompts.ts";
import type { State } from "../src/punchline/protocol.ts";
import { changePunchline, defaultPunchline, type PunchlineSettings } from "../src/punchline/settings.ts";
import type { Person } from "../src/rooms.ts";
import type { Sessions } from "../src/session.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
const NAMES = ["Ann", "Bob", "Cem", "Dora", "Eli", "Finn", "Gina", "Hugo", "Ida", "Jan", "Kim", "Leo", "Mia"];

/** A game under a fake clock. */
function setup(t: TestContext, count: number, change: Partial<PunchlineSettings> = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: { id: string; data: State }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const people = NAMES.slice(0, count).map(person);
  const game = new Game({
    people, language: "en", settings: { ...defaultPunchline(), ...change }, timing: TIMING, seen: new Set(),
    wins: (id) => wins[id] ?? 0, won: (id) => void (wins[id] = (wins[id] ?? 0) + 1), ended: () => void over++,
    send: (id, _event, data) => void sent.push({ id, data: structuredClone(data) }),
  });
  for (const { id } of people) game.setOnline(id, true);
  t.after(() => game.close());
  // In small steps, because timers that begin during a jump would start at its end
  const until = (...phases: string[]) => {
    for (let i = 0; !phases.includes(game.phase); i++) {
      assert.ok(i < 6000, `never got to ${phases}, still ${game.phase}`);
      t.mock.timers.tick(100);
    }
  };
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const ids = people.map(({ id }) => id);
  /** Everyone writes something of their own. */
  const write = (who = ids, text = (id: string, task: number) => `${id} ${task}`) => {
    for (const id of who) (game.state(id).tasks ?? []).forEach((_, task) => game.on(id, "answer", [task, text(id, task)]));
  };
  /** Who wrote the answers on stage. Only the authors know. */
  const authors = () => ([0, 1] as const).map((side) => ids.find((id) => game.state(id).duel?.yours === side)!);
  const score = (id: string) => game.state("").players.find((player) => player.id === id)!.score;
  return { game, sent, until, pass, ids, write, authors, score, wins, over: () => over };
}

test("Punchline gives everyone two prompts and each prompt to two people", (t) => {
  for (const count of [3, 4, 7]) {
    const { game, until, ids } = setup(t, count);
    until("write");
    const prompts = ids.flatMap((id) => game.state(id).tasks!.map(({ prompt }) => prompt));
    assert.equal(prompts.length, count * 2);
    for (const prompt of prompts) assert.equal(prompts.filter((one) => one === prompt).length, 2);
    for (const id of ids) assert.notEqual(game.state(id).tasks![0]!.prompt, game.state(id).tasks![1]!.prompt);
    game.close();
    t.mock.timers.reset();
  }
});

test("Punchline gives many people one prompt each, and one of an odd number a second one", (t) => {
  const { game, until, ids } = setup(t, 13);
  until("write");
  const counts = ids.map((id) => game.state(id).tasks!.length).sort();
  assert.deepEqual(counts, [...Array(12).fill(1), 2]);
});

test("a duel hides its authors until the reveal, and they cannot vote", (t) => {
  const { game, until, ids, write, authors, sent, score } = setup(t, 5);
  until("write");
  game.on("ann", "answer", [0, "ann's secret"]);
  assert.ok(!sent.some(({ id, data }) => id !== "ann" && JSON.stringify(data).includes("ann's secret")));
  assert.equal(game.state("bob").players.find(({ id }) => id === "ann")!.done, false);
  write();
  assert.equal(game.phase, "show"); // Nobody has to wait for the clock
  until("vote");
  const [a, b] = authors() as [string, string];
  const others = ids.filter((id) => id !== a && id !== b);
  const seen = game.state(others[0]!);
  assert.equal(seen.duel!.yours, null);
  assert.ok(!("sides" in seen.duel!) && !("tasks" in seen) && seen.players.every((player) => player.done === undefined));

  game.on(a, "vote", [0]);
  game.on(b, "vote", [0]);
  assert.equal(game.state(a).duel!.votes, 0);
  game.on(others[0]!, "vote", [1]);
  game.on(others[0]!, "vote", [0]); // Changed their mind
  game.on(others[1]!, "vote", [0]);
  assert.equal(game.phase, "vote");
  game.on(others[2]!, "vote", [1]);
  assert.equal(game.phase, "reveal");
  const [one, two] = game.state("").duel!.sides!;
  assert.deepEqual([one.author.id, one.points, two.author.id, two.points], [a, 670, b, 330]);
  assert.deepEqual(one.voters.map(({ id }) => id), others.slice(0, 2));
  assert.equal(score(a), 670);
});

test("all votes bring a bonus, and ready-made answers half", (t) => {
  const { game, until, write, ids, authors } = setup(t, 5);
  until("write");
  for (const id of ids) {
    game.on(id, "stock", [0]);
    assert.ok(CONTENT.en.STOCK.includes(game.state(id).tasks![0]!.answer!));
    game.on(id, "answer", [0, "Too late to change it"]);
  }
  write();
  for (let duel = 0; duel < 5; duel++) {
    until("vote");
    const by = authors();
    for (const id of ids) if (!by.includes(id)) game.on(id, "vote", [0]);
    const [winner, loser] = game.state("").duel!.sides!;
    assert.equal(winner.points, winner.kind === "stock" ? 630 : 1250); // Points are in tens
    assert.ok(winner.sweep && loser.points === 0);
    until("show", "scores");
  }
});

test("the same answer twice is a jinx without a vote", (t) => {
  const { game, until, write, score } = setup(t, 4);
  until("write");
  write(undefined, (_, task) => (task ? "Beans!" : "beans"));
  until("reveal");
  const { jinx, sides } = game.state("").duel!;
  assert.ok(jinx && sides!.every(({ points }) => points === 0));
  until("scores");
  assert.equal(score("ann"), 0);
});

test("a draft counts when the time is over, and our answer stands in for a missing one", (t) => {
  const { game, until, authors, ids } = setup(t, 3);
  until("write");
  const drafted = game.state("ann").tasks![0]!.prompt;
  game.on("ann", "draft", [0, "  half a\nthou"]);
  game.on("bob", "answer", [0, "x".repeat(MAX_ANSWER + 20)]);
  game.on("bob", "answer", [1, "Bob"]);
  assert.equal(game.state("ann").tasks![0]!.draft, "  half a\nthou"); // Survives a reload
  assert.ok(!JSON.stringify(game.state("bob")).includes("half a"));
  let duels = 0;
  until("vote");
  while (game.phase !== "scores") {
    duels += 1;
    const { duel } = game.state("");
    assert.ok(duel!.answers.every((answer) => answer && answer.length <= MAX_ANSWER));
    if (duel!.prompt === drafted) assert.ok(duel!.answers.includes("half a thou"));
    const by = authors();
    for (const id of ids) if (!by.includes(id)) game.on(id, "vote", [duel!.answers.findIndex((_, side) => by[side] === undefined)]);
    until("reveal");
    for (const side of game.state("").duel!.sides!) if (side.kind === "missed") assert.equal(side.points, 0);
    until("vote", "scores");
  }
  assert.ok(duels >= 2 && duels <= 3);
});

test("medals decide the last round, but not your own", (t) => {
  const { game, until, write, ids, score, wins, over } = setup(t, 4, { rounds: 1 });
  until("write");
  write();
  until("intro");
  until("write");
  assert.deepEqual(ids.map((id) => game.state(id).tasks!.length), [1, 1, 1, 1]);
  assert.equal(new Set(ids.map((id) => game.state(id).tasks![0]!.prompt)).size, 1);
  write();
  assert.equal(game.phase, "medals");
  assert.ok(!("places" in game.state("ann").finale!));
  const place = (id: string) => game.state(id).finale!.yours!;
  assert.equal(new Set(ids.map(place)).size, 4);
  game.on("ann", "medals", [[place("ann")]]);
  game.on("ann", "medals", [[place("bob"), place("bob")]]);
  assert.deepEqual(game.state("ann").finale!.picks, []);
  game.on("ann", "medals", [[place("bob"), place("cem"), place("dora")]]);
  game.on("bob", "medals", [[place("ann"), place("cem"), place("dora")]]);
  game.on("cem", "medals", [[place("bob"), place("ann"), place("dora")]]);
  assert.equal(game.phase, "medals");
  game.on("dora", "medals", [[place("bob"), place("ann"), place("cem")]]);
  assert.equal(game.phase, "podium");
  const best = game.state("").finale!.places![0]!;
  assert.deepEqual([best.author.id, best.medals, best.points], ["bob", [3, 0, 0], 4000]);
  assert.equal(score("bob"), 4000);
  until("end");
  const end = game.state("ann");
  assert.deepEqual([end.winners, end.best![0]!.text], [["bob"], "bob 0"]);
  assert.deepEqual(wins, { bob: 1 });
  t.mock.timers.tick(TIMING.end);
  assert.equal(over(), 1);
});

test("people can come late, go away, leave and return", (t) => {
  const { game, until, pass, write, ids, sent, score } = setup(t, 5);
  until("write");
  game.join(person("Zoe"), true);
  assert.deepEqual(game.state("zoe").tasks, []);
  game.setOnline("ann", false);
  write(ids.filter((id) => id !== "ann"));
  assert.equal(game.phase, "write"); // A reload must not cost anyone their answer
  pass(TIMING.away);
  assert.equal(game.phase, "show");
  sent.length = 0;
  game.setOnline("ann", true);
  assert.ok(sent.some(({ id, data }) => id === "ann" && data.duel));
  until("vote");
  game.on("zoe", "vote", [0]);
  assert.equal(game.state("zoe").duel!.votes, 1);

  // Whoever leaves has their answers still shown, and gets the points back when they return
  until("scores");
  const before = score("bob");
  game.leave("bob");
  game.join(person("Bob"), true);
  assert.equal(score("bob"), before);
  until("write");
  assert.equal(game.state("zoe").tasks!.length, 2);
});

test("with fewer than three people the game ends", (t) => {
  const { game, until, over } = setup(t, 3);
  until("write");
  game.leave("cem");
  assert.equal(game.phase, "end");
  assert.deepEqual(game.state("ann").winners, []);
  t.mock.timers.tick(TIMING.end);
  assert.equal(over(), 1);
});

test("a game nobody plays any more ends by itself", (t) => {
  const { game, until, ids, over } = setup(t, 4);
  for (const id of ids) game.setOnline(id, false);
  until("end");
  t.mock.timers.tick(TIMING.end);
  assert.equal(over(), 1);
});

for (const count of [10, 24]) {
  test(`with the usual settings ${count} people are done in 15 minutes even if everyone uses all the time`, (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const people = Array.from({ length: count }, (_, i) => person(`P${i}`));
    const game = new Game({
      people, language: "de", settings: defaultPunchline(), timing: TIMING, seen: new Set(),
      wins: () => 0, won() {}, ended() {}, send() {},
    });
    t.after(() => game.close());
    for (const { id } of people) game.setOnline(id, true);
    let ms = 0;
    for (; game.phase !== "end"; ms += 100) {
      if (game.phase === "write") for (const { id } of people) game.state(id).tasks!.forEach((_, task) => game.on(id, "draft", [task, `${id} ${task}`]));
      t.mock.timers.tick(100);
    }
    assert.ok(ms > 8 * 60_000 && ms < 15 * 60_000, `${ms / 60_000} minutes`);
  });
}

test("prompts do not repeat in a room until all were used, and own ones come first enough", () => {
  const seen = new Set<string>();
  const total = CONTENT.de.PROMPTS.length;
  const dealt = new Set<string>();
  for (let i = 0; i < total; i++) dealt.add(new Deck("de", [], false, seen).prompt());
  assert.equal(dealt.size, total);
  assert.ok(dealt.has(new Deck("de", [], false, seen).prompt()));

  const own = ["One", "Two", "Three"];
  const only = new Deck("en", own, true, new Set());
  assert.deepEqual([only.prompt(), only.prompt(), only.final()].sort(), [...own].sort());
  assert.ok(CONTENT.en.PROMPTS.includes(only.prompt())); // Used up within one game
  const mixed = new Deck("en", own, false, new Set());
  const some = Array.from({ length: 40 }, mixed.prompt);
  assert.ok(own.every((prompt) => some.filter((one) => one === prompt).length === 1));
});

test("there is enough to laugh about in both languages", () => {
  for (const { PROMPTS, FINALS, STOCK } of Object.values(CONTENT)) {
    assert.ok(PROMPTS.length >= 250 && FINALS.length >= 40 && STOCK.length >= 80);
    for (const list of [PROMPTS, FINALS, STOCK]) assert.equal(new Set(list.map((text) => text.toLowerCase())).size, list.length);
    assert.ok(STOCK.every((text) => text.length <= MAX_ANSWER));
  }
});

test("Punchline's settings: own prompts are cleaned and stay with the host", () => {
  const settings = defaultPunchline();
  assert.equal(changePunchline(settings, { ownPrompts: " Ben   is _____ \n\nben is ___\nWhy?\n" }), undefined);
  assert.equal(settings.ownPrompts, "Ben is ___\nWhy?");
  assert.match(changePunchline(settings, { ownPrompts: "x".repeat(121) })!, /120/);
  for (const bad of [{ rounds: 4 }, { answerSeconds: 1 }, { memory: "x" }, { other: 1 }]) assert.ok(changePunchline(settings, bad));
  const guest = module.view!(settings, false);
  assert.ok(!JSON.stringify(guest).includes("Ben") && !("memory" in guest));
  assert.deepEqual([(guest as any).ownPromptCount, (module.view!(settings, true) as any).ownPrompts], [2, settings.ownPrompts]);

  const people = NAMES.slice(0, 3).map(person);
  assert.equal(module.check!(people, settings, new Map()), undefined);
  changePunchline(settings, { ownPromptsOnly: true });
  assert.match(module.check!(people, settings, new Map())!, /7 own prompts, and you have 2/);
});

test("Punchline over real sockets", async (t) => {
  const server = http.createServer();
  const sessions = { read: (req: http.IncomingMessage) => person(String(req.headers["x-player"])) } as unknown as Sessions;
  const games = attachGame(module, server, sessions, { ended() {} });
  const sockets: Socket[] = [];
  t.after(() => {
    for (const socket of sockets) socket.disconnect();
    games.close();
    server.close();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  assert.equal(games.start("ROOM", NAMES.slice(0, 2).map(person), "ann", "de", defaultPunchline(), new Map()), "Punchline needs at least 3 players.");
  assert.equal(games.start("ROOM", NAMES.slice(0, 3).map(person), "ann", "de", defaultPunchline(), new Map()), undefined);
  const socket = io(base, { path: "/punchline/socket.io", transports: ["websocket"], extraHeaders: { "x-player": "Ann", origin: base } });
  sockets.push(socket);
  const state = await new Promise<State>((resolve) => socket.once("state", resolve));
  assert.deepEqual([state.you, state.phase, state.language, state.players.length], ["ann", "intro", "de", 3]);
  assert.ok(state.left > 0 && state.left <= state.total);
});
