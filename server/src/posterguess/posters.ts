import sharp from "sharp";
import { compare } from "../beatguess/answers.ts";
import type { Title } from "./titles.ts";

// Posters of films come from Wikipedia, of series from TVmaze and of anime from AniList. None of them needs an account.
export type Found = { image: string; link: string };
export type Poster = {
  /** The same picture again and again, from very blurred to nearly clear. */
  steps: Buffer[];
  clear: Buffer;
  link: string;
};

/** Only these servers are ever asked for a picture. */
const HOSTS = /^(upload\.wikimedia\.org|static\.tvmaze\.com|s4\.anilist\.co)$/;
const HEADERS = { "User-Agent": "Rematch/1.0 (private party game)" };
const MAX_BYTES = 12 * 1024 * 1024;

const get = async (url: string | URL, init: RequestInit = {}): Promise<Response> => {
  const res = await fetch(url, { ...init, headers: { ...HEADERS, ...init.headers }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res;
};

const articles = ({ title, year, lookup }: Title) => (lookup ? [lookup] : [`${title} (${year} film)`, `${title} (film)`, title]);
/** Names and description, such as "2010 film by Christopher Nolan", tell whether it is the right article. Some do not name the year. */
const isFilm = (text: string, year: number) => {
  const years = text.match(/\b(19|20)\d\d\b/g);
  return /film|movie/i.test(text) && (!years || years.includes(String(year)));
};
/** Looks up to 16 films up at once, as Wikipedia answers only a few requests in a short time. */
export async function findFilms(films: Title[]): Promise<Map<Title, Found>> {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", redirects: "1", titles: films.flatMap(articles).join("|"),
    prop: "pageimages|description|info", piprop: "original", pilimit: "50", pilicense: "any", inprop: "url",
  }).toString();
  type Move = { from: string; to: string };
  const { query = {} } = (await (await get(url)).json()) as { query?: { normalized?: Move[]; redirects?: Move[]; pages?: any[] } };
  const follow = (moves: Move[] = [], name: string) => moves.find(({ from }) => from === name)?.to ?? name;
  const found = new Map<Title, Found>();
  for (const film of films) {
    const page = articles(film)
      .map((name) => {
        const target = follow(query.redirects, follow(query.normalized, name));
        const one = query.pages?.find((each) => each.title === target);
        return one && { ...one, about: `${name} ${target} ${one.description ?? ""}` };
      })
      .find((one) => one?.original && !/\.svg(\?|$)/i.test(one.original.source) && isFilm(one.about, film.year));
    if (page) found.set(film, { image: page.original.source, link: page.fullurl });
  }
  return found;
}
const wikipedia = async (film: Title): Promise<Found | undefined> => (await findFilms([film])).get(film);

async function tvmaze({ title, year, aliases, lookup }: Title): Promise<Found | undefined> {
  const url = new URL("https://api.tvmaze.com/search/shows");
  url.search = new URLSearchParams({ q: lookup ?? title }).toString();
  const hits = (await (await get(url)).json()) as { show: any }[];
  const names = [title, ...(lookup ? [lookup] : []), ...aliases];
  // Some shows count from their pilot, so the year may be a little off.
  const off = (one: any) => Math.abs(parseInt(one.premiered) - year);
  const [show] = hits.map((hit) => hit.show)
    .filter((one) => one.image?.original && off(one) <= 2 && compare(one.name, names) === "right")
    .sort((a, b) => off(a) - off(b));
  return show && { image: show.image.original, link: show.url };
}

const ANIME = `query ($search: String) { Page(perPage: 15) { media(search: $search, type: ANIME) {
  siteUrl popularity startDate { year } title { english romaji } coverImage { extraLarge } } } }`;
async function anilist({ title, year, aliases, lookup }: Title): Promise<Found | undefined> {
  const res = await get("https://graphql.anilist.co", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: ANIME, variables: { search: lookup ?? title } }),
  });
  const { data } = (await res.json()) as { data: { Page: { media: any[] } } };
  const names = [title, ...(lookup ? [lookup] : []), ...aliases];
  const [best] = data.Page.media
    .filter((one) => one.coverImage?.extraLarge && one.startDate?.year === year
      && [one.title.english, one.title.romaji].some((name) => name && compare(name, names) === "right"))
    .sort((a, b) => b.popularity - a.popularity);
  return best && { image: best.coverImage.extraLarge, link: best.siteUrl };
}

const SOURCES = { movies: wikipedia, animated: wikipedia, series: tvmaze, cartoons: tvmaze, anime: anilist };
/** Looks a poster up. Undefined when it is not there. */
export const findPoster = (title: Title): Promise<Found | undefined> => SOURCES[title.kind](title);

export const STEPS = 24;
/** How strong the blur is, in pixels of a picture that is 540 high. */
const [FIRST, LAST] = [58, 4];

/**
 * Blurs a poster on the server, so that the clear picture never reaches a page before the answer is known.
 * Each step takes away a share of the blur, at first a little less, so that written titles stay unreadable for long.
 */
export async function blurred(body: Buffer): Promise<Omit<Poster, "link">> {
  const image = sharp(body, { limitInputPixels: 60_000_000 }).rotate().flatten({ background: "#1a1b1f" });
  const clear = await image.clone().resize({ height: 720 }).webp({ quality: 82 }).toBuffer();
  const { data, info } = await image.resize({ height: 540 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const steps: Buffer[] = [];
  for (let i = 0; i < STEPS; i++) {
    const sigma = FIRST * (LAST / FIRST) ** ((i / (STEPS - 1)) ** 1.25);
    steps.push(await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
      .blur(sigma).webp({ quality: 70, effort: 2 }).toBuffer());
  }
  return { steps, clear };
}

export async function download(url: string): Promise<Buffer> {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "https:" || !HOSTS.test(hostname)) throw new Error(`Unexpected address: ${hostname}`);
  const res = await get(url);
  const type = res.headers.get("content-type") ?? "";
  if (!type.startsWith("image/") || Number(res.headers.get("content-length")) > MAX_BYTES) throw new Error(`Unexpected file: ${type}`);
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > MAX_BYTES) throw new Error("The picture is too big");
  return body;
}

/** Gets a poster ready to play. Undefined when that did not work. */
export async function loadPoster(title: Title): Promise<Poster | undefined> {
  try {
    const found = await findPoster(title);
    if (!found) return;
    return { ...(await blurred(await download(found.image))), link: found.link };
  } catch (e) {
    console.error(`Poster Guess could not load "${title.title}":`, e instanceof Error ? e.message : e);
  }
}
