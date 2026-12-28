import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game, { TIMING } from "./game.ts";
import { changeTanks, defaultTanks, type TanksSettings } from "./settings.ts";
import { WEAPONS } from "./weapons.ts";

const aim = z.tuple([z.number().min(-360).max(360), z.number().min(1).max(100), z.enum(WEAPONS)]);

const module: GameModule<TanksSettings> = {
  id: "tanks",
  name: "Tanks",
  minPlayers: 2,
  defaults: defaultTanks,
  change: changeTanks,
  teams: (settings) => settings.teams,
  check(_people, settings, teams) {
    if (settings.teams && new Set(teams.values()).size < 2) return "At least two teams need players.";
  },
  events: { drive: z.tuple([z.union([z.literal(-1), z.literal(1)])]), aim, fire: aim },
  maxMessage: 1024,
  // Driving sends about 20 messages a second
  rate: 300,
  create: (deps) => new Game(deps, TIMING),
};
export default module;
