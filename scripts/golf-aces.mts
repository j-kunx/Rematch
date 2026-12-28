// Finds holes in one and writes them to server/test/golf-aces.json, where the tests play them again.
// Needed after every change to the holes or to how balls move: node scripts/golf-aces.mts
import { writeFileSync } from "node:fs";
import { holesOf } from "../server/src/golf/courses.ts";
import { tricksOf } from "../server/src/golf/physics.ts";
import { findAces } from "../server/src/golf/solve.ts";

const known: Record<string, object[]> = {};
for (const { hole } of holesOf("both")) {
  const picked = new Map<string, object>();
  for (const chip of [false, true]) {
    let found: ReturnType<typeof findAces> = [];
    for (let tries = 2000; !found.length && tries <= 16_000; tries *= 2) found = findAces(hole, chip, tries);
    const ranked = found.map(({ shot, ball }) => ({ shot, tricks: tricksOf(ball.feats, 1) })).sort((a, b) => b.tricks.length - a.tricks.length);
    // One putt and one chip, and one for each trick that no shot has shown yet
    for (const { shot, tricks } of ranked) {
      const fresh = tricks.filter((trick) => !picked.has(trick));
      if (fresh.length) for (const trick of fresh) picked.set(trick, shot);
    }
  }
  known[hole.name] = [...new Set(picked.values())];
  console.log(hole.name.padEnd(18), known[hole.name]!.length, [...picked.keys()].join(", "));
}
writeFileSync(new URL("../server/test/golf-aces.json", import.meta.url), JSON.stringify(known, null, 1) + "\n");
