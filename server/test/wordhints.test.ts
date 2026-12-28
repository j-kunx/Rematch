import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { Person } from "../src/rooms.ts";
import Game, { PLOTS } from "../src/wordhints/game.ts";
import { clash, isOneWord } from "../src/wordhints/hints.ts";
import type { Crew, Find, State } from "../src/wordhints/protocol.ts";
import { changeWordhints, defaultWordhints, type WordhintsSettings } from "../src/wordhints/settings.ts";
import { WORDS } from "../src/wordhints/words.ts";

const person = (name: string): Person => ({ id: name, name, avatar: [0, 0, 0, 0] });

function setup(t: TestContext, names: string[], change: Partial<WordhintsSettings> = {}, begin = true) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const refused: any[] = [];
  const points: string[] = [];
  const used = new Set<string>();
  const game = new Game(names.map(person), names[0]!, "de", { ...defaultWordhints(), ...change }, {
    words: WORDS.de, used, wins: [0, 0], won: (ids) => points.push(...ids),
    send: (id, event, data) => void (event === "refused" && refused.push({ id, ...(data as object) })),
  });
  for (const name of names) game.setOnline(name, true);
  t.after(() => game.close());
  const state = (you = "") => game.state(you);
  const who = (crew: Crew, role: string) => state().players.find((p) => p.crew === crew && p.role === role)?.id ?? "";
  const scout = () => who(state().crew, "scout");
  const digger = () => who(state().crew, "digger");
  const hint = (count: number | null) => game.hint(scout(), "Qwxyz", count);
  /** Digs up something of this kind that is still buried. */
  const dig = (find: Find) => {
    const scouts = state(scout());
    game.dig(digger(), scouts.plots.findIndex((plot) => !plot.dug && plot.find === find), scouts.step);
  };
  if (begin) game.begin(names[0]!);
  return { game, state, scout, digger, hint, dig, refused, points, used, who };
}
const FOUR = ["a", "b", "c", "d"];
const count = (state: State, find: Find) => state.plots.filter((plot) => plot.find === find).length;

test("a field has the right finds, and only scouts see them", (t) => {
  const { state, scout, digger } = setup(t, FOUR, { nests: 2 });
  const seen = state(scout());
  const { crew } = seen;
  assert.equal(new Set(seen.plots.map((plot) => plot.word)).size, PLOTS);
  assert.deepEqual([count(seen, crew), count(seen, crew ? 0 : 1), count(seen, "nest"), count(seen, "earth")], [9, 8, 2, 6]);
  for (const you of [digger(), "", "stranger"]) assert.ok(!JSON.stringify(state(you)).includes('"find"'), you);
});

test("a hint allows one more dig than its number, and the turn changes after a miss", (t) => {
  const { state, hint, dig, game, digger, scout } = setup(t, FOUR);
  const { crew } = state();
  game.hint(digger(), "Qwxyz", 1);
  assert.equal(state().phase, "hint", "diggers give no hints");
  hint(1);
  assert.equal(state().digs, 2);
  game.pass(digger(), state().step);
  assert.equal(state().crew, crew, "they have to dig at least once");
  const { step } = state();
  game.dig(scout(), 0, step);
  assert.equal(state().step, step, "scouts do not dig");
  dig(crew);
  assert.equal(state().phase, "dig");
  const at = state().plots.findIndex((plot) => !plot.dug);
  game.dig(digger(), at, step);
  assert.equal(state().plots[at]!.dug, false, "a late click does nothing");
  dig(crew);
  assert.equal(state().crew, crew ? 0 : 1);
  hint(0);
  assert.equal(state().digs, null);
  dig("earth");
  assert.equal(state().crew, crew);
  hint(3);
  dig(crew);
  game.pass(digger(), state().step);
  assert.notEqual(state().crew, crew);
});

test("the nest loses, all finds win, also when the others dig up the last one", (t) => {
  const { state, hint, dig, points, game, who } = setup(t, FOUR);
  const first = state().crew;
  hint(1);
  dig("nest");
  assert.equal(state().winner, first ? 0 : 1);
  assert.equal(state().reason, "nest");
  assert.deepEqual(points.sort(), [who(state().winner!, "scout"), who(state().winner!, "digger")].sort());
  assert.equal(count(state(), "nest"), 1, "everyone sees the field now");

  game.begin("b");
  assert.equal(state().phase, "over", "only the host goes on");
  game.begin("a");
  game.begin("a");
  const crew = state().crew;
  hint(null);
  for (let i = 0; i < 8; i++) dig(crew);
  dig("earth");
  hint(1);
  dig(crew);
  assert.equal(state().winner, crew);
  assert.equal(state().reason, "all");
});

test("one crew plays against the clock of a rival that finds something every turn", (t) => {
  const { state, hint, dig } = setup(t, ["a", "b", "c"]);
  assert.equal(state().solo, 0);
  assert.deepEqual(state().left, [9, 8]);
  for (let i = 1; i <= 8; i++) {
    hint(1);
    dig("earth");
    if (i < 8) assert.deepEqual([state().crew, state().left[1]], [0, 8 - i]);
    if (state().phase === "over" || count(state("a"), "earth") === 0) break;
    if (i === 7) break;
  }
  hint(1);
  dig(0);
  dig(0);
  assert.equal(state().winner, 1);
});

