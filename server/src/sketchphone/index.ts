import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game, { TIMING } from "./game.ts";
import { changeSketch, defaultSketch, type SketchSettings } from "./settings.ts";

const step = z.int().min(0).max(30);
const index = z.int().min(0).max(100);
const color = z.int().min(0).max(25);
/** A line may go past the edges of the page. */
const at = z.int().min(-2000).max(3000);
/** Whole points after the first number, or after color and size. */
const isLine = (list: number[]) => list.length <= 400 && list.length % 2 === 1;
const op = z.union([
  z.tuple([z.literal(0), color, z.int().min(4).max(40), at, at], at).refine(isLine),
  z.tuple([z.literal(1), at, at], at).refine(isLine),
  z.tuple([z.literal(2), color, z.int().min(0).max(799), z.int().min(0).max(599)]),
  z.tuple([z.literal(3)]),
  z.tuple([z.literal(4)]),
]);

const module: GameModule<SketchSettings> = {
  id: "sketchphone",
  name: "Sketch Phone",
  minPlayers: 3,
  defaults: defaultSketch,
  change: changeSketch,
  events: {
    text: z.tuple([step, z.string().max(1000)]),
    idea: z.tuple([step]),
    draw: z.tuple([step, z.array(op).max(200)]),
    undo: z.tuple([step]),
    done: z.tuple([step, z.boolean()]),
    like: z.tuple([index, index, z.boolean()]),
    next: z.tuple([index, index]),
  },
  maxMessage: 48 * 1024,
  create: (deps) => new Game({ ...deps, timing: TIMING }),
};
export default module;
