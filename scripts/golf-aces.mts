// Checks that every hole can be finished, and writes holes in one to server/test/golf-aces.json, where the tests play them again.
// Needed after every change to the holes or to how balls move. Takes less than a minute: node scripts/golf-aces.mts
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { holesOf } from "../server/src/golf/courses.ts";
import { solve, findAces } from "../server/src/golf/solve.ts";
import { tricksOf } from "../server/src/golf/physics.ts";
const all = holesOf("all");
if (isMainThread) {
  const known: Record<string, object[]> = {};
  const lines: string[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 3) }, async () => {
    while (next < all.length) {
      const i = next++;
      await new Promise<void>((done, fail) => {
        new Worker(new URL(import.meta.url), { workerData: i })
          .on("message", (m) => {
            known[m.name] = m.shots;
            lines[i] = m.line;
          })
          .on("error", fail)
          .on("exit", () => done());
      });
    }
  }));
  console.log(lines.join("\n"));
  writeFileSync(new URL("../server/test/golf-aces.json", import.meta.url), JSON.stringify(Object.fromEntries(all.map(({ hole }) => [hole.name, known[hole.name]])), null, 1) + "\n");
} else {
  const { hole } = all[workerData]!;
  const until = Date.now() + 25_000;
  const { strokes } = solve(hole, 40, 7);
  // One shot for each trick
  const picked = new Map<string, object>();
  for (let tries = 1500; tries <= 12_000 && Date.now() < until; tries *= 2) {
    const found = findAces(hole, tries).map(({ shot, ball }) => ({ shot, tricks: tricksOf(ball.feats, 1) }));
    for (const { shot, tricks } of found.sort((a, b) => b.tricks.length - a.tricks.length)) {
      for (const trick of tricks) if (!picked.has(trick)) picked.set(trick, shot);
    }
    if (found.length) break;
  }
  parentPort!.postMessage({
    name: hole.name, shots: [...new Set(picked.values())],
    line: `${hole.name.padEnd(18)} par ${hole.par}  ${strokes ? `solved in ${strokes}` : "NOT SOLVED"}  ${[...picked.keys()].join(", ")}`,
  });
}
