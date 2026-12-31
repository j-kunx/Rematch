import { z } from "zod";
import type { Person } from "../rooms.ts";
import { type Role, ROLES } from "./protocol.ts";

export const PACES = { relaxed: 120, normal: 80, tight: 50 } as const;
export const MAX_PLAYERS = 6;
/** How many people can share a role. */
export const PER_ROLE = 2;

export type CrosswiredSettings = {
  /** Bombs to defuse. Each one has more parts than the one before. */
  bombs: number;
  /** How much time there is for each part. */
  pace: keyof typeof PACES;
  /** Where people talk: in the game itself, or in a call of their own, such as on Discord. */
  voice: "game" | "call";
};

export const defaultCrosswired = (): CrosswiredSettings => ({ bombs: 3, pace: "normal", voice: "game" });

const schema = z.strictObject({
  bombs: z.int().min(1).max(5),
  pace: z.enum(["relaxed", "normal", "tight"]),
  voice: z.enum(["game", "call"]),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeCrosswired(settings: CrosswiredSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}

const NAMES: Record<Role, string> = { blind: "Blind", deaf: "Deaf", mute: "Mute" };

/** Returns a message if a game cannot start with these roles. */
export function checkRoles(people: Person[], roles: ReadonlyMap<string, number>): string | undefined {
  if (people.length > MAX_PLAYERS) return `Crosswired is for up to ${MAX_PLAYERS} players.`;
  const count = (role: Role) => people.filter(({ id }) => ROLES[roles.get(id) ?? 0] === role).length;
  const missing = ROLES.find((role) => !count(role));
  if (missing) return `Someone has to be ${NAMES[missing]}.`;
  const crowded = ROLES.find((role) => count(role) > PER_ROLE);
  if (crowded) return `Only ${PER_ROLE} people can be ${NAMES[crowded]}.`;
}
