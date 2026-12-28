// What each game shows in the lobby. The host changes it, everyone else reads it.
import { loadCountries, pickCountries } from "./countries.js";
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
function personal(label, key) {
  const setting = toggle(label, (on) => (on ? localStorage.setItem(key, "1") : localStorage.removeItem(key)));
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

/** The countries where photos do not count. The host picks them on a map. */
function exclusions(save) {
  const names = new Intl.DisplayNames("en", { type: "region" });
  const button = el("button", { type: "button", className: "link" }, "Choose on map");
  const { element, value } = row("Excluded countries", button, " ");
  const hint = element.querySelector("small");
  let codes = [];
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      pickCountries(await loadCountries(), codes, (excluded) => save({ excluded }));
    } catch (error) {
      setText(hint, error.message);
    }
    button.disabled = false;
  });
  return {
    element,
    show(now, isHost) {
      codes = now;
      button.hidden = !isHost;
      value.hidden = isHost;
      setText(value, now.length ? String(now.length) : "None");
      const more = now.length - 4;
      const some = now.slice(0, more > 1 ? 4 : 5).map((code) => names.of(code));
      setText(hint, now.length ? some.join(", ") + (more > 1 ? ` and ${more} more` : "") : "Photos count everywhere");
    },
  };
}

/** The words, as fields on a card. Locked ones stay when this person swaps all words. */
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
    show(words, canEdit) {
      setText(title, `${words.length} ${words.length === 1 ? "word" : "words"} to find`);
      swapAll.hidden = tools.hidden = !canEdit;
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
        item.text.hidden = canEdit;
        item.input.hidden = item.keys.hidden = !canEdit;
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
  const excluded = exclusions(save);
  const anon = toggle("Secret voting", (on) => save({ anonVoting: on }), "Nobody sees who found what");
  const guests = toggle("Everyone can change the words", (on) => save({ guestWords: on }), "Otherwise only the host can");
  return {
    elements: [
      words.element,
      el("div", { className: "groups" },
        group("Round", ...[minutes, lang, where, excluded, anon, guests].filter(Boolean).map((setting) => setting.element)),
        group("Just for you",
          personal("Word list on the right", "switch"),
          personal("Hide everyone's progress", "hide"),
          personal("Dark map", "darkMap"))),
    ],
    show(lobby, isHost, now) {
      words.show(lobby.words, isHost || lobby.guestWords);
      minutes.show(lobby.minutes, isHost);
      lang.show(now, isHost);
      where?.show(lobby.restriction ? `${lobby.restriction.key}:${lobby.restriction.val}` : "", isHost);
      excluded.show(lobby.excluded, isHost);
      anon.show(lobby.anonVoting, isHost);
      guests.show(lobby.guestWords, isHost);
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

// --- Beat Guessr ---
const PACKS = {
  older: "60s and 70s", "80s": "80s", "90s": "90s", "2000s": "2000s", "2010s": "2010s", "2020s": "2020s", german: "German hits",
};

function beatguessr(act) {
  const save = (body) => act("settings", body);
  let chosen = [];
  const packs = Object.entries(PACKS).map(([id, name]) =>
    [id, toggle(name, (on) => save({ packs: on ? [...chosen, id] : chosen.filter((pack) => pack !== id) }))]);
  const songs = slider("Songs", { min: 5, max: 30, text: String }, (n) => save({ songs: n }));
  const seconds = choice("Time to guess", [10, 15, 20, 25, 30].map((n) => [n, `${n} s`]), (value) => save({ seconds: Number(value) }));
  const hints = slider("Hints", { min: 0, max: 5, text: String }, (n) => save({ hints: n }));
  const artist = toggle("Points for the artist", (on) => save({ artist: on }), "100 extra for naming who it is");
  return {
    elements: [
      el("div", { className: "groups" },
        group("Music", ...packs.map(([, setting]) => setting.element)),
        group("Round", songs.element, seconds.element, hints.element, artist.element)),
    ],
    show(lobby, isHost) {
      chosen = lobby.packs;
      for (const [id, setting] of packs) setting.show(chosen.includes(id), isHost);
      songs.show(lobby.songs, isHost);
      seconds.show(lobby.seconds, isHost);
      hints.show(lobby.hints, isHost);
      artist.show(lobby.artist, isHost);
    },
  };
}

// --- Short Fuse ---
const LEVELS = {
  easy: ["Easy", "Letters that are in many words"],
  normal: ["Normal", "A mix of easy and harder letters"],
  hard: ["Hard", "Only letters that few words have"],
};

function fuse(act) {
  const save = (body) => act("settings", body);
  const level = choice("Letters", Object.entries(LEVELS).map(([id, [name]]) => [id, name]), (value) => save({ level: value }), " ");
  const levelHint = level.element.querySelector("small");
  const lang = language(act);
  const comeback = toggle("Long words win back lives", (on) => save({ comeback: on }), "Every letter after the fifth fills a bar");
  const lives = slider("Lives", { min: 1, max: 5, text: String }, (n) => save({ lives: n }));
  const seconds = slider("Least time for a word", { min: 2, max: 15, text: (n) => `${n} s` }, (n) => save({ seconds: n }));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Words", lang.element, level.element, comeback.element),
        group("Bomb", lives.element, seconds.element)),
    ],
    show(lobby, isHost, now) {
      level.show(lobby.level, isHost);
      setText(levelHint, LEVELS[lobby.level][1]);
      lang.show(now, isHost);
      comeback.show(lobby.comeback, isHost);
      lives.show(lobby.lives, isHost);
      seconds.show(lobby.seconds, isHost);
    },
  };
}

