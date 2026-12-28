import type { Pano } from "../../../../../server/src/geobingo/game";

/** Seconds as 2:05. */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const joinNames = (names: string[]) => new Intl.ListFormat("en").format(names);

/** The direction somebody looked in, within the limits Google accepts. */
const view = ({ pov }: Pano["pano"]) =>
  `heading=${Math.min(pov.heading, 360)}&pitch=${Math.min(pov.pitch, 90)}&fov=${Math.min(180 / 2 ** pov.zoom, 100)}`;

export const embedUrl = ({ pano }: Pano) =>
  `https://www.google.com/maps/embed/v1/streetview?pano=${encodeURIComponent(pano.pano)}&${view(pano)}&key=${encodeURIComponent(window.GEOBINGO.mapsKey)}`;

export const mapsUrl = ({ pano }: Pano) =>
  `https://www.google.com/maps/@?api=1&map_action=pano&pano=${encodeURIComponent(pano.pano)}&${view(pano)}`;
