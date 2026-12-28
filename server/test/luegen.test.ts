import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import Game, { deal, rankOf, TIMING } from "../src/luegen/game.ts";
import type { Card, Rank } from "../src/luegen/protocol.ts";
import { changeLuegen, defaultLuegen, type LuegenSettings } from "../src/luegen/settings.ts";
import type { Person } from "../src/rooms.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });

/** A game under a fake clock. `hands` replaces the dealt cards, in the order of names. */
function setup(t: TestContext, names: string[], hands?: string[], change: Partial<LuegenSettings> = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const wins: Record<string, number> = {};
  let over = 0;
  const game = new Game(names.map(person), { ...defaultLuegen(), fours: false, ...change }, {
    timing: TIMING, wins: (id) => wins[id] ?? 0, won: (id) => (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++, send() {},
    // Unshuffled cards never hold four of a kind.
    ...(hands && { shuffle: (items) => items }),
  });
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  hands?.forEach((hand, i) => (game.players[i]!.hand = hand.split(" ").map((card) => `${card}0`) as Card[]));
  t.after(() => game.close());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const lay = (id: string, cards: string, rank?: Rank) => game.lay(id, cards.split(" ").map((card) => `${card}0`), rank);
  const hand = (id: string) => game.state(id).hand.map((card) => card.slice(0, -1)).join(" ");
  const see = () => game.state("");
  return { game, pass, lay, hand, see, wins, over: () => over };
}

test("all cards are dealt, with a second deck from five players", () => {
  for (const deck of [32, 52] as const) {
    for (let players = 2; players <= 8; players++) {
      for (let i = 0; i < 50; i++) {
        const { hands, spare } = deal(players, deck);
        const all = hands.flat();
        assert.equal(all.length + spare, players >= 5 ? deck * 2 : deck);
        assert.equal(spare > 0, players === 2);
        assert.equal(new Set(all).size, all.length);
        const sizes = hands.map((hand) => hand.length);
        assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
        for (const hand of hands) assert.ok(hand.filter((card) => rankOf(card) === "A").length < 4, "nobody begins with four aces");
      }
    }
  }
});

test("the first player names a rank, and everyone after claims the same", (t) => {
  const { game, pass, lay, hand, see } = setup(t, ["Ann", "Bob", "Cat"], ["Ks Kh 7s 8s", "9s 9h 9d", "Qs Qh Qd"]);
  lay("ann", "Ks", "K");
  assert.equal(see().pile, 0, "not before the start");
  pass(4000);
  lay("bob", "9s", "9");
  lay("ann", "9s", "9");
  lay("ann", "Ks Ks", "K");
  lay("ann", "Ks", "2");
  lay("ann", "Ks");
  game.call("ann");
  assert.equal(see().pile, 0, "wrong player, someone else's card, a card twice, a rank that is not in the deck, no rank, nobody to doubt");
  lay("ann", "Ks 7s", "K");
  assert.equal(hand("ann"), "Kh 8s");
  lay("bob", "9s", "9");
  assert.deepEqual([see().claim, see().pile, see().holder], ["K", 3, "cat"]);
  game.call("ann");
  assert.equal(see().phase, "turn", "only the next player can doubt");
});

test("nobody can learn which cards others have or played", (t) => {
  const { game, pass, lay } = setup(t, ["Ann", "Bob"], ["Ks 7s", "9s 9h"]);
  pass(4000);
  lay("ann", "7s", "K");
  assert.doesNotMatch(JSON.stringify(game.state("bob")), /7s0|Ks0/);
  assert.doesNotMatch(JSON.stringify(game.state("zoe")), /7s0|Ks0|9s0/);
  game.call("bob");
  assert.deepEqual(game.state("bob").reveal?.cards, ["7s0"]);
  assert.doesNotMatch(JSON.stringify(game.state("bob")), /Ks0/);
});

test("a caught liar takes the pile, and the doubter begins", (t) => {
  const { game, pass, lay, hand, see } = setup(t, ["Ann", "Bob", "Cat"], ["Ks Kh 8s", "9s 9h 9d", "Qs Qh Qd"]);
  pass(4000);
  lay("ann", "Ks", "K");
  lay("bob", "9s 9h");
  game.call("cat");
  assert.deepEqual(see().reveal, { cards: ["9s0", "9h0"], lie: true, caller: "cat", accused: "bob", loser: "bob" });
  pass(5500);
  assert.equal(hand("bob"), "9s 9h 9d Ks");
  assert.deepEqual([see().holder, see().claim, see().pile, see().last], ["cat", null, 0, null]);
});

test("a wrong doubter takes the pile, and the honest player begins", (t) => {
  const { game, pass, lay, hand, see } = setup(t, ["Ann", "Bob"], ["Ks Kh 8s", "9s 9h 9d"]);
  pass(4000);
  lay("ann", "Ks Kh", "K");
  game.call("bob");
  assert.equal(see().reveal!.lie, false);
  pass(5500);
  assert.equal(hand("bob"), "9s 9h 9d Ks Kh");
  assert.equal(see().holder, "ann");
});

test("the game ends when the first player has no cards, believed or honest", (t) => {
  const { pass, lay, see, wins, over } = setup(t, ["Ann", "Bob", "Cat"], ["8s", "9s 9h", "Qs Qh"]);
  pass(4000);
  lay("ann", "8s", "K");
  assert.equal(see().phase, "turn", "can still be doubted");
  lay("bob", "9s");
  assert.deepEqual([see().phase, see().winner, see().liar], ["end", "ann", { name: "Ann", lies: 1 }]);
  assert.deepEqual(wins, { ann: 1 });
  pass(10_000);
  assert.equal(over(), 1);
});

test("the last cards can be doubted", (t) => {
  const honest = setup(t, ["Ann", "Bob"], ["Ks", "9s 9h"]);
  honest.pass(4000);
  honest.lay("ann", "Ks", "K");
  honest.game.call("bob");
  honest.pass(5500);
  assert.equal(honest.see().winner, "ann");
  t.mock.timers.reset();
  const liar = setup(t, ["Ann", "Bob"], ["Ks", "9s 9h"]);
  liar.pass(4000);
  liar.lay("ann", "Ks", "Q");
  liar.game.call("bob");
  liar.pass(5500);
  assert.deepEqual([liar.see().phase, liar.see().holder, liar.hand("ann")], ["turn", "bob", "Ks"]);
});

test("whoever holds four aces is out, and the others play on", (t) => {
  const { game, pass, lay, see } = setup(t, ["Ann", "Bob", "Cat"], ["As 7s", "Ah Ad Ac 8s", "Qs Qh"]);
  pass(4000);
  lay("ann", "As", "A");
  game.call("bob");
  pass(5500);
  const bob = see().players[1]!;
  assert.deepEqual([bob.role, bob.cards], ["aces", 0]);
  assert.deepEqual(see().news, [{ id: "bob", rank: "A" }]);
  assert.deepEqual([see().phase, see().holder, see().closed], ["turn", "ann", ["A"]]);
  lay("ann", "7s", "A");
  assert.equal(see().pile, 0, "no ace is left to claim");
  lay("ann", "7s", "7");
  assert.equal(see().holder, "cat");
});

test("four aces against one opponent lose the game", (t) => {
  const { game, pass, lay, see } = setup(t, ["Ann", "Bob"], ["As 7s", "Ah Ad Ac 8s"], { fours: true });
  pass(4000);
  lay("ann", "As", "A");
  game.call("bob");
  pass(5500);
  assert.deepEqual([see().phase, see().winner], ["end", "ann"]);
});

test("four of another kind are laid aside, which can also win", (t) => {
  const { game, pass, lay, hand, see } = setup(t, ["Ann", "Bob"], ["Ks 7s", "Kh Kd Kc 8s"], { fours: true });
  pass(4000);
  lay("ann", "Ks", "K");
  game.call("bob");
  pass(5500);
  assert.equal(hand("bob"), "8s");
  assert.deepEqual([see().closed, see().news], [["K"], [{ id: "bob", rank: "K" }]]);
  t.mock.timers.reset();
  const other = setup(t, ["Ann", "Bob"], ["Ks 7s", "Kh Kd Kc"], { fours: true });
  other.pass(4000);
  other.lay("ann", "Ks", "K");
  other.game.call("bob");
  other.pass(5500);
  assert.equal(other.see().winner, "bob");
});

test("when time runs out a card is played, or the last cards are doubted", (t) => {
  const { pass, lay, hand, see } = setup(t, ["Ann", "Bob"], ["Ks 7s", "9s Kh"], { seconds: 15 });
  pass(4000);
  assert.equal(see().left, 15_000);
  lay("ann", "7s", "K");
  pass(15_000);
  assert.equal(hand("bob"), "9s", "played the true card");
  lay("ann", "Ks");
  pass(15_000);
  assert.equal(see().phase, "reveal");
  pass(5500);
  assert.equal(see().winner, "ann");
});

test("people who leave take their cards along, a reload changes nothing, latecomers watch", (t) => {
  const { game, pass, lay, see } = setup(t, ["Ann", "Bob", "Cat", "Dan"], undefined, { seconds: 0 });
  pass(4000);
  assert.equal(see().left, undefined);
  game.setOnline("ann", false);
  pass(5000);
  game.setOnline("ann", true);
  assert.equal(see().holder, "ann");
  const first = game.state("ann").hand[0]!;
  game.lay("ann", [first], rankOf(first));
  game.leave("bob");
  assert.deepEqual([see().holder, see().pile], ["cat", 1], "the pile stays");
  game.leave("ann");
  assert.deepEqual([see().holder, see().pile, see().claim], ["cat", 0, null], "nobody left to doubt");
  game.join(person("Ann"), true);
  assert.equal(see().players.at(-1)!.role, "watching");
  game.setOnline("cat", false);
  pass(20_000);
  assert.deepEqual([see().phase, see().winner], ["end", "dan"]);
  lay("dan", "Ks", "K");
});

test("leaving while the cards are shown", (t) => {
  for (const [gone, begins] of [["ann", "bob"], ["bob", "cat"]] as const) {
    const { game, pass, lay, see } = setup(t, ["Ann", "Bob", "Cat"], ["Ks 7s", "9s 9h", "Qs Qh"]);
    pass(4000);
    lay("ann", "7s", "K");
    game.call("bob");
    game.leave(gone);
    pass(5500);
    assert.deepEqual([see().phase, see().holder, see().pile], ["turn", begins, 0], gone);
    t.mock.timers.reset();
  }
});

test("more than eight people: the rest watches", (t) => {
  const { see } = setup(t, Array.from({ length: 10 }, (_, i) => `P${i}`));
  assert.deepEqual(see().players.map((p) => p.role === "in"), [...Array(8).fill(true), false, false]);
});

test("random games always come to an end", (t) => {
  for (let round = 0; round < 40; round++) {
    const names = ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay"].slice(0, 2 + (round % 5));
    const { game, pass, see } = setup(t, names, undefined, { fours: true, deck: round % 2 ? 52 : 32 });
    pass(4000);
    let steps = 0;
    for (; see().phase !== "end" && steps < 20_000; steps++) {
      const { phase, holder, last, ranks, closed } = see();
      if (phase === "reveal") pass(5500);
      else if (last && Math.random() < 0.3) game.call(holder!);
      else {
        const { hand, claim } = game.state(holder!);
        assert.ok(hand.length, "whoever is on has cards");
        const rank = claim ?? ranks.filter((one) => !closed.includes(one))[0]!;
        const cards = hand.filter((card) => rankOf(card) === rank).slice(0, 4);
        game.lay(holder!, cards.length ? cards : hand.slice(0, 1), rank);
      }
    }
    assert.ok(see().winner, `no winner after ${steps} steps`);
    t.mock.timers.reset();
  }
});

test("settings are checked", () => {
  const settings = defaultLuegen();
  assert.equal(changeLuegen(settings, { deck: 52, seconds: 0, fours: false }), undefined);
  assert.deepEqual(settings, { deck: 52, seconds: 0, fours: false });
  for (const body of [{ deck: 40 }, { seconds: 7 }, { fours: "yes" }, { other: 1 }, null]) assert.ok(changeLuegen(settings, body));
});
