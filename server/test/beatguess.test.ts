import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { judge } from "../src/beatguess/answers.ts";
import Game, { TIMING, type Clip } from "../src/beatguess/game.ts";
import { isOriginal, matching } from "../src/beatguess/previews.ts";
import type { ChatLine } from "../src/beatguess/protocol.ts";
import { changeBeatGuess, defaultBeatGuess, type BeatGuessSettings } from "../src/beatguess/settings.ts";
import { GENRES, PACKS, SONGS, songsFor, type Song } from "../src/beatguess/songs.ts";
import type { Person } from "../src/rooms.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
const song = (title: string, artists: string[] = ["Some Singer"], aliases: string[] = []): Song => ({ title, artists, genre: "pop", aliases });
const LIST = Array.from({ length: 12 }, (_, i) => song(`Secret Melody ${i}`, [`Hidden Band ${i}`]));

async function setup(t: TestContext, names: string[], change: Partial<BeatGuessSettings> = {}, options: { songs?: Song[]; load?: (song: Song) => Promise<Clip | undefined>; heard?: Set<Song> } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: Record<string, { event: string; data: any }[]> = {};
  const loaded: Song[] = [];
  const dropped: Clip[] = [];
  let over = 0;
  const game = new Game(names.map(person), { ...defaultBeatGuess(), hints: 0, songs: 5, ...change }, {
    songs: [options.songs ?? LIST], heard: options.heard ?? new Set(), timing: TIMING, ended: () => over++,
    load: options.load ?? (async (one) => {
      loaded.push(one);
      return { audio: `/clip${loaded.length}`, cover: "/cover", link: "https://www.deezer.com/track/1" };
    }),
    drop: (clip) => dropped.push(clip),
    send: (id, event, data) => (sent[id] ??= []).push({ event, data: structuredClone(data) }),
  });
  for (const name of names) game.setOnline(name.toLowerCase(), true);
  t.after(() => game.close());
  const settle = async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  };
  const pass = async (seconds: number) => {
    t.mock.timers.tick(seconds * 1000);
    await settle();
  };
  await settle();
  /** Goes to the next song and returns it. */
  const start = async () => {
    for (let i = 0; game.phase !== "playing" && i < 40; i++) await pass(1);
    assert.equal(game.phase, "playing");
    return loaded[game.state("").song - 1]!;
  };
  const lines = (id: string) => (sent[id] ?? []).filter((m) => m.event === "chat").map((m) => m.data as ChatLine);
  return { game, sent, pass, start, lines, loaded, dropped, over: () => over };
}

test("guesses forgive typos, brackets, articles and accents, and can name both at once", () => {
  const titles: [string, Song][] = [
    ["bohemian rapsody", song("Bohemian Rhapsody")], ["dont stop believing", song("Don't Stop Believin'")],
    ["satisfaction", song("(I Can't Get No) Satisfaction")], ["i cant get no satisfaction", song("(I Can't Get No) Satisfaction")],
    ["YMCA", song("Y.M.C.A.")], ["baby one more time", song("...Baby One More Time")], ["schones ding", song("Schönes Ding")],
    ["schoenes ding", song("Schönes Ding")], ["real slim shady", song("The Real Slim Shady")], ["halo", song("Halo")],
    ["head and heart", song("Head & Heart")], ["country roads", song("Take Me Home, Country Roads", ["John Denver"], ["Country Roads"])],
    ["i think its dancing queen", song("Dancing Queen")],
  ];
  for (const [guess, one] of titles) assert.equal(judge(guess, one).title, "right", guess);
  for (const [guess, name] of [["beatles", "The Beatles"], ["pink", "P!nk"], ["kesha", "Ke$ha"], ["aha", "a-ha"], ["beyonce", "Beyoncé"], ["acdc", "AC/DC"]] as const) {
    assert.equal(judge(guess, song("Unrelated Title", [name])).artist, "right", guess);
  }
  for (const guess of ["queen jump", "Jump - Queen", "jump by queen"]) {
    assert.deepEqual(judge(guess, song("Jump", ["Queen"])), { title: "right", artist: "right" }, guess);
  }
  assert.equal(judge("jamp", song("Jump")).title, "close");
  assert.equal(judge("8 rings", song("7 rings")).title, "wrong", "numbers have to be exact");
  assert.equal(judge("hello everyone", song("Hello")).title, "wrong");
  assert.equal(judge("no idea", song("Jump")).title, "wrong");
});

