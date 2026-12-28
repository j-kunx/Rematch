import { bust } from "./character.js";
import { icon } from "./drawing.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";
import { runner } from "./typerace-runner.js";

// Everything the page says. The lobby's language decides which one is used.
const TEXT = {
  en: {
    title: "Type Race on Rematch", race: (n, all) => (n === all ? (all === 1 ? "One race" : "Last race") : `Race ${n} of ${all}`),
    modes: { race: "", sudden: "Sudden death", knockout: "Knockout" },
    drops: (n) => (n === 1 ? "The slowest drops out" : `The slowest ${n} drop out`),
    rules: {
      race: "Type the text below when the light turns green. Correct mistakes before you go on.",
      sudden: "Type the text below when the light turns green. One mistake and you trip back to the last flag.",
      knockout: "Type the text below when the light turns green. The slowest drop out until one is left.",
    },
    wpm: "WPM", wpmLong: "words per minute", of: (n) => `of ${n}`, place: (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`,
    field: "Type the text here", tap: "Tap here to type", wait: "Get ready", mistake: "Delete the red part first",
    trip: "You tripped! Back to the flag", done: "You made it! The others are still running", doneAll: "Everyone is there",
    watch: "You are watching", next: "You run in the next race", out: "You are out. Cheer for the others",
    left: (time) => `Ends in ${time}`, away: "away",
    result: (n) => `Race ${n}`, standings: "Standings", yours: "Your slowest words", noSlow: "No slow words this time",
    cols: { player: "Player", speed: "WPM", right: "Correct", time: "Time", points: "Points", average: "Average" },
    unfinished: "not finished", dropped: "Out", droppedIn: (n) => (n ? `Out in race ${n}` : "Watching"), still: "Still in",
    go: "Next race", final: "See the winner", waiting: (n, all) => `Waiting for the others (${n} of ${all})`,
    wins: (name) => `${name} wins!`, nobody: "Nobody wins", points: (n) => `${n} ${n === 1 ? "point" : "points"}`,
    fastest: (name, wpm) => `Fastest race: ${name} with ${wpm} words per minute`,
    soundOn: "Turn sound on", soundOff: "Turn sound off", offline: "Reconnecting", you: "you", decimal: ".",
  },
  de: {
    title: "Type Race auf Rematch", race: (n, all) => (n === all ? (all === 1 ? "Ein Rennen" : "Letztes Rennen") : `Rennen ${n} von ${all}`),
    modes: { race: "", sudden: "Sudden Death", knockout: "K.-o.-Rennen" },
    drops: (n) => (n === 1 ? "Der Letzte scheidet aus" : `Die letzten ${n} scheiden aus`),
    rules: {
      race: "Tipp den Text unten ab, sobald die Ampel grün wird. Fehler musst du verbessern, bevor es weitergeht.",
      sudden: "Tipp den Text unten ab, sobald die Ampel grün wird. Ein Fehler, und du stolperst zurück zur letzten Fahne.",
      knockout: "Tipp den Text unten ab, sobald die Ampel grün wird. Die Langsamsten scheiden aus, bis nur noch einer übrig ist.",
    },
    wpm: "WPM", wpmLong: "Wörter pro Minute", of: (n) => `von ${n}`, place: (n) => `${n}.`,
    field: "Hier den Text abtippen", tap: "Zum Tippen hier berühren", wait: "Mach dich bereit", mistake: "Lösch zuerst das Rote",
    trip: "Gestolpert! Zurück zur Fahne", done: "Geschafft! Die anderen laufen noch", doneAll: "Alle sind da",
    watch: "Du schaust zu", next: "Beim nächsten Rennen läufst du mit", out: "Du bist raus. Feuer die anderen an",
    left: (time) => `Noch ${time}`, away: "weg",
    result: (n) => `Rennen ${n}`, standings: "Gesamtstand", yours: "Deine langsamsten Wörter", noSlow: "Diesmal keine langsamen Wörter",
    cols: { player: "Name", speed: "WPM", right: "Richtig", time: "Zeit", points: "Punkte", average: "Schnitt" },
    unfinished: "nicht im Ziel", dropped: "Raus", droppedIn: (n) => (n ? `Raus in Rennen ${n}` : "Schaut zu"), still: "Noch dabei",
    go: "Nächstes Rennen", final: "Zur Siegerehrung", waiting: (n, all) => `Warten auf die anderen (${n} von ${all})`,
    wins: (name) => `${name} gewinnt!`, nobody: "Niemand gewinnt", points: (n) => `${n} ${n === 1 ? "Punkt" : "Punkte"}`,
    fastest: (name, wpm) => `Schnellstes Rennen: ${name} mit ${wpm} Wörtern pro Minute`,
    soundOn: "Ton einschalten", soundOff: "Ton ausschalten", offline: "Verbinde neu", you: "du", decimal: ",",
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
const setText = (element, text) => {
  if (element.textContent !== String(text)) element.textContent = text;
};
const LOUD = '<path d="M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>';
const MUTE = '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>';
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const SEND_EVERY = 200;
const STUMBLE = 650;

const socket = io({ path: "/typerace/socket.io", transports: ["websocket"] });
let state;
/** When the light turns green, on this page's clock. */
let goAt = 0;
/** When this phase ends, or null while a race is open. */
let endsAt = null;

// --- Comparing. The server does the same in src/typerace/match.ts. ---
const SPELLED = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };
/** Curly quotes, long dashes and "ue" for "ü" are all fine. */
const fold = (text) =>
  text.normalize("NFC")
    .replace(/[‘’´`]/g, "'").replace(/[“”„«»]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...")
    .replace(/[äöüÄÖÜß]/g, (letter) => SPELLED[letter]);
function reach(word, typed) {
  const have = fold(typed);
  let folded = "";
  let count = 0;
  for (const letter of word) {
    folded += fold(letter);
    if (!have.startsWith(folded)) break;
    count++;
  }
  return count;
}

// --- Your own typing ---
let words = [];
let starts = [];
let spans = [];
let done = 0; // Words typed
let sent = 0; // Words the server has
let mistakes = 0;
let wrong = false;
let finishedAt = null; // Milliseconds after the green light
let stumbling = 0;
let wordSince = 0;
const slow = new Map(); // Words per minute for each word
let sendTimer;
let resync = true;

const field = $("field");
const me = () => state?.players.find((player) => player.id === state.you);
const running = () => state && (state.phase === "countdown" || state.phase === "race") && performance.now() >= goAt;
const typing = () => Boolean(running() && me()?.runs && finishedAt === null);

function setUp() {
  words = state.text.split(" ");
  let at = 0;
  starts = words.map((word) => (at += word.length + 1) - word.length - 1);
  done = sent = state.mine.words;
  mistakes = state.mine.mistakes;
  wrong = false;
  finishedAt = null;
  stumbling = 0;
  wordSince = 0;
  slow.clear();
  field.value = "";
  spans = words.map((word, i) => el("span", state.flags.includes(i) && i ? "flag" : "", word));
  $("text").replaceChildren(...spans.flatMap((span) => [span, " "]));
  $("text").scrollTop = 0;
  showText();
}

/** Colours the text: what is done, the word being typed, and what is wrong in it. */
function showText() {
  const typed = field.value.trimStart();
  spans.forEach((span, i) => {
    span.classList.toggle("done", i < done);
    span.classList.toggle("now", i === done);
    if (i !== done) {
      if (span.childElementCount) span.textContent = words[i];
      return;
    }
    const word = words[i];
    const right = reach(word, typed);
    const bad = wrong ? Math.max(1, typed.length - right) : 0;
    span.replaceChildren(el("span", "right", word.slice(0, right)), el("span", "bad", word.slice(right, right + bad)), word.slice(right + bad));
  });
  field.classList.toggle("wrong", wrong);
  // Keeps the current line in sight, with the line before it
  const now = spans[Math.min(done, spans.length - 1)];
  if (now) $("text").scrollTop = now.offsetTop - now.offsetHeight * 1.2;
}

/** Tells the server what is new. */
function flush() {
  clearTimeout(sendTimer);
  sendTimer = undefined;
  if (!socket.connected || resync || state.phase !== "race") return;
  const ms = finishedAt ?? performance.now() - goAt;
  socket.emit("type", state.race, sent, words.slice(sent, done), field.value.trimStart().slice(0, 60), mistakes, Math.max(0, ms));
  sent = done;
}
const flushSoon = () => (sendTimer ??= setTimeout(flush, SEND_EVERY));

function accept() {
  const now = performance.now();
  const word = words[done];
  // The first word also has the time in it that it took to see the green light.
  if (done && wordSince && word.length > 2) slow.set(word.replace(/[.,:!?"]/g, ""), ((word.length + 1) / 5 / (now - wordSince)) * 60_000);
  wordSince = now;
  done += 1;
  if (done === words.length) finishedAt = now - goAt;
}

function stumble() {
  done = state.flags.findLast((flag) => flag <= done) ?? 0;
  sent = Math.min(sent, done);
  field.value = "";
  wrong = false;
  wordSince = 0;
  stumbling = performance.now() + STUMBLE;
  setText($("hint"), t.trip);
  play("splash");
  trip(rows.get(state.you));
}

field.addEventListener("input", (event) => {
  if (!typing() || performance.now() < stumbling) {
    // The field stays open before the start, so that phones keep their keyboard up.
    field.value = "";
    return;
  }
  const small = state.text === state.text.toLowerCase();
  const read = small ? field.value.toLowerCase() : field.value;
  let value = read.replace(/\s/g, " ").trimStart();
  // Phones may put in whole words with a space, before or after, so this does not look at single keys.
  let moved = false;
  while (finishedAt === null) {
    const space = value.indexOf(" ");
    const last = done === words.length - 1;
    if (space < 0 && !last) break;
    const typed = space < 0 ? value : value.slice(0, space);
    if (fold(typed) !== fold(words[done])) break;
    accept();
    moved = true;
    value = space < 0 ? "" : value.slice(space + 1).trimStart();
  }
  if (finishedAt !== null) value = "";
  if (moved || (!event.isComposing && field.value !== value)) field.value = value;

  // An accent waiting for its letter is not a mistake yet.
  const seen = event.isComposing ? value.replace(/[´`^¨~"']$/, "") : value;
  const before = wrong;
  wrong = finishedAt === null && !fold(words[done]).startsWith(fold(seen));
  if (wrong && !before) {
    mistakes += 1;
    if (state.mode === "sudden") {
      flush();
      stumble();
    } else play("wrong");
  }
  if (performance.now() >= stumbling) setText($("hint"), wrong ? t.mistake : "");
  if (finishedAt !== null) {
    flush();
    play("cup");
    showStatus();
  } else flushSoon();
  showText();
  rows.get(state.you)?.aim(at());
});
/** Your characters. */
const at = () => (done === words.length ? state.text.length : starts[done] + reach(words[done], field.value.trimStart()));
for (const event of ["paste", "drop"]) field.addEventListener(event, (e) => e.preventDefault());
$("typing").addEventListener("submit", (event) => event.preventDefault());
document.addEventListener("keydown", (event) => {
  if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && document.activeElement.localName !== "button") field.focus();
});
$("text").addEventListener("click", () => field.focus());
for (const event of ["focus", "blur"]) field.addEventListener(event, () => showStatus());
socket.on("sync", ({ race, words: known }) => {
  if (race !== state?.race) return;
  sent = Math.min(known, done);
  flushSoon();
});

// --- The track ---
const rows = new Map();
function row(player, number) {
  const legs = runner(player.avatar, number);
  const figure = el("div", "runner", legs.svg);
  const name = el("b", "name");
  const speed = el("span", "tempo");
  const item = el("li", "lane", name, figure, speed);
  let target = player.at;
  let shown = player.at;
  let pace = 0;
  return {
    item, figure, name, speed, avatar: String(player.avatar), number,
    get target() { return target; },
    aim(characters) {
      target = characters;
    },
    /** Follows the newest position smoothly. */
    step(seconds, width) {
      const before = shown;
      shown += (target - shown) * (calm.matches ? 1 : Math.min(1, seconds * 5));
      if (Math.abs(target - shown) < 0.05) shown = target;
      pace += (Math.max(0, (shown - before) / seconds) - pace) * Math.min(1, seconds * 6);
      figure.style.transform = `translateX(${(shown / state.text.length) * width}px)`;
      if (!calm.matches) legs.move(seconds, pace);
    },
    reset() {
      target = shown = 0;
      pace = 0;
    },
  };
}
function trip(lane) {
  if (!lane) return;
  lane.figure.classList.remove("trip");
  void lane.figure.offsetWidth; // Starts the animation again
  lane.figure.classList.add("trip");
}

let numbers = 0;
function renderLanes() {
  const list = $("lanes");
  const runners = state.players.filter((player) => player.runs);
  for (const [id, lane] of rows) {
    if (runners.some((player) => player.id === id && String(player.avatar) === lane.avatar)) continue;
    lane.item.remove();
    rows.delete(id);
  }
  for (const player of runners) {
    let lane = rows.get(player.id);
    if (!lane) {
      lane = row(player, numbers++);
      rows.set(player.id, lane);
      list.append(lane.item);
    }
    const you = player.id === state.you;
    setText(lane.name, player.name);
    lane.item.classList.toggle("you", you);
    lane.item.classList.toggle("away", !player.online);
    lane.item.classList.toggle("there", player.time !== null);
    if (!you) lane.aim(player.at);
  }
  // Your lane comes last, right above the text.
  for (const [id, lane] of rows) lane.item.style.order = id === state.you ? 1 : 0;
  place();
}

let run = 0; // Length of the track in pixels
/** Gives everyone a lane. If there is no room for that, several people share one, but never yours. */
function place() {
  if (!state) return;
  const track = $("track");
  const [width, height] = [track.clientWidth, track.clientHeight - 10];
  const mine = rows.get(state.you);
  const others = [...rows.values()].filter((lane) => lane !== mine).sort((a, b) => a.number - b.number);
  const own = mine ? Math.min(190, Math.max(38, height * 0.2, height / rows.size)) : 0;
  const count = Math.max(1, Math.min(others.length, Math.floor((height - own) / 15)));
  const high = Math.min(190, (height - own) / count);
  const shared = others.length > count;
  const total = (others.length ? high * count : 0) + own;
  $("lanes").style.height = `${total}px`;
  $("lanes").classList.toggle("shared", shared);
  const left = shared ? 8 : Math.min(170, width * 0.2);
  const right = shared ? 8 : Math.min(130, width * 0.17);
  let widest = 0;
  const put = (lane, top, tall) => {
    const size = Math.min(170, tall * (tall < 30 ? 1.8 : 1.05), width * 0.26);
    const { item, figure } = lane;
    item.style.top = `${top}px`;
    item.style.height = `${tall}px`;
    item.style.fontSize = `${Math.min(20, Math.max(11, tall * 0.5))}px`;
    figure.style.width = `${(size * 2) / 3}px`;
    figure.style.height = `${size}px`;
    widest = Math.max(widest, (size * 2) / 3);
  };
  others.forEach((lane, i) => put(lane, (i % count) * high, high));
  if (mine) put(mine, total - own, own);
  $("lanes").style.setProperty("--left", `${left}px`);
  $("lanes").style.setProperty("--right", `${right}px`);
  run = width - left - right - widest;
  $("lanes").style.setProperty("--line", `${left + widest * 0.82}px`);
  // Whoever is done stands behind the line.
  $("lanes").style.setProperty("--finish", `${right + widest}px`);
}
new ResizeObserver(() => {
  place();
  if (state) showText();
}).observe($("track"));

socket.on("run", ({ race, at: all }) => {
  if (race !== state?.race) return;
  for (const [id, characters] of Object.entries(all)) {
    const lane = rows.get(id);
    if (!lane || id === state.you) continue;
    if (characters < lane.target) trip(lane);
    lane.aim(characters);
  }
});

let last = performance.now();
let lit;
function frame(now) {
  requestAnimationFrame(frame);
  // After a while in the background everything jumps to where it belongs.
  const seconds = Math.min(1, Math.max(0.001, (now - last) / 1000));
  last = now;
  if (!state || state.phase === "end") return;
  for (const lane of rows.values()) lane.step(seconds, run);
  const wait = goAt - now;
  const light = wait > 2000 ? "red" : wait > 0 ? "red yellow" : "green";
  if (state.phase === "countdown" || state.phase === "race") {
    $("start").hidden = wait < -900;
    setText($("count"), wait > 0 ? Math.ceil(wait / 1000) : "");
    if (light !== lit) $("light").className = light;
    if (light === "green" && lit && lit !== "green") {
      play("start");
      showStatus();
    }
    lit = light;
  } else $("start").hidden = true;
}
requestAnimationFrame(frame);

// --- Numbers around it ---
const wpm = (characters) => {
  const ms = performance.now() - goAt;
  return ms < 1500 ? 0 : Math.round((characters / 5 / ms) * 60_000);
};
const clock = (ms) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
function showNumbers() {
  if (!state) return;
  const { phase, players, you } = state;
  if (phase === "countdown") {
    const wait = Math.ceil((goAt - performance.now()) / 1000);
    if (wait > 0 && wait <= 3) play("tick");
  }
  if (phase !== "countdown" && phase !== "race") return;
  const characters = (player) => (player.id === you ? at() : rows.get(player.id)?.target ?? 0);
  const runners = players.filter((player) => player.runs);
  const order = [...runners].sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity) || characters(b) - characters(a) || 0);
  for (const player of runners) {
    const lane = rows.get(player.id);
    if (!lane) continue;
    if (player.place !== null) lane.speed.replaceChildren(el("b", "", t.place(player.place)), ` ${player.wpm}`);
    else setText(lane.speed, running() ? wpm(characters(player)) || "" : "");
  }
  const mine = me();
  $("speed").hidden = $("place").hidden = !mine?.runs;
  if (mine?.runs) {
    setText($("speed").firstElementChild, mine.wpm ?? (running() && finishedAt === null ? wpm(at()) : finishedAt === null ? 0 : Math.round(state.text.length / 5 / finishedAt * 60_000)));
    const rank = order.indexOf(mine) + 1;
    setText($("place").firstElementChild, running() && at() ? t.place(rank) : "–");
    setText($("place").lastElementChild, t.of(runners.length));
  }
  const left = phase === "race" && endsAt !== null ? t.left(clock(Math.max(0, endsAt - performance.now()))) : "";
  setText($("note"), left || (state.drops ? t.drops(state.drops) : t.modes[state.mode]));
  $("note").classList.toggle("soon", Boolean(left));
}
setInterval(showNumbers, 1000);
setInterval(() => running() && showNumbers(), 250);

/** The field's hint, and what people without a field are told. */
function showStatus() {
  if (!state) return;
  const mine = me();
  field.placeholder = mine?.runs && finishedAt === null ? (running() ? (document.activeElement === field ? t.field : t.tap) : t.wait) : "";
  field.hidden = !mine?.runs;
  field.readOnly = finishedAt !== null;
  if (!mine?.runs) setText($("hint"), !mine || mine.out === 0 ? t.watch : mine.out ? t.out : t.next);
  else if (finishedAt !== null) {
    const all = state.players.every((player) => !player.runs || player.time !== null || player.id === state.you);
    setText($("hint"), all ? t.doneAll : t.done);
  }
}

// --- Between the races ---
const face = (player) => el("span", "face", bust(player.avatar));
const seconds = (ms) => {
  const text = (ms / 1000).toFixed(1).replace(".", t.decimal);
  return ms < 60_000 ? `${text} s` : `${Math.floor(ms / 60_000)}:${((ms % 60_000) / 1000).toFixed(1).padStart(4, "0").replace(".", t.decimal)}`;
};
const who = (player) => el("th", "who", el("div", "", face(player), el("span", "name", player.name)));
function table(className, head, players, cells) {
  const lines = players.map((player) => {
    const line = el("tr", player.id === state.you ? "you" : "", ...cells(player));
    line.firstElementChild.nextElementSibling.scope = "row";
    return line;
  });
  return el("table", className, el("thead", "", el("tr", "", ...head.map((text) => el("th", "", text)))), el("tbody", "", ...lines));
}
function result() {
  const { players, race, races, mode } = state;
  const knockout = mode === "knockout";
  const runners = players.filter((player) => player.runs && player.place !== null).sort((a, b) => a.place - b.place);
  const c = t.cols;
  const share = (player) => (player.accuracy === null ? "" : `${Math.floor(player.accuracy * 1000) / 10}`.replace(".", t.decimal) + " %");
  const now = table("race", ["", c.player, c.speed, c.right, c.time, knockout ? "" : c.points], runners, (player) => [
    el("td", "rank", String(player.place)), who(player), el("td", "main", String(player.wpm)), el("td", "", share(player)),
    el("td", player.time === null ? "soft" : "", player.time === null ? t.unfinished : seconds(player.time)),
    el("td", player.out === race ? "out" : "", knockout ? (player.out === race ? t.dropped : "") : player.gained ? `+${player.gained}` : "0")]);
  const cup = table("cup", ["", c.player, c.average, knockout ? "" : c.points], players, (player) => [
    el("td", "rank", String(players.indexOf(player) + 1)), who(player), el("td", "", player.average ? String(player.average) : ""),
    el("td", knockout ? "soft" : "main", knockout ? (player.out === null ? t.still : t.droppedIn(player.out)) : String(player.points))]);
  const worst = [...slow].sort((a, b) => a[1] - b[1]).slice(0, 5);
  const most = Math.max(...worst.map(([, speed]) => speed));
  const list = worst.length
    ? el("ol", "slow", ...worst.map(([word, speed]) => {
        const bar = el("i", "");
        bar.style.width = `${Math.max(4, (speed / most) * 100)}%`;
        return el("li", "", el("b", "", word), el("span", "", `${Math.round(speed)} ${t.wpm}`), bar);
      }))
    : el("p", "soft", t.noSlow);
  const next = el("button", "btn go", "");
  next.id = "next";
  next.type = "button";
  next.addEventListener("click", () => socket.emit("ready", state.race));
  const over = race >= races || players.filter((player) => player.out === null).length < 2;
  next.dataset.label = over ? t.final : t.go;
  return [el("div", `sheets ${players.length > 12 ? "many" : players.length > 8 ? "" : "few"}`,
    el("section", "", el("h2", "", t.result(race)), now),
    el("section", "", el("h2", "", t.standings), cup),
    ...(me()?.runs ? [el("section", "", el("h2", "", t.yours), list)] : [])),
  el("div", "foot", next)];
}
function updateResult() {
  const next = $("next");
  if (!next) return;
  const here = state.players.filter((player) => player.online);
  const ready = Boolean(me()?.ready);
  next.disabled = ready;
  setText(next, ready ? t.waiting(here.filter((player) => player.ready).length, here.length) : next.dataset.label);
}
function podium() {
  const { players, winner, fastest, mode } = state;
  const best = players.filter((player) => winner && (mode === "knockout" ? player.out !== 0 : player.points > 0)).slice(0, 3);
  const first = players.find((player) => player.id === winner);
  // The winner stands in the middle.
  const steps = [best[1], best[0], best[2]].flatMap((player, i) => (player
    ? [el("li", `step${[2, 1, 3][i]}`, el("div", "portrait", bust(player.avatar)), el("b", "name", player.name),
        el("span", "block", el("b", "", String([2, 1, 3][i])), mode === "knockout" ? `${player.average} ${t.wpm}` : t.points(player.points)))]
    : []));
  return [
    el("h1", "", first ? t.wins(first.name) : t.nobody),
    ...(steps.length ? [el("ol", "podium", ...steps)] : []),
    ...(fastest ? [el("p", "", t.fastest(fastest.name, fastest.wpm))] : []),
  ];
}

socket.on("state", (next) => {
  const old = state;
  state = next;
  const { phase, race } = state;
  const now = performance.now();
  if (!old) {
    t = TEXT[state.language];
    document.documentElement.lang = state.language;
    document.title = t.title;
    setText($("speed").lastElementChild, t.wpm);
    $("speed").lastElementChild.title = t.wpmLong;
    field.setAttribute("aria-label", t.field);
    renderSound();
  }
  endsAt = state.left === null ? null : now + state.left;
  if (old?.race !== race) {
    goAt = phase === "countdown" ? endsAt : now - state.elapsed;
    lit = undefined;
    for (const lane of rows.values()) lane.reset();
    setUp();
    // After a reload there is no way to know the exact time, but the server does.
    if (phase === "race" && me()?.time != null) finishedAt = me().time;
    setText($("hint"), "");
    setText($("rules"), race === 1 ? t.rules[state.mode] : "");
  } else if (phase === "race") {
    goAt = Math.min(goAt, now);
    // More than this page knows: typed in another tab.
    if (state.mode !== "sudden" && state.mine.words > done) {
      done = state.mine.words;
      if (done === words.length) finishedAt = me()?.time ?? now - goAt;
      field.value = "";
      showText();
    }
  }
  if (resync) {
    resync = false;
    sent = Math.min(state.mine.words, done);
    if (sent < done) flushSoon();
  }
  setText($("race"), t.race(race, state.races));
  renderLanes();
  if (me()?.runs && phase !== "end") rows.get(state.you)?.aim(at());
  showStatus();
  showNumbers();
  if (old?.phase !== phase || (old.race !== race && phase === "result")) {
    $("overlay").hidden = phase !== "result" && phase !== "end";
    $("overlay").className = phase;
    $("overlay").replaceChildren(...(phase === "result" ? result() : phase === "end" ? podium() : []));
    $("overlay").scrollTop = 0;
    if (phase === "countdown" || phase === "race") field.focus({ preventScroll: true });
    if (old && phase === "end") play("win");
    if (old && phase === "result") play(me()?.place === 1 ? "good" : "right");
  }
  if (phase === "result") updateResult();
});

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
  $("sound").title = soundOn() ? t.soundOff : t.soundOn;
  $("sound").setAttribute("aria-label", $("sound").title);
}
$("sound").addEventListener("click", () => {
  toggleSound();
  renderSound();
  field.focus();
});
renderSound();

// --- Connection ---
let offline;
let failures = 0;
socket.on("connect", () => {
  failures = 0;
  clearTimeout(offline);
  setText($("connection"), "");
});
socket.on("disconnect", () => {
  // Typing goes on. The next state says which words the server still needs.
  resync = true;
  offline = setTimeout(() => setText($("connection"), t.offline), 1500);
});
socket.on("connect_error", () => {
  // A refused connection usually means the login has run out. Reloading the room shows the sign-in page.
  if (++failures === 2) fetch("/api/me").then((res) => res.status === 401 && parent.location.reload(), () => {});
});