test("time runs out for hints and digs", (t) => {
  const { state, hint } = setup(t, FOUR, { seconds: 60 });
  const { crew } = state();
  t.mock.timers.tick(59_000);
  assert.equal(state().time, 1000);
  t.mock.timers.tick(1000);
  assert.notEqual(state().crew, crew);
  hint(2);
  assert.equal(state().time, 60_000);
  t.mock.timers.tick(60_000);
  assert.deepEqual([state().crew, state().phase], [crew, "hint"]);
});

test("places: scouts cannot turn into diggers, and an empty chair can be taken", (t) => {
  const { game, state, scout, digger } = setup(t, FOUR);
  const { crew } = state();
  const [old, next] = [scout(), digger()];
  game.seat(old, crew, "digger");
  game.seat(next, crew, "scout");
  assert.equal(scout(), old);
  game.setOnline(old, false);
  game.seat(next, crew, "scout");
  assert.equal(scout(), next);
  game.setOnline(old, true);
  game.seat(old, crew, "digger");
  game.seat(old, crew ? 0 : 1, "digger");
  assert.equal(state(old).players.find((p) => p.id === old)!.crew, null, "knows too much");
  assert.ok(!JSON.stringify(state(old)).includes('"find"'));
  game.join(person("late"), true);
  game.seat("late", crew, "digger");
  assert.equal(digger(), "late");
});

test("a round only begins with complete crews", (t) => {
  const { game, state } = setup(t, FOUR, {}, false);
  const them = state().players.filter((p) => p.crew === 1);
  game.seat(them[0]!.id, null, "digger");
  assert.ok(state().missing);
  game.begin("a");
  assert.equal(state().phase, "seats");
  game.seat(them[1]!.id, null, "digger");
  assert.equal(state().missing, undefined);
  game.begin("a");
  assert.equal(state().solo, 0);
});

test("words do not come back too soon, and own words are mixed in", (t) => {
  const own = Array.from({ length: 12 }, (_, i) => `Eigen${"abcdefghijkl"[i]}`);
  const { game, state, used, hint, dig } = setup(t, FOUR, { ownWords: own.join(", ") });
  const words = () => state().plots.map((plot) => plot.word);
  const first = words();
  assert.equal(first.filter((word) => own.includes(word)).length, 10);
  hint(1);
  dig("nest");
  game.begin("a");
  game.begin("a");
  assert.equal(words().filter((word) => first.includes(word)).length, 0);
  assert.equal(used.size, 50);
});

test("a room that used up all words gets them again", (t) => {
  const ownWords = Array.from({ length: 26 }, (_, i) => `W${String.fromCharCode(97 + i)}`).join(", ");
  const { game, state, hint, dig } = setup(t, FOUR, { ownWords, ownWordsOnly: true });
  for (let i = 0; i < 4; i++) {
    assert.equal(new Set(state().plots.map((plot) => plot.word)).size, PLOTS);
    hint(1);
    dig("nest");
    game.begin("a");
    game.begin("a");
  }
});

test("hints may not repeat what is in the field, in both languages", () => {
  for (const [hint, word] of [["Bäume", "Baum"], ["Baeume", "Baum"], ["BAUM", "Baum"], ["Apfelbaum", "Baum"], ["Strausse", "Strauß"], ["Schnee", "Schneemann"], ["Eis", "Eis"], ["Häuser", "Rotes Haus"]]) {
    assert.equal(clash(hint!, [word!], "de"), word, hint);
  }
  for (const [hint, word] of [["Reise", "Eis"], ["Wald", "Baum"], ["Ei", "Reise"]]) assert.equal(clash(hint!, [word!], "de"), undefined, hint);
  assert.equal(clash("Doors", ["Door"], "en"), "Door");
  assert.equal(clash("plant", ["Tree"], "en"), undefined);
  for (const hint of ["Straße", "T-Shirt", "don't", "Müsli", "007"]) assert.ok(isOneWord(hint), hint);
  for (const hint of ["zwei Wörter", "", "!", "a--b", "-a"]) assert.ok(!isOneWord(hint), hint);
});

test("the scout learns why a hint did not count", (t) => {
  const { game, state, scout, refused } = setup(t, FOUR);
  const { word } = state().plots[0]!;
  game.hint(scout(), "zwei Wörter", 2);
  game.hint(scout(), word.toUpperCase(), 2);
  assert.deepEqual(refused, [{ id: scout(), reason: "one" }, { id: scout(), reason: "field", word }]);
  assert.equal(state().phase, "hint");
});

test("both word lists are clean", () => {
  for (const words of Object.values(WORDS)) {
    assert.ok(words.length > 400);
    assert.equal(new Set(words.map((word) => word.toLowerCase())).size, words.length);
    for (const word of words) assert.match(word, /^[A-ZÄÖÜ][a-zäöüß]{1,12}$/);
  }
});

test("settings are checked", () => {
  const settings = defaultWordhints();
  assert.equal(changeWordhints(settings, { seconds: 90, nests: 3, ownWords: "Döner;  Döner\nBeamer" }), undefined);
  assert.equal(settings.ownWords, "Döner, Beamer");
  for (const body of [{ seconds: 5 }, { nests: 0 }, { ownWords: "x".repeat(30) }, { other: 1 }, null]) assert.ok(changeWordhints(settings, body));
});
