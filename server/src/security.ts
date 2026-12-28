import type { IncomingMessage } from "node:http";

/** Blocks other websites from using a signed-in friend's browser to act on this site. */
export function isSameOrigin(req: IncomingMessage): boolean {
  const { origin, host } = req.headers;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Only allows paths on this site, so a login link cannot send people elsewhere. */
export function safeNext(input: unknown): string {
  if (typeof input !== "string" || !input.startsWith("/")) return "/";
  try {
    const url = new URL(input, "http://site.invalid");
    return url.origin === "http://site.invalid" ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}

export class RateLimiter {
  #hits = new Map<string, { count: number; reset: number }>();
  readonly max: number;
  readonly windowMs: number;

  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }

  /** Counts one hit and returns whether it is still within the limit. */
  hit(key: string): boolean {
    const now = Date.now();
    if (this.#hits.size > 5000) {
      for (const [k, v] of this.#hits) if (v.reset <= now) this.#hits.delete(k);
    }
    const entry = this.#hits.get(key);
    if (!entry || entry.reset <= now) {
      this.#hits.set(key, { count: 1, reset: now + this.windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= this.max;
  }

  reset(key: string): void {
    this.#hits.delete(key);
  }
}
