import { bust } from "./character.js";
import { icon } from "./drawing.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";
import { begins, plausible } from "./stadtlandfluss-shared.js";

const TEXT = {
  en: {
    round: (n, all) => `Round ${n} of ${all}`,
    drawing: "The letter is…",
    how: "Fill in everything with this letter, then press Stop.",
    used: "Already drawn:",
    write: (letter) => `Everything with ${letter}`,
    stop: "Stop!", stopHint: "First fill in every field with something that fits the letter",
    enough: "That's all I know", more: "Keep writing",
    stopped: (name) => `${name} stopped! Quick!`, youStopped: "You stopped the clock",
    timeUp: "Time is up!",
    starts: (letter) => `Begins with ${letter}?`,
    seconds: "Seconds left", players: "Players", filled: (n, all) => `${n} of ${all} filled in`,
    category: (n, all) => `Category ${n} of ${all}`,
    nobody: "Nobody wrote anything here.", empty: "No answer:",
    wrong: "Wrong letter", known: "Known", struck: "Struck",
    doubt: "Doubt it", counts: "Counts", not: "Does not count",
    same: (a, b) => `Are “${a}” and “${b}” the same?`, yes: "Yes", no: "No",
    points: (n) => (n === 1 ? "1 point" : `${n} points`),
    ready: "Ready", waiting: "Waiting for the others", next: "Next",
    standings: "Standings",
    wins: (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)} win!` : `${names[0]} wins!`),
    draw: "Nobody wins", inRoom: (n) => `${n} ${n === 1 ? "win" : "wins"} in this room`,
    away: "away", soundOn: "Turn sound on", soundOff: "Turn sound off", offline: "Reconnecting",
  },
  de: {
    round: (n, all) => `Runde ${n} von ${all}`,
    drawing: "Der Buchstabe ist …",
    how: "Füll alles mit diesem Buchstaben aus und drück dann auf Stopp.",
    used: "Schon gezogen:",
    write: (letter) => `Alles mit ${letter}`,
    stop: "Stopp!", stopHint: "Füll erst jedes Feld mit etwas aus, das zum Buchstaben passt",
    enough: "Mehr weiß ich nicht", more: "Weiterschreiben",
    stopped: (name) => `${name} hat gestoppt! Schnell!`, youStopped: "Du hast gestoppt",
    timeUp: "Die Zeit ist um!",
    starts: (letter) => `Beginnt das mit ${letter}?`,
    seconds: "Sekunden übrig", players: "Mitspieler", filled: (n, all) => `${n} von ${all} ausgefüllt`,
    category: (n, all) => `Kategorie ${n} von ${all}`,
    nobody: "Hier hat niemand etwas geschrieben.", empty: "Keine Antwort:",
    wrong: "Falscher Buchstabe", known: "Bekannt", struck: "Gestrichen",
    doubt: "Anzweifeln", counts: "Zählt", not: "Zählt nicht",
    same: (a, b) => `Sind „${a}“ und „${b}“ das Gleiche?`, yes: "Ja", no: "Nein",
    points: (n) => (n === 1 ? "1 Punkt" : `${n} Punkte`),
    ready: "Bereit", waiting: "Warten auf die anderen", next: "Weiter",
    standings: "Punktestand",
    wins: (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} und ${names.at(-1)} gewinnen!` : `${names[0]} gewinnt!`),
    draw: "Niemand gewinnt", inRoom: (n) => `${n} ${n === 1 ? "Sieg" : "Siege"} in diesem Raum`,
    away: "weg", soundOn: "Ton einschalten", soundOff: "Ton ausschalten", offline: "Verbindung wird wiederhergestellt",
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
const TICK = '<path d="M4.5 12.5 10 18 19.5 6.5"/>';
const UP = '<path d="M7 11v9H3v-9zM7 11l4-8c2 0 3 1 3 3l-1 4h6c1.5 0 2.3 1 2 2.5l-1.2 6c-.3 1-1 1.5-2 1.5H7"/>';
const DOWN = `<g transform="rotate(180 12 12)">${UP}</g>`;

const socket = io({ path: "/stadtlandfluss/socket.io", transports: ["websocket"] });
let state;
let endsAt = 0;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const playerOf = (id) => state.players.find((player) => player.id === id);
const me = () => playerOf(state.you);
const face = (player) => {
  const element = el("span", "head-of", bust(player.avatar));
  element.title = player.name;
  return element;
};

