import type { Floor, Hole, Mover, Vec, Zone } from "./physics.ts";

// Sand stops balls quickly: a full shot gets about 9 units far in it. Keep it under 3 units deep, with a way around.
// Every hole starts at its tee and leads towards negative z. Floors that touch are connected.
// Lower floors are reached over a ledge, and all other edges get a rail.

const rect = (x0: number, z0: number, x1: number, z1: number): Vec[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const flat = (pts: Vec[], y = 0): Floor => ({ pts, y, gx: 0, gz: 0, ox: 0, oz: 0 });
const lane = (x0: number, z0: number, x1: number, z1: number, y = 0): Floor => flat(rect(x0, z0, x1, z1), y);
/** Goes from height y0 at z0 to y1 at z1. */
const ramp = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): Floor =>
  ({ pts: rect(x0, z0, x1, z1), y: y0, gx: 0, gz: (y1 - y0) / (z1 - z0), ox: 0, oz: z0 });
/** Goes from height y0 at x0 to y1 at x1. */
const tilt = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): Floor =>
  ({ pts: rect(x0, z0, x1, z1), y: y0, gx: (y1 - y0) / (x1 - x0), gz: 0, ox: x0, oz: 0 });
const block = (pts: Vec[], y = 0.6): Floor => ({ ...flat(pts, y), block: true });
const box = (x0: number, z0: number, x1: number, z1: number, y = 0.6): Floor => block(rect(x0, z0, x1, z1), y);
/** A bend around (cx, cz), from one angle to another in half turns. */
const bend = (cx: number, cz: number, inner: number, outer: number, from: number, to: number): Floor => {
  const side = (r: number) => Array.from({ length: 13 }, (_, i): Vec => {
    const angle = (from + ((to - from) * i) / 12) * Math.PI;
    return [cx + Math.cos(angle) * r, cz + Math.sin(angle) * r];
  });
  return flat([...side(inner), ...side(outer).reverse()]);
};
/** A small jump that stands on another floor and rises towards negative z. */
const kicker = (x0: number, z0: number, x1: number, z1: number, base: number, top: number): Floor =>
  ({ ...ramp(x0, z0, x1, z1, top, base), open: [0, 1, 2, 3] });
const belt = (pts: Vec[], dir: Vec, force: number): Zone => ({ type: "belt", pts, dir, force });

const allotment: Hole[] = [
  {
    name: "Garden Gate", par: 2, tee: [0, 0], cup: [0, -14],
    floors: [lane(-2, -16, 2, 2), box(-2, -7.5, -0.8, -6.5), box(0.8, -7.5, 2, -6.5)],
  },
  {
    name: "Compost Corner", par: 2, tee: [0, 0], cup: [10, -10],
    floors: [lane(-2, -12, 2, 2), lane(2, -12, 12, -8), block([[-2, -12], [-2, -9], [1, -12]])],
    zones: [{ type: "sand", pts: rect(5.2, -12, 6.4, -10.4) }],
  },
  {
    name: "Wheelbarrow Ramp", par: 2, tee: [0, 0], cup: [0.8, -13.5],
    floors: [lane(-2, -4, 2, 2), ramp(-2, -8, 2, -4, 1, 0), lane(-2, -16, 2, -8, 1)],
  },
  {
    name: "Hose Reel", par: 3, tee: [0, 0], cup: [8, 0],
    floors: [lane(-2, -8, 2, 2), bend(4, -8, 2, 6, 1, 2), lane(6, -8, 10, 2),
      // Shortcut: jump across the middle
      { ...tilt(2, -2.6, 3.6, -0.4, 0, 0.8), open: [1] }],
    bumpers: [[8, -5]],
  },
  {
    name: "Sprinkler", par: 3, tee: [0, 0], cup: [0, -18.5],
    floors: [lane(-2, -4, 2, 2), flat([[-2.5, -4], [2.5, -4], [6, -7.5], [6, -12.5], [2.5, -16], [-2.5, -16], [-6, -12.5], [-6, -7.5]]), lane(-2, -20, 2, -16)],
    movers: [{ type: "spinner", at: [0, -10], y: 0, arms: 3, length: 4, speed: 1.1 }],
  },
  {
    name: "Pond Hop", par: 2, tee: [0, 0], cup: [0, -19.5],
    floors: [lane(-2, -6, 2, 2), ramp(-2, -9, 2, -6, 0.9, 0), lane(-2, -13, 2, -9), lane(-2, -22, 2, -13)],
    zones: [{ type: "water", pts: rect(-2, -13, 2, -9) }],
  },
  {
    name: "Pick a Row", par: 3, tee: [0, 0], cup: [0, -16],
    floors: [lane(-4, -4, 4, 2), lane(-4, -12, -1.6, -4), lane(-1.2, -12, 1.2, -4), lane(1.6, -12, 4, -4), lane(-4, -18, 4, -12)],
    zones: [{ type: "sand", pts: rect(-4, -9, -2.6, -7.9) }],
    bumpers: [[2.1, -7], [3.5, -10]],
    movers: [{ type: "slider", from: [-0.9, -8], to: [0.9, -8], y: 0, half: [0.6, 0.4], period: 3, phase: 0 }],
  },
  {
    name: "Mole Holes", par: 3, tee: [0, 0], cup: [0, -21.5],
    floors: [lane(-4, -10, 4, 2), lane(-3, -24, 3, -14), box(-1.4, -6.4, 1.4, -5.8), box(-0.4, -19, 0.4, -18.4)],
    tunnels: [
      { at: [0, -8.6], out: [0, -14.8], y: 0, dir: [0, -1] },
      { at: [-3, -8.6], out: [3.2, 1.2], y: 0, dir: [0, -1] },
      { at: [3, -8.6], out: [-2.3, -14.8], y: 0, dir: [0.325, -0.946] },
    ],
  },
  {
    name: "Over the Shed", par: 4, tee: [0, 0], cup: [4, -25.5],
    floors: [lane(-2, -4, 2, 2), ramp(-2, -9, 2, -4, 1.4, 0), lane(-5, -17, 5, -9, 1.4), ramp(-5, -21, -1, -17, 0, 1.4), lane(-5, -28, 5, -21),
      // Shortcut: jump off the roof
      { ...ramp(1.8, -18.6, 4.2, -17, 1.9, 1.4), open: [0] }],
    zones: [{ type: "sand", pts: rect(0.2, -25, 1.4, -22.5) }, belt(rect(1.8, -16.8, 4.2, -11), [0, -1], 14)],
    movers: [
      { type: "spinner", at: [0, -13], y: 1.4, arms: 2, length: 3, speed: -1.3 },
      { type: "slider", from: [3, -23.4], to: [0.5, -26.5], y: 0, half: [0.5, 0.5], period: 5, phase: 0 },
    ],
  },
];

