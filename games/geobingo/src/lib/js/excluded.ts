import type { countryAreas } from "../../../../../server/src/geobingo/countries";
import { showToast } from "./toast";

type Areas = ReturnType<typeof countryAreas>;
type Ring = number[][];

/** Whether a line going east from the point crosses the ring an odd number of times. */
function inRing(lat: number, long: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[x1, y1], [x2, y2]] = [ring[i], ring[j]];
    if (y1 > lat !== y2 > lat && long < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

/** Colours the excluded countries red and keeps players out of Street View there. */
export async function exclude(map: any, streetView: any, codes: string[]) {
  const res = await fetch(`/geobingo/borders.json?codes=${codes.join()}`);
  if (!res.ok) throw new Error(`Borders failed with status ${res.status}`);
  const areas: Areas = await res.json();
  // Not clickable, so the map underneath still reacts everywhere.
  map.data.setStyle({ fillColor: "#d23a22", fillOpacity: 0.4, strokeColor: "#d23a22", strokeWeight: 1, clickable: false });
  map.data.addGeoJson(areas);

  const polygons = areas.features.flatMap(({ geometry }) => (geometry as any).coordinates as Ring[][]);
  const isExcluded = (lat: number, long: number) =>
    polygons.some(([outer, ...holes]) => inRing(lat, long, outer) && !holes.some((hole) => inRing(lat, long, hole)));

  /** The last allowed place of this visit, to step back to at a border. */
  let last: string | undefined;
  const check = () => {
    if (!streetView.getVisible()) return;
    // The position lags behind for a moment, so this waits until it belongs to the place being shown.
    const { pano, latLng } = streetView.getLocation() ?? {};
    if (!latLng || pano !== streetView.getPano()) return;
    if (!isExcluded(latLng.lat(), latLng.lng())) {
      last = pano;
      return;
    }
    showToast("This country is excluded in this round");
    if (last) return void streetView.setPano(last);
    streetView.setVisible(false);
    // Or the next visit would start out here again, wherever it goes.
    streetView.setPano("");
  };
  for (const event of ["pano_changed", "position_changed", "status_changed"]) streetView.addListener(event, check);
  streetView.addListener("visible_changed", () => {
    check();
    // Opening or closing starts a new visit. What is loaded now can still be the place from before.
    last = undefined;
  });
  check(); // Someone may have been faster than the borders
}
