import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import type { Duplex } from "node:stream";
import { parseCookies, type Session } from "./session.ts";

const BIN = path.join(
  import.meta.dirname,
  "../../.bin",
  process.platform === "win32" ? "scribblers.exe" : "scribblers",
);

/** Scribble.rs reads the name from an ASCII cookie, so "Jürgen" becomes "Juergen". */
export function asciiName(name: string): string {
  const map: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };
  const ascii = name
    .replace(/[äöüÄÖÜß]/g, (c) => map[c] ?? c)
    .normalize("NFD")
    .replace(/[^\x20-\x7e]|[";\\,]/g, "")
    .trim();
  return ascii || "Player";
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

/** Runs Scribble.rs on a local-only port and forwards signed-in players to it. */
export class Scribble {
  port = 0;
  #child?: ChildProcess;
  #stopped = false;

  get available(): boolean {
    return this.port !== 0;
  }

  async start(): Promise<void> {
    if (!existsSync(BIN)) {
      console.warn("Scribble.rs is not installed, run `npm run setup`. The drawing game is off.");
      return;
    }
    const port = await freePort();
    const run = () => {
      // Only what it needs: our secrets must not reach another program.
      const env: NodeJS.ProcessEnv = {
        PORT: String(port),
        NETWORK_ADDRESS: "127.0.0.1",
        ROOT_PATH: "draw",
        CORS_ALLOWED_ORIGINS: "http://127.0.0.1",
      };
      if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
      this.#child = spawn(BIN, [], { env, cwd: path.dirname(BIN), stdio: ["ignore", "ignore", "inherit"] });
      this.#child.once("error", (e) => console.error("Scribble.rs failed to start:", e.message));
      this.#child.once("exit", (code) => {
        if (this.#stopped) return;
        console.error(`Scribble.rs exited with code ${code}, restarting`);
        setTimeout(() => !this.#stopped && run(), 2000).unref();
      });
    };
    run();
    this.port = port;
  }

  stop(): void {
    this.#stopped = true;
    this.#child?.kill();
  }

  #options(req: IncomingMessage, session: Session, sessionCookie: string): http.RequestOptions {
    const cookies = parseCookies(req.headers.cookie);
    cookies.delete(sessionCookie);
    cookies.set("username", asciiName(session.name));
    const headers: http.OutgoingHttpHeaders = {
      ...req.headers,
      cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
      // Scribble.rs limits players per address. Friends often share one Wi-Fi,
      // so it gets the person's id and limits per person instead.
      "x-forwarded-for": session.id,
    };
    delete headers.forwarded;
    return { host: "127.0.0.1", port: this.port, method: req.method, path: req.url, headers };
  }

  /** Opens a private game for a room. The cookies make the host its owner. */
  async createLobby(host: Session, language: "en" | "de"): Promise<{ url: string; cookies: string[] }> {
    const res = await fetch(`http://127.0.0.1:${this.port}/draw/v1/lobby`, {
      method: "POST",
      headers: { cookie: `username=${asciiName(host.name)}`, "x-forwarded-for": host.id },
      body: new URLSearchParams({
        public: "false",
        language: language === "de" ? "german" : "english",
        score_calculation: "chill",
        drawing_time: "120",
        rounds: "4",
        max_players: "24",
        clients_per_ip_limit: "2",
        words_per_turn: "3",
        custom_words_per_turn: "3",
        custom_words: "",
      }),
      signal: AbortSignal.timeout(5000),
    });
    const cookies = res.headers.getSetCookie();
    const id = /(?:^|\n)lobby-id=([\w-]+)/.exec(cookies.join("\n"))?.[1];
    if (!res.ok || !id) throw new Error(`Scribble.rs did not open a lobby: ${res.status} ${await res.text()}`);
    return { url: `/draw/lobby/${id}`, cookies };
  }

  handle(req: IncomingMessage, res: ServerResponse, session: Session, sessionCookie: string): void {
    const upstream = http.request(this.#options(req, session, sessionCookie), (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
      up.once("error", () => res.destroy());
    });
    upstream.once("error", () => {
      if (res.headersSent) return res.destroy();
      res.writeHead(503, { "content-type": "text/plain" });
      res.end("The drawing game is starting. Reload in a few seconds.");
    });
    res.once("close", () => upstream.destroy());
    req.pipe(upstream);
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer, session: Session, sessionCookie: string): void {
    const upstream = http.request(this.#options(req, session, sessionCookie));
    const fail = () => {
      upstream.destroy();
      socket.destroy();
    };
    socket.once("error", fail);
    socket.once("close", () => upstream.destroy());
    upstream.once("error", fail);
    upstream.once("response", (res) => {
      socket.end(`HTTP/1.1 ${res.statusCode} ${res.statusMessage}\r\nConnection: close\r\n\r\n`);
      res.resume();
    });
    upstream.once("upgrade", (res, upSocket, upHead) => {
      const lines = [`HTTP/1.1 101 ${res.statusMessage}`];
      for (let i = 0; i < res.rawHeaders.length; i += 2) {
        lines.push(`${res.rawHeaders[i]}: ${res.rawHeaders[i + 1]}`);
      }
      socket.write(lines.join("\r\n") + "\r\n\r\n");
      if (upHead.length) socket.write(upHead);
      if (head.length) upSocket.write(head);
      upSocket.once("error", () => socket.destroy());
      upSocket.once("close", () => socket.destroy());
      socket.once("close", () => upSocket.destroy());
      upSocket.pipe(socket).pipe(upSocket);
    });
    upstream.end();
  }
}
