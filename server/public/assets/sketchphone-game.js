import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { COLORS, createCanvas, HEIGHT, WIDTH } from "./scribble-canvas.js";
import { savePicture } from "./sketchphone-save.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";

// Everything the page says. The room's language decides which one is used.
const TEXT = {
  en: {
    page: (n, all) => `Page ${n} of ${all}`,
    write: ["Begin your book", "Write a sentence"], draw: "Draw this", describe: ["What do you see here?", "Describe the drawing"],
    freeDraw: ["The page before is empty", "Draw whatever you like"], freeWrite: ["The page before is empty", "Write whatever you like"],
    gone: ["Do you still know it?", "Draw from memory"], watch: ["You came during the game", "The album is shown soon"],
    idea: "Use an idea", done: "Done", change: "Change it", finished: (n, all) => `${n} of ${all} done`, full: "This page is full",
    colors: "Colour", sizes: "Brush size", size: (n) => `Size ${n}`, color: (n) => `Colour ${n}`, players: "Players",
    tools: { brush: "Brush", eraser: "Eraser", fill: "Fill", undo: "Undo", clear: "Clear" },
    book: (n, all) => `Book ${n} of ${all}`, owner: (name) => `${name}'s book`, secret: "Whose book is this?",
    nextPage: "Next page", nextBook: "Next book", toEnd: "Show the favourites", turns: (name) => `${name} turns the pages`,
    save: "Save this book", saveOne: "Save a book:", empty: "This page stayed empty", somebody: "Somebody",
    like: "I like it", likes: (n) => `${n} ${n === 1 ? "like" : "likes"}`,
    favourites: "Your favourites", bestDrawing: "Best drawing", bestSentence: "Best sentence", none: "The end", noneText: "Nobody liked a page this time.",
    soundOn: "Turn sound on", soundOff: "Turn sound off", offline: "Reconnecting",
  },
  de: {
    page: (n, all) => `Seite ${n} von ${all}`,
    write: ["Fang dein Buch an", "Schreib einen Satz"], draw: "Zeichne das", describe: ["Was siehst du hier?", "Beschreib die Zeichnung"],
    freeDraw: ["Die Seite davor ist leer", "Zeichne, was du willst"], freeWrite: ["Die Seite davor ist leer", "Schreib, was du willst"],
    gone: ["Weißt du es noch?", "Zeichne aus dem Kopf"], watch: ["Du bist mitten im Spiel gekommen", "Bald kommt das Album"],
    idea: "Idee übernehmen", done: "Fertig", change: "Ändern", finished: (n, all) => `${n} von ${all} fertig`, full: "Diese Seite ist voll",
    colors: "Farbe", sizes: "Pinselgröße", size: (n) => `Größe ${n}`, color: (n) => `Farbe ${n}`, players: "Leute",
    tools: { brush: "Pinsel", eraser: "Radierer", fill: "Füllen", undo: "Rückgängig", clear: "Alles löschen" },
    book: (n, all) => `Buch ${n} von ${all}`, owner: (name) => `Das Buch von ${name}`, secret: "Wessen Buch ist das?",
    nextPage: "Nächste Seite", nextBook: "Nächstes Buch", toEnd: "Lieblinge zeigen", turns: (name) => `${name} blättert um`,
    save: "Buch speichern", saveOne: "Ein Buch speichern:", empty: "Diese Seite blieb leer", somebody: "Jemand",
    like: "Gefällt mir", likes: (n) => `Gefällt ${n}-mal`,
    favourites: "Eure Lieblinge", bestDrawing: "Beste Zeichnung", bestSentence: "Bester Satz", none: "Ende", noneText: "Diesmal hat niemandem etwas gefallen.",
    soundOn: "Ton einschalten", soundOff: "Ton ausschalten", offline: "Verbinde neu",
  },
};
const ICONS = {
  brush: '<path d="M4 20c4 0 6-1 6-4a3 3 0 0 0-6 0c0 2-1 3-2 3 .5.7 1 1 2 1zM9 13 19 3l2 2-10 10"/>',
  eraser: '<path d="M8 20 3 15a2 2 0 0 1 0-3l9-9 9 9-8 8zM7.500 7.500l9 9M8 20h13"/>',
  // A tipped pail with its handle up, and paint running out over the rim
  fill: '<g stroke-width="1.9" transform="rotate(24 11 13)"><path d="M4 9.5C4 0 18 0 18 9.5"/><path fill="currentColor" d="M4 10.5 5.6 21q5.4 1.6 10.8 0L18 10.5q-7 3.6-14 0z"/><ellipse cx="11" cy="9.5" rx="7" ry="2.3"/></g><path fill="currentColor" stroke-width="1.2" d="M20.8 14.5s1.8 3 1.8 4.6a1.8 1.8 0 0 1-3.6 0c0-1.6 1.8-4.6 1.8-4.6z"/>',
  undo: '<path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/>',
  clear: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01"/>',
  check: '<path stroke-width="4" d="m4 13 5 5L20 6"/>',
  loud: '<path d="M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  mute: '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>',
};
const heart = () => drawing("0 0 24 24", '<path d="M12 21C5 15.500 2 12 2 8a5 5 0 0 1 10-1.500A5 5 0 0 1 22 8c0 4-3 7.500-10 13z"/>');

