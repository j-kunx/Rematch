import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game from "./game.ts";
import { changeBlast, defaultBlast, type BlastSettings } from "./settings.ts";

/** A direction from 0 to 4, + 8 for a bomb, + 16 for the action. */
const command = z.int().min(0).max(28).refine((n) => (n & 7) <= 4);

const module: GameModule<BlastSettings> = {
  id: "blast",
  name: "Blast",
  minPlayers: 2,
  defaults: defaultBlast,
  change: changeBlast,
  teams: (settings) => settings.teams,
  check(_people, settings, teams) {
    if (settings.teams && new Set(teams.values()).size < 2) return "At least two teams need players.";
  },
  events: {
    go: z.tuple([z.int().min(1), z.array(command).min(1).max(12)]),
  },
  maxMessage: 1024,
  rate: 450, // Pages send up to 40 times a second
  create: (deps) => new Game(deps),
};
export default module;
