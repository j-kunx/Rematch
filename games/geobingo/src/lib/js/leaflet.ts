import L from "leaflet";
/** The pin from the game's picture, as in the site's scene-parts.js. */
const pin = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-34 -98 68 98">
  <path d="M0 0C-8-22-34-36-34-64A34 34 0 0 1 34-64C34-36 8-22 0 0z" fill="#f0452a"/>
  <path d="M0 0C8-22 34-36 34-64A34 34 0 0 0 10-97C25-62 14-30 0 0z" fill="#a82813"/>
  <circle cy="-64" r="13" fill="#fff8ec"/>
</svg>`;
const markerIcon = L.icon({
  iconUrl: `data:image/svg+xml,${encodeURIComponent(pin)}`,
  iconSize: [29, 41],
  iconAnchor: [14.5, 41],
});

export const marker = (at: L.LatLngExpression) => L.marker(at, { icon: markerIcon });

export function showMap(node: HTMLElement, center: L.LatLngExpression, zoom: number) {
  const map = L.map(node, { zoomControl: false }).setView(center, zoom);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(map);
  return map;
}
