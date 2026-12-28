// Where everything on the board of Cloudstead is. The server and the page both use this file, and nothing else decides positions.
//
// Hexes are pointy-top, in axial coordinates. Every hex owns its top (N) and bottom (S) vertex and its NE, E and SE edge,
// so each vertex and edge has exactly one id: "q,r,N" or "q,r,NE".

/** Radius of a tile, and the gap between two tiles. */
export const R = 100;
export const G = 6;
/** How far the shore reaches beyond the outer edges. */
export const COAST = 16;
/** Radius around the middle that pieces, number medallions and harbours fill. */
export const SIZE = { house: 25, city: 34, medallion: 36, harbour: 42, art: 24 };
/** Tiles of radius R have a gap of G if the grid itself is this large. */
const GRID = R + G / Math.sqrt(3);
const HALF = Math.sqrt(3) / 2;

const parse = (id) => {
  const [q, r, side] = id.split(",");
  return { q: Number(q), r: Number(r), side };
};
const around = ({ x, y }, radius) => Array.from({ length: 6 }, (_, i) => {
  const angle = (i * Math.PI) / 3;
  return { x: x + Math.sin(angle) * radius, y: y - Math.cos(angle) * radius };
});

export const hexCenter = (q, r) => ({ x: GRID * Math.sqrt(3) * (q + r / 2), y: GRID * 1.5 * r });
/** Two places above the number where pictures of the field are free of all pieces. */
export const artAnchors = (q, r) => [-1, 1].map((side) => {
  const { x, y } = hexCenter(q, r);
  return { x: x + side * R * 0.31, y: y - R * 0.45 };
});
/** The six corners of a tile, clockwise from the top. `grow` moves its sides outwards. */
export const hexCorners = (q, r, grow = 0) => around(hexCenter(q, r), R + grow / HALF);
/** Clockwise from the top, like hexCorners. */
export const hexVertices = (q, r) => [`${q},${r},N`, `${q + 1},${r - 1},S`, `${q},${r + 1},N`, `${q},${r},S`, `${q - 1},${r + 1},N`, `${q},${r - 1},S`];
/** Clockwise from the upper right. Edge i goes from vertex i to vertex i + 1. */
export const hexEdges = (q, r) => [`${q},${r},NE`, `${q},${r},E`, `${q},${r},SE`, `${q - 1},${r + 1},NE`, `${q - 1},${r},E`, `${q},${r - 1},SE`];
export function vertexPosition(id) {
  const { q, r, side } = parse(id);
  const { x, y } = hexCenter(q, r);
  return { x, y: side === "N" ? y - GRID : y + GRID };
}
/** Ids of the two vertices of an edge. */
export function edgeVertices(id) {
  const { q, r, side } = parse(id);
  const i = ["NE", "E", "SE"].indexOf(side);
  return hexVertices(q, r).slice(i, i + 2);
}
export const edgeEndpoints = (id) => edgeVertices(id).map(vertexPosition);
/** The two hexes on both sides of an edge, whether there is land or not. */
export function edgeHexes(id) {
  const { q, r, side } = parse(id);
  const [dq, dr] = { NE: [1, -1], E: [1, 0], SE: [0, 1] }[side];
  return [[q, r], [q + dq, r + dr]];
}

