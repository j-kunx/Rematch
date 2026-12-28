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
  const ended: string[] = [];
  const game = new Game(host, "room", () => ended.push(game.phase));
  game.join(host);
  game.join(guest);
  t.after(() => game.close());
  return { game, host, guest, ended };
}

test("random words are unique and running out does not hang", () => {
  const all = randomWords(10_000);
  assert.ok(all.length > 200);
  assert.equal(new Set(all.map((w) => JSON.stringify(w))).size, all.length);
  assert.deepEqual(randomWords(1, all), []);
});

test("a full game scores two rounds, and going back to voting does not count twice", (t) => {
  const { game, host, guest, ended } = setup(t);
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
  assert.deepEqual(ended, ["lobby"], "the room hears about it");
  game.start();
  game.toggleCapture(host, pano, 0);
  game.end();
  game.goToScore();
  state = game.toGameState();
  assert.ok(state.gamePhase === "score");
  assert.equal(state.score.host?.points, 3);
  assert.equal(state.oldScore.host?.points, 2);
  game.stop();
  assert.equal(game.lobby().points.host, 3, "leaving the score screen keeps the round");
  game.start();
  game.toggleCapture(host, pano, 0);
  game.stop();
  assert.equal(game.lobby().points.host, 3, "an unfinished round does not count");
  assert.equal(ended.length, 1, "stopping comes from the room itself");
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

test("a round without photos shows its result instead of vanishing", (t) => {
  const { game, ended } = setup(t);
  game.start();
  game.end();
  assert.equal(game.phase, "score");
  assert.deepEqual(ended, [], "the room stays in the game");
  game.backToVoting();
  assert.equal(game.phase, "score", "there are no photos to go back to");
  game.nextRound();
  assert.deepEqual(ended, ["lobby"]);
});

test("captures need a real word", (t) => {
  const { game, host } = setup(t);
  game.start();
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
  assert.equal(game.lobby().points.guest, 1);
});

test("someone back after a long time replaces their old entry, also as host", (t) => {
  const { game, host } = setup(t);
  game.leave(host);
  const again = online("host");
  game.join(again);
  assert.equal(game.players.size, 2);
  assert.equal(game.host, again);
});
