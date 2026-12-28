import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { fullDeck, pointsOf, type Card } from "../src/lastcard/cards.ts";
import Game, { TIMING } from "../src/lastcard/game.ts";
import module from "../src/lastcard/index.ts";
import { changeLastCard, defaultLastCard, type LastCardSettings } from "../src/lastcard/settings.ts";
import type { Person } from "../src/rooms.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });

/**
 * A game under a fake clock. `hands` are the faces everyone gets ("r7 xw"), `top` is the first card on the pile
 * and `draws` are the next ones on the deck. People sit in the given order, and the first one begins.
 */
function setup(t: TestContext, hands: Record<string, string>, change: Partial<LastCardSettings> = {}, { top = "r5", draws = "" } = {}) {
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const names = Object.keys(hands);
  const wanted = Object.values(hands).map((hand) => hand.split(" "));
  const wins: Record<string, number> = {};
  const sent: { id: string; data: any }[] = [];
  let over = 0;
  let stacked = false;
  /** Leaves everything as it is, except the first deck. */
  const shuffle = <T>(items: Iterable<T>): T[] => {
    const list = [...items];
    if (stacked || typeof list[0] !== "string") return list;
    stacked = true;
    const take = (face: string) => list.splice(list.findIndex((card) => String(card).startsWith(`${face}.`)), 1)[0]!;
    const dealt = wanted.map((hand) => hand.map(take));
    const first = take(top);
    const next = draws.split(" ").filter(Boolean).map(take).reverse();
    return [...list, ...next, first, ...dealt.reverse().flat()];
  };
  const game = new Game({
    people: names.map(person), host: names[0]!.toLowerCase(), language: "en", teams: new Map(),
    settings: { ...defaultLastCard(), cards: wanted[0]!.length, ...change },
    wins: (id) => wins[id] ?? 0, won: (id) => void (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, _event, data) => sent.push({ id, data: structuredClone(data) }),
  }, TIMING, shuffle);
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  // In small steps, because timers that begin during a jump would start at its end
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const state = (id = "") => game.state(id);
  const cards = (id: string) => state(id).hand.map((card) => card.slice(0, 2)).join(" ");
  const count = (id: string) => state().players.find((one) => one.id === id)!.cards;
  /** Plays the card with this face. */
  const lay = (id: string, face: string, ...rest: unknown[]) =>
    game.on(id, "play", [state(id).hand.find((card) => card.startsWith(face)) ?? "none", ...rest]);
  const act = (id: string, event: string, ...args: unknown[]) => game.on(id, event, args);
  pass(TIMING.ready);
  return { game, sent, pass, state, cards, count, lay, act, wins, over: () => over };
}

test("a pack has 108 cards", () => {
  const deck = fullDeck(1);
  assert.equal(new Set(deck).size, 108);
  assert.equal(deck.filter((card) => card.startsWith("r")).length, 25);
  assert.equal(deck.filter((card) => card.startsWith("g0")).length, 1);
  assert.equal(new Set(fullDeck(2)).size, 216);
  assert.deepEqual(["r7.1", "gs.1", "xf.1", "b0.1"].map(pointsOf), [7, 20, 50, 0]);
});

test("cards have to match, and drawing ends the turn", (t) => {
  const { state, lay, act, cards } = setup(t, { Ann: "r1 b5 g9", Bob: "b2 g3 y4", Cat: "r2 r3 r4" }, {}, { draws: "b8" });
  assert.equal(state().holder, "ann");
  lay("ann", "g9");
  lay("bob", "b2");
  assert.equal(state().top!.slice(0, 2), "r5", "wrong card, and not their turn");
  lay("ann", "b5"); // The same number
  assert.equal(state().color, "b");
  assert.equal(state().holder, "bob");
  act("bob", "draw");
  assert.equal(cards("bob"), "y4 g3 b2 b8");
  assert.equal(state().holder, "cat", "even though the card would fit");
  act("bob", "draw");
  assert.equal(state().players[1]!.cards, 4);
});