// --- Teams ---
const TEAMS = ["Red", "Blue", "Yellow", "Green"];

/** Who is in which team. Everyone can change their own, and the host can move others. */
function teamPicker(act, names) {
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
        const join = el("button", { type: "button", className: "link", disabled: picks[you] === team }, picks[you] === team ? "Your team" : "Join");
        join.addEventListener("click", () => act("team", { team }));
        const people = members.filter((m) => picks[m.id] === team).map((m) => {
          if (!isHost || m.id === you) return el("li", {}, m.name);
          const move = el("button", { type: "button", title: "Move to the next team" }, m.name);
          move.addEventListener("click", () => act("team", { id: m.id, team: (team + 1) % teams }));
          return el("li", {}, move);
        });
        return el("section", { className: `team team${team}` }, el("div", { className: "head" }, el("h3", {}, name), join), el("ul", {}, ...people));
      }));
    },
  };
}

// --- Mini Golf ---
const FORMATS = {
  best: ["Best ball", "Only the best score in each team counts"],
  average: ["Average", "Everyone counts, also with uneven teams"],
  shared: ["One ball", "Each team shares a ball and takes turns"],
};

function golf(act) {
  const save = (body) => act("settings", body);
  const course = choice("Course", [["allotment", "Allotment, 9 holes"], ["dockside", "Dockside, 9 holes"], ["both", "Both, 18 holes"]], (value) => save({ course: value }));
  const seconds = slider("Time for each hole", { min: 30, max: 300, step: 15, text: (n) => `${n} s` }, (n) => save({ seconds: n }));
  const limit = slider("Most strokes for each hole", { min: 5, max: 20, text: String }, (n) => save({ limit: n }));
  const bump = toggle("Balls bump into each other", (on) => save({ bump: on }), "Knock friends away, or into the cup");
  const teams = choice("Teams", [[0, "Everyone alone"], [2, "2 teams"], [3, "3 teams"], [4, "4 teams"]], (value) => save({ teams: Number(value) }));
  const format = choice("Scoring", Object.entries(FORMATS).map(([id, [name]]) => [id, name]), (value) => save({ format: value }), " ");
  const formatHint = format.element.querySelector("small");
  const picker = teamPicker(act, TEAMS);
  const mix = el("button", { type: "button", className: "link" }, "Shuffle teams");
  mix.addEventListener("click", () => act("shuffle"));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Round", course.element, seconds.element, limit.element, bump.element),
        group("Teams", teams.element, format.element, picker.element, mix)),
    ],
    show(lobby, isHost, _language, room) {
      course.show(lobby.course, isHost);
      seconds.show(lobby.seconds, isHost);
      limit.show(lobby.limit, isHost);
      bump.show(lobby.bump, isHost);
      teams.show(lobby.teams, isHost);
      format.show(lobby.format, isHost);
      setText(formatHint, FORMATS[lobby.format][1]);
      format.element.hidden = !lobby.teams;
      mix.hidden = !lobby.teams || !isHost;
      picker.show(lobby.teams, lobby.picks, isHost, room);
    },
  };
}