// --- Drawing the letter ---
let reel;
function renderDraw() {
  clearInterval(reel);
  const tile = el("b", "tile", "?");
  $("draw").replaceChildren(
    el("p", "small", t.round(state.round, state.rounds)), el("h1", "", t.drawing), tile,
    el("ul", "names", ...state.categories.map((name) => el("li", "", name))),
    el("p", "small", state.used ? `${t.used} ${[...state.used].join(", ")}` : t.how));
  if (calm.matches) return;
  // The page does not know the letter yet, so it only runs through all that are left.
  const open = [...state.letters].filter((letter) => !state.used.includes(letter));
  let last;
  reel = setInterval(() => {
    const others = open.filter((letter) => letter !== last);
    last = others.length ? others[Math.floor(Math.random() * others.length)] : open[0];
    setText(tile, last ?? "?");
    play("tick");
  }, 110);
}

// --- Writing ---
let sheet; // Which round the fields were made for
let fields = [];
const unsent = new Set();
let sending;
let resync = false;
const writing = () => state?.phase === "write" && state.stoppedBy !== state.you;
const isFull = () => fields.every(({ input }) => plausible(input.value, state.letter));

function flush() {
  clearTimeout(sending);
  sending = undefined;
  if (!socket.connected) return;
  for (const i of unsent) socket.emit("write", sheet, i, fields[i].input.value);
  unsent.clear();
}
function mark({ input, row, hint }) {
  const text = input.value.trim();
  const wrong = Boolean(text) && !begins(text, state.letter);
  row.classList.toggle("fits", plausible(text, state.letter));
  setText(hint, wrong ? t.starts(state.letter) : "");
}
const PLAIN = { autocomplete: "off", autocorrect: "off", autocapitalize: "words", "data-1p-ignore": "", "data-lpignore": "true", "data-bwignore": "", "data-form-type": "other" };
function buildSheet() {
  sheet = state.round;
  unsent.clear();
  fields = state.categories.map((name, i) => {
    const input = el("input");
    Object.assign(input, { id: `field${i}`, type: "text", maxLength: 60, value: state.mine[i], spellcheck: false, enterKeyHint: "next" });
    for (const [key, value] of Object.entries(PLAIN)) input.setAttribute(key, value);
    const label = el("label", "", name);
    label.htmlFor = input.id;
    const hint = el("small", "hint");
    hint.id = `hint${i}`;
    input.setAttribute("aria-describedby", hint.id);
    const field = { input, hint, row: el("div", "field", label, hint, input, icon(TICK)) };
    input.addEventListener("input", () => {
      mark(field);
      unsent.add(i);
      sending ??= setTimeout(flush, 250);
      renderButtons();
    });
    input.addEventListener("focus", () => field.row.scrollIntoView({ block: "nearest" }));
    mark(field);
    return field;
  });
  $("sheet").replaceChildren(...fields.map(({ row }) => row));
}
$("sheet").addEventListener("submit", (event) => event.preventDefault());
$("sheet").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  if (!writing()) return;
  const next = fields[fields.findIndex(({ input }) => input === event.target) + 1];
  if (next) return next.input.focus();
  const open = fields.find(({ input }) => !plausible(input.value, state.letter));
  (open ? open.input : $("first")).focus();
});
// The keyboard has come up and left less room.
addEventListener("resize", () => document.activeElement?.closest(".field")?.scrollIntoView({ block: "nearest" }));

function renderSheet(isNew) {
  if (sheet !== state.round) buildSheet();
  else if (resync) {
    // What was typed while the connection was gone
    fields.forEach(({ input }, i) => input.value !== state.mine[i] && unsent.add(i));
    flush();
  }
  if (state.phase === "collect") flush();
  $("sheet").classList.toggle("closed", !writing());
  for (const { input } of fields) input.readOnly = !writing();
  if (isNew && state.phase === "write" && !document.activeElement?.closest("#sheet")) {
    (fields.find(({ input }) => !input.value) ?? fields[0]).input.focus();
  }
}

