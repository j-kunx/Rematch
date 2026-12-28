// The dialog where the host picks countries on a world map.
import { api } from "./api.js";
import { drawing } from "./drawing.js";

let loading;
/** The countries and their shapes. Loaded once, when the lobby first needs them. */
export const loadCountries = () => (loading ??= api("countries").catch((error) => {
  loading = undefined;
  throw error;
}));

const el = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

/** Opens the map and gives the picked codes to `save` once it closes. */
export function pickCountries({ width, height, countries }, picked, save) {
  const chosen = new Set(picked);
  const names = new Map(countries.map(({ code, name }) => [code, name]));
  const svg = drawing(`0 0 ${width} ${height}`, countries.map(({ code, d }) => (d ? `<path data-code="${code}" d="${d}"/>` : "")).join(""));
  const label = el("span", { className: "place" });
  const map = el("div", { className: "world" }, svg, label);
  const select = el("select", { ariaLabel: "Exclude a country by name" });
  const list = el("ul", { className: "chips" });
  const clear = el("button", { type: "button", className: "link" }, "Clear all");
  const zoomIn = el("button", { type: "button", className: "key", title: "Zoom in", ariaLabel: "Zoom in" }, "+");
  const zoomOut = el("button", { type: "button", className: "key", title: "Zoom out", ariaLabel: "Zoom out" }, "\u2212");
  map.append(el("div", { className: "zoom" }, zoomIn, zoomOut));

  function show() {
    for (const path of svg.children) path.classList.toggle("out", chosen.has(path.dataset.code));
    select.replaceChildren(
      new Option("Add by name", ""),
      ...countries.filter(({ code }) => !chosen.has(code)).map(({ code, name }) => new Option(name, code)),
    );
    list.replaceChildren(...[...chosen].map((code) => {
      const name = names.get(code) ?? code;
      const button = el("button", { type: "button", title: `Allow ${name} again`, ariaLabel: `Allow ${name} again` }, `${name} \u00d7`);
      button.addEventListener("click", () => toggle(code));
      return el("li", {}, button);
    }));
    clear.hidden = !chosen.size;
  }
  function toggle(code) {
    if (!chosen.delete(code)) chosen.add(code);
    show();
  }
  select.addEventListener("change", () => select.value && toggle(select.value));
  clear.addEventListener("click", () => {
    chosen.clear();
    show();
  });

  // --- Zooming and moving ---
  const view = { x: 0, y: 0, scale: 1 };
  /** Where a point on the screen is on the map. */
  const locate = (x, y) => new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
  function move(x, y, scale = view.scale) {
    view.scale = scale;
    view.x = Math.min(Math.max(x, 0), width - width / scale);
    view.y = Math.min(Math.max(y, 0), height - height / scale);
    svg.setAttribute("viewBox", `${view.x} ${view.y} ${width / scale} ${height / scale}`);
  }
  /** Zooms while the given point stays where it is. */
  function zoom(factor, at) {
    const scale = Math.min(Math.max(view.scale * factor, 1), 40);
    const ratio = view.scale / scale;
    move(at.x - (at.x - view.x) * ratio, at.y - (at.y - view.y) * ratio, scale);
  }
  const middle = () => ({ x: view.x + width / view.scale / 2, y: view.y + height / view.scale / 2 });
  zoomIn.addEventListener("click", () => zoom(1.8, middle()));
  zoomOut.addEventListener("click", () => zoom(1 / 1.8, middle()));
  map.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom(Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : 0.002)), locate(event.clientX, event.clientY));
  }, { passive: false });

  const fingers = new Map();
  let moved = 0;
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return { size: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  svg.addEventListener("pointerdown", (event) => {
    if (!fingers.size) moved = 0;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  svg.addEventListener("pointermove", (event) => {
    label.textContent = names.get(event.target.dataset?.code) ?? "";
    const old = fingers.get(event.pointerId);
    if (!old) return;
    const now = { x: event.clientX, y: event.clientY };
    moved += Math.hypot(now.x - old.x, now.y - old.y);
    // Capturing only once it is a drag keeps clicks on the country itself.
    if (moved > 5) svg.setPointerCapture(event.pointerId);
    if (fingers.size === 2) {
      const before = spread();
      fingers.set(event.pointerId, now);
      const after = spread();
      zoom(after.size / before.size, locate(after.x, after.y));
    } else {
      fingers.set(event.pointerId, now);
      if (moved <= 5) return;
      const [from, to] = [locate(old.x, old.y), locate(now.x, now.y)];
      move(view.x + from.x - to.x, view.y + from.y - to.y);
    }
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
    svg.addEventListener(type, (event) => {
      fingers.delete(event.pointerId);
      if (type === "pointerleave") label.textContent = "";
    });
  }
  svg.addEventListener("click", (event) => {
    const code = event.target.dataset?.code;
    if (code && moved <= 5) toggle(code);
  });

  const done = el("button", { className: "btn go" }, "Done");
  const dialog = el("dialog", { className: "countries", ariaLabel: "Excluded countries" },
    el("form", { method: "dialog" },
      el("h2", {}, "Excluded countries"),
      el("p", { className: "quiet" }, "Click a country to exclude it. Nobody can use Street View there. Scroll to zoom, drag to move."),
      map,
      el("div", { className: "pickbar" }, select, clear, done),
      list));
  dialog.addEventListener("close", () => {
    dialog.remove();
    const codes = [...chosen];
    if (codes.length !== picked.length || codes.some((code) => !picked.includes(code))) save(codes);
  });
  show();
  document.body.append(dialog);
  dialog.showModal();
  done.focus();
}
