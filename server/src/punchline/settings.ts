import { randomUUID } from "node:crypto";
import { z } from "zod";

export const ANSWER_SECONDS = [20, 30, 45, 60, 75, 90, 120] as const;
export const VOTE_SECONDS = [10, 15, 20, 30, 45] as const;
const MAX_PROMPT = 120;

export type PunchlineSettings = {
  /** Time for each prompt. Whoever has two gets twice as much. */
  answerSeconds: number;
  voteSeconds: number;
  /** Rounds with duels. The last round, in which everyone gets the same prompt, comes on top. */
  rounds: number;
  /** The host's own prompts, one per line. */
  ownPrompts: string;
  ownPromptsOnly: boolean;
  /** Never sent. Under this name the server remembers which prompts the room has seen. */
  memory: string;
};

export const defaultPunchline = (): PunchlineSettings => ({
  answerSeconds: 45, voteSeconds: 15, rounds: 2, ownPrompts: "", ownPromptsOnly: false, memory: randomUUID(),
});

export const splitPrompts = (text: string): string[] => (text ? text.split("\n") : []);

/** Trims prompts, drops repeats, and makes all blanks equally long. */
function cleanPrompts(text: string): string {
  const prompts = new Map<string, string>();
  for (const line of text.split("\n")) {
    const prompt = line.replace(/[\p{C}\s]+/gu, " ").replace(/_{2,}/g, "___").trim();
    if (prompt && !prompts.has(prompt.toLowerCase())) prompts.set(prompt.toLowerCase(), prompt);
  }
  return [...prompts.values()].join("\n");
}

const schema = z.strictObject({
  answerSeconds: z.literal(ANSWER_SECONDS),
  voteSeconds: z.literal(VOTE_SECONDS),
  rounds: z.int().min(1).max(3),
  ownPrompts: z.string().max(20_000).transform(cleanPrompts),
  ownPromptsOnly: z.boolean(),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changePunchline(settings: PunchlineSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  if (splitPrompts(data.ownPrompts ?? "").some((prompt) => prompt.length > MAX_PROMPT)) {
    return `Your own prompts can have up to ${MAX_PROMPT} characters.`;
  }
  Object.assign(settings, data);
}

/** With more people than this, everyone gets one prompt per round, or a game would take too long. */
export const TWO_EACH = 10;

/** How many prompts a round with duels takes. Each goes to two people. */
export const duelsFor = (players: number): number => (players > TWO_EACH ? Math.ceil(players / 2) : players);

/** How many prompts a whole game takes. */
export const promptsFor = (players: number, rounds: number): number => duelsFor(players) * rounds + 1;