const $ = (id) => document.getElementById(id);
const el = (tag, className, ...children) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
};
const button = (className, ...children) => Object.assign(el("button", className, ...children), { type: "button" });
const paper = () => Object.assign(el("canvas"), { width: WIDTH, height: HEIGHT });
const setText = (element, text) => {
  if (element.textContent !== String(text)) element.textContent = text;
};
const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const socket = io({ path: "/sketchphone/socket.io", transports: ["websocket"] });
const board = createCanvas($("canvas"));
let state;
let t = TEXT.en;
let clockOffset = 0;
const now = () => Date.now() + clockOffset;
const timeLeft = () => state.endsAt - now();
const canWork = () => Boolean(state?.task) && !state.task.done && timeLeft() > 0;
const canDraw = () => state?.phase === "draw" && canWork();

// --- Strokes. See Stroke in protocol.ts. ---

/** The same stroke as steps for the shared canvas. */
function steps(stroke) {
  const [kind, color, size] = stroke;
  if (kind === 2) return [[0], stroke];
  if (kind === 3) return [[0], [3]];
  const ops = [[0], [1, color, size, stroke[3], stroke[4], stroke[3], stroke[4]]];
  for (let i = 5; i < stroke.length; i += 2) ops.push([1, color, size, stroke[i - 2], stroke[i - 1], stroke[i], stroke[i + 1]]);
  return ops;
}
/** Shows a drawing as if somebody drew it just now, only much faster. */
function replay(element, strokes) {
  const canvas = createCanvas(element);
  const ops = strokes.flatMap(steps);
  if (isCalm()) return canvas.add(ops);
  const length = Math.min(3000, 600 + ops.length * 12);
  const start = performance.now();
  let at = 0;
  requestAnimationFrame(function frame(time) {
    const until = Math.ceil(Math.min(1, Math.max(0, time - start) / length) * ops.length);
    canvas.add(ops.slice(at, until));
    at = until;
    if (at < ops.length && element.isConnected) requestAnimationFrame(frame);
  });
}

// --- Your own drawing ---
const SIZES = [4, 10, 20, 32, 40];
const SEND_EVERY = 60;
/** Closer points than this are left out. Nobody can see them. */
const LEAST = 3;
/** The server keeps no more than this for one drawing: its numbers, and 4 for each stroke. */
const MAX_SIZE = 24_000;
/** Longest part of a line that the server takes at once */
const MAX_PART = 399;
let strokes = [];
let used = 0;
let queue = [];
let sendTimer;
let line; // Pointer and last point while a line is being drawn
let tool = "brush";
let size = 10;
let color = 13;

function flush() {
  clearTimeout(sendTimer);
  sendTimer = undefined;
  // Without a connection everything is sent again later, see "canvas".
  if (socket.connected) for (let i = 0; i < queue.length; i += 15) socket.emit("draw", state.step, queue.slice(i, i + 15));
  queue = [];
}
const send = (op) => {
  queue.push(op);
  sendTimer ??= setTimeout(flush, SEND_EVERY);
};
function hasRoom(more) {
  const fits = used + more <= MAX_SIZE;
  if (!fits) setText($("count"), t.full);
  return fits;
}
function begin(stroke) {
  if (!hasRoom(stroke.length + 4)) return false;
  used += stroke.length + 4;
  strokes.push(stroke);
  board.add(steps(stroke));
  send([...stroke]);
  return true;
}
function lineTo(x, y) {
  if (x === line.x && y === line.y) return;
  if (!hasRoom(2)) return void (line = undefined);
  const stroke = strokes.at(-1);
  used += 2;
  stroke.push(x, y);
  board.add([[1, stroke[1], stroke[2], line.x, line.y, x, y]]);
  Object.assign(line, { x, y });
  const last = queue.at(-1);
  if (last && last[0] < 2 && last.length < MAX_PART) last.push(x, y);
  else send([1, x, y]);
}
function endLine() {
  if (line) lineTo(...line.tip);
  line = undefined;
}
/** Sends the whole drawing, in parts that fit into a message. */
function sendAgain() {
  queue = [[4]];
  for (const stroke of strokes) {
    queue.push(stroke.slice(0, MAX_PART));
    for (let i = MAX_PART; i < stroke.length; i += MAX_PART - 1) queue.push([1, ...stroke.slice(i, i + MAX_PART - 1)]);
  }
  flush();
}