/** Everything that depends on which hexes are land. */
export function createLayout(cells) {
  const land = new Set(cells.map(([q, r]) => `${q},${r}`));
  const isLand = ([q, r]) => land.has(`${q},${r}`);
  const vertices = [...new Set(cells.flatMap(([q, r]) => hexVertices(q, r)))];
  const edges = [...new Set(cells.flatMap(([q, r]) => hexEdges(q, r)))];
  const coast = edges.filter((id) => edgeHexes(id).filter(isLand).length === 1);
  const vertexEdges = new Map(vertices.map((id) => [id, []]));
  for (const id of edges) for (const vertex of edgeVertices(id)) vertexEdges.get(vertex).push(id);

  /** A harbour is a small hex whose side lies on the shore. `piers` run from the vertices to its nearest corners. */
  function portAnchor(id) {
    const sides = edgeHexes(id);
    if (sides.filter(isLand).length !== 1) throw new Error(`Edge ${id} is not on the coast`);
    const [from, to] = (isLand(sides[0]) ? sides : sides.toReversed()).map((hex) => hexCenter(...hex));
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const normal = { x: (to.x - from.x) / far, y: (to.y - from.y) / far };
    const ends = edgeEndpoints(id);
    const middle = { x: (ends[0].x + ends[1].x) / 2, y: (ends[0].y + ends[1].y) / 2 };
    const out = COAST + SIZE.harbour * HALF;
    const center = { x: middle.x + normal.x * out, y: middle.y + normal.y * out };
    const corners = around(center, SIZE.harbour);
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const piers = ends.map((end) => [end, corners.reduce((a, b) => (distance(b, end) < distance(a, end) ? b : a))]);
    return { center, normal, middle, corners, piers };
  }
  /** Whether a harbour has open water around it. */
  function portFits(id) {
    if (!coast.includes(id)) return false;
    const { center } = portAnchor(id);
    const own = edgeHexes(id).find(isLand);
    return cells.every(([q, r]) => {
      if (q === own[0] && r === own[1]) return true;
      const { x, y } = hexCenter(q, r);
      return Math.hypot(x - center.x, y - center.y) > GRID + COAST + SIZE.harbour * HALF;
    });
  }
  /** The box around the land and the given harbours. */
  function bounds(ports = []) {
    const points = [...cells.flatMap(([q, r]) => hexCorners(q, r, COAST + G / 2)), ...ports.flatMap((id) => portAnchor(id).corners)];
    const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  }
  return { cells, vertices, edges, coast, vertexEdges, portAnchor, portFits, bounds };
}

/** Checks the promises of this file for one board. Each result has a name, whether it holds, and the numbers behind it. */
export function verify(layout, ports) {
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const centers = layout.cells.map(([q, r]) => hexCenter(q, r));
  const clear = Math.min(...layout.vertices.flatMap((id) => centers.map((c) => distance(vertexPosition(id), c)))) - SIZE.city - SIZE.medallion;
  const pictures = layout.cells.flatMap(([q, r]) => artAnchors(q, r).flatMap((spot) => hexVertices(q, r).map((id) => distance(vertexPosition(id), spot))));
  const free = Math.min(...pictures) - SIZE.city - SIZE.art;
  const spots = layout.vertices.map(vertexPosition);
  const apart = Math.min(...layout.edges.map((id) => distance(...edgeEndpoints(id))));
  const loose = layout.edges.filter((id) => edgeEndpoints(id).some((end) => !spots.some((spot) => distance(spot, end) < 1e-6)));
  const inland = ports.filter((id) => !layout.coast.includes(id));
  const anchors = ports.filter((id) => !inland.includes(id)).map((id) => layout.portAnchor(id));
  const gaps = anchors.map(({ center, middle }) => Math.abs(distance(center, middle) - SIZE.harbour * HALF - COAST));
  const crowded = anchors.filter((a, i) => anchors.some((b, j) => j > i && distance(a.center, b.center) < SIZE.harbour * 2));
  const wet = ports.filter((id) => !layout.portFits(id));
  return [
    { name: "No piece covers a medallion", ok: clear > 0, detail: `${clear.toFixed(1)} units to spare` },
    { name: "No piece covers a field picture", ok: free >= 0, detail: `${free.toFixed(1)} units to spare` },
    { name: "Neighbouring vertices never touch", ok: apart > SIZE.city * 2, detail: `${(apart - SIZE.city * 2).toFixed(1)} units to spare` },
    { name: "Every edge ends on two vertices", ok: !loose.length, detail: `${layout.edges.length} edges, ${layout.vertices.length} vertices` },
    { name: "Every harbour is on an outer edge", ok: !inland.length, detail: `${ports.length} harbours` },
    { name: "Every harbour lies flush on the shore", ok: Math.max(0, ...gaps) < 1e-6, detail: `largest gap ${Math.max(0, ...gaps).toFixed(3)}` },
    { name: "Harbours overlap nothing", ok: !crowded.length && !wet.length, detail: `${crowded.length + wet.length} overlaps` },
  ];
}
