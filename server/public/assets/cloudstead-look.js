// Names and colours of Cloudstead, shared by the board and the page around it.

/** The one dark tone for outlines and text. */
export const SLATE = "#22333b";
export const CREAM = "#fbf5e6";
/** Colours of the players, by seat. */
export const SEATS = [
  { name: "Coral", color: "#d9573f" },
  { name: "Blue", color: "#2f6fb3" },
  { name: "Amber", color: "#eda320" },
  { name: "Violet", color: "#7c4fa3" },
  { name: "Ivory", color: "#f3ead6" },
  { name: "Rose", color: "#e08bab" },
];
/** `color` is the ground of the field and the back of the card. */
export const GOODS = {
  wood: { name: "Wood", color: "#5c9468" },
  brick: { name: "Brick", color: "#cf8460" },
  wool: { name: "Wool", color: "#b4cb7c" },
  grain: { name: "Grain", color: "#e6c063" },
  ore: { name: "Ore", color: "#93a5b1" },
};
export const CHARMS = {
  kites: { name: "Kite crew", text: "Place two bridges for free." },
  gust: { name: "Lucky gust", text: "Take any two goods." },
  echo: { name: "Echo", text: "Pick a good. Everyone who has it gives you one." },
  rod: { name: "Lightning rod", text: "Move the storm, and take a good from someone there." },
  star: { name: "Fallen star", text: "Worth one star. It stays secret until you win." },
};
