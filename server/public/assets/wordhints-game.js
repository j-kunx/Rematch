import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";

// Everything the page says. The lobby's language decides which one is used.
const TEXT = {
  en: {
    crews: ["Foxes", "Badgers"],
    scout: "Scout", diggers: "Diggers", nobody: "Nobody yet", away: "away", watching: "Watching",
    beScout: "Be the scout", beDigger: "Dig", takeOver: "Take over as scout", digAlong: "Dig along", watch: "Only watch",
    title: "Choose your crew",
    rules: [
      "The scouts see what is buried under every word. They give their crew one word as a hint, and how many words it is meant for.",
      "The diggers dig where they think the hint leads. They may dig once more than the number says.",
      "Dig up earth or something of the other crew, and your turn is over. Dig up a wasp nest, and you lose.",
      "The first crew with all its finds wins.",
    ],
    alone: "With one crew, a rival find disappears after each of your turns. Be done before they are all gone.",
    mix: "Mix crews", begin: "Start round", again: "Next round",
    missing: { scout: "Every crew needs a scout", digger: "Every crew needs a digger", words: "There are not enough words" },
    waitHost: (name) => `Waiting for ${name} to start the round`,
    left: (n) => `${n} left to find`, wins: (n) => `${n} ${n === 1 ? "round" : "rounds"} won`,
    yourHint: "Your turn! Give a hint", thinks: (name, crew) => `${name} is thinking of a hint for the ${crew}`, noScout: (crew) => `The ${crew} need a scout`,
    word: "One word", count: "For how many words", unlimited: "Any number", send: "Give hint",
    digs: (n) => (n === null ? "Dig as often as you like" : n === 1 ? "1 dig left" : `${n} digs left`),
    yourDig: "Tap a word to suggest it, then dig", theyDig: (crew) => `The ${crew} are digging`,
    dig: "Dig", digAt: (word) => `Dig at ${word}`, pass: "End turn",
    won: (crew) => `The ${crew} win!`, soloLost: "The others were faster!",
    all: "All finds are dug up", nest: "Someone dug up a wasp nest",
    finds: { 0: "Foxes", 1: "Badgers", earth: "Just earth", nest: "Wasp nest" },
    one: "A hint is one word without spaces", near: (word) => `Too close to "${word}" in the field`,
    soundOn: "Turn sound on", soundOff: "Turn sound off", offline: "Reconnecting", somebody: "Somebody", field: "The field",
  },
  de: {
    crews: ["Füchse", "Dachse"],
    scout: "Spürnase", diggers: "Buddeltrupp", nobody: "Noch niemand", away: "weg", watching: "Schauen zu",
    beScout: "Spürnase sein", beDigger: "Mitbuddeln", takeOver: "Spürnase übernehmen", digAlong: "Mitbuddeln", watch: "Nur zuschauen",
    title: "Wähl dein Team",
    rules: [
      "Die Spürnasen sehen, was unter jedem Wort vergraben ist. Sie geben ihrem Team ein Wort als Hinweis und sagen, für wie viele Wörter er gilt.",
      "Der Buddeltrupp gräbt dort, wohin der Hinweis führt. Er darf einmal öfter graben, als die Zahl sagt.",
      "Wer nur Erde oder etwas vom anderen Team ausgräbt, ist nicht mehr dran. Wer ein Wespennest ausgräbt, verliert.",
      "Das Team, das zuerst alle seine Funde hat, gewinnt.",
    ],
    alone: "Mit nur einem Team verschwindet nach jedem eurer Züge ein Fund der Gegner. Seid fertig, bevor alle weg sind.",
    mix: "Teams mischen", begin: "Runde starten", again: "Nächste Runde",
    missing: { scout: "Jedes Team braucht eine Spürnase", digger: "Jedes Team braucht jemanden zum Buddeln", words: "Es gibt nicht genug Wörter" },
    waitHost: (name) => `Warten, bis ${name} die Runde startet`,
    left: (n) => `Noch ${n} zu finden`, wins: (n) => `${n} ${n === 1 ? "Runde" : "Runden"} gewonnen`,
    yourHint: "Du bist dran! Gib einen Hinweis", thinks: (name, crew) => `${name} überlegt sich einen Hinweis für die ${crew}`, noScout: (crew) => `Die ${crew} brauchen eine Spürnase`,
    word: "Ein Wort", count: "Für wie viele Wörter", unlimited: "Beliebig viele", send: "Hinweis geben",
    digs: (n) => (n === null ? "Grabt, so oft ihr wollt" : `Noch ${n}-mal graben`),
    yourDig: "Tipp ein Wort an, um es vorzuschlagen, dann grab", theyDig: (crew) => `Die ${crew} graben`,
    dig: "Graben", digAt: (word) => `Bei ${word} graben`, pass: "Zug beenden",
    won: (crew) => `Die ${crew} gewinnen!`, soloLost: "Die anderen waren schneller!",
    all: "Alle Funde sind ausgegraben", nest: "Da war ein Wespennest",
    finds: { 0: "Füchse", 1: "Dachse", earth: "Nur Erde", nest: "Wespennest" },
    one: "Ein Hinweis ist ein Wort ohne Leerzeichen", near: (word) => `Zu nah an „${word}“ auf dem Feld`,
    soundOn: "Ton einschalten", soundOff: "Ton ausschalten", offline: "Verbinde neu", somebody: "Jemand", field: "Das Feld",
  },
};
let t = TEXT.en;

