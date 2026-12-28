// Types of blast-rules.js for the server.
export const TICK: number;
export const TILE: number;
export const FLAME: number;
export const DIRS: [number, number][];
export const FLOOR: 0, PILLAR: 1, CRATE: 2, BURNING: 3, WALL: 4;
export const BOMB: 1, FLAMES: 2, BOOTS: 3, KICK: 4, GLOVE: 5, REMOTE: 6, SKULL: 7;
export const SLOW: 1, FAST: 2, BACKWARDS: 3, LOOSE: 4, NO_BOMBS: 5, SHORT: 6;
export function tileOf(units: number): number;
export function speedOf(boots: number, curse: number): number;
export function wayOf(dir: number, curse: number): number;
export function step(x: number, y: number, dir: number, speed: number, free: (column: number, row: number) => boolean): {
  x: number; y: number; hit?: [number, number];
};
export function spiral(w: number, h: number): number[];
