import { z } from "zod";
import type { GameModule } from "../module.ts";
import Game, { MAX_ANSWER, MIN_PLAYERS, TIMING } from "./game.ts";
import { changePunchline, defaultPunchline, promptsFor, splitPrompts, type PunchlineSettings } from "./settings.ts";

/** The prompts each room has seen, the newest room last. */
const seen = new Map<string, Set<string>>();
const MAX_ROOMS = 500;

function memoryOf(room: string): Set<string> {
  const memory = seen.get(room) ?? new Set<string>();
  seen.delete(room);
  seen.set(room, memory);
  // Rooms close without telling us, so the oldest ones go at some point.
  if (seen.size > MAX_ROOMS) seen.delete(seen.keys().next().value!);
  return memory;
}

const task = z.int().min(0).max(1);
const text = z.string().max(MAX_ANSWER * 2);

const module: GameModule<PunchlineSettings> = {
  id: "punchline",
  name: "Punchline",
  minPlayers: MIN_PLAYERS,
  defaults: defaultPunchline,
  change: changePunchline,
  view({ memory: _, ownPrompts, ...settings }, isHost) {
    return { ...settings, ownPromptCount: splitPrompts(ownPrompts).length, ...(isHost && { ownPrompts }) };
  },
  check(people, { ownPrompts, ownPromptsOnly, rounds }) {
    const count = splitPrompts(ownPrompts).length;
    const need = promptsFor(people.length, rounds);
    if (ownPromptsOnly && count && count < need) {
      return `With ${people.length} players this takes ${need} own prompts, and you have ${count}. Add more or mix them with ours.`;
    }
  },
  events: {
    draft: z.tuple([task, text]),
    answer: z.tuple([task, text]),
    stock: z.tuple([task]),
    vote: z.tuple([z.union([z.literal(0), z.literal(1)])]),
    medals: z.tuple([z.array(z.int().min(0).max(100)).max(3)]),
  },
  create: (deps) => new Game({ ...deps, timing: TIMING, seen: memoryOf(deps.settings.memory) }),
};
export default module;
