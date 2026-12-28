import { z } from "zod";

export const MODES = ["normal", "memory"] as const;

export type SketchSettings = {
  /** Time for a sentence. */
  writeSeconds: number;
  /** Time for a drawing. */
  drawSeconds: number;
  /** Most pages in a book. With fewer players, a book has one page from everyone. */
  pages: number;
  /** memory: the sentence disappears while people draw it. */
  mode: (typeof MODES)[number];
  /** Names stay hidden until the whole book was shown. */
  anonymous: boolean;
  /** The album turns its own pages. Otherwise the host does. */
  autoplay: boolean;
};

export const defaultSketch = (): SketchSettings => ({
  writeSeconds: 45, drawSeconds: 90, pages: 8, mode: "normal", anonymous: false, autoplay: false,
});

const schema = z.strictObject({
  writeSeconds: z.int().min(15).max(180),
  drawSeconds: z.int().min(30).max(300),
  pages: z.int().min(3).max(12),
  mode: z.enum(MODES),
  anonymous: z.boolean(),
  autoplay: z.boolean(),
}).partial();

/** Changes some settings. Returns a message if that did not work. */
export function changeSketch(settings: SketchSettings, body: unknown): string | undefined {
  const { data } = schema.safeParse(body);
  if (!data) return "This setting is not possible.";
  Object.assign(settings, data);
}
