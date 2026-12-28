import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { dictionary, type Dictionary } from "../src/fuse/dictionary.ts";
import Game, { TIMING } from "../src/fuse/game.ts";
import { changeFuse, defaultFuse, type FuseSettings } from "../src/fuse/settings.ts";
import type { Person } from "../src/rooms.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
/** Every word that does not begin with "x" exists, and the letters are always "an". */
const ANY: Dictionary = {
  find: (text) => (text.startsWith("x") ? undefined : text.toLowerCase()),
  prompt: () => "an",
  example: () => "banana",
};

/** A game under a fake clock, in which every bomb burns for 10 seconds. */
function setup(t: TestContext, names: string[], change: Partial<FuseSettings> = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: { id: string; event: string; data: any }[] = [];
  const wins: Record<string, number> = {};
  let over = 0;
  const game = new Game(names.map(person), "en", { ...defaultFuse(), ...change }, {
    dictionary: ANY, timing: { ...TIMING, fuse: [10_000, 10_000] },
    wins: (id) => wins[id] ?? 0, won: (id) => (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, event, data) => sent.push({ id, event, data: structuredClone(data) }),
  });
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  // In small steps, because timers that begin during a jump would start at its end
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const holder = () => game.state("").holder!;
  const lives = (id: string) => game.state("").players.find((p) => p.id === id)!.lives;
  const last = (event: string) => sent.filter((m) => m.event === event).at(-1)?.data;
  return { game, sent, pass, holder, lives, last, wins, over: () => over };
}

test("the bomb goes around, and only good words pass it on", (t) => {
  const { game, sent, pass, holder, last } = setup(t, ["Ann", "Bob"]);
  assert.equal(game.phase, "ready");
  pass(4000);
  const first = holder();
  const other = first === "ann" ? "bob" : "ann";
  game.word(other, "banana");
  assert.equal(holder(), first, "not their turn");
  for (const [word, reason] of [["house", "missing"], ["xan", "unknown"]] as const) {
    game.word(first, word);
    assert.deepEqual(last("wrong"), { id: first, text: word, reason });
  }
  game.type(first, "ban");
  assert.equal(game.state(other).typed, "ban");
  game.type(other, "hmm");
  assert.deepEqual(sent.filter((m) => m.event === "typed").map((m) => [m.id, m.data]), [
    [other, { id: first, text: "ban" }], [first, { id: other, text: "hmm" }],
  ], "everyone sees everyone else write");
  assert.equal(game.state(other).typed, "ban");
  game.word(first, "Banana");
  assert.equal(holder(), other);
  assert.equal(game.state("").typed, "");
  game.word(other, "banana");
  assert.equal(last("wrong").reason, "used");
});

test("a late turn still gets its least time, and nobody learns when the bomb goes off", (t) => {
  const { game, pass, holder, lives } = setup(t, ["Ann", "Bob"], { seconds: 5 });
  pass(4000);
  pass(9500);
  game.word(holder(), "banana");
  const loser = holder();
  assert.ok(!/goesOff|endsAt/.test(JSON.stringify(game.state(loser))));
  pass(4900);
  assert.equal(game.phase, "turn");
  pass(100);
  assert.equal(game.phase, "bang");
  assert.equal(lives(loser), 2);
  assert.equal(game.state("").example, "banana");
  pass(3500);
  assert.equal(game.phase, "turn");
  assert.notEqual(holder(), loser);
});

test("the last one standing wins, and then the room gets its turn back", (t) => {
  const { game, pass, holder, wins, over } = setup(t, ["Ann", "Bob", "Cat"], { lives: 1 });
  pass(4000);
  const out = holder();
  pass(10_000 + 3500);
  const second = holder();
  assert.notEqual(second, out);
  pass(10_000 + 3500);
  assert.equal(game.phase, "end");
  const { winner } = game.state("");
  assert.ok(winner && winner !== out && winner !== second);
  assert.deepEqual(wins, { [winner]: 1 });
  assert.equal(over(), 0);
  pass(8000);
  assert.equal(over(), 1);
});

test("long words win back a life, but never more than at the start", (t) => {
  const { game, pass, holder, lives, last } = setup(t, ["Ann", "Bob"], { lives: 2 });
  pass(4000);
  const loser = holder();
  pass(10_000 + 3500);
  game.word(holder(), "an" + "a".repeat(30));
  assert.equal(last("right").life, false, "has all lives");
  game.word(loser, "ban" + "a".repeat(12)); // 10 of 15
  assert.equal(lives(loser), 1);
  game.word(holder(), "can");
  game.word(loser, "dan" + "a".repeat(7));
  assert.equal(last("right").life, true);
  assert.equal(lives(loser), 2);
});

