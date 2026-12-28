import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game from "./game.ts";
import { changeImposter, checkImposter, defaultImposter, viewImposter, type ImposterSettings } from "./settings.ts";

const text = z.string().max(400);

const module: GameModule<ImposterSettings> = {
  id: "imposter",
  name: "Imposter",
  minPlayers: 3,
  defaults: defaultImposter,
  change: changeImposter,
  view: viewImposter,
  check: (people, settings) => checkImposter(people.length, settings),
  events: {
    hint: z.tuple([text]),
    done: z.tuple([]),
    ready: z.tuple([]),
    vote: z.tuple([z.array(z.string().max(64)).max(3)]),
    guess: z.tuple([text]),
    chat: z.tuple([text]),
  },
  rate: 40,
  create: (deps) => new Game(deps),
};
export default module;
