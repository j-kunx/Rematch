// Names and colours of Cloudstead, shared by the board and the page around it.
import { BONE, TONES } from "./scene-parts.js";

/** The sea, its lighter shape, and the one dark tone for outlines and text. */
export const [SEA, SEA_LIGHT, SLATE] = TONES.cloudstead;
export const CREAM = BONE;
/** Colours of the players, by seat. `dark` is the side in the shadow. */
export const SEATS = [
  { name: "Coral", color: "#e2432c", dark: "#a32414" },
  { name: "Blue", color: "#2b74d8", dark: "#174a94" },
  { name: "Amber", color: "#ffb71c", dark: "#c47c06" },
  { name: "Violet", color: "#8747c2", dark: "#592788" },
  { name: "Ivory", color: "#f3ead6", dark: "#c2b393" },
  { name: "Rose", color: "#f283b3", dark: "#bd4d80" },
];
/** `color` is the ground of the field and the back of the card, `light` and `dark` are its two sides. */
export const GOODS = {
  wood: { name: "Wood", color: "#3a9f63", light: "#62c287", dark: "#27794a" },
  brick: { name: "Brick", color: "#e27c50", light: "#f7a27b", dark: "#b95631" },
  wool: { name: "Wool", color: "#96cf4e", light: "#bbe67c", dark: "#74ab33" },
  grain: { name: "Grain", color: "#eebb3a", light: "#ffd96f", dark: "#c89319" },
  ore: { name: "Ore", color: "#8c9cbd", light: "#b1bfda", dark: "#6b7a9c" },
};
/** The field without goods. */
export const BARE = { color: "#d8c49a", light: "#efdfba", dark: "#b89f6d" };
export const CHARMS = {
  kites: { name: "Kite crew", text: "Place two bridges for free." },
  gust: { name: "Lucky gust", text: "Take any two goods." },
  echo: { name: "Echo", text: "Pick a good. Everyone who has it gives you one." },
  rod: { name: "Lightning rod", text: "Move the storm, and take a good from someone there." },
  star: { name: "Fallen star", text: "Worth one star. It stays secret until you win." },
};
