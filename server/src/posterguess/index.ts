import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game, { TIMING } from "./game.ts";
import { loadPoster } from "./posters.ts";
import { changePosterGuess, defaultPosterGuess, type PosterGuessSettings } from "./settings.ts";
import { titlesFor } from "./titles.ts";

const module: GameModule<PosterGuessSettings> = {
  id: "posterguess",
  name: "Poster Guess",
  minPlayers: 2,
  defaults: defaultPosterGuess,
  change: changePosterGuess,
  check(_people, settings) {
    const count = titlesFor(settings).flat().length;
    if (count < settings.posters) return `Only ${count} ${count === 1 ? "poster fits" : "posters fit"} your choice. Turn on more or play fewer posters.`;
  },
  events: { chat: z.tuple([z.string().max(1000)]) },
  create: (deps, seen) => new Game({ ...deps, titles: titlesFor(deps.settings), seen, timing: TIMING, load: loadPoster }),
};
export default module;