const $ = (id) => document.getElementById(id);
const el = (tag, className, ...children) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
};
const button = (className, text, action) => {
  const element = el("button", className, text);
  element.type = "button";
  element.addEventListener("click", action);
  return element;
};
const setText = (element, text) => {
  if (element.textContent !== String(text)) element.textContent = text;
};
const LOUD = '<path d="M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>';
const MUTE = '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>';

const PICTURES = {
  0: `<path d="M12 8l26 20h24L88 8l2 44-40 42L10 52z" fill="#ff9a52"/><path d="M10 52l24 4 16 38zM90 52l-24 4-16 38z" fill="#fff3e4"/>
    <path d="M18 18l14 12-13 10zM82 18L68 30l13 10z" fill="#6b2a0c"/><circle cx="35" cy="50" r="5" fill="#2a1a14"/><circle cx="65" cy="50" r="5" fill="#2a1a14"/><circle cx="50" cy="89" r="7" fill="#2a1a14"/>`,
  1: `<circle cx="20" cy="26" r="12" fill="#23262e"/><circle cx="80" cy="26" r="12" fill="#23262e"/><path d="M50 10c30 0 42 18 38 42-4 20-20 42-38 42S16 72 12 52C8 28 20 10 50 10z" fill="#f4f6fa"/>
    <path d="M26 17c10-6 16-4 16 4-2 22-6 40-20 50C8 50 10 28 26 17zM74 17c-10-6-16-4-16 4 2 22 6 40 20 50 14-21 12-43-4-54z" fill="#23262e"/><circle cx="30" cy="46" r="4.500" fill="#fff"/><circle cx="70" cy="46" r="4.500" fill="#fff"/><ellipse cx="50" cy="87" rx="9" ry="7" fill="#23262e"/>`,
  earth: `<path d="M8 74c8-26 26-38 44-36 22 2 34 18 40 36z" fill="#b08a63"/><circle cx="34" cy="62" r="6" fill="#7b5a3c"/><circle cx="58" cy="54" r="5" fill="#7b5a3c"/><circle cx="70" cy="66" r="4" fill="#7b5a3c"/>`,
  nest: `<ellipse cx="32" cy="30" rx="22" ry="12" transform="rotate(28 32 30)" fill="#e8f1ff"/><ellipse cx="68" cy="30" rx="22" ry="12" transform="rotate(-28 68 30)" fill="#e8f1ff"/>
    <path d="M50 26c16 0 24 14 22 30S60 84 50 96C40 84 30 72 28 56s6-30 22-30z" fill="#ffd23c"/><path d="M29 48h42l1 11H28zM32 69h36l-6 11H38z" fill="#231d10"/><circle cx="42" cy="38" r="4" fill="#231d10"/><circle cx="58" cy="38" r="4" fill="#231d10"/>`,
};
const picture = (find) => drawing("0 0 100 100", PICTURES[find]);