const point = (event) => {
  const box = $("canvas").getBoundingClientRect();
  const at = (value, start, length, max) => Math.max(-1000, Math.min(max + 1000, Math.floor(((value - start) / length) * max)));
  return [at(event.clientX, box.left, box.width, WIDTH), at(event.clientY, box.top, box.height, HEIGHT)];
};
$("canvas").addEventListener("pointerdown", (event) => {
  if (!canDraw() || line || (event.button !== 0 && event.button !== 2)) return;
  event.preventDefault();
  const [x, y] = point(event);
  // The right mouse button erases.
  const paint = tool === "eraser" || event.button === 2 ? 0 : color;
  if (tool === "fill") return void begin([2, paint, Math.max(0, Math.min(WIDTH - 1, x)), Math.max(0, Math.min(HEIGHT - 1, y))]);
  $("canvas").setPointerCapture(event.pointerId);
  if (begin([0, paint, size, x, y])) line = { x, y, tip: [x, y], pointer: event.pointerId };
});
$("canvas").addEventListener("pointermove", (event) => {
  moveCursor(event);
  if (event.pointerId !== line?.pointer) return;
  if (!canDraw()) return void (line = undefined);
  const events = event.getCoalescedEvents?.() ?? [];
  for (const one of events.length ? events : [event]) {
    if (!line) return;
    line.tip = point(one);
    if (Math.hypot(line.tip[0] - line.x, line.tip[1] - line.y) >= LEAST) lineTo(...line.tip);
  }
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  $("canvas").addEventListener(type, (event) => event.pointerId === line?.pointer && endLine());
}
$("canvas").addEventListener("contextmenu", (event) => event.preventDefault());
$("canvas").addEventListener("wheel", (event) => {
  if (!canDraw() || line) return;
  event.preventDefault();
  setSize(Math.max(4, Math.min(40, size - Math.sign(event.deltaY) * 2)));
  moveCursor(event);
}, { passive: false });

function moveCursor(event) {
  const cursor = $("cursor");
  cursor.hidden = !canDraw() || tool === "fill" || event.pointerType === "touch";
  if (cursor.hidden) return;
  const box = $("canvas").getBoundingClientRect();
  const width = Math.max(4, (size / WIDTH) * box.width);
  Object.assign(cursor.style, { width: `${width}px`, height: `${width}px`, left: `${event.clientX - box.left}px`, top: `${event.clientY - box.top}px` });
}
$("canvas").addEventListener("pointerleave", () => ($("cursor").hidden = true));

// --- Tools ---
function setTool(name) {
  tool = name;
  for (const one of $("tools").children) if (one.dataset.tool) one.setAttribute("aria-pressed", one.dataset.tool === name);
  $("canvas").classList.toggle("filling", name === "fill");
}
function setSize(value) {
  size = value;
  const nearest = SIZES.reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a));
  for (const one of $("sizes").children) one.setAttribute("aria-pressed", Number(one.dataset.size) === nearest);
}
function setColor(value) {
  color = value;
  if (tool === "eraser") setTool("brush");
  [...$("colors").children].forEach((one, i) => one.setAttribute("aria-pressed", i === value));
}
function undo() {
  if (!canDraw() || line || !strokes.length) return;
  flush();
  used -= strokes.pop().length + 4;
  board.undo();
  if (socket.connected) socket.emit("undo", state.step);
}
function clear() {
  if (canDraw() && !line && strokes.length && strokes.at(-1)[0] !== 3) begin([3]);
}
const TOOLS = [
  ["brush", "B", () => setTool("brush")], ["eraser", "E", () => setTool("eraser")], ["fill", "F", () => setTool("fill")],
  ["undo", "U", undo], ["clear", "C", clear],
];
COLORS.forEach((hex, i) => {
  const one = button("");
  one.style.background = hex;
  one.addEventListener("click", () => setColor(i));
  $("colors").append(one);
});
for (const value of SIZES) {
  const dot = el("span");
  dot.style.width = dot.style.height = `${4 + value * 0.5}px`;
  const one = button("key", dot);
  one.dataset.size = value;
  one.addEventListener("click", () => setSize(value));
  $("sizes").append(one);
}
for (const [name, , action] of TOOLS) {
  const one = button("key", icon(ICONS[name]));
  if (action !== undo && action !== clear) one.dataset.tool = name;
  one.addEventListener("click", action);
  $("tools").append(one);
}
setTool(tool);
setSize(size);
setColor(color);
document.addEventListener("keydown", (event) => {
  if (event.altKey || !canDraw()) return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && key === "z") {
    event.preventDefault();
    return undo();
  }
  if (event.ctrlKey || event.metaKey) return;
  const action = TOOLS.find(([, shortcut]) => shortcut.toLowerCase() === key)?.[2];
  if (action) action();
  else if (SIZES[key - 1]) setSize(SIZES[key - 1]);
});

