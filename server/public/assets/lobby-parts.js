// The pieces that lobby settings are made of.
import { icon } from "./drawing.js";

export const ICONS = {
  open: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',
  locked: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  swap: '<path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.7 0 2.8-1.1 3.7-2.6M13.3 9.6C14.2 8.1 15.3 7 17 7h3M17.5 4 20.5 7l-3 3M17.5 14l3 3-3 3"/>',
  remove: '<path d="M6 6l12 12M18 6 6 18"/>',
};
export const PLAIN_TEXT = { autocomplete: "off", "data-1p-ignore": "", "data-lpignore": "true", "data-bwignore": "", "data-form-type": "other" };

export const el = (tag, props = {}, ...children) => {
  const element = document.createElement(tag);
  const { attrs = {}, ...rest } = props;
  Object.assign(element, rest);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
  element.append(...children);
  return element;
};
export const setText = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};
export const iconButton = (name, label, action) => {
  const button = el("button", { type: "button", className: "key", title: label, attrs: { "aria-label": label } }, icon(ICONS[name]));
  button.addEventListener("click", action);
  return button;
};

let ids = 0;
/** One setting: its name on the left, and the control or, for guests, its value on the right. */
export function row(label, control, hint) {
  control.id = `setting-${++ids}`;
  const value = el("span", { className: "value" });
  const name = el("label", { htmlFor: control.id }, label);
  if (hint) name.append(el("small", {}, hint));
  return { element: el("div", { className: "setting" }, name, value, control), value, control };
}

export function slider(label, { min, max, step = 1, text }, save) {
  const input = el("input", { type: "range", min, max, step });
  const { element, value } = row(label, input);
  element.classList.add("wide");
  let dragging = false;
  input.addEventListener("input", () => {
    dragging = true;
    setText(value, text(input.valueAsNumber));
  });
  input.addEventListener("change", async () => {
    await save(input.valueAsNumber);
    dragging = false;
  });
  return {
    element,
    show(now, isHost) {
      input.hidden = !isHost;
      if (dragging) return;
      input.value = now;
      setText(value, text(now));
    },
  };
}
export function choice(label, options, save, hint) {
  const select = el("select", {}, ...options.map(([value, text]) => new Option(text, value)));
  const { element, value } = row(label, select, hint);
  select.addEventListener("change", () => save(select.value));
  return {
    element,
    show(now, isHost) {
      select.hidden = !isHost;
      value.hidden = isHost;
      if (select.value !== String(now)) select.value = now;
      setText(value, select.selectedOptions[0]?.text ?? "");
    },
  };
}
export function toggle(label, save, hint) {
  const input = el("input", { type: "checkbox", className: "toggle", attrs: { role: "switch" } });
  const { element, value } = row(label, input, hint);
  input.addEventListener("change", () => save(input.checked));
  return {
    element,
    show(now, isHost) {
      input.hidden = !isHost;
      value.hidden = isHost;
      input.checked = now;
      setText(value, now ? "On" : "Off");
    },
  };
}
/** A choice this browser remembers. The game reads it from the same place. */
export function personal(label, key) {
  const setting = toggle(label, (on) => (on ? localStorage.setItem(key, "1") : localStorage.removeItem(key)));
  setting.show(Boolean(localStorage.getItem(key)), true);
  return setting.element;
}
export const group = (title, ...children) => el("section", { className: "group" }, el("h2", {}, title), ...children);

export const language = (act) =>
  choice("Words in", [["en", "English"], ["de", "Deutsch"]], (value) => act("language", { language: value }));

// --- Teams ---
export const TEAMS = ["Red", "Blue", "Yellow", "Green"];

/** Who is in which team. Everyone can change their own, and the host can move others. `notes` go below the names. */
export function teamPicker(act, names, { word = "team", notes = [] } = {}) {
  const element = el("div", { className: "teams" });
  let last;
  return {
    element,
    show(teams, picks, isHost, { members, you }) {
      element.hidden = !teams;
      const now = JSON.stringify([teams, picks, isHost, members.map((m) => [m.id, m.name])]);
      if (now === last) return;
      last = now;
      element.replaceChildren(...names.slice(0, teams).map((name, team) => {
        const join = el("button", { type: "button", className: "link", disabled: picks[you] === team }, picks[you] === team ? `Your ${word}` : "Join");
        join.addEventListener("click", () => act("team", { team }));
        const people = members.filter((m) => picks[m.id] === team).map((m) => {
          if (!isHost || m.id === you) return el("li", {}, m.name);
          const move = el("button", { type: "button", title: `Move to the next ${word}` }, m.name);
          move.addEventListener("click", () => act("team", { id: m.id, team: (team + 1) % teams }));
          return el("li", {}, move);
        });
        return el("section", { className: `team team${team}` }, el("div", { className: "head" }, el("h3", {}, name), join), ...(notes[team] ? [el("p", { className: "quiet" }, notes[team])] : []), el("ul", {}, ...people));
      }));
    },
  };
}
