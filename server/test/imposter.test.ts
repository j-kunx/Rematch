import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { io } from "socket.io-client";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import Game, { drawOrder, tally } from "../src/imposter/game.ts";
import { isRight, says, tooClose } from "../src/imposter/match.ts";
import type { State } from "../src/imposter/protocol.ts";
import { changeImposter, checkImposter, defaultImposter, imposterCount, viewImposter, type ImposterSettings } from "../src/imposter/settings.ts";
import { CATEGORIES, WORDS } from "../src/imposter/words.ts";
import type { Person } from "../src/rooms.ts";
import { fold } from "../src/wordhints/hints.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
const NAMES = ["Ann", "Bob", "Cem", "Dia", "Eli", "Fay", "Gus", "Hal"];

/** A game under a fake clock. */
function setup(t: TestContext, names: string[], change: Partial<ImposterSettings> = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const settings = { ...defaultImposter(), ownWords: "Lighthouse / Windmill", ownWordsOnly: true, rounds: 1, ...change };
  const game = new Game({
    people: names.map(person), host: names[0]!.toLowerCase(), language: "en", settings, teams: new Map(),
    wins: (id) => wins[id] ?? 0, won: (id) => (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  });
  t.after(() => game.close());
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  // In small steps, because timers that begin during a jump would start at its end
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const see = (id = "") => game.state(id);
  const ids = () => see().players.filter((p) => p.plays).map((p) => p.id);
  /** Tests look at everyone's word to find out who it is: the imposters are fewer. */
  const imposters = () => {
    const words = ids().map((id) => see(id).word);
    return ids().filter((_, i) => words.filter((word) => word === words[i]).length < words.length / 2);
  };
  const everyone = (event: string, ...args: any[]) => ids().forEach((id) => game.on(id, event, args));
  const hintAll = () => {
    while (see().phase === "hint") game.on(see().turn!, "hint", [`${see().turn}${see().hintRound}qx`]);
  };
  const toVote = () => {
    everyone("ready");
    hintAll();
    everyone("ready");
    assert.equal(see().phase, "vote");
  };
  const last = (event: string) => sent.filter((m) => m.event === event).at(-1);
  return { game, sent, pass, see, ids, imposters, everyone, hintAll, toVote, wins, over: () => over, last };
}

test("there are plenty of words, and no word comes up twice in a language", () => {
  for (const language of ["en", "de"] as const) {
    const all = CATEGORIES.flatMap((id) => WORDS[language][id]);
    assert.ok(all.length >= 350, `${language}: ${all.length}`);
    const words = all.flatMap(({ word, similar }) => [word, similar!]);
    assert.ok(words.every((word) => word && word.length <= 40));
    assert.equal(new Set(words.map((word) => fold(word, language))).size, words.length);
    for (const { word, similar } of all) assert.ok(!tooClose(word, similar!, language), `${word} / ${similar}`);
  }
});

test("hints may not repeat the word, and guesses may have small mistakes", () => {
  for (const [hint, word] of [["light", "Lighthouse"], ["LIGHTHOUSES", "Lighthouse"], ["swimming", "Swimmer"], ["zoos", "Zoo"], ["old potter", "Harry Potter"]]) {
    assert.ok(tooClose(hint!, word!, "en"), hint);
  }
  assert.ok(tooClose("Bäume", "Baum", "de") && tooClose("Haustür", "Haus", "de"));
  for (const [hint, word] of [["sea", "Lighthouse"], ["water", "Swimmer"], ["animals", "Zoo"]]) assert.ok(!tooClose(hint!, word!, "en"), hint);

  assert.ok(isRight("the light house", "Lighthouse", undefined, "en"));
  assert.ok(isRight("Lihgthouse", "Lighthouse", undefined, "en"));
  assert.ok(isRight("Bäume", "Baum", undefined, "de") && isRight("ein Koenig", "König", undefined, "de"));
  assert.ok(!isRight("Windmill", "Lighthouse", "Windmill", "en"));
  assert.ok(!isRight("Tatze", "Katze", "Tatze", "de"), "the similar word is never a typing mistake");
  assert.ok(!isRight("Dog", "Hog", undefined, "en"));

  assert.ok(says("is it a lighthouse?", "Lighthouse", "en"));
  assert.ok(!says("that light was odd", "Lighthouse", "en"));
});

test("a clueless imposter gets no word, and nobody else learns who it is", (t) => {
  const { see, ids, imposters, sent } = setup(t, NAMES.slice(0, 5));
  const [liar] = imposters();
  assert.equal(imposters().length, 1);
  assert.ok(!("word" in see(liar)));
  assert.equal(see(liar).imposter, true);
  assert.equal(see(liar).category, "own");
  for (const id of ids()) {
    if (id === liar) continue;
    assert.ok(["Lighthouse", "Windmill"].includes(see(id).word!));
    assert.ok(!("imposter" in see(id)));
  }
  for (const { id, data } of sent) if (id === liar) assert.doesNotMatch(JSON.stringify(data), /lighthouse|windmill/i);
});

test("the category can be kept from the imposter", (t) => {
  const { see, ids, imposters } = setup(t, NAMES.slice(0, 4), { category: false });
  const [liar] = imposters();
  assert.ok(!("category" in see(liar)));
  assert.ok(ids().every((id) => id === liar || see(id).category === "own"));
});

test("undercover: until the vote, only the word itself differs, also in what gets refused", (t) => {
  const { game, see, ids, imposters, last, everyone } = setup(t, NAMES.slice(0, 5), { mode: "undercover" });
  const [liar] = imposters() as [string];
  const honest = ids().find((id) => id !== liar)!;
  assert.notEqual(see(liar).word, see(honest).word);
  const same = () => assert.deepEqual({ ...see(liar), you: "", word: "" }, { ...see(honest), you: "", word: "" });
  same();
  everyone("ready");
  same();
  while (see().turn !== liar) game.on(see().turn!, "hint", [`${see().turn}qx`]);
  // Their own word is refused. The others' word is not, because that would tell them.
  game.on(liar, "hint", [see(liar).word]);
  assert.deepEqual([last("refused")!.id, last("refused")!.data], [liar, { reason: "word" }]);
  assert.equal(see().turn, liar);
  game.on(liar, "hint", [see(honest).word]);
  assert.notEqual(see().turn, liar);
  same();
});

test("hints go around in turn, are seen by all, and nobody can hold up the game", (t) => {
  const { game, see, ids, pass, everyone, last } = setup(t, NAMES.slice(0, 4));
  everyone("ready");
  assert.equal(see().phase, "hint");
  const [first, second, third] = ids() as [string, string, string];
  assert.equal(see().turn, first);
  game.on(second, "hint", ["early"]);
  assert.deepEqual(see().players.map((p) => p.hints), [[], [], [], []]);
  game.on(first, "hint", ["two words"]);
  assert.equal(last("refused")!.data.reason, "many");
  game.on(first, "hint", [" round "]);
  assert.deepEqual(see("dia").players[0]!.hints, ["round"]);
  game.on(second, "hint", ["Round"]);
  assert.equal(last("refused")!.data.reason, "given");
  pass(45_000);
  assert.deepEqual(see().players[1]!.hints, [null]);
  assert.equal(see().turn, third);
  game.setOnline(third, false);
  pass(12_000);
  assert.equal(see().turn, ids()[3], "nobody waits for someone who is away");
  pass(45_000 * 4);
  assert.equal(see().phase, "talk");
  assert.ok(see().players.every((p) => p.hints.length === 2));
  pass(90_000);
  assert.equal(see().phase, "vote");
  pass(45_000 + 6000);
  assert.equal(see().phase, "reveal", "without votes nobody is caught");
  assert.deepEqual(Object.values(see().result!.points), [3]);
});

test("aloud: everyone only presses a button", (t) => {
  const { game, see, ids, everyone, sent } = setup(t, NAMES.slice(0, 3), { aloud: true, hintRounds: 1 });
  everyone("ready");
  game.on(ids()[0]!, "hint", ["round"]);
  assert.equal(see().turn, ids()[0]);
  for (const id of ids()) game.on(id, "done", []);
  assert.equal(see().phase, "talk");
  game.on("ann", "chat", ["hello"]);
  assert.ok(!sent.some((m) => m.event === "chat"));
});

test("votes stay secret until all are in, and a caught imposter can still guess the word", (t) => {
  const { game, see, ids, imposters, toVote, sent, wins, pass, over } = setup(t, NAMES.slice(0, 5));
  toVote();
  const [liar] = imposters() as [string];
  const [a, b, c, d] = ids().filter((id) => id !== liar) as [string, string, string, string];
  const word = see(a).word!;
  game.on(a, "vote", [[a]]);
  game.on(a, "vote", [["nobody"]]);
  game.on(a, "vote", [[liar, b]]);
  assert.ok(see().players.every((p) => !p.done), "not for yourself, for strangers, or for too many");
  for (const id of [a, b, c]) game.on(id, "vote", [[liar]]);
  game.on(a, "vote", [[b]]);
  assert.deepEqual(see(a).mine, [liar]);
  assert.ok(!("mine" in see(d)) && !("votes" in see(d)));
  game.on(d, "vote", [[a]]);
  game.on(liar, "vote", [[a]]);
  assert.equal(see().phase, "tally");
  assert.deepEqual(see().accused, [liar]);
  assert.deepEqual(see().votes![d], [a]);
  pass(6000);
  assert.equal(see().phase, "guess");
  assert.deepEqual(see().exposed, [liar]);
  game.on(a, "guess", ["x"]);
  game.on(a, "chat", ["psst"]);
  assert.ok(!sent.some((m) => m.event === "chat"), "nobody can help");
  assert.ok(!sent.some((m) => m.id === liar && m.event === "state" && JSON.stringify(m.data).includes(word)));
  game.on(liar, "guess", [word.toLowerCase()]);
  const { result } = see();
  assert.equal(result!.word, word);
  assert.deepEqual(result!.imposters.map(({ id, caught, guess }) => [id, caught, guess!.right]), [[liar, true, true]]);
  assert.deepEqual(result!.points, { [liar]: 2, [a]: 1, [b]: 1, [c]: 1 });
  pass(25_000);
  assert.equal(see().phase, "end");
  assert.deepEqual(see().winners, [liar]);
  assert.deepEqual(wins, { [liar]: 1 });
  pass(11_000);
  assert.equal(over(), 1);
});

test("a wrong guess gives the group its points, and equal scores share the win", (t) => {
  const { game, see, ids, imposters, toVote, wins, pass, everyone } = setup(t, NAMES.slice(0, 4));
  toVote();
  const [liar] = imposters() as [string];
  const honest = ids().filter((id) => id !== liar);
  for (const id of honest) game.on(id, "vote", [[liar]]);
  game.on(liar, "vote", [[honest[0]]]);
  pass(6000);
  game.on(liar, "guess", ["Something"]);
  assert.deepEqual(see().result!.points, Object.fromEntries(ids().filter((id) => id !== liar).map((id) => [id, 3])));
  everyone("ready");
  assert.deepEqual(wins, Object.fromEntries(honest.map((id) => [id, 1])));
});

test("a tie leads to one run-off, and then nobody is caught", (t) => {
  const { game, see, ids, imposters, toVote, pass } = setup(t, NAMES.slice(0, 4));
  toVote();
  const [liar] = imposters() as [string];
  const [a, b, c, d] = ids() as [string, string, string, string];
  const split = () => {
    for (const [id, other] of [[a, b], [b, a], [c, a], [d, b]] as const) game.on(id, "vote", [[other]]);
  };
  split();
  assert.deepEqual(see().accused, []);
  assert.deepEqual(new Set(see().tied), new Set([a, b]));
  pass(6000);
  assert.deepEqual([see().phase, see().runoff], ["vote", true]);
  game.on(a, "vote", [[c]]);
  assert.ok(!see().players.some((p) => p.done), "only the tied ones can be picked");
  split();
  pass(6000);
  assert.equal(see().phase, "reveal");
  assert.equal(see().result!.points[liar], 3);
});

test("counting votes", () => {
  assert.deepEqual(tally([], 1), { accused: [], tied: [], open: 0 });
  assert.deepEqual(tally([["a", "b"], ["a", "c"], ["b", "a"]], 2), { accused: ["a", "b"], tied: [], open: 0 });
  assert.deepEqual(tally([["a", "b"], ["a", "c"]], 2), { accused: ["a"], tied: ["b", "c"], open: 1 });
});

test("two imposters among seven are judged one by one", (t) => {
  const { game, see, ids, imposters, toVote, pass } = setup(t, NAMES.slice(0, 7));
  assert.equal(see().imposters, 2);
  toVote();
  assert.equal(see().picks, 2);
  const [one, two] = imposters() as [string, string];
  const [a, b] = ids().filter((id) => id !== one && id !== two) as [string, string];
  for (const id of ids()) game.on(id, "vote", [[id === one ? b : one, id === a ? b : a]]);
  assert.deepEqual(new Set(see().accused), new Set([one, a]));
  pass(6000);
  assert.deepEqual(see(two).exposed, [one], "the other one is not given away");
  pass(30_000);
  const { points, imposters: shown } = see().result!;
  assert.deepEqual([points[one], points[two], points[a]], [undefined, 3, 3]);
  assert.equal(shown.length, 2);
});

test("leaving: an imposter ends the round without points, others only if too few are left", (t) => {
  const { game, see, ids, imposters, everyone, pass, over, hintAll } = setup(t, NAMES.slice(0, 5), { ownWordsOnly: false, rounds: 3 });
  everyone("ready");
  const [liar] = imposters() as [string];
  const turn = see().turn!;
  game.leave(turn === liar ? ids()[1]! : turn);
  assert.equal(see().phase, "hint");
  assert.ok(see().turn && see().turn !== (turn === liar ? undefined : turn), "the next one is up");
  game.leave(liar);
  assert.equal(see().phase, "reveal");
  assert.deepEqual([see().result!.reason, see().result!.imposters[0]!.id, see().result!.points], ["left", liar, {}]);

  // They come back while the next round runs, and only watch it.
  everyone("ready");
  assert.deepEqual([see().round, see().phase], [2, "deal"]);
  game.join(person(liar), true);
  game.setOnline(liar, true);
  assert.ok(!["word", "category", "imposter"].some((key) => key in see(liar)));
  assert.equal(see(liar).players.at(-1)!.plays, false);
  everyone("ready");
  hintAll();
  const [next] = imposters();
  game.leave(ids().find((id) => id !== next)!);
  assert.equal(see().result!.reason, "few");
  pass(25_000);
  assert.equal(see().round, 3, "with the one who came back there are three again");
  game.leave(liar);
  pass(25_000 + 11_000);
  assert.equal(over(), 1);
});

test("a caught imposter who runs away does not save their skin", (t) => {
  const { game, see, ids, imposters, toVote, pass } = setup(t, NAMES.slice(0, 4));
  toVote();
  const [liar] = imposters() as [string];
  const other = ids().find((id) => id !== liar)!;
  for (const id of ids()) game.on(id, "vote", [[id === liar ? other : liar]]);
  pass(6000);
  game.leave(liar);
  assert.equal(see().phase, "reveal");
  assert.equal(see().result!.points[other], 3);
});

test("chat does not take your own word, and reconnecting brings everything back", (t) => {
  const { game, see, ids, imposters, everyone, hintAll, last } = setup(t, NAMES.slice(0, 4));
  game.on("ann", "chat", ["too early"]);
  everyone("ready");
  hintAll();
  const [liar] = imposters() as [string];
  const honest = ids().find((id) => id !== liar)!;
  game.on(honest, "chat", [`I say ${see(honest).word}!`]);
  assert.equal(last("refused")!.data.reason, "chat");
  assert.equal(last("chat"), undefined);
  game.on(honest, "chat", ["  hmm\n "]);
  assert.equal(last("chat")!.data[0].text, "hmm");
  game.setOnline(liar, false);
  game.setOnline(liar, true);
  assert.deepEqual(last("chats")!.data.map((line: any) => line.text), ["hmm"]);
  assert.equal((last("state")!.data as State).phase, "talk");
});

test("imposters begin less often, but they do", () => {
  const rolls = [0, 1, 2].flatMap((a) => [0, 1, 2].flatMap((b) => [0, 1, 2].map((c) => [a, b, c])));
  const firsts = rolls.map((roll) => drawOrder(["a", "b", "c"], new Set(["a"]), () => roll.shift()!)[0]);
  const share = firsts.filter((id) => id === "a").length / firsts.length;
  assert.ok(share > 0.1 && share < 0.25, String(share));
  assert.deepEqual(drawOrder(["a", "b", "c"], new Set(), () => 1), ["b", "c", "a"]);
});

test("settings", () => {
  const settings = defaultImposter();
  for (const bad of [{ mode: "x" }, { rounds: 0 }, { categories: [] }, { extra: 1 }, { imposters: 3 }, { ownWords: "x".repeat(41) }]) {
    assert.ok(changeImposter(settings, bad), JSON.stringify(bad));
  }
  assert.deepEqual(settings, defaultImposter());
  assert.equal(changeImposter(settings, { ownWords: " Uncle  Bob, Kebab/Gyros;kebab\n/ \nTea / tea", categories: ["sport", "food", "food"] }), undefined);
  assert.equal(settings.ownWords, "Uncle Bob\nKebab / Gyros\nTea");
  assert.deepEqual(settings.categories, ["food", "sport"]);
  const guest = viewImposter(settings, false) as any;
  assert.ok(!("ownWords" in guest));
  assert.deepEqual([guest.ownWordCount, guest.ownPairCount], [3, 1]);
  assert.equal((viewImposter(settings, true) as any).ownWords, settings.ownWords);

  assert.equal(checkImposter(3, settings), undefined);
  assert.match(checkImposter(6, { ...settings, imposters: 2 })!, /7/);
  assert.match(checkImposter(5, { ...settings, ownWordsOnly: true })!, /You have 3/);
  assert.match(checkImposter(5, { ...settings, ownWordsOnly: true, rounds: 2, mode: "undercover" })!, /You have 1/);
  assert.equal(checkImposter(5, { ...settings, ownWordsOnly: true, rounds: 3 }), undefined);
  assert.deepEqual([3, 6, 7, 12, 13, 24].map((n) => imposterCount(0, n)), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual([imposterCount(1, 20), imposterCount(2, 6), imposterCount(2, 20)], [1, 1, 2]);
});

test("over real sockets, every page gets its own view", { timeout: 9000 }, async (t) => {
  const app = createApp(loadConfig({ SITE_PASSWORD: "correct horse", SESSION_SECRET: "s".repeat(32) }));
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  t.after(() => {
    app.rooms.close();
    const { geobingo, scribble, beatguess, fuse, wordhints, luegen, poker, golf, geoduel, more } = app;
    for (const game of [geobingo, scribble, beatguess, fuse, wordhints, luegen, poker, golf, geoduel, ...Object.values(more)]) game.close();
    app.server.closeAllConnections();
    app.server.close();
  });
  const people = await Promise.all(["Ann", "Bob", "Cem"].map(async (name) => {
    const res = await fetch(`${base}/api/login`, {
      method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name, password: "correct horse" }),
    });
    const cookie = res.headers.get("set-cookie")!.split(";")[0]!;
    const { id } = app.sessions.read({ headers: { cookie } } as any)!;
    return { id, name, avatar: [0, 0, 0, 0], cookie };
  }));
  assert.equal(app.more.imposter.start("ABCD", people, people[0]!.id, "de", defaultImposter(), new Map()), undefined);
  const states = await Promise.all(people.map(async ({ cookie }) => {
    const socket = io(base, { path: "/imposter/socket.io", transports: ["websocket"], forceNew: true, extraHeaders: { cookie, origin: base } });
    t.after(() => socket.close());
    const [state] = await once(socket as any, "state");
    return state as State;
  }));
  assert.equal(states.filter((state) => state.word).length, 2);
  assert.equal(states.filter((state) => state.imposter).length, 1);
  assert.ok(states.every((state) => state.language === "de" && state.category));
});