test("every song is complete, and none is there twice", () => {
  const seen = new Set<string>();
  for (const pack of PACKS) {
    assert.ok(SONGS[pack].length >= 30, pack);
    for (const { title, artists, genre } of SONGS[pack]) {
      assert.ok(title && artists.length && artists.every(Boolean), `${pack}: ${title}`);
      assert.ok(GENRES.includes(genre), `${pack}: ${title} has the genre ${genre}`);
      const key = `${artists[0]} ${title}`;
      assert.ok(!seen.has(key), key);
      seen.add(key);
      for (const guess of [title, title.replace(/\([^)]*\)/g, "")]) assert.equal(judge(guess, { title, artists, genre, aliases: [] }).title, "right", title);
    }
  }
  assert.deepEqual(SONGS.older.find((one) => one.title === "September")?.artists, ["Earth, Wind & Fire"]);
});

test("genres narrow the packs down", () => {
  const songs = songsFor(["80s", "90s"], ["hiphop"]);
  assert.equal(songs.length, 2);
  assert.ok(songs.every((list) => list.length >= 10 && list.every((one) => one.genre === "hiphop")));
  assert.deepEqual(songsFor(["80s"], [...GENRES]), [SONGS["80s"]]);
  for (const genre of GENRES) assert.ok(songsFor(defaultBeatGuess().packs, [genre]).flat().length >= 30, genre);
});

test("the original recording is preferred to covers and remixes", () => {
  const hit = (artist: string, title: string) => ({ artist, title, audio: "a", cover: "c", link: "l" });
  const wanted = song("Take On Me", ["a-ha"]);
  const hits = matching([hit("Karaoke Kings", "Take On Me"), hit("a-ha", "Take On Me (Live)"), hit("a-ha", "Hunting High and Low"), hit("a-ha", "Take On Me (Remastered 2015)")], wanted);
  assert.deepEqual(hits.map((one) => one.title), ["Take On Me (Live)", "Take On Me (Remastered 2015)"]);
  assert.deepEqual(hits.map((one) => isOriginal(one, wanted)), [false, true]);
});

test("speed and the artist bring points, which show after the song", async (t) => {
  const { game, start, pass } = await setup(t, ["Ann", "Bob", "Cat"], { seconds: 20 });
  const { title, artists } = await start();
  game.chat("ann", title); // 100 + 350 + 50
  game.chat("ann", artists[0]!); // + 100
  await pass(10);
  game.chat("bob", title); // 100 + 175 + 50 * 2/3 = 308
  assert.deepEqual(game.state("ann").players.map((p) => p.score), [0, 0, 0]);
  await pass(10);
  assert.equal(game.phase, "reveal");
  const state = game.state("cat");
  assert.deepEqual([state.title, state.artist], [title, artists[0]]);
  assert.deepEqual(state.result?.points, { ann: 600, bob: 310, cat: 0 });
  assert.deepEqual(state.players.map((p) => [p.id, p.rank, p.score]), [["ann", 1, 600], ["bob", 2, 310], ["cat", 3, 0]]);
});

test("a song ends early only when everyone has all of it", async (t) => {
  const { game, start } = await setup(t, ["Ann", "Bob"]);
  const { title, artists } = await start();
  game.chat("ann", `${title} ${artists[0]}`);
  game.chat("bob", title);
  assert.equal(game.phase, "playing");
  game.chat("bob", artists[0]!);
  assert.equal(game.phase, "reveal");
  assert.equal(game.state("ann").result?.everyone, true);
});

test("without the artist, the title is enough", async (t) => {
  const { game, start } = await setup(t, ["Ann", "Bob"], { artist: false });
  const { title } = await start();
  for (const id of ["ann", "bob"]) game.chat(id, title);
  assert.equal(game.phase, "reveal");
});

