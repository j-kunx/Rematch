// Downloads the pinned Scribble.rs release and refuses anything whose checksum differs.
// To update: change VERSION and the hashes listed on the GitHub release page.
import { createHash } from "node:crypto";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const VERSION = "v0.9.15";
const FILES: Record<string, { asset: string; sha256: string }> = {
  linux: {
    asset: "scribblers-linux-x64",
    sha256: "29a2540845e7f3c8075c0f89ec89da0989a8b6a47f0f35ccaeb2c67981b27c64",
  },
  darwin: {
    asset: "scribblers-macos-x64",
    sha256: "eb9861d8e28a57fb49a8a4d75a9725c852763b939ae860ccea90ef9f77bb69b1",
  },
  win32: {
    asset: "scribblers-x64.exe",
    sha256: "f2ee94657da5c04380d21c7580351870a5af094b69453dd685b30754b36f099c",
  },
};

const file = FILES[process.platform];
if (!file) throw new Error(`Scribble.rs has no release for ${process.platform}`);

const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const dir = path.join(import.meta.dirname, "..", ".bin");
const target = path.join(dir, process.platform === "win32" ? "scribblers.exe" : "scribblers");

const existing = await readFile(target).catch(() => undefined);
if (existing && sha256(existing) === file.sha256) {
  console.log(`Scribble.rs ${VERSION} is already installed`);
} else {
  const url = `https://github.com/scribble-rs/scribble.rs/releases/download/${VERSION}/${file.asset}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  const data = new Uint8Array(await res.arrayBuffer());
  if (sha256(data) !== file.sha256) throw new Error("Scribble.rs checksum mismatch, not installing");
  await mkdir(dir, { recursive: true });
  await writeFile(target, data);
  await chmod(target, 0o755);
  console.log(`Installed Scribble.rs ${VERSION}`);
}
