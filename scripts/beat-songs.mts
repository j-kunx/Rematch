// Checks that every song in server/src/beatguessr/songs.ts has a clip, and shows those that are not the original.
// Run: node scripts/beat-songs.mts, or with one list only: node scripts/beat-songs.mts 80s
import { findPreview, isOriginal } from "../server/src/beatguessr/previews.ts";
import { SONGS } from "../server/src/beatguessr/songs.ts";

const only = process.argv[2];
const all = Object.entries(SONGS).filter(([pack]) => !only || pack === only).flatMap(([pack, songs]) => songs.map((song) => ({ pack, song })));
let bad = 0;
// Deezer allows 50 searches in 5 seconds.
await Promise.all(all.map(async ({ pack, song }, i) => {
  await new Promise((r) => setTimeout(r, i * 125));
  const name = `${pack}: ${song.artists.join(", ")} | ${song.title}`;
  try {
    const found = await findPreview(song);
    if (found && isOriginal(found, song)) return;
    console.log(found ? `OTHER    ${name}  ->  ${found.title}` : `MISSING  ${name}`);
  } catch (e) {
    console.log(`FAILED   ${name}: ${(e as Error).message}`);
  }
  bad++;
}));
console.log(`${all.length} songs, ${bad} with a problem`);
