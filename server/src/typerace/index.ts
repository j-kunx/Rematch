import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game, { TIMING } from "./game.ts";
import { changeTypeRace, defaultTypeRace, type TypeRaceSettings } from "./settings.ts";
import { text } from "./texts.ts";

const race = z.int().min(1).max(99);
const typed = z.string().max(60);

const module: GameModule<TypeRaceSettings> = {
  id: "typerace",
  name: "Type Race",
  minPlayers: 2,
  defaults: defaultTypeRace,
  change: changeTypeRace,
  events: {
    type: z.tuple([race, z.int().min(0).max(500), z.array(typed).max(200), typed, z.int().min(0).max(9999), z.number().min(0).max(3_600_000)]),
    ready: z.tuple([race]),
  },
  create: ({ people, ...deps }) =>
    new Game(people, { ...deps, timing: TIMING, text: () => text(deps.language, deps.settings) }),
};
export default module;
