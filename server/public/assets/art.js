// Placeholder covers and characters. To replace them, change art.svg or what these helpers return.
const SVG = "http://www.w3.org/2000/svg";

// Pictures made before this arrives fill in by themselves.
fetch("/assets/art.svg")
  .then((res) => (res.ok ? res.text() : Promise.reject()))
  .then((text) => document.body.append(new DOMParser().parseFromString(text, "image/svg+xml").documentElement))
  .catch(() => {});

function picture(id, viewBox) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("aria-hidden", "true");
  svg.append(document.createElementNS(SVG, "use"));
  svg.firstChild.setAttribute("href", `#${id}`);
  return svg;
}

export const cover = (game) => picture(`cover-${game}`, "0 0 800 400");
export const face = (avatar) => picture(`face-${avatar}`, "0 0 100 100");
export const freeSeat = () => picture("seat", "0 0 100 100");