test("nobody learns the song from others or from what the page receives", async (t) => {
  const { game, sent, start, lines } = await setup(t, ["Ann", "Bob"]);
  const { title, artists } = await start();
  game.chat("ann", title);
  game.chat("ann", title);
  game.chat("ann", "so easy, " + title);
  game.chat("ann", "psst, a secret");
  game.chat("ann", artists[0]!);
  game.chat("ann", artists[0]!);
  const seen = JSON.stringify(sent.bob);
  for (const spoiler of [title, artists[0]!, "psst", "/cover", "deezer"]) assert.ok(!seen.includes(spoiler), spoiler);
  assert.equal(game.state("bob").mask, title.replace(/[^ ]/g, "_"));
  assert.equal(lines("ann").filter((line) => line.kind === "info").length, 3);
  game.chat("bob", title.slice(0, 9));
  game.chat("bob", title.replace("Secret", "Sxxxxt")); // Four letters off
  assert.equal(lines("bob").at(-1)?.kind, "close");
  assert.notEqual(lines("ann").at(-1)?.kind, "close");
});

test("hints show letters but never all of them", async (t) => {
  const { game, start, pass } = await setup(t, ["Ann", "Bob"], { hints: 5, seconds: 30 }, { songs: [song("Low"), song("Hey"), song("One"), song("Two"), song("Six")] });
  await start();
  const hidden = () => game.state("ann").mask!.split("_").length - 1;
  assert.equal(hidden(), 3);
  await pass(10);
  assert.equal(hidden(), 2);
  await pass(19);
  assert.equal(hidden(), 1);
});

test("a game plays different songs, cleans up, and gives the room back", async (t) => {
  const heard = new Set<Song>();
  const { game, start, pass, loaded, dropped, over } = await setup(t, ["Ann", "Bob"], { songs: 5 }, { heard });
  for (let i = 0; i < 5; i++) {
    await start();
    await pass(25);
  }
  await pass(7);
  assert.equal(game.phase, "end");
  await pass(8);
  assert.equal(over(), 1);
  assert.equal(new Set(loaded).size, 5);
  assert.equal(heard.size, 5);
  game.close();
  await pass(0);
  assert.equal(new Set(dropped.map((clip) => clip.audio)).size, 5);
});

test("songs that do not load are skipped, and without any music the game ends", async (t) => {
  let tries = 0;
  const some = await setup(t, ["Ann", "Bob"], {}, { load: async () => (++tries % 3 ? undefined : { audio: "/a", link: "" }) });
  for (let i = 0; some.game.phase !== "playing" && i < 10; i++) await some.pass(1);
  assert.equal(some.game.phase, "playing");
  some.game.close();
  t.mock.timers.reset();
  const none = await setup(t, ["Ann", "Bob"], {}, { load: async () => { throw new Error("offline"); } });
  assert.equal(none.game.phase, "end");
  assert.equal(none.game.state("ann").failed, true);
});

test("people can leave, come back with their points, and are not waited for", async (t) => {
  const { game, start, pass } = await setup(t, ["Ann", "Bob", "Cat"], { artist: false });
  const { title } = await start();
  game.chat("ann", title);
  game.chat("bob", title);
  game.leave("cat");
  assert.equal(game.phase, "reveal");
  const { score } = game.state("ann").players.find((p) => p.id === "ann")!;
  assert.ok(score > 400);
  game.leave("ann");
  game.join(person("Ann"), true);
  assert.equal(game.state("ann").players.find((p) => p.id === "ann")!.score, score);
  game.leave("ann");
  await pass(10);
  assert.equal(game.phase, "end", "nobody to play against");
});

test("settings are checked", () => {
  const settings = defaultBeatGuess();
  assert.equal(changeBeatGuess(settings, { packs: ["german", "80s", "80s"], seconds: 30 }), undefined);
  assert.deepEqual(settings.packs, ["80s", "german"]);
  assert.equal(changeBeatGuess(settings, { genres: ["rock", "pop", "rock"] }), undefined);
  assert.deepEqual(settings.genres, ["pop", "rock"]);
  for (const bad of [{ genres: [] }, { genres: ["polka"] }, { packs: [] }, { packs: ["polka"] }, { songs: 99 }, { seconds: 12 }, { hints: -1 }, { other: 1 }]) {
    assert.ok(changeBeatGuess(settings, bad), JSON.stringify(bad));
  }
});
