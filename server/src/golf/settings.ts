import { z } from "zod";

export const COURSE_CHOICES = ["allotment", "dockside", "summit", "all"] as const;
/** How a team's score comes about. best: its best player counts. average: everyone counts. shared: one ball, in turns. */
export const FORMATS = ["best", "average", "shared"] as const;
export type Format = (typeof FORMATS)[number];
export const TEAMS = ["Red", "Blue", "Yellow", "Green"] as const;

export type GolfSettings = {
  course: (typeof COURSE_CHOICES)[number];
  /** 0: everyone plays for themselves. */
  teams: 0 | 2 | 3 | 4;
  format: Format;
  /** Time for each hole in seconds. */
  seconds: number;
  /** Strokes for each hole. */
  limit: number;
  /** Balls knock each other away. */
  bump: boolean;
};

export const defaultGolf = (): GolfSettings => ({ course: "allotment", teams: 0, format: "best", seconds: 120, limit: 12, bump: true });

const schema = z.strictObject({
  course: z.enum(COURSE_CHOICES),
  teams: z.union([z.literal(0), z.literal(2), z.literal(3), z.literal(4)]),
  format: z.enum(FORMATS),
  seconds: z.int().min(30).max(300),
  limit: z.int().min(5).max(20),
  bump: z.boolean(),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeGolf(settings: GolfSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}

/** Which team everyone is in. */
export type Teams = Map<string, number>;

/** The team with the fewest people. */
export function smallest(teams: Iterable<number>, count: number): number {
  const sizes = Array<number>(count).fill(0);
  for (const team of teams) if (team < count) sizes[team]! += 1;
  return sizes.indexOf(Math.min(...sizes));
}

/** Gives everyone a team that exists, and forgets people who are gone. */
export function fillTeams(teams: Teams, people: Iterable<string>, count: number): void {
  if (!count) return;
  const ids = new Set(people);
  for (const [id, team] of teams) if (!ids.has(id) || team >= count) teams.delete(id);
  for (const id of ids) if (!teams.has(id)) teams.set(id, smallest(teams.values(), count));
}

/** Mixes the teams, with sizes as equal as possible. */
export function shuffleTeams(teams: Teams, people: Iterable<string>, count: number, random = Math.random): void {
  if (!count) return;
  const ids = [...people].map((id) => ({ id, order: random() })).sort((a, b) => a.order - b.order);
  teams.clear();
  ids.forEach(({ id }, i) => teams.set(id, i % count));
}
