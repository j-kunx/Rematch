export const REGION_KEYS = [
  "city",
  "continent",
  "countryName",
  "locality",
  "principalSubdivision",
] as const;
export type RegionKey = (typeof REGION_KEYS)[number];
export type Region = Record<RegionKey, string>;

/** Asks BigDataCloud what is at a coordinate. Throws if the service does not answer. */
export async function lookupRegion(key: string, lat: number, long: number): Promise<Region> {
  const query = new URLSearchParams({
    latitude: String(lat),
    longitude: String(long),
    localityLanguage: "en",
    key,
  });
  const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode?${query}`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Region lookup failed with status ${res.status}`);
  const data = (await res.json()) as Record<string, unknown>;
  return Object.fromEntries(REGION_KEYS.map((k) => [k, String(data[k] ?? "")])) as Region;
}
