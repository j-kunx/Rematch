import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game, { TIMING } from "./game.ts";
import { changeStadtLandFluss, checkStadtLandFluss, defaultStadtLandFluss, MAX_CATEGORIES, type StadtLandFlussSettings } from "./settings.ts";

const count = z.int().min(0).max(10_000);
const vote = z.boolean().nullable();

const module: GameModule<StadtLandFlussSettings> = {
  id: "stadtlandfluss",
  name: "Stadt Land Fluss",
  minPlayers: 2,
  defaults: defaultStadtLandFluss,
  change: changeStadtLandFluss,
  check: (_people, settings) => checkStadtLandFluss(settings),
  events: {
    write: z.tuple([count, z.int().min(0).max(MAX_CATEGORIES - 1), z.string().max(200)]),
    stop: z.tuple([count]),
    done: z.tuple([count, z.boolean()]),
    vote: z.tuple([count, count, vote]),
    same: z.tuple([count, count, vote]),
    ready: z.tuple([count]),
    next: z.tuple([count]),
  },
  create: (deps) => new Game(deps, TIMING),
};
export default module;