// --- Word Hints ---
function wordhints(act) {
  const save = (body) => act("settings", body);
  const lang = language(act);
  const seconds = choice("Time for each step", [[0, "No limit"], ...[45, 60, 90, 120, 180, 240].map((n) => [n, `${n} s`])], (value) => save({ seconds: Number(value) }), "Once for the hint, once for the digging");
  const nests = slider("Wasp nests", { min: 1, max: 3, text: String }, (n) => save({ nests: n }));
  const own = el("textarea", { rows: 5, maxLength: 20000, placeholder: "Döner, Beamer, Uncle Bob", attrs: { ...PLAIN_TEXT, "aria-label": "Your own words" } });
  const count = el("p", { className: "quiet" });
  const only = toggle("Only my own words", (on) => save({ ownWordsOnly: on }), "Needs at least 25. Otherwise up to 10 are mixed in");
  let saved = "";
  own.addEventListener("change", async () => {
    if (await save({ ownWords: own.value })) own.value = saved;
  });
  return {
    elements: [
      el("div", { className: "groups" },
        group("Field", lang.element, seconds.element, nests.element,
          el("p", { className: "quiet" }, "You choose crews and scouts after the start. Best with 4 or more, and 2 or 3 play as one crew.")),
        group("Your own words", own, count, only.element)),
    ],
    show(lobby, isHost, now) {
      lang.show(now, isHost);
      seconds.show(lobby.seconds, isHost);
      nests.show(lobby.nests, isHost);
      only.show(lobby.ownWordsOnly, isHost);
      own.hidden = !isHost;
      saved = lobby.ownWords ?? "";
      if (document.activeElement !== own && own.value !== saved) own.value = saved;
      const n = lobby.ownWordCount;
      setText(count, n ? `${n} own ${n === 1 ? "word" : "words"}` : isHost ? "Separate words with commas or new lines." : "None added");
      only.element.hidden = !n;
    },
  };
}

// --- Geo Duel ---
const MOVEMENTS = {
  moving: ["Moving", "Walk wherever you want"],
  still: ["No moving", "Turn and zoom, but stay where you are"],
  frozen: ["No moving, turning or zooming", "Only the first picture"],
};
const GROWTHS = {
  rounds: ["For both teams", "Adds ×0.5 each round from the fifth on"],
  winner: ["For the round's winner", "Each round won adds ×0.5 to that team's damage"],
  off: ["Off", "Damage is the difference in points"],
};

function geoduel(act, { areas = [] }) {
  const save = (body) => act("settings", body);
  const names = new Intl.DisplayNames("en", { type: "region" });
  const countries = areas.map((code) => [code, names.of(code)]).sort((a, b) => a[1].localeCompare(b[1]));
  const continents = Object.entries(CONTINENTS).map(([code, name]) => [`c:${code}`, name]);
  const area = choice("Map", [["world", "World"], ...continents, ...countries], (value) => save({ area: value }), "Smaller maps are stricter with points");
  const movement = choice("Movement", Object.entries(MOVEMENTS).map(([id, [name]]) => [id, name]), (value) => save({ movement: value }), " ");
  const movementHint = movement.element.querySelector("small");
  const seconds = choice("Time for each round", [[0, "No limit"], ...[30, 60, 90, 120, 180, 300, 600].map((n) => [n, n < 120 ? `${n} s` : `${n / 60} min`])], (value) => save({ seconds: Number(value) }));
  const rush = slider("Time left after the first guess", { min: 5, max: 60, step: 5, text: (n) => `${n} s` }, (n) => save({ rush: n }));
  const health = slider("Health", { min: 1000, max: 12000, step: 500, text: (n) => n.toLocaleString("en") }, (n) => save({ health: n }));
  const growth = choice("Damage grows", Object.entries(GROWTHS).map(([id, [name]]) => [id, name]), (value) => save({ growth: value }), " ");
  const growthHint = growth.element.querySelector("small");
  const picker = teamPicker(act, TEAMS);
  const mix = el("button", { type: "button", className: "link" }, "Shuffle teams");
  mix.addEventListener("click", () => act("shuffle"));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Round", area.element, movement.element, seconds.element, rush.element),
        group("Teams", picker.element, mix, health.element, growth.element)),
    ],
    show(lobby, isHost, _language, room) {
      area.show(lobby.area, isHost);
      movement.show(lobby.movement, isHost);
      setText(movementHint, MOVEMENTS[lobby.movement][1]);
      seconds.show(lobby.seconds, isHost);
      rush.show(lobby.rush, isHost);
      health.show(lobby.health, isHost);
      growth.show(lobby.growth, isHost);
      setText(growthHint, GROWTHS[lobby.growth][1]);
      mix.hidden = !isHost;
      picker.show(2, lobby.picks, isHost, room);
    },
  };
}