const socket = io({ path: "/wordhints/socket.io", transports: ["websocket"] });
let state;
const me = () => state.players.find((player) => player.id === state.you);
const scoutOf = (crew) => state.players.find((player) => player.crew === crew && player.role === "scout");
const running = () => state.phase === "hint" || state.phase === "dig";
const hinting = () => state.phase === "hint" && scoutOf(state.crew)?.id === state.you;
const digging = () => state.phase === "dig" && me()?.crew === state.crew && me().role === "digger";

// --- Crews ---
const person = (player) => {
  const item = el("li", player.online ? "" : "gone", el("span", "mini", bust(player.avatar)), el("span", "who", player.name));
  if (player.id === state.you) item.classList.add("you");
  if (!player.online) item.append(el("small", "", t.away));
  return item;
};
const countText = (count) => (count === null ? "∞" : count);

function renderCrew(crew) {
  const mine = me();
  const scout = scoutOf(crew);
  const diggers = state.players.filter((player) => player.crew === crew && player.role === "digger");
  const seats = state.phase === "seats";
  const open = !scout || !scout.online;
  const sit = (role) => () => socket.emit("seat", crew, role);
  const absent = running() && state.solo !== null && state.solo !== crew;
  const joinScout = !absent && scout?.id !== state.you && open && (seats || (running() && (mine?.crew ?? crew) === crew));
  const joinDig = !absent && ((seats && !(mine?.crew === crew && mine.role === "digger")) || (running() && mine && mine.crew === null));
  const turns = state.turns.filter((turn) => turn.crew === crew);

  $(`crew${crew}`).classList.toggle("active", running() && state.crew === crew);
  $(`crew${crew}`).replaceChildren(
    el("header", "", el("span", "head", picture(crew)),
      el("div", "", el("h2", "", t.crews[crew]), el("small", "", seats ? t.wins(state.wins[crew]) : t.left(state.left[crew]))),
      ...(seats ? [] : [el("b", "left", String(state.left[crew]))])),
    el("div", "people",
      el("h3", "", t.scout), el("ul", "", scout ? person(scout) : el("li", "none", t.nobody)),
      ...(joinScout ? [button("btn", seats ? t.beScout : t.takeOver, sit("scout"))] : []),
      el("h3", "", t.diggers), el("ul", "", ...(diggers.length ? diggers.map(person) : [el("li", "none", t.nobody)])),
      ...(joinDig ? [button("btn", seats ? t.beDigger : t.digAlong, sit("digger"))] : [])),
    el("ol", "turns", ...turns.map((turn) => el("li", "", el("b", "", `${turn.word} ${countText(turn.count)}`),
      el("span", "dug", ...turn.dug.map(({ word, find }) => {
        const dot = el("i", `find-${find}`, picture(find));
        dot.title = `${word}: ${t.finds[find]}`;
        return dot;
      }))))));
  const log = $(`crew${crew}`).lastElementChild;
  log.scrollTop = log.scrollHeight;
}

// --- Before a round ---
function renderSeats() {
  const isHost = state.host === state.you;
  const watchers = state.players.filter((player) => player.crew === null);
  const host = state.players.find((player) => player.id === state.host)?.name ?? t.somebody;
  const begin = button("btn go", t.begin, () => socket.emit("begin"));
  begin.disabled = Boolean(state.missing);
  const crews = new Set(state.players.map((player) => player.crew).filter((crew) => crew !== null));
  $("seats").replaceChildren(
    el("h1", "", t.title),
    el("ul", "rules", ...t.rules.map((rule) => el("li", "", rule)), ...(crews.size < 2 ? [el("li", "", t.alone)] : [])),
    el("p", "note", state.missing ? t.missing[state.missing] : isHost ? "" : t.waitHost(host)),
    el("div", "buttons", ...(isHost ? [begin, button("btn", t.mix, () => socket.emit("mix"))] : []),
      ...(me()?.crew !== null ? [button("link", t.watch, () => socket.emit("seat", null, "digger"))] : [])),
    ...(watchers.length ? [el("div", "people", el("h3", "", t.watching), el("ul", "", ...watchers.map(person)))] : []));
}

