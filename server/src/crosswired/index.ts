import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game from "./game.ts";
import { ACTIONS, GESTURES, MAX_PACKET, POSE_LENGTH, ROLES, SHAPES } from "./protocol.ts";
import { changeCrosswired, checkRoles, type CrosswiredSettings, defaultCrosswired } from "./settings.ts";

const module: GameModule<CrosswiredSettings> = {
  id: "crosswired",
  name: "Crosswired",
  minPlayers: 3,
  defaults: defaultCrosswired,
  change: changeCrosswired,
  // The roles are picked in the lobby just like teams in other games.
  teams: () => ROLES.length,
  check: (people, _settings, roles) => checkRoles(people, roles),
  events: {
    ready: z.tuple([z.boolean()]),
    next: z.tuple([]),
    act: z.tuple([z.int().min(0).max(5), z.enum(ACTIONS), z.int().min(-1).max(5)]),
    pose: z.tuple([z.array(z.number().min(-10).max(10)).length(POSE_LENGTH), z.int().min(0).max(SHAPES - 1)]),
    gesture: z.tuple([z.int().min(0).max(GESTURES - 1)]),
    duck: z.tuple([z.string().max(64)]),
    voice: z.tuple([z.boolean()]),
    talk: z.tuple([z.instanceof(Uint8Array).refine(({ length }) => length > 0 && length <= MAX_PACKET)]),
  },
  maxMessage: 1024,
  rate: 500, // Pages send their pose up to 15 times a second, and up to 50 packets of speech
  create: (deps) => new Game(deps),
};
export default module;