// --- Writing ---
let textTimer;
let sentText = "";
function sendText() {
  clearTimeout(textTimer);
  textTimer = undefined;
  if (!socket.connected || !state?.task || state.phase === "draw" || $("text").value === sentText) return;
  sentText = $("text").value;
  socket.emit("text", state.step, sentText);
}
$("text").addEventListener("input", () => (textTimer ??= setTimeout(sendText, 200)));
$("text").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  if ($("text").value.trim()) setDone(true);
});
$("writing").addEventListener("submit", (event) => event.preventDefault());
$("idea").append(icon(ICONS.dice));
$("idea").addEventListener("click", () => {
  if (!canWork() || !state.task.suggestion) return;
  $("text").value = state.task.suggestion;
  sendText();
  socket.emit("idea", state.step); // For the next click
});

function setDone(done) {
  if (!state?.task || state.task.done === done || timeLeft() <= 0 || !socket.connected) return;
  endLine();
  flush();
  sendText();
  socket.emit("done", state.step, done);
}
$("done").addEventListener("click", () => setDone(!state.task.done));

// --- What to do, and who is done ---
let workStep; // The step that the drawing and the text on this page belong to
let connectedAgain = false;

function renderPrompt() {
  const { phase, task, album } = state;
  let [label, text] = ["", ""];
  if (phase === "album") [label, text] = [t.book(album.book + 1, album.books), album.owner === undefined ? t.secret : t.owner(album.owner)];
  else if (!task) [label, text] = t.watch;
  else if (phase === "write") [label, text] = t.write;
  else if (phase === "describe") [label, text] = task.free ? t.freeWrite : t.describe;
  else if (task.free) [label, text] = t.freeDraw;
  else if (task.sentence === undefined || now() >= task.hidesAt) [label, text] = t.gone;
  else [label, text] = [t.draw, task.sentence];
  setText($("label"), label);
  setText($("prompt"), text);
  $("prompt").classList.toggle("long", text.length > 60);
}
const faces = new Map();
function renderCrowd() {
  const playing = state.players.filter((player) => player.plays);
  for (const [id, one] of faces) {
    if (playing.some((player) => player.id === id)) continue;
    one.item.remove();
    faces.delete(id);
  }
  for (const { id, name, avatar, online, done } of playing) {
    let one = faces.get(id);
    if (!one) {
      one = { bust: el("div", "bust"), check: el("span", "check", icon(ICONS.check)), name: el("b") };
      one.item = el("li", "", el("span", "face", one.bust, one.check), one.name);
      faces.set(id, one);
      $("crowd").append(one.item);
    }
    if (one.avatar !== String(avatar)) {
      one.avatar = String(avatar);
      one.bust.replaceChildren(bust(avatar));
    }
    one.item.title = name;
    setText(one.name, name);
    one.check.hidden = !done;
    one.item.classList.toggle("done", done);
    one.item.classList.toggle("away", !online);
  }
  $("crowd").classList.toggle("full", playing.length > 12);
  setText($("count"), t.finished(playing.filter((player) => player.done).length, playing.length));
}
function renderTask(old) {
  const { task, phase, step } = state;
  if (workStep !== step) {
    workStep = step;
    line = undefined;
    strokes = [];
    used = 0;
    queue = [];
    board.set([]);
    $("text").value = sentText = task?.text ?? "";
    if (old) play("start");
    if (task && phase !== "draw") $("text").focus();
    else document.activeElement?.blur();
  } else if (connectedAgain) {
    sentText = undefined;
    sendText();
  }
  if (!task) return;
  if (task.done) {
    line = undefined;
    $("cursor").hidden = true;
  }
  $("text").readOnly = task.done;
  $("text").placeholder = task.suggestion ?? "";
  $("idea").hidden = task.suggestion === undefined || task.done;
  $("toolbox").inert = task.done;
  setText($("done"), task.done ? t.change : t.done);
  $("done").classList.toggle("go", !task.done);
}