// --- The field. Plots stay in place, so focus survives updates. ---
const plots = Array.from({ length: 25 }, (_, i) => {
  const plot = { item: el("li"), marks: el("span", "marks"), sign: el("span", "sign") };
  plot.word = button("word", "", () => socket.emit("mark", i));
  plot.dig = button("btn dig", "", () => socket.emit("dig", i, state.step));
  plot.item.append(plot.word, plot.sign, plot.marks, plot.dig);
  $("field").append(plot.item);
  return plot;
});
// How wide words are at a font size of 1. The font has to be there before measuring.
const pen = document.createElement("canvas").getContext("2d");
const FONT = "750 100px Schibsted";
const widest = (word) => {
  pen.font = `${FONT}, sans-serif`;
  return Math.max(...word.split(/[\s-]+/).map((part) => pen.measureText(`${part}-`).width)) / 100;
};
document.fonts.load(FONT).then(() => {
  for (const plot of plots) plot.text = undefined;
  if (state && state.phase !== "seats") renderField();
}, () => {});
function renderField() {
  const may = digging();
  state.plots.forEach(({ word, dug, find, marks }, i) => {
    const plot = plots[i];
    if (plot.text !== word) {
      plot.text = word;
      plot.word.textContent = word;
      // The longest part has to fit into one line.
      plot.item.style.setProperty("--width", Math.max(2, widest(word)).toFixed(2));
    }
    const marked = marks.includes(state.you);
    plot.item.className = [dug ? "dug" : "", find === undefined ? "" : `find-${find}`, marks.length ? "marked" : ""].join(" ").trim();
    plot.word.disabled = !may || dug;
    plot.word.setAttribute("aria-pressed", marked);
    plot.word.setAttribute("aria-label", find === undefined ? word : `${word}, ${t.finds[find]}`);
    if (plot.find !== find) {
      plot.find = find;
      plot.sign.replaceChildren(...(find === undefined ? [] : [picture(find)]));
    }
    if (plot.marksNow !== marks.join()) {
      plot.marksNow = marks.join();
      plot.marks.replaceChildren(...marks.slice(0, 5).map((id) => state.players.find((player) => player.id === id)).filter(Boolean).map((player) => {
        const face = el("span", "mini", bust(player.avatar));
        face.title = player.name;
        return face;
      }));
    }
    plot.dig.hidden = !may || dug || !marked;
    setText(plot.dig, t.dig);
    plot.dig.setAttribute("aria-label", t.digAt(word));
  });
}

// --- The bar below ---
let endsAt = null;
function tick() {
  $("clock").hidden = endsAt === null;
  if (endsAt === null) return;
  const seconds = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
  const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  if ($("clock").textContent === text) return;
  $("clock").textContent = text;
  $("clock").classList.toggle("late", seconds <= 10);
  if (seconds && seconds <= 5) play("tick");
}
setInterval(tick, 200);

function renderBar() {
  const { phase, crew, turns, digs, solo, winner, reason } = state;
  const turn = turns.at(-1);
  let big = "";
  let small = "";
  if (phase === "hint") {
    const scout = scoutOf(crew);
    big = hinting() ? t.yourHint : scout ? t.thinks(scout.name, t.crews[crew]) : t.noScout(t.crews[crew]);
  } else if (phase === "dig") {
    big = `${turn.word} ${countText(turn.count)}`;
    small = `${digging() ? t.yourDig : t.theyDig(t.crews[crew])}. ${t.digs(digs)}.`;
  } else if (phase === "over") {
    big = solo !== null && winner !== solo ? t.soloLost : t.won(t.crews[winner]);
    small = t[reason];
  }
  const key = `${big}|${small}`;
  if ($("said").dataset.key !== key) {
    $("said").dataset.key = key;
    $("said").replaceChildren(el("b", phase === "dig" ? "clue" : "", big), ...(small ? [el("small", "", small)] : []));
  }
  $("bar").className = phase === "over" ? `crew${winner}` : `crew${crew}`;
  $("hint").hidden = !hinting();
  $("pass").hidden = !digging() || !turn.dug.length;
  $("again").hidden = phase !== "over" || state.host !== state.you;
}

