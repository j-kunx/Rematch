import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game from "./game.ts";
import { changeCurves, type CurvesSettings, defaultCurves } from "./settings.ts";

const module: GameModule<CurvesSettings> = {
  id: "curves",
  name: "Curves",
  minPlayers: 2,
  defaults: defaultCurves,
  change: changeCurves,
  teams: ({ teams }) => teams,
  check(_people, settings, teams) {
    if (settings.teams && new Set(teams.values()).size < 2) return "At least two teams need players.";
  },
  events: {
    steer: z.tuple([z.int().min(0).max(1e6), z.int().min(-3200).max(3200), z.union([z.literal(0), z.literal(1)])]),
  },
  maxMessage: 256,
  rate: 300, // Pages send up to 30 times a second
  create: (deps) => new Game(deps),
};
export default module;