let lastTick;
setInterval(() => {
  if (!state) return;
  const making = state.phase !== "album" && state.phase !== "end";
  $("clock").hidden = !making;
  if (!making) return;
  const left = Math.max(0, Math.ceil(timeLeft() / 1000));
  setText($("clock"), left);
  const hurry = left <= 10 && left > 0 && Boolean(state.task) && !state.task.done;
  $("clock").classList.toggle("hurry", hurry);
  if (hurry && left !== lastTick) play("tick");
  lastTick = left;
  if (state.task?.hidesAt) renderPrompt();
  if (left || !state.task) return;
  // Time is up. The server waits a moment for this.
  endLine();
  if (queue.length) flush();
  sendText();
  $("text").readOnly = true;
}, 200);

// --- Album ---
/** The pages of each book that was shown here, to save them later. */
const library = new Map();
let openBook;
let entries = [];

function addPage(page, isNew) {
  const { kind, empty, text, mine } = page;
  const entry = { face: el("span", "face"), name: el("span", "name") };
  const bubble = el("div", "bubble");
  const canvas = kind === "drawing" && !empty ? paper() : undefined;
  bubble.append(canvas ?? el("p", "", empty ? t.empty : text));
  const item = el("li", `${kind}${empty ? " empty" : ""}`, entry.name, entry.face, bubble);
  const index = entries.push(entry) - 1;
  if (!empty) {
    entry.count = el("span");
    entry.like = button("key like", heart(), entry.count);
    entry.like.disabled = mine;
    entry.like.addEventListener("click", () => socket.emit("like", openBook, index, !state.album?.liked[index]));
    bubble.append(entry.like);
  }
  showAuthor(entry, page);
  $("pages").append(item);
  if (canvas && isNew) replay(canvas, page.strokes);
  else if (canvas) createCanvas(canvas).add(page.strokes.flatMap(steps));
}
function showAuthor(entry, { author }) {
  setText(entry.name, author?.name ?? t.somebody);
  entry.face.replaceChildren(author ? bust(author.avatar) : el("span", "nobody", "?"));
}
function toLastPage() {
  $("pages").lastElementChild?.scrollIntoView({ block: "end", behavior: isCalm() ? "auto" : "smooth" });
}
socket.on("book", ({ book, pages }) => {
  if (book !== openBook) {
    openBook = book;
    entries = [];
    $("pages").replaceChildren();
  }
  library.set(book, pages);
  pages.forEach((page, i) => (entries[i] ? showAuthor(entries[i], page) : addPage(page, i === pages.length - 1)));
  renderAlbum();
  toLastPage();
  play("pass");
});
socket.on("page", ({ book, index, page }) => {
  if (book !== openBook || index !== entries.length) return;
  library.get(book).push(page);
  addPage(page, true);
  renderAlbum();
  toLastPage();
  play("pass");
});
function renderAlbum() {
  const { album, host, you, players } = state;
  if (!album) return;
  const isLast = album.shown === album.pages;
  $("next").hidden = you !== host;
  setText($("next"), !isLast ? t.nextPage : album.book + 1 < album.books ? t.nextBook : t.toEnd);
  $("save").hidden = !isLast;
  setText($("save"), t.save);
  setText($("page"), t.page(album.shown, album.pages));
  setText($("count"), you === host ? "" : t.turns(players.find(({ id }) => id === host)?.name ?? t.somebody));
  if (album.book !== openBook) return;
  entries.forEach(({ like, count }, i) => {
    if (!like) return;
    const likes = album.likes[i] ?? 0;
    setText(count, likes || "");
    like.setAttribute("aria-pressed", Boolean(album.liked[i]));
    like.title = like.disabled ? t.likes(likes) : t.like;
    like.setAttribute("aria-label", `${t.like}, ${t.likes(likes)}`);
  });
}
$("next").addEventListener("click", () => state.album && socket.emit("next", state.album.book, state.album.shown));

