import type { GameModule } from "./module.ts";
import curves from "./curves/index.ts";
import blast from "./blast/index.ts";
import tanks from "./tanks/index.ts";
import sketchphone from "./sketchphone/index.ts";
import punchline from "./punchline/index.ts";
import imposter from "./imposter/index.ts";
import lastcard from "./lastcard/index.ts";
import stadtlandfluss from "./stadtlandfluss/index.ts";
import typerace from "./typerace/index.ts";
import cloudstead from "./cloudstead/index.ts";
import turf from "./turf/index.ts";
import posterguess from "./posterguess/index.ts";
import crosswired from "./crosswired/index.ts";

/** Games that connect to the site through module.ts. Everything about them is in their own folder. */
export const MODULES = {
  curves,
  blast,
  tanks,
  sketchphone,
  punchline,
  imposter,
  lastcard,
  stadtlandfluss,
  typerace,
  cloudstead,
  turf,
  posterguess,
  crosswired,
} satisfies Record<string, GameModule<any>>;
export type ModuleId = keyof typeof MODULES;
export const MODULE_IDS = Object.keys(MODULES) as ModuleId[];