test("people who leave are out, latecomers watch, and a reload changes nothing", (t) => {
  const { game, pass, holder, lives, wins } = setup(t, ["Ann", "Bob", "Cat"]);
  pass(4000);
  const first = holder();
  game.setOnline(first, false);
  pass(5000);
  game.setOnline(first, true);
  assert.equal(lives(first), 3);
  game.join(person("Dan"), true);
  assert.equal(lives("dan"), 0);
  game.leave(first);
  assert.notEqual(holder(), first);
  assert.equal(game.phase, "turn");
  game.join(person(first), true);
  assert.equal(lives(first), 0, "no fresh lives by coming back");
  const next = holder();
  assert.notEqual(next, "dan");
  game.leave(next);
  assert.equal(game.phase, "end");
  assert.equal(Object.keys(wins).length, 1);
});

test("settings are checked", () => {
  const settings = defaultFuse();
  assert.equal(changeFuse(settings, { lives: 5, level: "hard" }), undefined);
  assert.equal(settings.lives, 5);
  for (const body of [{ lives: 0 }, { seconds: 99 }, { level: "x" }, { other: 1 }, null]) assert.ok(changeFuse(settings, body));
});

test("the German dictionary knows everyday words, in every way to type them", () => {
  const words = dictionary("de");
  for (const word of `Haus Häuser Kartoffel gehen ging gegangen läufst schönste größer Straße Strasse Bär Handyhülle Pizzaschachtel
      Kühlschranktür Kartoffelauflauf Currywurst Döner gegoogelt gezockt gestreamt Selfie WLAN T-Shirt Fernbedienung Spülmaschine
      Weihnachtsmarkt Hausaufgaben tschüss okay geil Scheiße Gummibärchen Kartoffelkanone aufgegessen runtergefallen`.split(/\s+/)) {
    assert.ok(words.find(word), word);
  }
  assert.equal(words.find("Haeuser"), "häuser");
  assert.equal(words.find("  STRASSE "), "strasse");
  assert.equal(words.find("neue"), "neue");
  for (const word of ["asdfgh", "xyzhaus", "hausxyz", "a", "", "häus3r", "haus\nhund!"]) assert.equal(words.find(word), undefined, word);
});

test("the English dictionary knows everyday words, British and American", () => {
  const words = dictionary("en");
  for (const word of `house running quickly happiest colour color organise organize selfie podcast emoji blog wifi okay yeah don't café
      t-shirt pyjamas pajamas cheeseburger smartphone screenshot hangry microwave toothbrush googled zombies fuck`.split(/\s+/)) {
    assert.ok(words.find(word), word);
  }
  for (const word of ["asdfgh", "hous", "straße!", "teh"]) assert.equal(words.find(word), undefined, word);
});

test("all letters have answers, harder ones fewer", () => {
  for (const language of ["en", "de"] as const) {
    const words = dictionary(language);
    for (const level of ["easy", "normal", "hard"] as const) {
      let last = "";
      for (let i = 0; i < 100; i++) {
        const prompt = words.prompt(level, last);
        assert.match(prompt, language === "de" ? /^[a-zäöü]{2,3}$/ : /^[a-z]{2,3}$/);
        assert.notEqual(prompt, last);
        last = prompt;
        const example = words.example(prompt, new Set());
        assert.ok(example?.includes(prompt) && words.find(example), `${prompt}: ${example}`);
      }
    }
  }
});

test("the letters fit the language", () => {
  const letters = (language: "en" | "de") => {
    const words = dictionary(language);
    return new Set(Array.from({ length: 20_000 }, () => words.prompt("normal", "")));
  };
  const [english, german] = [letters("en"), letters("de")];
  for (const prompt of ["sch", "cht", "ung", "ück", "äu"]) {
    assert.ok(german.has(prompt), prompt);
    assert.ok(!english.has(prompt), prompt);
  }
  for (const prompt of ["ly", "ity", "ous", "wh"]) {
    assert.ok(english.has(prompt), prompt);
    assert.ok(!german.has(prompt), prompt);
  }
});

test("umlauts can be typed as two letters, also when the bomb asks for one", () => {
  const words = dictionary("de");
  assert.equal(words.find("Glueck", "ück"), "glück");
  assert.equal(words.find("Haeuser", "äu"), "häuser");
  assert.equal(words.find("Masse", "ss"), "masse");
});
