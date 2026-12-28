// Plays every hole of Golf by trial and error and prints the fewest strokes it needed.
// Then it looks for holes in one. Helps to pick a par for new holes: node scripts/golf-solve.mts [allotment|dockside|summit|all] [shots per spot] [part of a hole's name]
import { tricksOf } from "../server/src/golf/physics.ts";
import { COURSES, holesOf, type CourseId } from "../server/src/golf/courses.ts";
import { findAces, solve } from "../server/src/golf/solve.ts";

const [, , name = "all", count = "60", part = ""] = process.argv;
if (name !== "all" && !Object.hasOwn(COURSES, name)) throw new Error(`There is no course "${name}".`);
const shots = Number(count);
for (const { course, hole } of holesOf(name as CourseId | "all").filter(({ hole }) => hole.name.includes(part))) {
  const { strokes, reached } = solve(hole, shots, 6);
  console.log(`${course.padEnd(10)} ${hole.name.padEnd(18)} par ${hole.par}  solved in ${strokes ?? "-"}  tried from ${reached.join(" ")}  `);
  for (const chip of [false, true]) {
    const found = findAces(hole, chip, 3000);
    const best = found.map((f) => ({ ...f, tricks: tricksOf(f.ball.feats, 1) })).sort((a, b) => b.tricks.length - a.tricks.length)[0];
    console.log(`    ${chip ? "chips" : "putts"}: ${found.length} of 3000 in one`, best ? JSON.stringify(best.shot) + " " + best.tricks.join(", ") : "");
  }
}
