/** Everything a tank can use. Names and pictures are in server/public/assets/tanks-weapons.js. */
export const WEAPONS = ["shell", "fat", "triple", "bounce", "bowl", "mole", "popcorn", "dirt", "pigeon", "needle", "umbrella", "van"] as const;
export type Weapon = (typeof WEAPONS)[number];

/** Radius of the blast in the terrain, and the damage in its middle. */
export const BLAST: Record<Weapon | "crumb" | "wreck", [radius: number, damage: number]> = {
  shell: [34, 32],
  fat: [78, 52],
  triple: [27, 21],
  bounce: [42, 40],
  bowl: [44, 44],
  mole: [38, 42],
  popcorn: [22, 14],
  crumb: [22, 15],
  dirt: [50, 0],
  pigeon: [30, 32],
  needle: [9, 48],
  umbrella: [0, 0],
  van: [0, 0],
  /** A tank that blows up */
  wreck: [40, 16],
};

/** What an umbrella catches. */
export const SHIELD = 45;

/** Special weapons that can be drawn. Shells never run out. */
const SPECIAL = WEAPONS.filter((weapon) => weapon !== "shell");

/** Draws weapons that `have` does not hold yet, as long as there are any. */
export function draw(count: number, have: Partial<Record<Weapon, number>>, random: () => number): Weapon[] {
  const got: Weapon[] = [];
  for (let i = 0; i < count; i++) {
    const fresh = SPECIAL.filter((weapon) => !have[weapon] && !got.includes(weapon));
    const from = fresh.length ? fresh : SPECIAL;
    got.push(from[Math.floor(random() * from.length)]!);
  }
  return got;
}