function saveBook(book) {
  const pages = library.get(book);
  const { author } = pages[0];
  savePicture(author ? t.owner(author.name) : t.book(book + 1, library.size), pages.map((page) => ({
    name: page.author?.name ?? t.somebody,
    ...(page.kind === "drawing" && !page.empty ? { ops: page.strokes.flatMap(steps) } : { text: page.empty ? t.empty : page.text }),
  })));
}
$("save").addEventListener("click", () => saveBook(openBook));

socket.on("best", ({ drawing: picture, sentence }) => {
  const by = ({ author, likes }) => el("div", "by", bust(author.avatar), el("div", "", el("b", "", author.name), el("small", "", t.likes(likes))));
  const cards = [];
  const canvas = paper();
  if (picture) cards.push(el("section", "", el("h2", "", t.bestDrawing), canvas, by(picture)));
  if (sentence) cards.push(el("section", "", el("h2", "", t.bestSentence), el("blockquote", "", sentence.text), by(sentence)));
  const links = [...library].map(([book, pages]) => {
    const link = button("link", pages[0].author?.name ?? t.book(book + 1, library.size));
    link.addEventListener("click", () => saveBook(book));
    return link;
  });
  $("end").replaceChildren(
    cards.length ? el("div", "best", ...cards) : el("p", "quiet", t.noneText),
    ...(links.length ? [el("div", "keep", el("span", "quiet", t.saveOne), ...links)] : []));
  if (picture) replay(canvas, picture.strokes);
  setText($("label"), "");
  setText($("page"), "");
  setText($("prompt"), cards.length ? t.favourites : t.none);
});

// --- State ---
let language;
function translate() {
  if (language === state.language) return;
  language = state.language;
  t = TEXT[language];
  document.documentElement.lang = language;
  const name = (element, text) => {
    element.title = text;
    element.setAttribute("aria-label", text);
  };
  $("colors").setAttribute("aria-label", t.colors);
  $("sizes").setAttribute("aria-label", t.sizes);
  $("crowd").setAttribute("aria-label", t.players);
  [...$("colors").children].forEach((one, i) => one.setAttribute("aria-label", t.color(i + 1)));
  [...$("sizes").children].forEach((one, i) => name(one, `${t.size(i + 1)} (${i + 1})`));
  TOOLS.forEach(([tool, key], i) => name($("tools").children[i], `${t.tools[tool]} (${key})`));
  name($("idea"), t.idea);
  renderSound();
}
socket.on("state", (next) => {
  const old = state;
  state = next;
  clockOffset = next.now - Date.now();
  const { phase, task, step } = state;
  const making = phase !== "album" && phase !== "end";
  translate();
  document.body.className = ["sketchphone", ...(making ? ["making", phase] : []), making && !task && "watch", task?.done && "finished", canDraw() && "can-draw"].filter(Boolean).join(" ");
  $("desk").hidden = $("crowd").hidden = !making;
  $("album").hidden = phase !== "album";
  $("foot").hidden = phase === "end";
  $("end").hidden = phase !== "end";
  $("done").hidden = !task;
  if (phase !== "end") renderPrompt();
  if (making) {
    setText($("page"), t.page(step + 1, state.steps));
    renderCrowd();
    renderTask(old);
  }
  renderAlbum();
  if (old && old.phase !== phase && phase === "end") play("win");
  connectedAgain = false;
});
socket.on("canvas", ({ step, strokes: saved }) => {
  if (step !== workStep) return;
  // After a lost connection this page knows best what was drawn.
  if (strokes.length) return sendAgain();
  strokes = saved;
  used = saved.reduce((sum, stroke) => sum + stroke.length + 4, 0);
  board.set(saved.flatMap(steps));
});
socket.on("source", ({ step, strokes: seen }) => step === workStep && board.set(seen.flatMap(steps)));

function renderSound() {
  $("sound").replaceChildren(icon(ICONS[soundOn() ? "loud" : "mute"]));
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
  connectedAgain = true;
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
