// Draws the board of Cloudstead in layers. All positions come from cloudstead-geometry.js.
import * as art from "./cloudstead-art.js";
import { artAnchors, COAST, createLayout, edgeEndpoints, G, hexCenter, hexCorners, SIZE, verify, vertexPosition } from "./cloudstead-geometry.js";
import { CREAM, GOODS, SEATS, SLATE } from "./cloudstead-look.js";
import { drawing } from "./drawing.js";

/** From the bottom to the top. The page around the board is layer 7. */
const LAYERS = ["sea", "island", "fields", "numbers", "roads", "pieces", "storm", "debug"];
const ZOOM = 3;
const list = (points) => points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
const polygon = (points, more) => `<polygon points="${list(points)}" stroke-linejoin="round" ${more}/>`;
const put = ({ x, y }, body, more = "") => `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"${more}>${body}</g>`;
const types = { bridge: "edge", house: "vertex", city: "vertex", storm: "isle" };
const positionOf = { vertex: vertexPosition, edge: (id) => {
  const [a, b] = edgeEndpoints(id);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
} };

export function createBoard(board) {
  const cells = board.isles.map(({ q, r }) => [q, r]);
  const layout = createLayout(cells);
  const ports = board.docks.map((dock) => dock.edge);
  const svg = drawing("0 0 1 1", LAYERS.map((name) => `<g data-layer="${name}"></g>`).join(""));
  svg.removeAttribute("aria-hidden");
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", "The board");
  const layer = Object.fromEntries(LAYERS.map((name) => [name, svg.querySelector(`[data-layer="${name}"]`)]));
  const box = layout.bounds(ports);
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  layer.sea.innerHTML = `<defs>
      <radialGradient id="sea" gradientUnits="userSpaceOnUse" cx="${middle.x}" cy="${middle.y}" r="1100"><stop offset="0" stop-color="#8fbdb8"/><stop offset=".55" stop-color="#6fa5a3"/><stop offset="1" stop-color="#47797c"/></radialGradient>
      <linearGradient id="bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="${SLATE}" stop-opacity=".22"/></linearGradient>
      <filter id="shore" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="9" stdDeviation="9" flood-color="#17363b" flood-opacity=".42"/></filter>
      <filter id="lift" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2.500" stdDeviation="2" flood-color="#17363b" flood-opacity=".35"/></filter>
    </defs><rect x="-6000" y="-6000" width="12000" height="12000" fill="url(#sea)"/>`;

  // The outline is half of its width further out than the shape, so the shore ends exactly at COAST
  const rim = (reach, color) => cells.map(([q, r]) => polygon(hexCorners(q, r, G / 2 + reach - 6), `fill="${color}" stroke="${color}" stroke-width="12"`)).join("");
  const harbours = board.docks.map(({ edge, good }) => {
    const { center, corners, piers } = layout.portAnchor(edge);
    const planks = piers.map(([a, b]) => `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="#7a5b3e" stroke-width="13"/><path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="#a98357" stroke-width="9" stroke-dasharray="4.500 1.500"/>`).join("");
    return `<g data-harbour="${edge}">${planks}${polygon(corners, `fill="${CREAM}"`)}${polygon(corners.map((p) => ({ x: center.x + (p.x - center.x) * 0.9, y: center.y + (p.y - center.y) * 0.9 })), `fill="none" stroke="${art.harbourColor(good)}" stroke-width="5"`)}${put(center, art.harbourSign(good))}</g>`;
  }).join("");
  layer.island.innerHTML = `<g filter="url(#shore)">${rim(COAST, "#d8c49a")}</g>${rim(COAST - 5, "#efe2c2")}<g filter="url(#lift)">${harbours}</g>`;

  layer.fields.innerHTML = board.isles.map(({ q, r, good }) =>
    polygon(hexCorners(q, r), `fill="${good ? GOODS[good].color : "#cfc3a8"}"`) + put(hexCenter(q, r), art.ground) + (good ? artAnchors(q, r).map((spot, i) => put(spot, art.fieldArt(good, i === 1))).join("") : "") +
    polygon(hexCorners(q, r, -2.5), 'fill="none" stroke="url(#bevel)" stroke-width="5"')).join("");
  layer.numbers.innerHTML = `<g filter="url(#lift)">${board.isles.map(({ q, r, number }, i) => (number ? put(hexCenter(q, r), art.medallion(number), ` data-isle="${i}"`) : "")).join("")}</g>`;

  const colorOf = (state, id) => SEATS[state.players.find((one) => one.id === id).seat].color;
  let shown = new Set();
  /** What stands on the board, and the storm. New things pop up. */
  function show(state) {
    const now = new Set([...state.bridges.map((one) => one.edge), ...state.buildings.map((one) => one.vertex + one.kind)]);
    const fresh = (key) => (shown.size && !shown.has(key) ? ' class="new"' : "");
    layer.roads.innerHTML = state.bridges.map(({ edge, id }) => `<g data-edge="${edge}"${fresh(edge)}>${art.road(edgeEndpoints(edge), colorOf(state, id))}</g>`).join("");
    layer.pieces.innerHTML = `<g filter="url(#lift)">${state.buildings.map(({ vertex, id, kind }) => put(vertexPosition(vertex), `<g${fresh(vertex + kind)}>${art[kind](colorOf(state, id))}</g>`, ` data-vertex="${vertex}"`)).join("")}</g>`;
    shown = now;
    const { q, r } = board.isles[state.storm];
    layer.storm.querySelector(".token")?.remove();
    layer.storm.insertAdjacentHTML("afterbegin", put(hexCenter(q, r), art.storm, ' class="token" filter="url(#lift)"'));
  }
  /** Lights up fields that just gave something. */
  function glow(isles) {
    layer.numbers.insertAdjacentHTML("beforeend", isles.map((i) => polygon(hexCorners(board.isles[i].q, board.isles[i].r, -3), 'class="glow" fill="#fffbe9" fill-opacity=".35" stroke="#fffbe9" stroke-width="8"')).join(""));
    setTimeout(() => layer.numbers.querySelectorAll(".glow").forEach((one) => one.remove()), 1600);
  }

  /** Marks where something can be built. Pointing at a spot shows the piece, choosing it calls `pick`. */
  function targets(kind, ids, color, pick) {
    for (const old of layer.storm.querySelectorAll(".spot")) old.remove();
    if (!kind) return;
    const type = types[kind];
    layer.storm.insertAdjacentHTML("beforeend", ids.map((id) => {
      if (type === "isle") {
        const { q, r } = board.isles[id];
        return `<g class="spot" role="button" tabindex="0" data-id="${id}" aria-label="Move the storm to ${board.isles[id].good ?? "the bare field"} ${board.isles[id].number ?? ""}">${polygon(hexCorners(q, r), 'fill="transparent"')}<g class="mark">${polygon(hexCorners(q, r, -6), `fill="none" stroke="${CREAM}" stroke-width="5" stroke-dasharray="14 10"`)}</g><g class="ghost">${put(hexCenter(q, r), art.storm)}</g></g>`;
      }
      const spot = positionOf[type](id);
      const ghost = type === "edge" ? art.road(edgeEndpoints(id), color) : put(spot, art[kind](color));
      const mark = type === "edge" ? `<g class="mark">${art.road(edgeEndpoints(id), CREAM)}</g>` : put(spot, `<circle r="13" fill="${CREAM}" stroke="${SLATE}" stroke-width="3.500"/>`, ' class="mark"');
      return `<g class="spot" role="button" tabindex="0" data-id="${id}" aria-label="Build a ${kind} here"><circle cx="${spot.x}" cy="${spot.y}" r="30" fill="transparent"/>${mark}<g class="ghost">${ghost}</g></g>`;
    }).join(""));
    for (const spot of layer.storm.querySelectorAll(".spot")) {
      spot.addEventListener("click", () => pick(spot.dataset.id));
      spot.addEventListener("keydown", (event) => ["Enter", " "].includes(event.key) && pick(spot.dataset.id));
    }
  }

  // --- Zoom: the wheel or two fingers. A zoomed board can be dragged ---
  let frame;
  const view = { zoom: 1, x: 0, y: 0 };
  function apply() {
    if (!frame) return;
    const { x, y, width, height, scale } = frame;
    const room = 1 - 1 / view.zoom;
    view.x = Math.max(-box.width * room, Math.min(box.width * room, view.x));
    view.y = Math.max(-box.height * room, Math.min(box.height * room, view.y));
    const s = scale * view.zoom;
    svg.setAttribute("viewBox", [middle.x + view.x - x / s, middle.y + view.y - y / s, width / s, height / s].join(" "));
    svg.classList.toggle("zoomed", view.zoom > 1);
  }
  /** Zooms, while the point under the fingers stays where it is. */
  function zoomTo(zoom, x, y) {
    if (!frame) return;
    const before = 1 / (frame.scale * view.zoom);
    view.zoom = Math.max(1, Math.min(ZOOM, zoom));
    const after = 1 / (frame.scale * view.zoom);
    view.x += (x - frame.x) * (before - after);
    view.y += (y - frame.y) * (before - after);
    apply();
  }
  const fingers = new Map();
  let dragged = false;
  svg.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoomTo(view.zoom * Math.exp(-event.deltaY / 500), event.clientX, event.clientY);
  }, { passive: false });
  svg.addEventListener("pointerdown", (event) => {
    if (!fingers.size) dragged = false;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY });
  });
  addEventListener("pointermove", (event) => {
    const one = fingers.get(event.pointerId);
    if (!one) return;
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
    if (Math.hypot(event.clientX - one.startX, event.clientY - one.startY) > 8) dragged = true;
    const s = frame.scale * view.zoom;
    if (other) {
      const apart = (x, y) => Math.hypot(x - other.x, y - other.y);
      zoomTo((view.zoom * apart(event.clientX, event.clientY)) / Math.max(1, apart(one.x, one.y)), (event.clientX + other.x) / 2, (event.clientY + other.y) / 2);
    } else if (dragged) {
      view.x -= (event.clientX - one.x) / s;
      view.y -= (event.clientY - one.y) / s;
      apply();
    }
    one.x = event.clientX;
    one.y = event.clientY;
  });
  for (const name of ["pointerup", "pointercancel"]) addEventListener(name, (event) => fingers.delete(event.pointerId));
  // The end of a drag is no click
  svg.addEventListener("click", (event) => dragged && event.stopPropagation(), true);

  /** Fits the board into the part of the page that nothing covers. The sea fills the rest. */
  function fit(width, height, { top, right, bottom, left }) {
    const scale = Math.min((width - left - right) / box.width, (height - top - bottom) / box.height);
    frame = { width, height, scale, x: left + (width - left - right) / 2, y: top + (height - top - bottom) / 2 };
    apply();
  }

  /** What was really drawn, compared with the geometry. */
  function check() {
    const drawn = (selector, wanted) => {
      const all = [...svg.querySelectorAll(selector)];
      const wrong = all.filter((element) => !wanted(element));
      return [!wrong.length, `${all.length - wrong.length} of ${all.length}`];
    };
    const moved = (element, { x, y }) => {
      const { e, f } = element.transform.baseVal.consolidate().matrix;
      return Math.hypot(e - x, f - y) < 0.02;
    };
    const onEdge = (element) => {
      const [a, b] = edgeEndpoints(element.dataset.edge);
      const path = element.querySelector("path");
      const [from, to] = [path.getPointAtLength(0), path.getPointAtLength(path.getTotalLength())];
      const off = (p) => Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y);
      return off(from) < 0.02 && off(to) < 0.02;
    };
    const size = (selector, most) => drawn(selector, (element) => {
      const { x, y, width, height } = element.getBBox();
      return Math.max(-x, -y, x + width, y + height) <= most + 0.5;
    });
    const all = [
      ["Pieces stand on their vertex", ...drawn("[data-vertex]", (one) => moved(one, vertexPosition(one.dataset.vertex)))],
      ["Pieces keep to their size", ...size("[data-vertex]", SIZE.city)],
      ["Medallions sit in the middle", ...drawn("[data-isle]", (one) => moved(one, hexCenter(board.isles[one.dataset.isle].q, board.isles[one.dataset.isle].r)))],
      ["Roads follow their edge", ...drawn("[data-edge]", onEdge)],
      ["Layers are in order", LAYERS.every((name, i) => svg.children[i].dataset.layer === name), `${LAYERS.length} layers`],
    ];
    return [...verify(layout, ports), ...all.map(([name, ok, detail]) => ({ name, ok, detail }))];
  }
  /** Ids of all hexes, vertices and edges. */
  function debug(on) {
    for (const name of LAYERS.slice(1, -1)) layer[name].setAttribute("opacity", on ? 0.3 : 1);
    const label = (point, text, color, size) => put(point, `<text text-anchor="middle" y="${size * 0.35}" font-family="Schibsted" font-weight="800" font-size="${size}" fill="${color}" stroke="#fff" stroke-width="3" paint-order="stroke">${text}</text>`);
    layer.debug.innerHTML = !on ? "" : layout.edges.map((id) => {
      const [a, b] = edgeEndpoints(id);
      return `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="#b0168c" stroke-width="1.500"/>`;
    }).join("") + layout.vertices.map((id) => put(vertexPosition(id), '<circle r="3" fill="#0b4fd1"/>')).join("") +
      cells.map(([q, r]) => label(hexCenter(q, r), `(${q}, ${r})`, "#111", 21)).join("") +
      layout.edges.map((id) => label(positionOf.edge(id), id, "#b0168c", 10)).join("") + layout.vertices.map((id) => label(vertexPosition(id), id, "#0b4fd1", 10)).join("");
  }
  return { svg, layout, show, glow, targets, fit, check, debug };
}
