import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { test, type TestContext } from "node:test";
import Game, { TIMING } from "../src/poker/game.ts";
import { bestHand, DECK, potsOf } from "../src/poker/hands.ts";
import type { State } from "../src/poker/protocol.ts";
import { changePoker, defaultPoker, type PokerSettings } from "../src/poker/settings.ts";
import type { Person } from "../src/rooms.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
const cards = (text: string) => text.split(" ");
const hand = (text: string) => bestHand(cards(text));

/** A game under a fake clock. `deals` are the cards in the order they are dealt: two for each player after the dealer, then the board. */
function setup(t: TestContext, names: string[], change: Partial<PokerSettings> = {}, deals: string[] = []) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const wins: Record<string, number> = {};
  const sent: { id: string; data: State }[] = [];
  let over = 0;
  const game = new Game(names.map(person), { ...defaultPoker(), ...change }, {
    timing: TIMING, wins: (id) => wins[id] ?? 0, won: (id) => (wins[id] = (wins[id] ?? 0) + 1), ended: () => over++,
    send: (id, _event, data) => sent.push({ id, data: structuredClone(data) }),
    ...(deals.length && {
      deck: () => {
        const first = cards(deals.shift() ?? "2S 3S 4S 5S");
        return [...DECK.filter((card) => !first.includes(card)), ...first.reverse()];
      },
    }),
  });
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  const view = (id = "") => game.state(id);
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 50) t.mock.timers.tick(50);
  };
  /** Waits until something happens. */
  const until = (...phases: string[]) => {
    for (let i = 0; i < 2000 && !phases.includes(game.phase); i++) t.mock.timers.tick(50);
    assert.ok(phases.includes(game.phase), `stuck in ${game.phase}`);
  };
  const act = (kind: "fold" | "call" | "raise", amount = 0) => {
    until("turn");
    const { holder, turn } = view();
    game.act(holder!, kind, amount, turn);
    return holder!;
  };
  /** Checks or folds until the next hand begins. */
  const nextHand = () => {
    const { hand } = view();
    while (view().hand === hand) {
      until("turn", "result", "end");
      if (game.phase === "end") return;
      if (game.phase === "result") until("deal", "end");
      else act(view(view().holder!).options!.call ? "fold" : "call");
    }
  };
  const one = (id: string) => view().players.find((p) => p.id === id)!;
  const chips = () => view().players.reduce((sum, p) => sum + p.chips + p.bet, view().pot);
  return { game, view, pass, until, act, nextHand, one, chips, wins, sent, over: () => over };
}

test("hands are recognised and named", () => {
  for (const [text, name] of [
    ["AS KS QS JS TS 2H 3D", "royal flush"],
    ["5S 4S 3S 2S AS KH KD", "straight flush, five high"],
    ["6S 6H 6D 6C 2S 2H KD", "four sixes"],
    ["KS KH 5D 5C KD 5H 2S", "full house, kings over fives"],
    ["2S 9S 4S JS KS AH AD", "flush, king high"],
    ["AS 2H 3D 4C 5S 9H 9D", "straight, five high"],
    ["TS JH QD KC AS AH AD", "straight, ace high"],
    ["7S 7H 7D KC 2S 3H 9D", "three sevens"],
    ["KS KH 5D 5C 3S 3H AD", "two pair, kings and fives"],
    ["TS TH 2D 4C 6S 8H QD", "pair of tens"],
    ["2S 4H 6D 8C TS QH AD", "ace high"],
    ["KS KH", "pair of kings"],
    ["7S 2H", "seven high"],
  ] as const) {
    assert.equal(hand(text).name, name, text);
    assert.equal(hand(text).cards.length, Math.min(5, cards(text).length), text);
  }
  assert.equal(hand("QS KS AS 2S 3H 4D 9C").name, "ace high", "no straight around the ace");
});

test("better hands win, and equal ones share", () => {
  const order = ["2S 4H 6D 8C TS QH KD", "2S 4H 6D 8C TS QH AD", "2S 2H 6D 8C TS QH AD", "AS AH 6D 8C TS QH 2D", "2S 2H 3D 3C TS QH 5D", "KS KH 3D 3C TS QH 5D",
    "2S 2H 2D 3C TS QH 5D", "AS 2H 3D 4C 5S 9H 9D", "2H 3D 4C 5S 6H 9H 9D", "2S 3S 4S 5S 7S 9H 9D", "2S 2H 2D 3C 3S QH 5D", "3S 3H 3D 2C 2S QH 5D", "2S 2H 2D 2C 3S QH 5D", "AS 2S 3S 4S 5S 9H 9D"];
  const scores = order.map((text) => hand(text).score);
  assert.deepEqual(scores, scores.toSorted((a, b) => a - b));
  assert.equal(hand("KS KH 5D 5C 3S 3H AD").score, hand("KD KC 5S 5H 3D 2H AC").score, "only five cards count");
  assert.ok(hand("AS AH KD 8C 7S").score > hand("AD AC QD 8H 7D").score, "the kicker decides");
});