const dockside: Hole[] = [
  {
    name: "Gangway", par: 2, tee: [0, 0], cup: [0, -15],
    floors: [lane(-2, -2, 2, 2), { ...lane(-1.1, -10, 1.1, -2), open: [1, 3] }, lane(-3, -17, 3, -10)],
  },
  {
    name: "Stacked Crates", par: 4, tee: [3, 0], cup: [-3, -17],
    floors: [lane(-5, -19, 5, 2), box(-1.5, -5, 5, -4), box(-5, -10, 1.8, -9), box(-1.8, -15, 5, -14), kicker(2.2, -3.6, 3.8, -1.6, 0, 0.8), kicker(-4, -8.6, -2.4, -7, 0, 0.7)],
    bumpers: [[-3.6, -6.8]],
  },
  {
    name: "Crane Shift", par: 3, tee: [0, 0], cup: [0, -18.5],
    floors: [lane(-2.5, -20, 2.5, 2), kicker(-0.7, -3.6, 0.7, -1.6, 0, 0.9)],
    movers: [-5, -10, -15].map((z, i) => ({ type: "slider" as const, from: [-1.5, z] as Vec, to: [1.5, z] as Vec, y: 0, half: [1, 0.5] as Vec, period: 3.4 + i * 0.7, phase: i * 2 })),
  },
  {
    name: "Slipway", par: 3, tee: [0, 0], cup: [-1.5, -19],
    floors: [lane(-2.5, -3, 2.5, 2, 0.6), tilt(-2.5, -15, 2.5, -3, 0.6, 0), lane(-2.5, -21, 2.5, -15), box(-0.2, -9.5, 2.5, -8.8, 0.8)],
    zones: [{ type: "spring", pts: rect(1, -7.4, 2.2, -6.2), up: 6 }],
  },
  {
    name: "Conveyor", par: 3, tee: [0, 0], cup: [13, -12],
    floors: [lane(-2, -14, 2, 2), lane(2, -14, 15, -10), block([[-2, -14], [-2, -11], [1, -14]])],
    zones: [belt(rect(-2, -8, 0, -4), [0, -1], 14), belt(rect(0, -8, 2, -4), [0, 1], 6), belt(rect(5, -14, 9, -12), [-1, 0], 7), belt(rect(5, -12, 9, -10), [1, 0], 7)],
  },
  {
    name: "Three Decks", par: 3, tee: [0, 0], cup: [2.6, -18],
    floors: [lane(-2, -6, 2, 2, 1.8), lane(-4, -13, 4, -6, 0.9), lane(-4, -20, 4, -13)],
    bumpers: [[0, -10], [-2.4, -16], [0.6, -15.4]],
  },
  {
    name: "Cold Store", par: 3, tee: [0, 0], cup: [0, -15.5],
    floors: [lane(-5, -17, 5, 2)],
    zones: [{ type: "spring", pts: rect(-4.6, -3.4, -3.4, -2.2), up: 7 }, { type: "ice", pts: rect(-5, -13.5, 5, -1.5) }],
    bumpers: [[0, -6], [-3, -9], [3, -9], [0, -12]],
  },
  {
    name: "Lock Gates", par: 3, tee: [0, 0], cup: [0, -20],
    floors: [lane(-2, -22, 2, 2)],
    zones: [{ type: "sand", pts: rect(-2, -17.4, -0.2, -16.3) }, { type: "spring", pts: rect(-0.5, -3.8, 0.5, -2.8), up: 8.5 }],
    movers: [-5, -10, -15].map((z, i) => ({ type: "gate" as const, a: [-2, z] as Vec, b: [2, z] as Vec, y: 0, period: 4, phase: i * 0.35 })),
  },
  {
    name: "Lamp Tower", par: 4, tee: [7, 3], cup: [-1, 3.2],
    floors: [
      lane(5, -3, 9, 5), ramp(5, -7, 9, -3, 0.7, 0), lane(5, -11, 9, -7, 0.7), tilt(1, -11, 5, -7, 1.4, 0.7),
      lane(-3, -11, 1, -7, 1.4), ramp(-3, -7, 1, -3, 1.4, 2.1), lane(-3, -3, 1, 5, 2.1),
      // Shortcut: a spring that throws balls right to the top
      { ...lane(3, 2, 5, 4), open: [3] },
      block([[9, -11], [9, -8], [6, -11]], 1.3), block([[-3, -11], [0, -11], [-3, -8]], 2),
    ],
    zones: [{ type: "spring", pts: rect(3.3, 2.2, 4.5, 3.8), up: 9.5 }],
    movers: [{ type: "spinner", at: [-1, 0], y: 2.1, arms: 2, length: 1.2, speed: 1.6 }],
  },
];

