import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Config } from "./config.ts";

/** A character as [colour, mouth, eyes, hair]. */
export type Avatar = number[];
export type Session = { id: string; name: string; avatar: Avatar; exp: number };

/** How many of each there are. The drawings are in public/assets/character.js. */
export const PARTS = [10, 12, 12, 14];
export const cleanAvatar = (input: unknown): Avatar | undefined =>
  Array.isArray(input) && input.length === PARTS.length &&
  input.every((n, i) => Number.isInteger(n) && n >= 0 && n < PARTS[i]!) ? input : undefined;

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const INVITE_MS = 24 * 60 * 60 * 1000;

const digest = (value: string) => createHash("sha256").update(value).digest();
/** Compares in constant time, whatever the lengths. */
const safeEqual = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** Returns a clean display name, or undefined if nothing usable is left. */
export function cleanName(input: unknown): string | undefined {
  if (typeof input !== "string") return;
  const name = input
    .normalize("NFC")
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const length = [...name].length;
  return length >= 2 && length <= 24 ? name : undefined;
}

export function parseCookies(header: string | undefined): Map<string, string> {
  const cookies = new Map<string, string>();
  for (const part of (header ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0) cookies.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim());
  }
  return cookies;
}

export class Sessions {
  readonly cookieName: string;
  #password: string;
  #key: Buffer;
  #secure: boolean;

  constructor(config: Config) {
    this.#password = config.sitePassword;
    this.#secure = config.production;
    // The password is part of the key, so changing it invalidates every login and invite.
    this.#key = createHmac("sha256", config.sessionSecret).update(config.sitePassword).digest();
    this.cookieName = config.production ? "__Host-rematch" : "rematch";
  }

  checkPassword(input: unknown): boolean {
    return typeof input === "string" && safeEqual(input, this.#password);
  }

  create(name: string, avatar: Avatar = PARTS.map((n) => randomInt(n)), id: string = randomUUID()): Session {
    return { id, name, avatar, exp: Date.now() + SESSION_MS };
  }

  /** `purpose` keeps an invite from being accepted as a login and the other way round. */
  #sign(purpose: string, data: object): string {
    const body = Buffer.from(JSON.stringify(data)).toString("base64url");
    return `${body}.${this.#mac(purpose, body)}`;
  }

  #mac(purpose: string, body: string): string {
    return createHmac("sha256", this.#key).update(`${purpose}:${body}`).digest("base64url");
  }

  #verify(purpose: string, token: unknown): Record<string, unknown> | undefined {
    if (typeof token !== "string" || token.length > 1024) return;
    const [body, mac, rest] = token.split(".");
    if (!body || !mac || rest !== undefined) return;
    if (!safeEqual(mac, this.#mac(purpose, body))) return;
    const data = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof data.exp === "number" && data.exp > Date.now() ? data : undefined;
  }

  createInvite(): string {
    return this.#sign("invite", { exp: Date.now() + INVITE_MS });
  }

  checkInvite(token: unknown): boolean {
    return this.#verify("invite", token) !== undefined;
  }

  read(req: IncomingMessage): Session | undefined {
    const token = parseCookies(req.headers.cookie).get(this.cookieName);
    const session = this.#verify("session", token) as Session | undefined;
    // Logins from before there were characters
    return session && { ...session, avatar: cleanAvatar(session.avatar) ?? PARTS.map(() => 0) };
  }

  #cookie(value: string, maxAge: number): string {
    const secure = this.#secure ? "; Secure" : "";
    return `${this.cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
  }

  cookieFor(session: Session): string {
    return this.#cookie(this.#sign("session", session), Math.floor(SESSION_MS / 1000));
  }

  clearCookie(): string {
    return this.#cookie("", 0);
  }
}