test("nobody gets to see the cards of others", (t) => {
  const { state, sent, act, game } = setup(t, { Ann: "r1 b5", Bob: "b2 g3" }, {}, { draws: "y9" });
  game.join(person("Dan"), true);
  act("ann", "draw");
  const mine = state("ann").hand;
  assert.equal(mine.length, 3);
  for (const { id, data } of sent) {
    if (id === "ann") continue;
    for (const card of mine) assert.ok(!JSON.stringify(data).includes(card), `${id} learns ${card}`);
  }
  assert.deepEqual(state("dan").hand, []);
  assert.deepEqual(state("dan").playable, []);
});

test("skip, reverse and wild cards", (t) => {
  const { state, lay } = setup(t, { Ann: "rs xw r1", Bob: "g1 g2 g3", Cat: "rr b2 b3" });
  lay("ann", "rs");
  assert.equal(state().holder, "cat");
  lay("cat", "rr");
  assert.equal(state().direction, -1);
  assert.equal(state().holder, "bob");
  lay("bob", "g1");
  assert.equal(state().holder, "bob", "does not fit");
});

test("a wild card needs a colour, and with two players a reverse skips", (t) => {
  const { state, lay } = setup(t, { Ann: "xw br b1 b2", Bob: "g1 g2 g3 g4" });
  lay("ann", "xw");
  assert.equal(state().holder, "ann");
  lay("ann", "xw", "g");
  assert.equal(state().color, "g");
  lay("bob", "g1");
  assert.equal(state().holder, "ann");
  const other = setup(t, { Ann: "rr r1 b2", Bob: "g1 g2 g3" });
  other.lay("ann", "rr");
  assert.equal(other.state().holder, "ann");
});

test("same kind: a +2 is answered with a +2 only, and the last one draws all", (t) => {
  const { state, lay, act, count } = setup(t, { Ann: "rd r1 r2", Bob: "gd xf g3", Cat: "b1 r6 b3" });
  lay("ann", "rd");
  assert.deepEqual([state().penalty, state().holder], [2, "bob"]);
  assert.deepEqual(state("bob").playable.map((card) => card.slice(0, 2)), ["gd"]);
  lay("bob", "xf", "r");
  assert.equal(state().holder, "bob");
  lay("bob", "gd");
  assert.deepEqual([state().penalty, state().holder], [4, "cat"]);
  assert.deepEqual(state("cat").playable, []);
  act("cat", "draw");
  assert.equal(count("cat"), 7);
  assert.deepEqual([state().penalty, state().holder], [0, "ann"]);
});

test("mixed stacking takes both kinds, and without stacking the cards are drawn at once", (t) => {
  const mixed = setup(t, { Ann: "rd r1 r2", Bob: "gd xf g3", Cat: "bd b2 b3" }, { stacking: "mixed" });
  mixed.lay("ann", "rd");
  mixed.lay("bob", "xf", "y");
  mixed.lay("cat", "bd");
  assert.deepEqual([mixed.state().penalty, mixed.state().holder], [8, "ann"]);
  const none = setup(t, { Ann: "rd r1 r2", Bob: "gd xf g3", Cat: "bd b2 b3" }, { stacking: "none" });
  none.lay("ann", "rd");
  assert.deepEqual([none.count("bob"), none.state().penalty, none.state().holder], [5, 0, "cat"]);
});

test("a drawn card can be played or kept, if the room wants that", (t) => {
  const { state, lay, act } = setup(t, { Ann: "r1 b1 b2", Bob: "g1 g2 g3" }, { drawing: "play" }, { draws: "r9 r8 g7" });
  act("ann", "pass");
  act("ann", "draw");
  assert.equal(state().holder, "ann");
  assert.equal(state().drew, null, "others do not learn about it");
  assert.equal(state("ann").drew!.slice(0, 2), "r9");
  lay("ann", "r1");
  act("ann", "draw");
  assert.equal(state().holder, "ann", "only the drawn card, and only one");
  assert.equal(state().players[0]!.cards, 4);
  act("ann", "pass");
  assert.equal(state().holder, "bob");
});

test("drawing until a card fits", (t) => {
  const { state, act, count, lay } = setup(t, { Ann: "b1 b2 b3", Bob: "g1 g2 g3" }, { drawing: "until" }, { draws: "g9 y8 r9 b9" });
  act("ann", "draw");
  assert.equal(count("ann"), 6);
  lay("ann", "r9");
  assert.equal(state().holder, "bob");
});