// --- Review ---
/** `key` finds the button again when everything is drawn anew, so that it keeps the focus. */
function voteButton(key, className, sign, label, action) {
  const button = el("button", className, ...(sign ? [icon(sign)] : []), label);
  button.type = "button";
  button.dataset.key = key;
  button.addEventListener("click", action);
  return button;
}
function thumb(key, sign, label, count, pressed, action) {
  const button = voteButton(key, "thumb", sign, sign ? "" : label, action);
  button.append(el("b", "", count));
  button.setAttribute("aria-label", `${label}: ${count}`);
  button.setAttribute("aria-pressed", pressed);
  button.title = label;
  return button;
}
function answerCard({ id, text, by, wrong, known, up, down, mine, doubted, struck, points }) {
  const vote = (value) => socket.emit("vote", state.step, id, mine === value ? null : value);
  const people = by.map(playerOf).filter(Boolean);
  const badge = el("b", `points p${points}`, points);
  badge.title = t.points(points);
  const judge = el("div", "judge");
  if (wrong) judge.append(el("span", "verdict", t.wrong));
  else if (doubted) {
    judge.append(thumb(`up${id}`, UP, t.counts, up, mine === true, () => vote(true)), thumb(`down${id}`, DOWN, t.not, down, mine === false, () => vote(false)));
    if (struck) judge.append(el("span", "verdict", t.struck));
  } else {
    judge.append(voteButton(`down${id}`, "link", "", t.doubt, () => vote(false)));
    if (known) judge.append(el("span", "known", icon(TICK), t.known));
  }
  return el("li", `answer paper${struck ? " struck" : ""}`,
    el("div", "text", el("span", "", text), badge),
    el("div", "by", el("span", "faces", ...people.map(face)), el("span", "", people.map((player) => player.name).join(", "))),
    judge);
}
let shownReview;
function renderReview(isNew) {
  const { answers, pairs, empty } = state.review;
  const key = JSON.stringify([state.step, state.review, state.players.map((p) => [p.id, p.name, p.avatar])]);
  if (key === shownReview) return;
  shownReview = key;
  const focused = document.activeElement?.dataset?.key;
  const names = empty.map((id) => playerOf(id)?.name).filter(Boolean);
  const parts = pairs.map(({ id, a, b, up, down, mine }) => {
    const vote = (value) => socket.emit("same", state.step, id, mine === value ? null : value);
    return el("div", "pair", el("p", "", t.same(a, b)), el("div", "judge",
      thumb(`yes${id}`, "", t.yes, up, mine === true, () => vote(true)),
      thumb(`no${id}`, "", t.no, down, mine === false, () => vote(false))));
  });
  if (answers.length) {
    parts.push(el("ul", "answers", ...answers.map(answerCard)));
    if (names.length) parts.push(el("p", "small", `${t.empty} ${names.join(", ")}`));
  } else parts.push(el("p", "nothing", t.nobody));
  $("review").classList.toggle("fresh", isNew);
  $("review").replaceChildren(...parts);
  if (focused) $("review").querySelector(`[data-key="${focused}"]`)?.focus();
}

// --- Standings ---
const ranked = () => [...state.players].sort((a, b) => b.score - a.score);
/** People with the same score share a place. */
const placeOf = (player) => 1 + state.players.filter((other) => other.score > player.score).length;
const table = (players) => el("ol", "table", ...players.map((player) =>
  el("li", player.id === state.you ? "you" : "", el("b", "rank", placeOf(player)), face(player), el("span", "name", player.name), el("b", "score", player.score))));
/** After a round: rows as wide as the window, and a bar behind each that shows how far everyone is. */
function renderScores() {
  const list = ranked();
  const board = table(list);
  board.classList.add("bars");
  board.classList.toggle("many", list.length > 8);
  list.forEach((player, i) => {
    const bar = el("i", "reach");
    bar.style.width = `${(100 * player.score) / Math.max(1, list[0].score)}%`;
    board.children[i].prepend(bar);
    board.children[i].querySelector(".score").before(el("span", "gain", `+${player.gain}`));
  });
  $("scores").replaceChildren(board);
}

function renderEnd() {
  const winners = state.winners.map(playerOf).filter(Boolean);
  const list = ranked();
  const top = winners.length ? list.slice(0, 3) : [];
  $("end").replaceChildren(
    el("h1", "", winners.length ? t.wins(winners.map((player) => player.name)) : t.draw),
    ...(winners.length === 1 ? [el("p", "small", t.inRoom(winners[0].wins))] : []),
    el("ol", "podium", ...top.map((player) => el("li", `step place${placeOf(player)}`,
      face(player), el("span", "name", player.name),
      el("div", "block", el("b", "", placeOf(player)), el("span", "", t.points(player.score)))))),
    table(list.slice(top.length)));
}

// --- The frame around it ---
const rows = new Map();
function renderPlayers() {
  const list = $("players");
  for (const [id, row] of rows) {
    if (playerOf(id)) continue;
    row.item.remove();
    rows.delete(id);
  }
  const all = state.categories.length;
  const counting = state.phase === "write" || state.phase === "collect";
  state.players.forEach((player, i) => {
    let row = rows.get(player.id);
    if (!row) {
      row = { face: el("span", "head-of"), name: el("span", "name"), note: el("small") };
      row.item = el("li", "", row.face, row.name, row.note);
      rows.set(player.id, row);
    }
    if (row.avatar !== String(player.avatar)) {
      row.avatar = String(player.avatar);
      row.face.replaceChildren(bust(player.avatar), icon(TICK));
    }
    setText(row.name, player.name);
    setText(row.note, !player.online ? t.away : counting ? `${player.filled}/${all}` : t.points(player.score));
    row.note.title = counting ? t.filled(player.filled, all) : "";
    row.item.classList.toggle("ready", player.ready);
    row.item.classList.toggle("away", !player.online);
    row.item.classList.toggle("you", player.id === state.you);
    if (list.children[i] !== row.item) list.insertBefore(row.item, list.children[i] ?? null);
  });
}

