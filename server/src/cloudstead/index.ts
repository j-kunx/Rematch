import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game, { TIMING } from "./game.ts";
import { CHARMS, GOODS } from "./protocol.ts";
import { changeCloudstead, defaultCloudstead, type CloudsteadSettings } from "./settings.ts";

const id = z.string().max(100);
const good = z.enum(GOODS);
const count = z.int().min(0).max(30);
const goods = z.strictObject({ wood: count, brick: count, wool: count, grain: count, ore: count });

const module: GameModule<CloudsteadSettings> = {
  id: "cloudstead",
  name: "Cloudstead",
  minPlayers: 2,
  defaults: defaultCloudstead,
  change: changeCloudstead,
  events: {
    place: z.tuple([z.enum(["bridge", "house", "city"]), z.string().max(20)]),
    roll: z.tuple([]),
    storm: z.tuple([z.int().min(0).max(100), id.nullable()]),
    offer: z.tuple([goods, goods]),
    withdraw: z.tuple([]),
    answer: z.tuple([z.boolean()]),
    deal: z.tuple([id]),
    decline: z.tuple([id]),
    swap: z.tuple([good, good]),
    breeze: z.tuple([good]),
    buy: z.tuple([]),
    use: z.tuple([z.enum(CHARMS), z.array(good).max(2)]),
    end: z.tuple([]),
  },
  create: (deps) => new Game(deps, TIMING),
};
export default module;
