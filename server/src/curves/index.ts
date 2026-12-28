import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game from "./game.ts";
import { changeCurves, type CurvesSettings, defaultCurves } from "./settings.ts";

const count = z.int().min(-1e6).max(1e9);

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
    steer: z.tuple([z.union([z.literal(-1), z.literal(0), z.literal(1)]), count, count]),
    ping: z.tuple([count, count]),
  },
  maxMessage: 256,
  // Fast fingers press and let go about 20 times a second
  rate: 300,
  create: (deps) => new Game(deps),
};
export default module;
