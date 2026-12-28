import { compare, shortTitle } from "./answers.ts";
import type { Song } from "./songs.ts";

// Songs come as the 30 second previews that Deezer offers without an account. Apple's are used where Deezer has none.
type Found = { title: string; artist: string; audio: string; cover: string; link: string };
export type File = { type: string; body: Buffer };
export type Track = { audio: File; cover?: File | undefined; link: string };

/** Only these servers are ever asked for a file. */
const HOSTS = /(^|\.)(dzcdn\.net|itunes\.apple\.com|mzstatic\.com)$/;
const MAX_BYTES = 4 * 1024 * 1024;
const OTHER_VERSION = /\b(live|remix|karaoke|instrumental|acoustic|sped up|slowed|cover|tribute|demo|unplugged|session|re-?recorded|dj)\b/i;

const get = async (url: string | URL): Promise<Response> => {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res;
};

async function deezer(query: string): Promise<Found[]> {
  const url = new URL("https://api.deezer.com/search");
  url.search = new URLSearchParams({ q: query, limit: "25" }).toString();
  const { data = [], error } = (await (await get(url)).json()) as { data?: any[]; error?: { message?: string } };
  if (error) throw new Error(`Deezer: ${error.message}`);
  return data.map((hit) => ({
    title: String(hit.title), artist: String(hit.artist?.name), audio: hit.preview, cover: hit.album?.cover_medium, link: hit.link,
  }));
}
async function apple(query: string): Promise<Found[]> {
  const url = new URL("https://itunes.apple.com/search");
  url.search = new URLSearchParams({ term: query, entity: "song", limit: "25" }).toString();
  const { results = [] } = (await (await get(url)).json()) as { results?: any[] };
  return results.map((hit) => ({
    title: String(hit.trackName), artist: String(hit.artistName), audio: hit.previewUrl,
    cover: hit.artworkUrl100?.replace("100x100", "300x300"), link: hit.trackViewUrl,
  }));
}

/** The results that are this song. */
export function matching(hits: Found[], song: Song): Found[] {
  const titles = [song.title, shortTitle(song.title), ...song.aliases];
  return hits.filter((hit) => {
    const [name, plain] = [hit.title, shortTitle(hit.title).replace(/ [-–] .*$/, "")];
    return hit.audio && song.artists.some((artist) => hit.artist.split(/, | & | feat\. /).concat(hit.artist).some((one) => compare(one, [artist]) === "right"))
      && (compare(name, titles) === "right" || compare(plain, titles) === "right");
  });
}
export const isOriginal = (hit: Found, song: Song): boolean => !OTHER_VERSION.test(hit.title.replace(song.title, ""));

/** Looks a song up, preferably the original recording. Undefined when nobody has it. */
export async function findPreview(song: Song): Promise<Found | undefined> {
  const title = shortTitle(song.title).replaceAll('"', "");
  const artist = song.artists[0]!;
  const searches = [
    () => deezer(`artist:"${artist}" track:"${title}"`),
    () => deezer(`${artist} ${title}`),
    () => apple(`${artist} ${title}`),
  ];
  let failure: unknown;
  let other: Found | undefined;
  for (const search of searches) {
    try {
      const hits = matching(await search(), song);
      const original = hits.find((hit) => isOriginal(hit, song));
      if (original) return original;
      other ??= hits[0];
    } catch (e) {
      failure = e;
    }
  }
  if (!other && failure) throw failure;
  return other;
}

async function download(url: string, kind: "audio" | "image"): Promise<File> {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "https:" || !HOSTS.test(hostname)) throw new Error(`Unexpected address: ${hostname}`);
  const res = await get(url);
  const type = res.headers.get("content-type")?.split(";")[0] ?? "";
  if (Number(res.headers.get("content-length")) > MAX_BYTES) throw new Error("The file is too big");
  const body = Buffer.from(await res.arrayBuffer());
  if (!type.startsWith(`${kind}/`) || body.length > MAX_BYTES) throw new Error(`Unexpected file: ${type}`);
  return { type, body };
}

/** Gets a song's clip and cover. Undefined when that did not work. */
export async function loadTrack(song: Song): Promise<Track | undefined> {
  try {
    const found = await findPreview(song);
    if (!found) return;
    const [audio, cover] = await Promise.all([
      download(found.audio, "audio"),
      download(found.cover, "image").catch(() => undefined), // The game works without it
    ]);
    return { audio, cover, link: found.link };
  } catch (e) {
    console.error(`Beat Guessr could not load "${song.title}":`, e instanceof Error ? e.message : e);
  }
}
