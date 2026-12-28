// What each game shows in the lobby. The host changes it, everyone else reads it.
import { icon } from "./drawing.js";

const ICONS = {
  open: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',
  locked: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  swap: '<path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.7 0 2.8-1.1 3.7-2.6M13.3 9.6C14.2 8.1 15.3 7 17 7h3M17.5 4 20.5 7l-3 3M17.5 14l3 3-3 3"/>',
  remove: '<path d="M6 6l12 12M18 6 6 18"/>',
};
const PLAIN_TEXT = { autocomplete: "off", "data-1p-ignore": "", "data-lpignore": "true", "data-bwignore": "", "data-form-type": "other" };

const el = (tag, props = {}, ...children) => {
  const element = document.createElement(tag);
  const { attrs = {}, ...rest } = props;
  Object.assign(element, rest);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
  element.append(...children);
  return element;
};
const setText = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};
const iconButton = (name, label, action) => {
  const button = el("button", { type: "button", className: "key", title: label, attrs: { "aria-label": label } }, icon(ICONS[name]));
  button.addEventListener("click", action);
  return button;
};

let ids = 0;
/** One setting: its name on the left, and the control or, for guests, its value on the right. */
function row(label, control, hint) {
  control.id = `setting-${++ids}`;
  const value = el("span", { className: "value" });
  const name = el("label", { htmlFor: control.id }, label);
  if (hint) name.append(el("small", {}, hint));
  return { element: el("div", { className: "setting" }, name, value, control), value, control };
}