test("exactly the same card jumps in until someone has moved", (t) => {
  const { state, lay } = setup(t, { Ann: "r1 r2 b3", Bob: "g1 g2 g3", Cat: "r1 g1 r3", Dan: "y1 y2 y3" });
  lay("ann", "r1");
  assert.deepEqual(state("cat").playable.map((card) => card.slice(0, 2)), ["r1"]);
  lay("dan", "y1");
  assert.equal(state().holder, "bob", "the same number is not enough");
  lay("cat", "r1");
  assert.equal(state().holder, "dan", "it goes on from there");
  const later = setup(t, { Ann: "r1 r2 b3", Bob: "g8 g2 g3", Cat: "r1 g1 r3" });
  later.lay("ann", "r1");
  later.act("bob", "draw");
  assert.equal(later.state().holder, "cat");
  const off = setup(t, { Ann: "r1 r2 b3", Bob: "g8 g2 g3", Cat: "r1 g1 r3" }, { jump: false });
  off.lay("ann", "r1");
  off.lay("cat", "r1");
  assert.equal(off.state().holder, "bob");
});

test("whoever forgets to say it can be caught, but not at once", (t) => {
  const { state, lay, act, count, pass } = setup(t, { Ann: "r1 r2", Bob: "r3 g2", Cat: "b1 b2" });
  assert.equal(state("bob").mayCall, false, "not before their turn");
  lay("ann", "r1");
  act("cat", "catch", "ann");
  assert.equal(count("ann"), 1, "they get a moment");
  pass(TIMING.grace);
  assert.equal(state().players[0]!.open, true);
  act("cat", "catch", "ann");
  act("bob", "catch", "ann");
  assert.equal(count("ann"), 3);
  act("bob", "call");
  lay("bob", "r3");
  pass(TIMING.grace);
  act("cat", "catch", "bob");
  assert.equal(count("bob"), 1);
  assert.equal(state().players[1]!.called, true);
});

test("saying it late works until someone is faster, and nobody is caught after the next move", (t) => {
  const { lay, act, count, pass, state } = setup(t, { Ann: "r1 r2", Bob: "r3 g2", Cat: "b1 b2" }, {}, { draws: "y1 y2 y3" });
  lay("ann", "r1");
  pass(TIMING.grace);
  act("ann", "call");
  act("cat", "catch", "ann");
  assert.equal(count("ann"), 1);
  lay("bob", "r3");
  pass(TIMING.grace);
  assert.equal(state().players[1]!.open, true);
  pass(TIMING.catch);
  act("cat", "draw");
  act("cat", "catch", "bob");
  assert.equal(count("bob"), 1);
});

test("a fast next player does not save the one who forgot, but going out does", (t) => {
  const { lay, act, count, pass } = setup(t, { Ann: "r1 r2", Bob: "b3 g2", Cat: "b1 b2" }, {}, { draws: "y1 y2 y3 y4" });
  lay("ann", "r1");
  act("bob", "draw");
  pass(TIMING.grace);
  act("cat", "catch", "ann");
  assert.equal(count("ann"), 3);
  const out = setup(t, { Ann: "rs r2", Bob: "b3 g2" }, { ending: "places" });
  out.lay("ann", "rs");
  out.pass(TIMING.grace);
  out.lay("ann", "r2");
  out.act("bob", "catch", "ann");
  assert.equal(out.count("ann"), 0);
});

test("a 7 swaps hands and a 0 passes them on", (t) => {
  const { lay, cards, state } = setup(t, { Ann: "r7 r1 r2", Bob: "r0 g2 g3", Cat: "b1 b2 b3" }, { swap: true });
  lay("ann", "r7");
  assert.equal(state().holder, "ann", "with whom?");
  lay("ann", "r7", null, "ann");
  assert.equal(state().holder, "ann");
  lay("ann", "r7", null, "cat");
  assert.equal(cards("ann"), "b1 b2 b3");
  assert.equal(cards("cat"), "r1 r2");
  lay("bob", "r0");
  assert.equal(cards("cat"), "g2 g3");
  assert.equal(cards("ann"), "r1 r2");
  assert.equal(cards("bob"), "b1 b2 b3");
});

