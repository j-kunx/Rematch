import { choice, el, group, language, PLAIN_TEXT, setText, slider } from "./lobby-parts.js";
import { CLASSIC, FUNNY, nameOf, OWN } from "./stadtlandfluss-shared.js";

const MIN = 3;
const MAX = 10;
const ALL = [...Object.keys(CLASSIC), ...Object.keys(FUNNY)];

// The chips are only needed here, so their look is loaded with them.
document.head.append(el("link", { rel: "stylesheet", href: "/assets/stadtlandfluss-lobby.css" }));

/** `count` different ones, half of them funny, so that a sheet is not only jokes. */
function surprise(count) {
  const draw = (ids, n) => {
    const left = [...ids];
    return Array.from({ length: n }, () => left.splice(Math.floor(Math.random() * left.length), 1)[0]);
  };
  const funny = Math.floor(count / 2);
  return [...draw(Object.keys(CLASSIC), count - funny), ...draw(Object.keys(FUNNY), funny)];
}

export default function stadtlandfluss(act) {
  const save = (body) => act("settings", body);
  let chosen = [];

  const title = el("h2");
  const random = el("button", { type: "button", className: "link" }, "Surprise me");
  random.addEventListener("click", () => {
    const own = chosen.filter((id) => id.startsWith(OWN)).length;
    save({ surprise: surprise(Math.min(MAX - own, Math.max(MIN, chosen.length - own))) });
  });

  const chips = new Map();
  function chip(id) {
    const button = el("button", { type: "button" });
    button.addEventListener("click", () => save({ category: { id, on: !chosen.includes(id) } }));
    chips.set(id, button);
    return button;
  }
  const own = el("div", { className: "slf-chips" });
  const shelves = el("div", { className: "slf-shelves" },
    el("div", { className: "slf-chips" }, ...Object.keys(CLASSIC).map(chip)),
    el("div", { className: "slf-chips" }, ...Object.keys(FUNNY).map(chip)),
    own);
  const list = el("ul", { className: "slf-chips" });

  const field = el("input", { type: "text", maxLength: 300, placeholder: "Your own category", enterKeyHint: "done", attrs: { ...PLAIN_TEXT, "aria-label": "Your own category" } });
  const add = el("form", { className: "add slf-add" }, field, el("button", { className: "btn" }, "Add"));
  add.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (field.value.trim() && (await save({ own: field.value }))) field.value = "";
    field.focus();
  });

  const rounds = slider("Rounds", { min: 1, max: 15, text: String }, (n) => save({ rounds: n }));
  const lang = language(act);
  const seconds = choice("Time to write", [30, 45, 60, 90, 120, 180, 240, 300].map((n) => [n, n < 120 ? `${n} s` : `${n / 60} min`]), (value) => save({ seconds: Number(value) }));
  const grace = choice("After someone stops", [[0, "Over at once"], [5, "5 s left"], [10, "10 s left"]], (value) => save({ grace: Number(value) }));

  let letters = "";
  const keys = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((id) => {
    const button = el("button", { type: "button" }, id);
    button.addEventListener("click", () => save({ letter: { id, on: !letters.includes(id) } }));
    return [id, button];
  });

  let last;
  return {
    elements: [
      el("section", { className: "group" }, el("div", { className: "head" }, title, random), shelves, list, add),
      el("div", { className: "groups" },
        group("Round", rounds.element, seconds.element, grace.element, lang.element),
        group("Letters", el("div", { className: "slf-letters" }, ...keys.map(([, button]) => button)))),
    ],
    show(lobby, isHost, now) {
      rounds.show(lobby.rounds, isHost);
      seconds.show(lobby.seconds, isHost);
      grace.show(lobby.grace, isHost);
      lang.show(now, isHost);
      letters = lobby.letters;
      for (const [id, button] of keys) {
        button.setAttribute("aria-pressed", letters.includes(id));
        button.disabled = !isHost;
      }

      const key = JSON.stringify([lobby.categories, isHost, now]);
      if (key === last) return;
      last = key;
      chosen = lobby.categories;
      const n = chosen.length;
      setText(title, `${n} ${n === 1 ? "category" : "categories"}${n < MIN ? `, choose at least ${MIN}` : ""}`);
      random.hidden = shelves.hidden = add.hidden = !isHost;
      list.hidden = isHost;
      list.replaceChildren(...chosen.map((id) => el("li", {}, nameOf(id, now))));
      for (const id of ALL) {
        const button = chips.get(id);
        setText(button, nameOf(id, now));
        button.setAttribute("aria-pressed", chosen.includes(id));
        button.disabled = n >= MAX && !chosen.includes(id);
      }
      own.replaceChildren(...chosen.filter((id) => id.startsWith(OWN)).map((id) => {
        const button = el("button", { type: "button", title: "Remove", attrs: { "aria-pressed": "true" } }, nameOf(id, now));
        button.addEventListener("click", () => save({ category: { id, on: false } }));
        return button;
      }));
      own.hidden = !own.children.length;
    },
  };
}