/** Makes a hole larger in every direction. Balls, cups and bumpers keep their size. */
function grow(hole: Hole, by: number): Hole {
  const at = ([x, z]: Vec): Vec => [x * by, z * by];
  return {
    ...hole, tee: at(hole.tee), cup: at(hole.cup),
    floors: hole.floors.map((f) => ({ ...f, pts: f.pts.map(at), y: f.y * by, ox: f.ox * by, oz: f.oz * by })),
    zones: hole.zones?.map((z) => ({ ...z, pts: z.pts.map(at), ...(z.type === "spring" && { up: z.up * Math.sqrt(by) }) })),
    bumpers: hole.bumpers?.map(at),
    movers: hole.movers?.map((m): Mover =>
      m.type === "spinner" ? { ...m, at: at(m.at), y: m.y * by, length: m.length * by, speed: m.speed * 0.7 }
      : m.type === "slider" ? { ...m, from: at(m.from), to: at(m.to), y: m.y * by, half: at(m.half) }
      : { ...m, a: at(m.a), b: at(m.b), y: m.y * by }),
    tunnels: hole.tunnels?.map((t) => ({ ...t, at: at(t.at), out: at(t.out), y: t.y * by })),
  };
}

/** Very long holes on a mountain with a clockwork inside: open drops, climbs and big machines. */
const summit: Hole[] = [
  {
    name: "First Snow", par: 3, tee: [0, 0], cup: [6, -74],
    floors: [lane(-4, -30, 4, 4, 3), ramp(-4, -44, 4, -30, 0, 3), lane(-10, -80, 10, -44), box(-4, -60, 4, -58, 1.2)],
    zones: [{ type: "ice", pts: rect(-10, -80, -4, -58) }],
  },
  {
    name: "The Leap", par: 3, tee: [0, 0], cup: [31, -58],
    floors: [lane(-4, -24, 4, 4), { ...ramp(-4, -34, 4, -24, 3, 0), open: [0] }, { ...lane(-7, -62, 7, -46), open: [2] }, lane(7, -62, 36, -54), block([[-7, -62], [-7, -55], [0, -62]], 1.4)],
  },
  {
    name: "Cogwheel", par: 4, tee: [0, 0], cup: [68, -40],
    floors: [
      lane(-4, -22, 4, 4), flat([[-6, -22], [6, -22], [16, -32], [16, -44], [6, -54], [-6, -54], [-16, -44], [-16, -32]]),
      lane(16, -43, 46, -33), tilt(46, -43, 58, -33, 0, 2.5), lane(58, -46, 74, -30, 2.5),
    ],
    movers: [{ type: "spinner", at: [0, -38], y: 0, arms: 5, length: 11, speed: -0.6 }],
  },
  {
    name: "Gondola Bridge", par: 3, tee: [0, 0], cup: [-6, -69],
    floors: [lane(-6, -14, 6, 4), { ...lane(-2.5, -54, 2.5, -14), open: [1, 3] }, lane(-10, -76, 10, -54)],
    movers: [-24, -34, -44].map((z, i) => ({ type: "slider" as const, from: [-5.5, z] as Vec, to: [5.5, z] as Vec, y: 0, half: [1.6, 0.8] as Vec, period: 5, phase: i * 2 })),
  },
  {
    name: "Switchback", par: 5, tee: [0, 0], cup: [50, -32],
    floors: [
      lane(-4, -34, 4, 4), lane(4, -34, 34, -26), ramp(26, -26, 34, -10, 0, 3), lane(26, -10, 54, -2, 3), ramp(46, -26, 54, -10, 6, 3), lane(46, -44, 54, -26, 6),
      block([[-4, -34], [-4, -27], [3, -34]], 1.4), block([[34, -34], [27, -34], [34, -27]], 1.4), block([[26, -2], [33, -2], [26, -9]], 4.4), block([[54, -2], [47, -2], [54, -9]], 4.4),
    ],
    // Shortcut: a spring that throws fast balls right to the top
    zones: [{ type: "spring", pts: rect(9, -32, 14, -28), up: 17 }],
  },
  {
    name: "Ice Chute", par: 3, tee: [0, 0], cup: [0, -86],
    floors: [lane(-4, -8, 4, 4, 8), ramp(-4, -58, 4, -8, 0, 8), lane(-14, -92, 14, -58)],
    zones: [{ type: "ice", pts: rect(-4, -58, 4, -8) }],
    bumpers: [[-6, -68], [6, -68], [0, -74], [-7, -82], [7, -82]],
  },
  {
    name: "Geyser", par: 4, tee: [0, 0], cup: [0, -64],
    floors: [lane(-5, -34, 5, 4), lane(-5, -72, 5, -34, 5), lane(5, -8, 14, 4), ramp(6, -34, 14, -8, 5, 0), lane(5, -48, 14, -34, 5)],
    zones: [{ type: "spring", pts: rect(-2.5, -27, 2.5, -22), up: 15 }],
  },
  {
    name: "Pendulum Hall", par: 4, tee: [0, 0], cup: [0, -82],
    floors: [lane(-6, -90, 6, 4), box(-6, -72, -2, -70, 1.4), box(2, -72, 6, -70, 1.4)],
    zones: [{ type: "sand", pts: rect(-6, -63, -1.5, -60) }],
    movers: [
      { type: "gate", a: [-6, -18], b: [6, -18], y: 0, period: 4, phase: 0 },
      { type: "spinner", at: [0, -36], y: 0, arms: 2, length: 5, speed: 1.2 },
      { type: "slider", from: [-4, -52], to: [4, -52], y: 0, half: [1.8, 0.8], period: 4, phase: 0 },
    ],
  },
  {
    name: "Summit Bell", par: 5, tee: [0, 0], cup: [7, -106],
    floors: [
      lane(-4, -18, 4, 4), ramp(-4, -38, 4, -18, 5, 0), lane(-14, -62, 14, -38, 5), ramp(-14, -82, -6, -62, 0, 5), { ...lane(-14, -116, 14, -82), open: [2] },
      // Shortcut: jump over the gorge
      { ...ramp(0, -67, 14, -62, 6.5, 5), open: [0] },
    ],
    bumpers: [[-2, -96], [13, -98], [0, -108]],
    movers: [{ type: "spinner", at: [0, -50], y: 5, arms: 3, length: 7, speed: 0.8 }],
  },
];

export const COURSES = { allotment: allotment.map((hole) => grow(hole, 2.4)), dockside: dockside.map((hole) => grow(hole, 2.4)), summit } as const;
export type CourseId = keyof typeof COURSES;
export type CourseHole = { course: CourseId; hole: Hole };
/** The holes of a course, or of all courses in a row. */
export const holesOf = (course: CourseId | "all"): CourseHole[] =>
  (Object.keys(COURSES) as CourseId[]).filter((id) => course === "all" || course === id).flatMap((id) => COURSES[id].map((hole) => ({ course: id, hole })));
