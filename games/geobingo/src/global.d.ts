/// <reference types="@sveltejs/kit" />

interface Window {
  /** Set by /geobingo/config.js, which only signed-in players can load. */
  GEOBINGO: { mapsKey: string; regions: boolean; sourceUrl: string };
}
