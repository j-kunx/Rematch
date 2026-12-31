// Types of curves-rules.js for the server.
type Head = { x: number; y: number; angle: number; mass: number };
export const TICK: number;
export const ANGLE: number;
export const PLACE: number;
export const MASS: number;
export const START: number;
export const LEAST: number;
export const SPRINT: number;
export function radiusOf(mass: number): number;
export function lengthOf(mass: number): number;
export function curveOf(mass: number): number;
export function sprints(one: { boost: boolean; mass: number }): boolean;
export function step(one: Head & { goal: number; boost: boolean }, speed: number): void;
export function layBody(one: Head): { x: number; y: number }[];