test("a +4 can be challenged", (t) => {
  const hands = { Ann: "xf r1 g2", Bob: "g1 g3 g4", Cat: "b1 b2 b3" };
  const bluff = setup(t, hands, { challenge: true });
  bluff.lay("ann", "xf", "g");
  assert.equal(bluff.state("bob").mayChallenge, true);
  assert.equal(bluff.state("cat").mayChallenge, false);
  bluff.act("bob", "challenge");
  assert.deepEqual([bluff.count("ann"), bluff.count("bob"), bluff.state().holder], [6, 3, "bob"]);
  const honest = setup(t, { ...hands, Ann: "xf b1 g2" }, { challenge: true, stacking: "none" });
  honest.lay("ann", "xf", "g");
  honest.act("bob", "challenge");
  assert.deepEqual([honest.count("ann"), honest.count("bob"), honest.state().holder], [2, 9, "cat"]);
});

test("playing for places goes on until one is left", (t) => {
  const { lay, state, wins, pass, over, act } = setup(t, { Ann: "r1", Bob: "r2", Cat: "b1" });
  lay("ann", "r1");
  assert.deepEqual([state().phase, state().players[0]!.role, state().holder], ["turn", "out", "bob"]);
  lay("bob", "r2");
  assert.equal(state().phase, "end");
  assert.deepEqual(state().results!.map((one) => [one.id, one.place]), [["ann", 1], ["bob", 2], ["cat", 3]]);
  assert.deepEqual(wins, { ann: 1 });
  act("cat", "draw");
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("one round ends with the first who is out", (t) => {
  const { lay, state, wins, count } = setup(t, { Ann: "rd", Bob: "r2", Cat: "b1" }, { ending: "round" });
  lay("ann", "rd");
  assert.equal(state().phase, "end");
  assert.equal(count("bob"), 3, "the last card still counts");
  assert.deepEqual(state().results!.map((one) => [one.id, one.place]), [["ann", 1], ["cat", 2], ["bob", 3]]);
  assert.deepEqual(wins, { ann: 1 });
});

test("points over several rounds, and latecomers play the next one", (t) => {
  const { lay, state, pass, game, wins, act, over } = setup(t, { Ann: "r1", Bob: "xw", Cat: "bs" }, { ending: "rounds", rounds: 2 });
  game.join(person("Dan"), true);
  lay("ann", "r1");
  assert.equal(state().phase, "score");
  assert.deepEqual(state().results!.map((one) => [one.id, one.gained, one.points]), [["ann", 70, 70], ["bob", 0, 0], ["cat", 0, 0]]);
  pass(TIMING.score);
  assert.deepEqual([state().phase, state().round, state().holder], ["turn", 2, "bob"]);
  assert.equal(state().players.find((one) => one.id === "dan")!.role, "in");
  for (let i = 0; i < 2000 && state().phase === "turn"; i++) robot(game, state().holder!, act);
  assert.equal(state().phase, "end");
  const best = state().results!.filter((one) => one.place === 1).map((one) => one.id);
  assert.deepEqual(Object.keys(wins), best);
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("the clock draws for people who sleep, and quickly for those who are gone", (t) => {
  const { state, pass, count, game } = setup(t, { Ann: "r1 r2 r3", Bob: "r3 r4 r6", Cat: "b1 b2 b3" }, { seconds: 10 });
  pass(10_000);
  assert.deepEqual([count("ann"), state().holder], [4, "bob"]);
  game.setOnline("cat", false);
  pass(10_000);
  assert.equal(state().holder, "cat");
  pass(TIMING.offline);
  assert.equal(state().holder, "ann");
  pass(TIMING.away);
  assert.equal(state().players[2]!.role, "watching");
  game.setOnline("cat", true);
  assert.equal(state("cat").players[2]!.role, "watching");
});

test("someone who comes back during their turn gets time for it", (t) => {
  const { state, pass, lay, game } = setup(t, { Ann: "r1 r2 r3", Bob: "r3 r4 r6" });
  game.setOnline("bob", false);
  lay("ann", "r1");
  pass(1000);
  game.setOnline("bob", true);
  pass(TIMING.offline);
  assert.equal(state().holder, "bob");
});

test("leaving passes the turn on, and the last one there wins", (t) => {
  const { state, game, wins } = setup(t, { Ann: "r1 r2 r3", Bob: "r3 r4 r6", Cat: "b1 b2 b3" });
  const before = state().deck;
  game.leave("ann");
  assert.equal(state().holder, "bob");
  assert.equal(state().deck, before + 3);
  game.join(person("Ann"), true);
  assert.equal(state().players.find((one) => one.id === "ann")!.role, "watching");
  game.leave("bob");
  assert.equal(state().phase, "end");
  assert.deepEqual(wins, { cat: 1 });
});

test("everyone may leave, and a closed game is silent", (t) => {
  const { game, sent, pass } = setup(t, { Ann: "r1 r2", Bob: "r3 r4" });
  game.leave("ann");
  game.leave("bob");
  game.close();
  const count = sent.length;
  pass(60_000);
  assert.equal(sent.length, count);
});

test("only ten play, the others watch", (t) => {
  const names = Array.from({ length: 13 }, (_, i) => [`P${i}`, "r1"]);
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const game = new Game({
    people: names.map(([name]) => person(name!)), host: "p0", language: "en", teams: new Map(), settings: { ...defaultLastCard(), cards: 10 },
    wins: () => 0, won() {}, ended() {}, send() {},
  }, TIMING);
  t.after(() => game.close());
  t.mock.timers.tick(TIMING.ready);
  const { players, deck } = game.state("");
  assert.equal(players.filter((one) => one.role === "in" && one.cards === 10).length, 10);
  assert.equal(deck, 216 - 100 - 1);
});

/** Plays the first card that fits, or draws. */
function robot(game: Game, id: string, act: (id: string, event: string, ...args: unknown[]) => void) {
  const now = game.state(id);
  if (now.mayCall) act(id, "call");
  const [card] = now.playable;
  const other = now.players.find((one) => one.id !== id && one.role === "in")?.id;
  if (card) act(id, "play", card, "g", other);
  else act(id, now.drew ? "pass" : now.mayChallenge ? "challenge" : "draw");
}

test("whole games with every mix of rules end, and no card gets lost", (t) => {
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let games = 0;
  for (const stacking of ["none", "same", "mixed"] as const) for (const drawing of ["one", "play", "until"] as const)
    for (const ending of ["places", "round", "rounds", "points"] as const) for (const extra of [true, false]) {
      const size = 2 + (games++ % 9);
      const names = Array.from({ length: size }, (_, i) => `p${i}`);
      let won = 0;
      let over = 0;
      const game = new Game({
        people: names.map(person), host: "p0", language: "en", teams: new Map(),
        settings: { ...defaultLastCard(), stacking, drawing, ending, swap: extra, challenge: extra, call: extra, rounds: 2, target: 100 },
        wins: () => 0, won: () => won++, ended: () => over++, send() {},
      }, TIMING);
      for (const id of names) game.setOnline(id, true);
      const act = (id: string, event: string, ...args: unknown[]) => game.on(id, event, args);
      let steps = 0;
      while (!over) {
        assert.ok(steps++ < 20_000, `${stacking} ${drawing} ${ending} with ${size} does not end`);
        const { phase, holder } = game.state("");
        if (phase !== "turn") t.mock.timers.tick(1000);
        else {
          robot(game, holder!, act);
          const { deck, players } = game.state("");
          const known = deck + players.reduce((sum, one) => sum + one.cards, 0);
          assert.ok(known < (size > 6 ? 216 : 108), "cards were made up");
          const all = names.flatMap((id): Card[] => game.state(id).hand);
          assert.equal(new Set(all).size, all.length, "a card is in two hands");
        }
      }
      assert.ok(won >= 1);
      game.close();
    }
});

test("settings and messages are checked", () => {
  const settings = defaultLastCard();
  assert.equal(changeLastCard(settings, { ending: "points", target: 500, stacking: "mixed" }), undefined);
  assert.deepEqual([settings.ending, settings.target], ["points", 500]);
  for (const body of [{ cards: 0 }, { seconds: 999 }, { stacking: "x" }, { jump: 1 }, { other: 1 }, null]) assert.ok(changeLastCard(settings, body));
  const ok = (event: string, ...args: unknown[]) => module.events[event]!.safeParse(args).success;
  assert.ok(ok("play", "r7.1") && ok("play", "xw.1", "r") && ok("play", "r7.1", null, "ann") && ok("draw"));
  assert.ok(!ok("play") && !ok("play", 7) && !ok("play", "xw.1", "x") && !ok("catch") && !ok("draw", 1));
});
