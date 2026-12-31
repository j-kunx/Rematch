// Checks that every title in server/src/posterguess/titles.ts has a poster.
// Run: node scripts/posters.mts, or with one list only: node scripts/posters.mts anime
import { findFilms, findPoster } from "../server/src/posterguess/posters.ts";
import { KINDS, TITLES, type Kind, type Title } from "../server/src/posterguess/titles.ts";

const only = process.argv[2];
const chosen = KINDS.filter((kind) => !only || kind === only);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const report = (what: string, { kind, title, year }: Title) => {
  bad++;
  console.log(`${what.padEnd(8)} ${kind}: ${title} (${year})`);
};
/** Tries again after a while, as every site allows only so many searches. */
async function patient<T>(search: () => Promise<T>, tries = 4): Promise<T> {
  try {
    return await search();
  } catch (e) {
    if (tries <= 1) throw e;
    await wait(15_000);
    return patient(search, tries - 1);
  }
}

async function films(kinds: Kind[]): Promise<void> {
  const all = kinds.flatMap((kind) => TITLES[kind]);
  for (let i = 0; i < all.length; i += 16) {
    const some = all.slice(i, i + 16);
    try {
      const found = await patient(() => findFilms(some));
      for (const film of some) if (!found.has(film)) report("MISSING", film);
    } catch (e) {
      for (const film of some) report((e as Error).message, film);
    }
    await wait(3000);
  }
}
async function shows(kinds: Kind[], pace: number): Promise<void> {
  for (const show of kinds.flatMap((kind) => TITLES[kind])) {
    const pause = wait(pace);
    try {
      if (!(await patient(() => findPoster(show)))) report("MISSING", show);
    } catch (e) {
      report((e as Error).message, show);
    }
    await pause;
  }
}
const among = (...kinds: Kind[]) => chosen.filter((kind) => kinds.includes(kind));
// TVmaze allows 20 searches in 10 seconds, AniList 30 in a minute, and Wikipedia is slower still.
await Promise.all([films(among("movies", "animated")), shows(among("series", "cartoons"), 550), shows(among("anime"), 2100)]);
console.log(`${chosen.flatMap((kind) => TITLES[kind]).length} titles, ${bad} with a problem`);