function slider(label, { min, max, step = 1, text }, save) {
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
function choice(label, options, save, hint) {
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
function toggle(label, save, hint) {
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
function personal(label, key, hint) {
  const setting = toggle(label, (on) => (on ? localStorage.setItem(key, "1") : localStorage.removeItem(key)), hint);
  setting.show(Boolean(localStorage.getItem(key)), true);
  return setting.element;
}
const group = (title, ...children) => el("section", { className: "group" }, el("h2", {}, title), ...children);

const language = (act) =>
  choice("Words in", [["en", "English"], ["de", "Deutsch"]], (value) => act("language", { language: value }));

// --- GeoBingo ---
const COUNTRIES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
const CONTINENTS = { AF: "Africa", AS: "Asia", EU: "Europe", NA: "North America", OC: "Oceania", SA: "South America" };

function places(save) {
  const names = new Intl.DisplayNames("en", { type: "region" });
  const countries = COUNTRIES.map((code) => [`countryCode:${code}`, names.of(code)]).sort((a, b) => a[1].localeCompare(b[1]));
  const continents = Object.entries(CONTINENTS).map(([code, name]) => [`continentCode:${code}`, name]);
  return choice("Where", [["", "Anywhere"], ...continents, ...countries], (value) => {
    const [key, val] = value.split(":");
    return save({ restriction: value ? { key, val } : null });
  });
}

/** The words, as fields on a card. Locked ones stay when the host swaps all words. */
function wordCard(act) {
  const edit = (body) => act("words", body);
  const locked = new Set();
  const rows = new Map();
  const title = el("h2");
  const list = el("ul", { className: "wordlist" });
  const swapAll = el("button", { type: "button", className: "link" }, "Swap all words");
  swapAll.addEventListener("click", () => edit({ op: "shuffle", keep: [...locked] }));
  const field = el("input", { type: "text", maxLength: 5000, placeholder: "Your own word", enterKeyHint: "done", attrs: { ...PLAIN_TEXT, "aria-label": "Your own word" } });
  const add = el("form", { className: "add" }, field, el("button", { className: "btn" }, "Add"));
  add.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (field.value.trim() && (await edit({ op: "add", text: field.value }))) field.value = "";
    field.focus();
  });
  const random = el("button", { type: "button", className: "link" }, "Add a random word");
  random.addEventListener("click", () => edit({ op: "add" }));
  const tools = el("div", { className: "tools" }, add, random, el("small", { className: "quiet" }, "Separate several words with a semicolon."));

  function build(id) {
    const text = el("span", { className: "word" });
    const input = el("input", { type: "text", maxLength: 100, className: "word", attrs: { ...PLAIN_TEXT, "aria-label": "Word" } });
    const item = { element: undefined, text, input };
    input.addEventListener("change", async () => {
      const value = input.value.trim();
      if (!value || !(await edit({ op: "edit", id, text: value }))) input.value = item.now;
    });
    input.addEventListener("keydown", (event) => event.key === "Enter" && input.blur());
    item.lock = iconButton("open", "Keep this word", () => {
      if (!locked.delete(id)) locked.add(id);
      item.showLock();
    });
    item.swap = iconButton("swap", "Swap this word", () => edit({ op: "replace", id }));
    item.remove = iconButton("remove", "Remove this word", () => edit({ op: "remove", id }));
    item.keys = el("span", { className: "keys" }, item.lock, item.swap, item.remove);
    item.showLock = () => {
      const on = locked.has(id);
      item.lock.replaceChildren(icon(ICONS[on ? "locked" : "open"]));
      item.lock.setAttribute("aria-pressed", on);
      input.readOnly = item.swap.disabled = item.remove.disabled = on;
    };
    item.element = el("li", {}, text, input, item.keys);
    return item;
  }

  return {
    element: el("section", { className: "group" }, el("div", { className: "head" }, title, swapAll), list, tools),
    show(words, isHost) {
      setText(title, `${words.length} ${words.length === 1 ? "word" : "words"} to find`);
      swapAll.hidden = tools.hidden = !isHost;
      for (const [id, item] of rows) {
        if (words.some((word) => word.id === id)) continue;
        item.element.remove();
        rows.delete(id);
        locked.delete(id);
      }
      words.forEach(({ id, text }, i) => {
        if (!rows.has(id)) rows.set(id, build(id));
        const item = rows.get(id);
        setText(item.text, text);
        // Leaves a word alone while it is being typed.
        if (item.now !== text && document.activeElement !== item.input) item.input.value = text;
        item.now = text;
        item.text.hidden = isHost;
        item.input.hidden = item.keys.hidden = !isHost;
        if (list.children[i] !== item.element) list.insertBefore(item.element, list.children[i] ?? null);
      });
    },
  };
}

function geobingo(act, { regions }) {
  const save = (body) => act("settings", body);
  const words = wordCard(act);
  const minutes = slider("Time to search", { min: 1, max: 60, text: (n) => `${n} min` }, (n) => save({ minutes: n }));
  const lang = language(act);
  const where = regions ? places(save) : undefined;
  const official = toggle("Only official Street View", (on) => save({ onlyOfficialCoverage: on }), "No photos uploaded by users");
  const anon = toggle("Secret voting", (on) => save({ anonVoting: on }), "Nobody sees who found what");
  return {
    elements: [
      words.element,
      el("div", { className: "groups" },
        group("Round", ...[minutes, lang, where, official, anon].filter(Boolean).map((setting) => setting.element)),
        group("Just for you",
          personal("Word list on the right", "switch"),
          personal("Hide everyone's progress", "hide"),
          personal("Dark map", "darkMap"),
          personal("Click the map to look around", "click", "Uses up the free Google limit faster"))),
    ],
    show(lobby, isHost, now) {
      words.show(lobby.words, isHost);
      minutes.show(lobby.minutes, isHost);
      lang.show(now, isHost);
      where?.show(lobby.restriction ? `${lobby.restriction.key}:${lobby.restriction.val}` : "", isHost);
      official.show(lobby.onlyOfficialCoverage, isHost);
      anon.show(lobby.anonVoting, isHost);
    },
  };
}

// --- Scribble ---
const SECONDS = [15, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 150, 180, 210, 240];
const MODES = {
  normal: ["Normal", "Everyone sees how long the word is"],
  hidden: ["Hidden", "Nobody sees how long the word is"],
  combination: ["Combination", "Two words at once"],
};

function scribble(act) {
  const save = (body) => act("settings", body);
  const seconds = choice("Time to draw", SECONDS.map((n) => [n, `${n} s`]), (value) => save({ seconds: Number(value) }));
  const rounds = slider("Rounds", { min: 1, max: 10, text: String }, (n) => save({ rounds: n }));
  const choices = slider("Words to choose from", { min: 1, max: 5, text: String }, (n) => save({ choices: n }));
  const hints = slider("Hints", { min: 0, max: 5, text: String }, (n) => save({ hints: n }));
  const mode = choice("Mode", Object.entries(MODES).map(([id, [name]]) => [id, name]), (value) => save({ mode: value }), " ");
  const modeHint = mode.element.querySelector("small");
  const lang = language(act);

  const own = el("textarea", { rows: 5, maxLength: 20000, placeholder: "Döner, Beamer, Uncle Bob", attrs: { ...PLAIN_TEXT, "aria-label": "Your own words" } });
  const count = el("p", { className: "quiet" });
  const only = toggle("Only my own words", (on) => save({ ownWordsOnly: on }), "Otherwise they are mixed with ours");
  let saved = "";
  own.addEventListener("change", async () => {
    if (await save({ ownWords: own.value })) own.value = saved;
  });
  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", seconds.element, rounds.element, choices.element, hints.element, mode.element, lang.element),
        group("Your own words", own, count, only.element)),
    ],
    show(lobby, isHost, now) {
      seconds.show(lobby.seconds, isHost);
      rounds.show(lobby.rounds, isHost);
      choices.show(lobby.choices, isHost);
      hints.show(lobby.hints, isHost);
      mode.show(lobby.mode, isHost);
      setText(modeHint, MODES[lobby.mode][1]);
      lang.show(now, isHost);
      only.show(lobby.ownWordsOnly, isHost);
      own.hidden = !isHost;
      saved = lobby.ownWords ?? "";
      if (document.activeElement !== own && own.value !== saved) own.value = saved;
      const n = lobby.ownWordCount;
      setText(count, n ? `${n} own ${n === 1 ? "word" : "words"}` : isHost ? "Separate words with commas or new lines. Only you see them." : "None added");
      only.element.hidden = !n;
    },
  };
}

const lobbies = { geobingo, scribble };
/** Builds a game's settings. `act` runs a host action and tells whether it worked. */
export const lobbyFor = (game, act, site) => lobbies[game](act, site);
