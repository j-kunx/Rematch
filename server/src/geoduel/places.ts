import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { iso1A2Code, isIn } from "@rapideditor/country-coder";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";

// Where rounds can take place. The server picks random points on land, and a player's browser looks for Street View near them.

/** Countries and territories with enough official Street View. */
const COVERED = (
  "AD AE AL AR AS AT AU BD BE BG BO BR BT BW CA CH CL CO CR CW CZ DE DK DO EC EE ES FI FO FR GB GH GI GL GR GT GU HK HR HU ID IE IL IM IN IS IT " +
  "JE JO JP KE KG KH KR KZ LA LB LK LS LT LU LV MC ME MG MK MN MO MP MT MX MY NG NL NO NZ OM PA PE PH PL PR PS PT PY QA RE RO RS RU RW SE SG SI SK " +
  "SM SN SZ TH TN TR TW UA UG US UY VI VN ZA").split(" ");
/** Only a few roads are covered here, so they come up less often on large maps. */
const SPARSE = new Set("GL MG MN LB KZ RU CA CN TZ GH".split(" "));
/** Continents as United Nations region numbers. */
const CONTINENTS: Record<string, string[]> = {
  AF: ["002"], AS: ["142"], EU: ["150"], NA: ["021", "013", "029"], OC: ["009"], SA: ["005"],
};

export type Point = { lat: number; lng: number };
type Ring = number[][];
type Shape = { rings: Ring[]; west: number; east: number; south: number; north: number; size: number };

const RADIUS = 6371.0088;
const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** Kilometres between two points. */
export function distance(a: Point, b: Point): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

const inRing = (x: number, y: number, ring: Ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi = 0, yi = 0] = ring[i]!;
    const [xj = 0, yj = 0] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inShape = (x: number, y: number, { rings }: Shape) => rings.filter((ring) => inRing(x, y, ring)).length % 2 === 1;

/** A random point on a shape, or nothing if the shape is too small to hit. */
function pointOn(shape: Shape, random: () => number): Point | undefined {
  const [low, high] = [Math.sin(rad(shape.south)), Math.sin(rad(shape.north))];
  for (let i = 0; i < 300; i++) {
    // Even by area, not by degrees
    const lat = (Math.asin(low + random() * (high - low)) * 180) / Math.PI;
    const lng = shape.west + random() * (shape.east - shape.west);
    if (inShape(lng, lat, shape)) return { lat, lng };
  }
}

const territory = (lat: number, lng: number) => iso1A2Code([lng, lat], { level: "territory" }) ?? undefined;

function shapeOf(rings: Ring[]): Shape {
  const outer = rings[0]!;
  const xs = outer.map(([x = 0]) => x);
  const ys = outer.map(([, y = 0]) => y);
  const [west, east, south, north] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let size = 0;
  outer.forEach(([x = 0, y = 0], i) => {
    const [nx = 0, ny = 0] = outer[(i + 1) % outer.length]!;
    size += x * ny - nx * y;
  });
  return { rings, west, east, south, north, size: (Math.abs(size) / 2) * Math.cos(rad((south + north) / 2)) };
}

const shapes = new Map<string, Shape[]>();
{
  const file = fileURLToPath(import.meta.resolve("world-atlas/countries-50m.json"));
  const atlas = JSON.parse(readFileSync(file, "utf8")) as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  let seed = 1;
  const steady = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const { geometry } of feature(atlas, atlas.objects.countries).features) {
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
    for (const rings of polygons) {
      const shape = shapeOf(rings);
      const point = pointOn(shape, steady);
      // The atlas draws places such as French Guiana as part of their country.
      const code = point && territory(point.lat, point.lng);
      if (!code || !COVERED.includes(code)) continue;
      shapes.set(code, [...(shapes.get(code) ?? []), shape]);
    }
  }
  // Tiny islands would stretch the map, and are rarely covered.
  for (const [code, list] of shapes) {
    const biggest = Math.max(...list.map((shape) => shape.size));
    shapes.set(code, list.filter((shape) => shape.size > biggest / 200));
  }
}
/** Countries the host can choose. */
export const areaCodes = [...shapes.keys()].sort();

const areas = new Map<string, string[]>([["world", areaCodes]]);
for (const [id, regions] of Object.entries(CONTINENTS)) {
  areas.set(`c:${id}`, areaCodes.filter((code) => regions.some((region) => isIn(code, region))));
}
for (const code of areaCodes) areas.set(code, [code]);
export const isArea = (id: string): boolean => areas.has(id);

export type Bounds = { south: number; west: number; north: number; east: number };
/** The rectangle around an area. East may be more than 180 where it crosses the date line. */
export function boundsOf(area: string): Bounds {
  if (area === "world") return { south: -60, west: -180, north: 80, east: 180 };
  const all = areas.get(area)!.flatMap((code) => shapes.get(code)!);
  const main = all.reduce((a, b) => (b.size > a.size ? b : a));
  const middle = (main.west + main.east) / 2;
  const box = { south: 90, west: Infinity, north: -90, east: -Infinity };
  for (const shape of all) {
    const shift = -360 * Math.round(((shape.west + shape.east) / 2 - middle) / 360);
    box.south = Math.min(box.south, shape.south);
    box.north = Math.max(box.north, shape.north);
    box.west = Math.min(box.west, shape.west + shift);
    box.east = Math.max(box.east, shape.east + shift);
  }
  return box;
}

/** Kilometres. The larger it is, the more forgiving the points. */
const WORLD_SCALE = 14_916.862;
export function scaleOf(area: string): number {
  if (area === "world") return WORLD_SCALE;
  const { south, west, north, east } = boundsOf(area);
  if (east - west > 180) return WORLD_SCALE;
  return Math.min(WORLD_SCALE, distance({ lat: south, lng: west }, { lat: north, lng: east }));
}
/** Points for a guess, from 0 to 5000. */
export function points(km: number, scale: number): number {
  return km <= 0.025 ? 5000 : Math.round(5000 * Math.exp((-10 * km) / scale));
}

/** Random points on land. On large maps, small countries come up more often than their size suggests. */
export function candidates(area: string, count: number, random: () => number = Math.random): Point[] {
  const list = areas.get(area)!;
  const weights = list.map((code) => {
    const size = shapes.get(code)!.reduce((sum, shape) => sum + shape.size, 0);
    return Math.max(0.3, size) ** 0.4 * (SPARSE.has(code) ? 0.4 : 1);
  });
  const pick = <T>(items: T[], sizes: number[]): T => {
    let at = random() * sizes.reduce((a, b) => a + b, 0);
    return items.find((_, i) => (at -= sizes[i]!) < 0) ?? items.at(-1)!;
  };
  const found: Point[] = [];
  // One country per search. Otherwise the best covered of several would nearly always win.
  const country = shapes.get(pick(list, weights))!;
  for (let i = 0; found.length < count && i < count * 5; i++) {
    const point = pointOn(pick(country, country.map((shape) => shape.size)), random);
    // The two data sets disagree a little about borders and coasts.
    if (point && isInArea(area, point)) found.push(point);
  }
  return found;
}

/** The country or territory at a place. */
export const codeAt = ({ lat, lng }: Point): string | undefined => territory(lat, lng);
export function isInArea(area: string, point: Point): boolean {
  const code = codeAt(point);
  return area === "world" || (code !== undefined && areas.get(area)!.includes(code));
}