test("side pots", () => {
  const paid = (...list: [string, number, boolean?][]) => list.map(([id, total, folded = false]) => ({ id, total, folded }));
  assert.deepEqual(potsOf(paid(["a", 100], ["b", 300], ["c", 300], ["d", 50, true])), [
    { amount: 350, ids: ["a", "b", "c"] }, { amount: 400, ids: ["b", "c"] },
  ]);
  assert.deepEqual(potsOf(paid(["a", 100], ["b", 100], ["c", 200, true])), [{ amount: 400, ids: ["a", "b"] }], "chips of someone who left stay in");
});

test("blinds, betting rounds and a showdown with two players", (t) => {
  const { view, act, until, one, chips, sent } = setup(t, ["Ann", "Bob"], {}, ["AS AH KS KH 2D 7C 9H JD 3S"]);
  until("turn");
  const { dealer, holder, blinds } = view();
  assert.deepEqual(blinds, [10, 20]);
  assert.equal(holder, dealer, "the dealer pays the small blind and begins");
  const other = view().players.find((p) => p.id !== dealer)!.id;
  assert.deepEqual([one(dealer!).bet, one(other).bet], [10, 20]);
  assert.deepEqual(view(dealer!).options, { call: 10, raise: { min: 40, max: 1500 } });
  assert.equal(view(other).options, undefined);
  act("raise", 60);
  assert.deepEqual(view(other).options, { call: 40, raise: { min: 100, max: 1500 } });
  act("call");
  until("turn");
  assert.equal(view().board.length, 3);
  assert.equal(view().pot, 120);
  assert.equal(view().holder, other, "after the flop the other one begins");
  for (let i = 0; i < 6; i++) act("call");
  until("result");
  assert.equal(one(other).won, 120);
  assert.equal(one(other).hand, "pair of aces");
  assert.equal(chips(), 3000);
  assert.deepEqual(view().best?.slice(0, 2).toSorted(), ["AH", "AS"]);
  for (const { id, data } of sent) {
    if (data.phase === "result") continue;
    for (const p of data.players) if (p.id !== id && !data.best) assert.ok(typeof p.cards === "string" || p.cards === null || data.board.length === 5);
  }
});

