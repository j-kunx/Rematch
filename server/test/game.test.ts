import assert from "node:assert/strict";
import { test } from "node:test";
import type { Socket } from "socket.io";
import Game, { type Pano } from "../src/geobingo/game.ts";
import Player from "../src/geobingo/player.ts";
import { randomWords } from "../src/geobingo/words.ts";

const pano: Pano = { pano: { pano: "abc", pov: { heading: 0, pitch: 0, zoom: 1 } }, position: { lat: 1, long: 2 } };
const online = (id: string) => {
  const player = new Player(id, id);
  player.sockets.add({ emit() {} } as unknown as Socket);
  return player;
};
function setup(t: { after(fn: () => void): void }) {
  const [host, guest] = [online("host"), online("guest")];
  const game = new Game(host, "room");
  host.lobby = game;
  game.join(guest);
  t.after(() => game.close());
  return { game, host, guest };
}

test("random words are unique and running out does not hang", () => {
  const all = randomWords(10_000);
  assert.ok(all.length > 200);
  assert.equal(new Set(all.map((w) => JSON.stringify(w))).size, all.length);
  assert.deepEqual(randomWords(1, all), []);
});

test("a full game scores two rounds, and going back to voting does not count twice", (t) => {
  const { game, host, guest } = setup(t);
  game.start();
  assert.ok(game.toggleCapture(host, pano, 0));
  assert.ok(game.toggleCapture(guest, pano, 1));
  assert.ok(game.toggleCapture(guest, pano, 2));
  assert.ok(game.toggleCapture(guest, pano, 2), "second click takes it back");
  game.end();
  game.editCapture(0, { extrapoint: true });
  game.editCapture(1, { removed: true });
  game.goToScore();
  game.backToVoting();
  game.goToScore();
  let state = game.toGameState();
  assert.ok(state.gamePhase === "score");
  assert.deepEqual(state.score, { host: { id: "host", points: 2 } });
  game.nextRound();
  game.start();
  game.toggleCapture(host, pano, 0);
  game.end();
  game.goToScore();
  state = game.toGameState();
  assert.ok(state.gamePhase === "score");
  assert.equal(state.score.host?.points, 3);
  assert.equal(state.oldScore.host?.points, 2);
});

test("locations stay secret during a round and names stay secret in anonymous voting", (t) => {
  const { game, guest } = setup(t);
  game.anonVoting = true;
  game.start();
  game.toggleCapture(guest, pano, 0);
  assert.ok(!JSON.stringify(game.toGameState()).includes("abc"));
  game.end();
  const state = game.toGameState();
  assert.ok(state.gamePhase === "gameover");
  assert.equal(state.captures[0]?.player, null);
});

test("words cannot change and captures need a real word while a round is on", (t) => {
  const { game, host } = setup(t);
  game.start();
  game.deleteWord(0);
  assert.equal(game.words.length, 5);
  assert.equal(game.toggleCapture(host, pano, 99), false);
});

test("kicked players cannot return, and removing the last capture ends the vote", (t) => {
  const { game, guest } = setup(t);
  game.start();
  game.toggleCapture(guest, pano, 0);
  game.end();
  game.kick("guest");
  assert.equal(game.phase, "lobby");
  assert.equal(guest.lobby, undefined);
  assert.match(game.join(guest) ?? "", /kicked/);
});

test("scores survive leaving and coming back", (t) => {
  const { game, guest } = setup(t);
  game.start();
  game.toggleCapture(guest, pano, 0);
  game.end();
  game.goToScore();
  game.nextRound();
  game.leave(guest);
  assert.equal(game.join(guest), undefined);
  const state = game.toGameState();
  assert.ok(state.gamePhase === "lobby");
  assert.equal(state.score.guest?.points, 1);
});
