/** Turns SVG markup into an element. */
export function drawing(viewBox, markup) {
  const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" aria-hidden="true">${markup}</svg>`;
  return document.importNode(new DOMParser().parseFromString(text, "image/svg+xml").documentElement, true);
}

/** A line icon in the text colour, 24 by 24. */
export const icon = (d) =>
  drawing("0 0 24 24", `<g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${d}</g>`);