test("nobody sees the cards of others before the showdown, and folded ones only if they are shown", (t) => {
  const { game, view, act, until } = setup(t, ["Ann", "Bob", "Cat"]);
  until("turn");
  const folder = act("fold");
  const viewer = view().holder!;
  const text = JSON.stringify(view(viewer));
  assert.equal(text.match(/"cards":\[/g)?.length, 1);
  assert.equal(view().players.filter((p) => Array.isArray(p.cards)).length, 0, "people who watch see nothing");
  game.show(folder);
  assert.equal(view().players.find((p) => p.id === folder)!.cards, null, "not during the hand");
  act("fold");
  until("result");
  assert.equal(view().board.length, 0);
  const winner = view().players.find((p) => p.won)!;
  assert.equal(winner.cards, "hidden");
  assert.equal(winner.won, 20, "the part of the big blind that nobody called went back");
  game.show(folder);
  assert.ok(Array.isArray(view().players.find((p) => p.id === folder)!.cards));
});

test("the big blind may still raise, and checks end a round", (t) => {
  const { view, act, until } = setup(t, ["Ann", "Bob", "Cat"]);
  act("call");
  act("call");
  until("turn");
  assert.deepEqual(view(view().holder!).options, { call: 0, raise: { min: 40, max: 1500 } });
  act("call");
  until("turn");
  assert.equal(view().board.length, 3);
});

test("only whoever has the turn can act, and only once", (t) => {
  const { game, view, until } = setup(t, ["Ann", "Bob", "Cat"]);
  until("turn");
  const { holder, turn, players } = view();
  const other = players.find((p) => p.id !== holder)!.id;
  game.act(other, "fold", 0, turn);
  game.act(holder!, "fold", 0, turn - 1);
  assert.equal(view().turn, turn);
  game.act(holder!, "raise", 5, turn); // Too low, becomes the lowest raise
  assert.equal(view().players.find((p) => p.id === holder)!.bet, 40);
  game.act(holder!, "raise", 500, turn);
  assert.equal(view().players.find((p) => p.id === holder)!.bet, 40);
});

test("all in: the cards are turned over, the board fills up, and the loser is out", (t) => {
  const { view, act, until, one, wins, over, pass } = setup(t, ["Ann", "Bob"], {}, ["AS AH KS KH 2D 7C 9H JD 3S"]);
  const first = act("raise", 1500);
  const second = act("call");
  until("result");
  assert.equal(view().board.length, 5);
  assert.equal(one(second).chips, 3000);
  until("end");
  assert.equal(one(first).out, true);
  assert.deepEqual(view().ranking!.map((p) => p.id), [second, first]);
  assert.deepEqual(wins, { [second]: 1 });
  pass(TIMING.end);
  assert.equal(over(), 1);
});

test("the turn times out, and whoever is away twice does not hold up the game", (t) => {
  const { game, view, until, pass, one } = setup(t, ["Ann", "Bob", "Cat"], { seconds: 20 });
  until("turn");
  const sleeper = view().holder!;
  pass(19_900);
  assert.equal(view().holder, sleeper);
  pass(100);
  assert.equal(one(sleeper).folded, true);
  assert.equal(one(sleeper).away, false);
  for (let i = 0; i < 2000 && !one(sleeper).away; i++) pass(100);
  assert.ok(one(sleeper).away);
  game.back(sleeper);
  assert.ok(!one(sleeper).away);
});

test("the game waits if nobody is at the table", (t) => {
  const { game, view, pass, until } = setup(t, ["Ann", "Bob"]);
  for (const id of ["ann", "bob"]) game.setOnline(id, false);
  until("pause");
  const { hand } = view();
  pass(60_000);
  assert.equal(game.phase, "pause");
  game.setOnline("ann", true);
  assert.equal(view().hand, hand + 1);
});

test("people who leave fold, and cannot come back into a knockout", (t) => {
  const { game, view, until, act } = setup(t, ["Ann", "Bob", "Cat"]);
  until("turn");
  const gone = view().holder!;
  game.leave(gone);
  assert.notEqual(view().holder, gone);
  act("fold");
  until("result");
  until("turn");
  assert.equal(view().players.length, 2);
  game.join(person(gone), true);
  assert.equal(view().players.length, 2);
  assert.equal(view().watching, 1);
  game.leave(view().players[0]!.id);
  until("end");
  assert.equal(view().ranking!.length, 1);
});

test("open: people buy back in, latecomers sit down, and leaving is no fresh start", (t) => {
  const { game, view, until, act, one, nextHand } = setup(t, ["Ann", "Bob"], { format: "open", hands: 5, stack: 1000 }, ["AS AH KS KH 2D 7C 9H JD 3S"]);
  game.join(person("Cat"), true); // Still in time for the first hand
  game.leave("cat");
  const loser = act("raise", 1000);
  const winner = act("call");
  until("result");
  game.join(person("Dan"), true);
  assert.equal(view().players.length, 3);
  until("turn");
  assert.equal(one(loser).chips + one(loser).bet, 1000);
  assert.equal(one(winner).chips + one(winner).bet, 2000);
  game.leave(winner);
  nextHand();
  assert.equal(view().players.length, 2);
  game.join(person(winner), true);
  nextHand();
  const back = one(winner);
  assert.ok(back.chips + back.bet > 1900, String(back.chips));
  while (game.phase !== "end") nextHand();
  assert.equal(view().hand, 5);
  assert.equal(view().ranking!.reduce((sum, p) => sum + p.net!, 0), 0);
  assert.equal(view().ranking![0]!.id, winner);
});

test("more people than seats", (t) => {
  const { game, view, until, nextHand } = setup(t, Array.from({ length: 12 }, (_, i) => `P${i}`), { format: "open" });
  assert.deepEqual([view().players.length, view().watching], [10, 2]);
  until("turn");
  game.leave(view().players[3]!.id);
  nextHand();
  assert.deepEqual([view().players.length, view().watching], [10, 1]);
});

test("settings are checked", () => {
  const settings = defaultPoker();
  assert.equal(changePoker(settings, { stack: 3000, format: "open" }), undefined);
  assert.equal(settings.stack, 3000);
  for (const body of [{ stack: 1234 }, { seconds: 1 }, { format: "x" }, { other: 1 }, null]) assert.ok(changePoker(settings, body));
});

test("random games end with one winner, and no chip is lost or made", (t) => {
  for (let round = 0; round < 25; round++) {
    const names = Array.from({ length: 2 + (round % 9) }, (_, i) => `P${i}`);
    const { game, view, until, chips, wins } = setup(t, names, { stack: 500, minutes: 2 });
    for (let moves = 0; ; moves++) {
      until("turn", "end");
      if (game.phase === "end") break;
      assert.ok(moves < 20_000, "never ends");
      const { holder, turn } = view();
      const { options } = view(holder!);
      const { raise } = options!;
      const dice = randomInt(10);
      if (raise) assert.ok(raise.min <= raise.max);
      if (dice < 2 && options!.call) game.act(holder!, "fold", 0, turn);
      else if (dice < 5 && raise) game.act(holder!, "raise", dice === 2 ? raise.max : randomInt(raise.min, raise.max + 1), turn);
      else game.act(holder!, "call", 0, turn);
      assert.equal(chips(), 500 * names.length);
      for (const p of view().players) assert.ok(p.chips >= 0 && p.chips % 10 === 0);
    }
    assert.equal(view().players.filter((p) => p.chips).length, 1);
    assert.equal(view().ranking!.length, names.length);
    assert.equal(Object.values(wins).length, 1);
    game.close();
    t.mock.timers.reset();
  }
});
