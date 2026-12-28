import { z } from "zod";
import type { GameModule } from "../module.ts";
import { COLORS } from "./cards.ts";
import Game, { TIMING } from "./game.ts";
import { changeLastCard, defaultLastCard, type LastCardSettings } from "./settings.ts";

const id = z.string().max(100);

const module: GameModule<LastCardSettings> = {
  id: "lastcard",
  name: "Last Card",
  minPlayers: 2,
  defaults: defaultLastCard,
  change: changeLastCard,
  events: {
    play: z.tuple([z.string().max(10), z.enum(COLORS).nullish(), id.nullish()]),
    draw: z.tuple([]),
    pass: z.tuple([]),
    call: z.tuple([]),
    catch: z.tuple([id]),
    challenge: z.tuple([]),
  },
  create: (deps) => new Game(deps, TIMING),
};
export default module;