$("hint").addEventListener("submit", (event) => {
  event.preventDefault();
  setText($("refused"), "");
  if ($("word").value.trim()) socket.emit("hint", $("word").value, $("count").value === "" ? null : Number($("count").value));
  else $("word").focus();
});
$("word").addEventListener("input", () => setText($("refused"), ""));
$("pass").addEventListener("click", () => socket.emit("pass", state.step));
$("again").addEventListener("click", () => socket.emit("begin"));
socket.on("refused", ({ reason, word }) => {
  setText($("refused"), reason === "field" ? t.near(word) : t.one);
  play("wrong");
  $("word").select();
});

// --- Language ---
let spoken;
function speak(language) {
  if (spoken === language) return;
  spoken = language;
  t = TEXT[language] ?? TEXT.en;
  document.documentElement.lang = language;
  $("field").setAttribute("aria-label", t.field);
  $("word").placeholder = t.word;
  $("word").setAttribute("aria-label", t.word);
  // German nouns begin with a capital letter
  $("word").autocapitalize = language === "de" ? "words" : "none";
  $("count").setAttribute("aria-label", t.count);
  $("count").title = t.count;
  $("count").replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => new Option(n, n)), new Option(`∞ ${t.unlimited}`, ""));
  setText($("send"), t.send);
  setText($("pass"), t.pass);
  setText($("again"), t.again);
  renderSound();
}

function sounds(old) {
  if (!old || old.phase === "seats" || state.phase === "seats") {
    if (old?.phase === "seats" && state.phase === "hint") play("start");
    return;
  }
  const found = state.plots.find((plot, i) => plot.dug && !old.plots[i]?.dug);
  if (found?.find === "nest") return play("bang");
  if (state.phase === "over" && old.phase !== "over") return play("win");
  if (found) return play(found.find === old.crew ? "right" : "over");
  if (state.phase === "dig" && old.phase === "hint") play("pass");
}

socket.on("state", (next) => {
  const old = state;
  state = next;
  speak(state.language);
  endsAt = state.time === null ? null : performance.now() + state.time;
  const seats = state.phase === "seats";
  document.body.classList.toggle("choosing", seats);
  document.body.classList.toggle("scouting", running() && me()?.role === "scout" && me().crew !== null);
  $("seats").hidden = !seats;
  $("field").hidden = $("bar").hidden = seats;
  renderCrew(0);
  renderCrew(1);
  if (seats) renderSeats();
  else {
    renderField();
    renderBar();
  }
  tick();
  if (old?.phase !== state.phase || old.crew !== state.crew) {
    setText($("refused"), "");
    if (hinting()) {
      $("word").value = "";
      $("count").value = "1";
      $("word").focus();
    }
  }
  sounds(old);
});

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
  $("sound").title = soundOn() ? t.soundOff : t.soundOn;
  $("sound").setAttribute("aria-label", $("sound").title);
}
$("sound").addEventListener("click", () => {
  toggleSound();
  renderSound();
});

// --- Connection ---
let offline;
let failures = 0;
socket.on("connect", () => {
  failures = 0;
  clearTimeout(offline);
  setText($("connection"), "");
});
socket.on("disconnect", () => {
  offline = setTimeout(() => setText($("connection"), t.offline), 1500);
});
socket.on("connect_error", () => {
  // A refused connection usually means the login has run out. Reloading the room shows the sign-in page.
  if (++failures === 2) fetch("/api/me").then((res) => res.status === 401 && parent.location.reload(), () => {});
});
