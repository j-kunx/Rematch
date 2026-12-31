// Types of turf-rules.js for the server.
export const TICK: number;
export const CURVE: number;
export const ANGLE: number;
export const PLACE: number;
export const OUTSIDE: number;
export function widthOf(radius: number): number;
export function cellAt(radius: number, x: number, y: number): number;
export function emptyLand(radius: number): Uint8Array;
export function step(one: { x: number; y: number; angle: number; goal: number }, speed: number, radius: number): void;
export function pack(land: Uint8Array, cells: Iterable<number>): number[];
export function unpack(runs: number[], each: (cell: number, side: number) => void): void;
