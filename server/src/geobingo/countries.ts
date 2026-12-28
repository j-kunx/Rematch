import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { borders, featuresContaining, iso1A2Code, type RegionFeature } from "@rapideditor/country-coder";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";

// Works offline: world-atlas draws the countries in the lobby, country-coder knows what is at a coordinate.

const file = fileURLToPath(import.meta.resolve("world-atlas/countries-50m.json"));
const atlas = JSON.parse(readFileSync(file, "utf8")) as Topology<{ countries: GeometryCollection<{ name: string }> }>;

/** Shapes without an ISO number in the atlas. */
const UNNUMBERED: Record<string, string> = { Kosovo: "XK", Somaliland: "SO", "N. Cyprus": "CY" };
/** Places that count as part of another: the datasets disagree on the first border, and the second has no code. */
const MERGED: Record<string, string> = { EH: "MA", Q23681: "CY" };
const NAMES: Record<string, string> = { MA: "Morocco and Western Sahara" };

const WIDTH = 10_000;
/** The map starts in the Bering Strait, so that no country is cut in two. */
const WEST = -170;
const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (WIDTH / (2 * Math.PI));
const TOP = mercator(83.7);
const HEIGHT = Math.round(TOP - mercator(-56));

/** Longitudes that run on across the date line instead of jumping to the other side of the map. */
function unwrap(ring: number[][]): number[] {
  const longs: number[] = [];
  for (const [long = 0] of ring) {
    const last = longs.at(-1) ?? long;
    longs.push(long + 360 * Math.round((last - long) / 360));
  }
  const middle = (Math.min(...longs) + Math.max(...longs)) / 2;
  const shift = -360 * Math.floor((middle - WEST) / 360);
  return longs.map((long) => long + shift);
}
/** A ring as an SVG path, without points too close to tell apart. */
function ringPath(ring: number[][]): string {
  let path = "";
  let [oldX, oldY] = [0, 0];
  const longs = unwrap(ring);
  for (const [i, [, lat = 0]] of ring.entries()) {
    const x = Math.round(((longs[i]! - WEST) / 360) * WIDTH);
    const y = Math.round(TOP - mercator(lat));
    // Steps instead of positions keep the download small.
    if (!path) path = `M${x} ${y}l`;
    else if (x !== oldX || y !== oldY) path += `${x - oldX} ${y - oldY} `;
    [oldX, oldY] = [x, y];
  }
  return path.endsWith("l") ? "" : `${path}z`;
}

const paths = new Map<string, string>([["AQ", ""], ["TV", ""]]); // Too far south and too small to draw
for (const { id, properties, geometry } of feature(atlas, atlas.objects.countries).features) {
  const iso = id === undefined ? UNNUMBERED[properties.name] : iso1A2Code(id, { level: "territory" });
  if (!iso || iso === "AQ") continue;
  const code = MERGED[iso] ?? iso;
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
  paths.set(code, (paths.get(code) ?? "") + polygons.flat().map(ringPath).join(""));
}

const english = new Intl.DisplayNames("en", { type: "region" });
export const countryName = (code: string): string => NAMES[code] ?? english.of(code) ?? code;

/** The map the host picks countries on. */
export const countryMap = {
  width: WIDTH,
  height: HEIGHT,
  countries: [...paths]
    .map(([code, d]) => ({ code, name: countryName(code), d }))
    .sort((a, b) => a.name.localeCompare(b.name)),
};
export const isCountry = (code: string): boolean => paths.has(code);

/** The innermost place that can be picked, so Greenland is not Denmark, but Réunion is France. */
function pickable(regions: RegionFeature[]): string | undefined {
  for (const { properties } of regions) {
    const code = MERGED[properties.id] ?? properties.iso1A2;
    if (code && paths.has(code)) return code;
  }
}

export const countryAt = (lat: number, long: number): string | undefined => pickable(featuresContaining([long, lat]));

const areas = new Map<string, { type: "Feature"; properties: object; geometry: RegionFeature["geometry"] }[]>();
for (const { geometry, properties } of borders.features) {
  if (!geometry) continue;
  const code = pickable(featuresContaining(properties.id));
  if (!code) continue;
  if (!areas.has(code)) areas.set(code, []);
  areas.get(code)!.push({ type: "Feature", properties: {}, geometry });
}
/** The same borders `countryAt` uses, as GeoJSON. They include the waters along the coast. */
export const countryAreas = (codes: string[]) => ({
  type: "FeatureCollection" as const,
  features: codes.flatMap((code) => areas.get(code) ?? []),
});
