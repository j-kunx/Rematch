import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import sharp from "sharp";
import { judge } from "../src/posterguess/answers.ts";
import Game, { TIMING } from "../src/posterguess/game.ts";
import { blurred, STEPS, type Poster } from "../src/posterguess/posters.ts";
import type { ChatLine, Picture } from "../src/posterguess/protocol.ts";
import { changePosterGuess, defaultPosterGuess, type PosterGuessSettings } from "../src/posterguess/settings.ts";
import { ERAS, eraOf, GENRES, KINDS, TITLES, titlesFor, type Title } from "../src/posterguess/titles.ts";
import type { Person } from "../src/rooms.ts";

const person = (name: string): Person => ({ id: name.toLowerCase(), name, avatar: [0, 0, 0, 0] });
const film = (title: string, aliases: string[] = []): Title => ({ title, year: 2001, kind: "movies", genre: "drama", aliases });
const LIST = Array.from({ length: 12 }, (_, i) => film(`Secret Voyage ${i}`));
const POSTER: Poster = { steps: Array.from({ length: 4 }, (_, i) => Buffer.from(`step${i}`)), clear: Buffer.from("clear"), link: "https://en.wikipedia.org/wiki/Secret" };

async function setup(t: TestContext, names: string[], change: Partial<PosterGuessSettings> = {}, options: { titles?: Title[]; load?: (title: Title) => Promise<Poster | undefined>; seen?: Set<unknown> } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: Record<string, { event: string; data: any }[]> = {};
  const loaded: Title[] = [];
  const won: string[] = [];
  let over = 0;
  const game = new Game({
    people: names.map(person), settings: { ...defaultPosterGuess(), hints: 0, posters: 5, seconds: 20, ...change },
    titles: [options.titles ?? LIST], seen: options.seen ?? new Set(), timing: TIMING,
    load: options.load ?? (async (title) => (loaded.push(title), POSTER)),
    won: (id) => void won.push(id), ended: () => over++,
    send: (id, event, data) => void (sent[id] ??= []).push({ event, data }),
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
  /** Goes to the next poster and returns its title. */
  const start = async () => {
    for (let i = 0; game.phase !== "playing" && i < 40; i++) await pass(1);
    assert.equal(game.phase, "playing");
    return loaded[game.state("").poster - 1]!.title;
  };
  const lines = (id: string) => (sent[id] ?? []).filter((m) => m.event === "chat").map((m) => m.data as ChatLine);
  const pictures = (id: string) => (sent[id] ?? []).filter((m) => m.event === "picture").map((m) => String((m.data as Picture).image));
  return { game, sent, won, pass, start, lines, pictures, over: () => over };
}

test("guesses forgive typos and other names, but not other parts of a series", () => {
  const find = (title: string) => KINDS.flatMap((kind) => TITLES[kind]).find((one) => one.title === title)!;
  for (const [guess, title] of [
    ["lord of the rings the two towers", "The Lord of the Rings: The Two Towers"], ["herr der ringe 2", "The Lord of the Rings: The Two Towers"],
    ["zurück in die zukunft", "Back to the Future"], ["zuruck in die zukunft", "Back to the Future"], ["shingeki no kyojin", "Attack on Titan"],
    ["i think its inception", "Inception"], ["ist das titanic", "Titanic"], ["it", "It"], ["walle", "WALL-E"], ["spiderman", "Spider-Man"],
    ["the shawshenk redemption", "The Shawshank Redemption"], ["game of throns", "Game of Thrones"], ["b99", "Brooklyn Nine-Nine"],
  ] as const) assert.equal(judge(guess, find(title)), "right", guess);
  for (const [guess, title] of [
    ["toy story", "Toy Story 3"], ["toy story 3", "Toy Story"], ["lord of the rings", "The Lord of the Rings: The Two Towers"],
    ["the dark knight rises", "The Dark Knight"], ["dark knight", "The Dark Knight Rises"], ["harry potter", "Harry Potter and the Chamber of Secrets"],
    ["dragon ball", "Dragon Ball Z"], ["alien", "Aliens"],
  ] as const) assert.equal(judge(guess, find(title)), "close", guess);
  for (const [guess, title] of [["the", "The Matrix"], ["no idea", "Inception"], ["it is hard", "It"], ["shrek", "Titanic"]] as const) {
    assert.equal(judge(guess, find(title)), "wrong", guess);
  }
});

test("every title is complete, there once in its list, and can be guessed", () => {
  for (const kind of KINDS) {
    assert.ok(TITLES[kind].length >= 30, kind);
    assert.equal(new Set(TITLES[kind].map((one) => one.title)).size, TITLES[kind].length, `${kind} has a title twice`);
    for (const one of TITLES[kind]) {
      assert.ok(one.title && one.year > 1900 && one.year < 2100 && GENRES.includes(one.genre), `${kind}: ${one.title}`);
      for (const guess of [one.title, ...one.aliases]) assert.equal(judge(guess, one), "right", `${one.title}: ${guess}`);
    }
    // Nobody may get a point for the name of something else. Only articles make no difference.
    const bare = (title: string) => title.replace(/^The /, "");
    for (const one of TITLES[kind]) for (const other of TITLES[kind]) {
      if (bare(one.title) !== bare(other.title)) assert.notEqual(judge(other.title, one), "right", `${other.title} counts as ${one.title}`);
    }
  }
});

test("categories, genres and times narrow the choice down", () => {
  assert.deepEqual([1989, 1990, 2009, 2010, 2025].map(eraOf), ["older", "90s", "2000s", "2010s", "2020s"]);
  const [anime] = titlesFor({ kinds: ["anime"], genres: ["horror"], eras: ["2010s"] });
  assert.ok(anime!.length && anime!.every((one) => one.kind === "anime" && one.genre === "horror" && eraOf(one.year) === "2010s"));
  for (const genre of GENRES) assert.ok(titlesFor({ kinds: [...KINDS], genres: [genre], eras: [...ERAS] }).flat().length >= 30, genre);
  const settings = defaultPosterGuess();
  assert.ok(changePosterGuess(settings, { kinds: [] }));
  assert.ok(changePosterGuess(settings, { kinds: ["books"] }));
  assert.ok(changePosterGuess(settings, { seconds: 31 }));
  assert.equal(changePosterGuess(settings, { kinds: ["anime", "movies", "anime"], seconds: 60 }), undefined);
  assert.deepEqual([settings.kinds, settings.seconds], [["movies", "anime"], 60]);
});

test("speed brings points, and the winner is counted", async (t) => {
  const { game, start, pass, won, over } = await setup(t, ["Ann", "Bob", "Cat"]);
  game.chat("ann", await start()); // Before the round the text is only chat, now 100 + 350 + 50
  await pass(10);
  game.chat("bob", game.state("ann").title!); // 100 + 175 + 50 * 2/3 = 308
  assert.deepEqual(game.state("ann").players.map((p) => p.score), [0, 0, 0]);
  await pass(10);
  assert.equal(game.phase, "reveal");
  assert.deepEqual(game.state("cat").result?.points, { ann: 500, bob: 310, cat: 0 });
  for (let i = 1; i < 5; i++) {
    await start();
    await pass(20);
    await pass(7);
  }
  assert.equal(game.phase, "end");
  assert.deepEqual(won, ["ann"]);
  await pass(8);
  assert.equal(over(), 1);
});

test("the blur goes step by step, and only those who know the title see the clear poster", async (t) => {
  const { game, sent, start, pass, pictures, lines } = await setup(t, ["Ann", "Bob"]);
  const title = await start();
  assert.deepEqual(pictures("bob"), ["step0"]);
  await pass(5);
  game.chat("ann", title);
  game.chat("ann", `psst, ${title}`);
  game.chat("ann", "so easy");
  await pass(10);
  assert.deepEqual(pictures("ann"), ["step0", "step1", "clear"]);
  assert.deepEqual(pictures("bob"), ["step0", "step1", "step2", "step3"]);
  const seen = JSON.stringify(sent.bob);
  for (const spoiler of [title, "psst", "so easy", "wikipedia", "2001"]) assert.ok(!seen.includes(spoiler), spoiler);
  assert.equal(game.state("bob").mask, title.replace(/[^ ]/g, "_"));
  assert.ok(lines("bob").some((line) => line.text === "Ann guessed it!"));

  game.setOnline("bob", false);
  game.setOnline("bob", true);
  assert.equal(pictures("bob").at(-1), "step3", "someone who reloads gets the picture again");
  await pass(5);
  assert.equal(pictures("bob").at(-1), "clear");
  assert.equal(game.state("bob").title, title);
});

test("the round ends when everyone has it, and close guesses stay secret", async (t) => {
  const { game, start, lines } = await setup(t, ["Ann", "Bob"], {}, { titles: Array.from({ length: 12 }, (_, i) => film(`Grand Voyage Part ${i}`)) });
  const title = await start();
  game.chat("ann", "grand voyage");
  assert.equal(lines("ann").at(-1)?.kind, "close");
  assert.ok(!lines("bob").some((line) => line.text.includes("grand voyage")));
  game.chat("ann", title);
  assert.equal(game.phase, "playing");
  game.chat("bob", title);
  assert.equal(game.phase, "reveal");
  assert.equal(game.state("bob").result?.everyone, true);
});

test("the length of the title can stay secret, and hints show letters", async (t) => {
  const secret = await setup(t, ["Ann", "Bob"], { lengths: false, hints: 5 });
  await secret.start();
  await secret.pass(18);
  assert.equal(secret.game.state("ann").mask, undefined);
  secret.game.close();
  t.mock.timers.reset();
  const open = await setup(t, ["Ann", "Bob"], { hints: 2 });
  const title = await open.start();
  await open.pass(19);
  const mask = open.game.state("ann").mask!;
  assert.equal([...mask].filter((c) => c !== "_" && c !== " ").length, 2);
  assert.ok([...mask].every((c, i) => c === "_" || c === title[i]));
});

test("titles do not come twice, broken posters are skipped, and without any the game ends", async (t) => {
  const seen = new Set<unknown>(LIST.slice(0, 6));
  const tried: Title[] = [];
  const { game, pass } = await setup(t, ["Ann", "Bob"], {}, { seen, load: async (title) => (tried.push(title), tried.length === 1 ? undefined : POSTER) });
  await pass(3);
  assert.equal(game.phase, "playing");
  assert.ok(tried.every((title) => !LIST.slice(0, 6).includes(title)));
  game.close();
  t.mock.timers.reset();
  const broken = await setup(t, ["Ann", "Bob"], {}, { load: async () => undefined });
  assert.equal(broken.game.phase, "end");
  assert.equal(broken.game.state("ann").failed, true);
  assert.deepEqual(broken.won, []);
});

test("a poster is blurred on the server, less with every step", async () => {
  // Black and white stripes: the more blur, the less contrast
  const stripes = Buffer.alloc(200 * 300 * 3, 0).map((_, i) => (Math.floor((Math.floor(i / 3) % 200) / 20) % 2 ? 255 : 0));
  const { steps, clear } = await blurred(await sharp(stripes, { raw: { width: 200, height: 300, channels: 3 } }).png().toBuffer());
  assert.equal(steps.length, STEPS);
  const contrast = async (image: Buffer) => (await sharp(image).extract({ left: 150, top: 200, width: 60, height: 60 }).stats()).channels[0]!.stdev;
  const all = [await contrast(steps[0]!), await contrast(steps[12]!), await contrast(steps.at(-1)!), await contrast(clear)];
  assert.ok(all[0]! < all[3]! / 3, `nothing to see at first, but the contrast is ${all[0]}`);
  assert.deepEqual(all, all.toSorted((a, b) => a - b));
  assert.equal((await sharp(clear).metadata()).height, 720);
});