// --- Lügen ---
function luegen(act) {
  const save = (body) => act("settings", body);
  const deck = choice("Cards", [[32, "7 to ace"], [52, "2 to ace"]], (value) => save({ deck: Number(value) }), "5 or more players get a second deck");
  const seconds = choice("Time for each turn", [[0, "No limit"], ...[15, 30, 45, 60, 90].map((n) => [n, `${n} s`])], (value) => save({ seconds: Number(value) }));
  const fours = toggle("Lay aside four of a kind", (on) => save({ fours: on }), "Except aces: whoever holds four of them loses");
  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", deck.element, seconds.element, fours.element,
          el("p", { className: "quiet" }, "For 2 to 8 players. With more, the rest watches and plays in the next game."))),
    ],
    show(lobby, isHost) {
      deck.show(lobby.deck, isHost);
      seconds.show(lobby.seconds, isHost);
      fours.show(lobby.fours, isHost);
    },
  };
}

// --- Poker ---
const FORMATS_POKER = {
  knockout: ["Last one standing", "Out of chips means out of the game"],
  open: ["Everyone stays in", "Out of chips? You get new ones. The most won in the end wins"],
};

function poker(act) {
  const save = (body) => act("settings", body);
  const format = choice("Game", Object.entries(FORMATS_POKER).map(([id, [name]]) => [id, name]), (value) => save({ format: value }), " ");
  const formatHint = format.element.querySelector("small");
  const minutes = slider("Blinds go up every", { min: 2, max: 15, text: (n) => `${n} min` }, (n) => save({ minutes: n }));
  const hands = slider("Hands", { min: 5, max: 60, step: 5, text: String }, (n) => save({ hands: n }));
  const stack = slider("Chips for everyone", { min: 500, max: 5000, step: 500, text: (n) => n.toLocaleString("en") }, (n) => save({ stack: n }));
  const seconds = slider("Time for each turn", { min: 10, max: 90, step: 5, text: (n) => `${n} s` }, (n) => save({ seconds: n }));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", format.element, minutes.element, hands.element),
        group("Table", stack.element, seconds.element,
          el("p", { className: "quiet" }, "For 2 to 10 players. With more, the rest watches. The chips are only for playing."))),
    ],
    show(lobby, isHost) {
      format.show(lobby.format, isHost);
      setText(formatHint, FORMATS_POKER[lobby.format][1]);
      minutes.show(lobby.minutes, isHost);
      hands.show(lobby.hands, isHost);
      minutes.element.hidden = lobby.format !== "knockout";
      hands.element.hidden = lobby.format !== "open";
      stack.show(lobby.stack, isHost);
      seconds.show(lobby.seconds, isHost);
    },
  };
}

const lobbies = { geobingo, scribble, beatguessr, fuse, golf, wordhints, geoduel, luegen, poker };
/** Builds a game's settings. `act` runs a host action and tells whether it worked. */
export const lobbyFor = (game, act, site) => lobbies[game](act, site);