function renderButtons() {
  const [first, second] = [$("first"), $("second")];
  const { ready } = me();
  if (state.phase === "write" || state.phase === "collect") {
    const canStop = writing() && isFull();
    setText(first, t.stop);
    first.disabled = !canStop || ready;
    first.title = writing() && !canStop ? t.stopHint : "";
    second.hidden = !writing() || (canStop && !ready);
    setText(second, ready ? t.more : t.enough);
  } else {
    setText(first, ready ? t.waiting : t.ready);
    first.disabled = ready;
    first.title = "";
    second.hidden = state.you !== state.host;
    setText(second, t.next);
  }
}
$("first").addEventListener("click", () => {
  if (state.phase !== "write") return void socket.emit("ready", state.step);
  flush();
  socket.emit("stop", state.round);
});
$("second").addEventListener("click", () => {
  if (state.phase !== "write") return void socket.emit("next", state.step);
  flush();
  socket.emit("done", state.round, !me().ready);
});

/** The small and the large line at the top. */
function titles() {
  const { phase, round, rounds, letter, stoppedBy, you, review, categories } = state;
  if (phase === "review") return [t.category(review.category + 1, categories.length), categories[review.category]];
  const stopper = playerOf(stoppedBy);
  return [t.round(round, rounds),
    phase === "scores" ? t.standings
    : phase === "collect" ? t.timeUp
    : stopper ? (stoppedBy === you ? t.youStopped : t.stopped(stopper.name))
    : t.write(letter)];
}

let total = 1;
let shownSecond;
function tick() {
  if (!state) return;
  const left = Math.max(0, endsAt - performance.now());
  const second = Math.ceil(left / 1000);
  $("time").style.transform = `scaleX(${Math.min(1, left / total)})`;
  const hurry = state.phase === "write" && second <= 10;
  $("top").classList.toggle("hurry", hurry);
  if (second === shownSecond) return;
  shownSecond = second;
  setText($("clock"), second);
  if (hurry && second && second <= 5) play("tick");
}
setInterval(tick, 100);

function speak(language) {
  t = TEXT[language] ?? TEXT.en;
  document.documentElement.lang = language;
  $("clock").setAttribute("aria-label", t.seconds);
  $("players").setAttribute("aria-label", t.players);
  renderSound();
}

const SECTIONS = { draw: "draw", write: "sheet", review: "review", scores: "scores", end: "end" };
socket.on("state", (next) => {
  const old = state;
  state = next;
  if (old?.language !== state.language) speak(state.language);
  endsAt = performance.now() + state.left;
  const { phase, step } = state;
  const isNew = old?.step !== step;
  // The bar is full at the beginning, and again when the time changes.
  if (isNew || state.stoppedBy !== old.stoppedBy || state.left > total) total = Math.max(1, state.left);

  const shown = phase === "collect" ? "write" : phase;
  document.body.dataset.phase = shown;
  for (const [name, id] of Object.entries(SECTIONS)) $(id).hidden = name !== shown;
  $("top").hidden = $("foot").hidden = phase === "draw" || phase === "end";
  if (phase !== "draw") clearInterval(reel);
  if (shown === "write") renderSheet(isNew);
  resync = false;
  if (!$("top").hidden) {
    const [round, title] = titles();
    setText($("letter"), state.letter);
    setText($("round"), round);
    setText($("title"), title);
    renderPlayers();
    renderButtons();
  }
  if (phase === "draw" && isNew) renderDraw();
  if (phase === "review") renderReview(isNew);
  if (phase === "scores") renderScores();
  if (phase === "end") renderEnd();
  if (isNew && shown !== "write") $("main").scrollTop = 0;
  tick();

  if (!old) return;
  if (!isNew) {
    if (state.stoppedBy !== null && old.stoppedBy === null) play("right");
  } else if (phase === "write") {
    play("good");
    if (!calm.matches) $("letter").animate([{ transform: "scale(1.6)" }, { transform: "scale(0.9)", offset: 0.7 }, { transform: "none" }], 350);
  } else if (phase === "collect") play("over");
  else if (phase === "end") play("win");
  else if (phase !== "draw") play("card");
});
socket.on("filled", ({ id, filled }) => {
  const player = state && playerOf(id);
  if (!player) return;
  player.filled = filled;
  if (!$("foot").hidden) renderPlayers();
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
renderSound();

// --- Connection ---
let offline;
let failures = 0;
socket.on("connect", () => {
  failures = 0;
  resync = true;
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
