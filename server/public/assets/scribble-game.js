import { api } from "./api.js";
import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { at, BONE, BONE_DARK, box, burst, curve, dot, pencil, rays, shape, STEEL, SUN, TONES } from "./scene-parts.js";
import { COLORS, createCanvas, HEIGHT, WIDTH } from "./scribble-canvas.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";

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
const ICONS = {
  undo: '<path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/>',
  loud: '<path d="M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  mute: '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>',
  pencil: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>',
};

// Things you can hold are flat shapes with a dark side. Signs, like undo and sound, stay lines.
const TRIM = "#d99a12";
const thumb = box(2, 10.5, 5, 11, SUN, 1.2) + shape("M8.5 11 12.5 2.5c2.5 0 3.5 1.6 3.2 3.6L15 9.5h5a2 2 0 0 1 2 2.5l-1.9 7.3a2.3 2.3 0 0 1-2.2 1.7H8.5z", BONE) + shape("M8.5 17.5h12.1l-.5 1.8a2.3 2.3 0 0 1-2.2 1.7H8.5z", BONE_DARK);
const TOOLS = {
  brush: `<g transform="rotate(45 12 12)">${box(9.5, -2.5, 5, 13, SUN, 2) + box(12.2, -1.5, 2.3, 12, TRIM, 1) + box(8.7, 10, 6.6, 4, STEEL) + shape("M8.7 14h6.6c.8 4-1 6.5-3.3 10-2.3-3.5-4.1-6-3.3-10z", BONE) + shape("M12.5 14h2.8c.8 4-1 6.5-3.3 10 .8-3.5 1-6 .5-10z", BONE_DARK)}</g>`,
  // A tipped pail with its handle up, and paint running out over the rim
  fill: `<g transform="rotate(24 11 13)">${curve("M4 9.5C4 0 18 0 18 9.5", STEEL, 1.9) + shape("M3 9.5h16L17.3 21.3q-6.3 2-12.6 0z", BONE) + shape("M12.5 9.5H19L17.3 21.3q-2.4.8-4.8 1z", BONE_DARK)}<ellipse cx="11" cy="9.5" rx="7" ry="2.3" fill="#141140" stroke="${BONE}" stroke-width="1.9"/></g>${shape("M20.8 13.5s2.4 3.6 2.4 5.6a2.4 2.4 0 0 1-4.8 0c0-2 2.4-5.6 2.4-5.6z", SUN)}`,
  clear: box(8.5, 1.5, 7, 4, STEEL, 1.2) + box(3, 4, 18, 3.6, BONE, 1.2) + shape("M4.8 9h14.4l-1.2 13.5H6z", BONE) + shape("M13 9h6.2L18 22.5h-5z", BONE_DARK),
  like: thumb,
  dislike: `<g transform="rotate(180 12 12)">${thumb}</g>`,
};
const toolIcon = (name) => (TOOLS[name] ? drawing("0 0 24 24", TOOLS[name]) : icon(ICONS[name]));

// --- Pictures behind the words, 800 by 600 like the board. They keep the middle free. ---
const [GROUND, LIGHT] = TONES.scribble;
const LOOPS = "M-60 440C60 300 150 330 140 430S40 540 110 380 300 420 330 500 270 610 370 480 520 440 606 520";
const SCENES = {
  round: () => curve(LOOPS, GROUND, 26) + at(606, 520, 42, pencil(), 1.5) + at(110, 110, 0, burst(52, 9, 0.5, SUN)) + dot(690, 90, 26, LIGHT),
  end: () => rays(400, 330, 12, "#2a2573") + at(70, 540, -28, pencil(SUN, TRIM), 1.2) + at(730, 540, 28, pencil(), 1.2),
};
function picture(name) {
  const svg = drawing("0 0 800 600", SCENES[name]());
  svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
  return el("div", "art", svg);
}

const socket = io({ path: "/scribble/socket.io", transports: ["websocket"] });
const canvas = createCanvas($("canvas"));
let state;
let clockOffset = 0;
const isDrawer = () => state?.phase === "drawing" && state.drawer === state.you;
const nameOf = (id) => state.players.find((player) => player.id === id)?.name ?? "Somebody";

// --- Drawing ---
const SIZES = [4, 10, 20, 32, 40];
const SEND_EVERY = 40;
const MOST_AT_ONCE = 250;
let tool = "brush";
let size = 10;
let colors = [13, 0]; // Left and right mouse button
let queue = [];
let sendTimer;
let stroke; // The colour and last point while a line is being drawn

function flush() {
  clearTimeout(sendTimer);
  sendTimer = undefined;
  while (queue.length) socket.emit("draw", queue.splice(0, MOST_AT_ONCE));
}
function draw(...ops) {
  canvas.add(ops);
  queue.push(...ops);
  sendTimer ??= setTimeout(flush, SEND_EVERY);
}
const point = (event) => {
  const box = $("canvas").getBoundingClientRect();
  const at = (value, start, length, max) => Math.max(-1000, Math.min(max + 1000, Math.floor(((value - start) / length) * max)));
  return [at(event.clientX, box.left, box.width, WIDTH), at(event.clientY, box.top, box.height, HEIGHT)];
};
function endStroke() {
  stroke = undefined;
}
$("canvas").addEventListener("pointerdown", (event) => {
  if (!isDrawer() || stroke || (event.button !== 0 && event.button !== 2)) return;
  event.preventDefault();
  const color = colors[event.button === 2 ? 1 : 0];
  const [x, y] = point(event);
  if (tool === "fill") return draw([0], [2, color, x, y]);
  $("canvas").setPointerCapture(event.pointerId);
  stroke = { color, x, y, pointer: event.pointerId };
  draw([0], [1, color, size, x, y, x, y]);
});
$("canvas").addEventListener("pointermove", (event) => {
  moveCursor(event);
  if (!stroke || event.pointerId !== stroke.pointer) return;
  if (!isDrawer()) return endStroke();
  const events = event.getCoalescedEvents?.() ?? [];
  for (const step of events.length ? events : [event]) {
    const [x, y] = point(step);
    if (x === stroke.x && y === stroke.y) continue;
    draw([1, stroke.color, size, stroke.x, stroke.y, x, y]);
    Object.assign(stroke, { x, y });
  }
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) $("canvas").addEventListener(type, endStroke);
$("canvas").addEventListener("contextmenu", (event) => event.preventDefault());
$("canvas").addEventListener("wheel", (event) => {
  if (!isDrawer()) return;
  event.preventDefault();
  setSize(Math.max(4, Math.min(40, size - Math.sign(event.deltaY) * 2)));
  moveCursor(event);
}, { passive: false });

function moveCursor(event) {
  const cursor = $("cursor");
  cursor.hidden = !isDrawer() || tool !== "brush" || event.pointerType === "touch";
  if (cursor.hidden) return;
  const box = $("canvas").getBoundingClientRect();
  const width = Math.max(4, (size / WIDTH) * box.width);
  Object.assign(cursor.style, { width: `${width}px`, height: `${width}px`, left: `${event.clientX - box.left}px`, top: `${event.clientY - box.top}px` });
}
$("canvas").addEventListener("pointerleave", () => ($("cursor").hidden = true));

// --- Toolbox ---
function setTool(name) {
  tool = name;
  for (const button of $("tools").children) if (button.dataset.tool) button.setAttribute("aria-pressed", button.dataset.tool === name);
  $("canvas").classList.toggle("filling", name === "fill");
  if (name === "fill") $("cursor").hidden = true;
}
function setSize(value) {
  size = value;
  const nearest = SIZES.reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a));
  for (const button of $("sizes").children) button.setAttribute("aria-pressed", Number(button.dataset.size) === nearest);
}
function setColors(left, right) {
  colors = [left, right];
  [...$("swatch").children].forEach((part, i) => (part.style.background = COLORS[colors[i]]));
}
function undo() {
  if (!isDrawer() || stroke || canvas.empty) return;
  flush();
  canvas.undo();
  socket.emit("undo");
}
function clear() {
  if (isDrawer() && !stroke && !canvas.empty) draw([0], [3]);
}
COLORS.forEach((color, i) => {
  const button = el("button");
  button.type = "button";
  button.style.background = color;
  button.setAttribute("aria-label", `Colour ${color}`);
  button.addEventListener("click", () => setColors(i, colors[1]));
  button.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    setColors(colors[0], i);
  });
  $("colors").append(button);
});
SIZES.forEach((value, i) => {
  const dot = el("span");
  dot.style.width = dot.style.height = `${4 + value * 0.5}px`;
  const button = el("button", "key", dot);
  button.type = "button";
  button.dataset.size = value;
  button.title = `Size ${i + 1} (${i + 1})`;
  button.addEventListener("click", () => setSize(value));
  $("sizes").append(button);
});
for (const [name, label, key, action] of [
  ["brush", "Brush", "B", () => setTool("brush")], ["fill", "Fill", "F", () => setTool("fill")],
  ["undo", "Undo", "U", undo], ["clear", "Clear", "C", clear],
]) {
  const button = el("button", "key", toolIcon(name));
  button.type = "button";
  button.title = `${label} (${key})`;
  button.setAttribute("aria-label", label);
  if (action !== undo && action !== clear) button.dataset.tool = name;
  button.addEventListener("click", action);
  $("tools").append(button);
}
const swap = () => setColors(colors[1], colors[0]);
$("swatch").addEventListener("click", swap);
setTool(tool);
setSize(size);
setColors(...colors);

const SHORTCUTS = { b: () => setTool("brush"), f: () => setTool("fill"), u: undo, c: clear, s: swap };
document.addEventListener("keydown", (event) => {
  if (event.target === $("text") || $("player").open || event.altKey) return;
  const key = event.key.toLowerCase();
  if (isDrawer()) {
    if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault();
      return undo();
    }
    if (event.ctrlKey || event.metaKey) return;
    if (SHORTCUTS[key]) return SHORTCUTS[key]();
    if (SIZES[key - 1]) return setSize(SIZES[key - 1]);
  } else if (key.length === 1 && key !== " " && !event.ctrlKey && !event.metaKey) {
    $("text").focus(); // Typing always goes into the guess
  }
});

// --- Chat ---
const muted = new Set();
function addLine({ kind, id, name, text }) {
  if (muted.has(id) && (kind === "chat" || kind === "secret")) return;
  const list = $("chat");
  const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  const spoken = kind === "chat" || kind === "secret";
  const line = el("li", "", ...(spoken ? [el("b", "", `${name}: `)] : []), text);
  line.dataset.kind = kind;
  list.append(line);
  while (list.children.length > 200) list.firstChild.remove();
  if (atEnd) list.scrollTop = list.scrollHeight;
  if (spoken) showBubble(id, text);
  if (kind === "guessed") play(id === state?.you ? "right" : "guessed");
  if (kind === "join" || kind === "leave") play(kind);
}
$("guess").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (text) socket.emit("chat", text);
  $("text").value = "";
  setText($("count"), "");
  $("chat").scrollTop = $("chat").scrollHeight;
});
$("text").addEventListener("input", () => setText($("count"), $("text").value.length || ""));

// --- Players ---
const rows = new Map();
function renderPlayers() {
  for (const [id, row] of rows) {
    if (state.players.some((player) => player.id === id)) continue;
    row.item.remove();
    rows.delete(id);
  }
  state.players.forEach((player, i) => {
    let row = rows.get(player.id);
    if (!row) {
      row = { face: el("span", "face"), rank: el("span", "rank"), name: el("b"), score: el("small") };
      row.button = el("button", "", row.rank, el("span", "who", row.name, row.score), row.face);
      row.button.type = "button";
      row.button.addEventListener("click", () => showPlayer(player.id));
      row.item = el("li", "", row.button);
      rows.set(player.id, row);
    }
    if (row.avatar !== String(player.avatar)) {
      row.avatar = String(player.avatar);
      row.face.replaceChildren(bust(player.avatar));
    }
    const you = player.id === state.you;
    setText(row.rank, `#${player.rank}`);
    setText(row.name, player.name);
    setText(row.score, `${player.score} points`);
    row.item.classList.toggle("you", you);
    if (you) row.button.setAttribute("aria-label", `You, ${player.name}, rank ${player.rank}, ${player.score} points`);
    row.button.disabled = you;
    row.item.classList.toggle("guessed", player.guessed);
    row.item.classList.toggle("away", !player.online);
    const drawing = player.id === state.drawer && (state.phase === "drawing" || state.phase === "choosing");
    if (drawing !== Boolean(row.pencil)) {
      row.pencil?.remove();
      row.pencil = drawing ? el("span", "edit", icon(ICONS.pencil)) : undefined;
      if (drawing) row.face.after(row.pencil);
    }
    const list = $("players");
    if (list.children[i] !== row.item) list.insertBefore(row.item, list.children[i] ?? null);
  });
}
function showBubble(id, text) {
  const row = rows.get(id);
  if (!row) return;
  row.bubble?.remove();
  const bubble = (row.bubble = el("span", "bubble", text));
  bubble.setAttribute("aria-hidden", "true");
  const box = row.button.getBoundingClientRect();
  bubble.style.left = `${box.right - 6}px`;
  bubble.style.top = `${box.top + box.height / 2}px`;
  document.body.append(bubble);
  setTimeout(() => bubble.remove(), 2500);
}

let openPlayer;
function showPlayer(id) {
  const player = state.players.find((one) => one.id === id);
  if (!player) return;
  openPlayer = id;
  $("player-face").replaceChildren(bust(player.avatar));
  setText($("player-name"), player.name);
  const isHost = state.you === state.host;
  $("player-kick").hidden = !isHost;
  $("player-vote").hidden = isHost || id === state.host;
  setText($("player-mute"), muted.has(id) ? "Show messages" : "Hide messages");
  $("player").returnValue = "";
  $("player").showModal();
}
$("player").addEventListener("close", async () => {
  const action = $("player").returnValue;
  if (action === "votekick") socket.emit("votekick", openPlayer);
  if (action === "mute" && !muted.delete(openPlayer)) muted.add(openPlayer);
  if (action !== "kick") return;
  try {
    // The room around this frame knows its code.
    await api(`rooms/${parent.location.pathname.split("/")[2]}/kick`, { id: openPlayer });
  } catch (error) {
    setText($("error"), error.message);
    setTimeout(() => setText($("error"), ""), 5000);
  }
});

// --- Word, clock and overlays ---
let wordShown;
function renderWord() {
  const { phase, word, mask, mode } = state;
  const knows = word !== undefined;
  let label = "";
  if (phase === "drawing") label = isDrawer() ? "Draw this" : knows ? "You guessed it" : "Guess this";
  if (phase === "choosing") label = "Waiting";
  if (phase === "reveal") label = "The word was";
  setText($("prompt-label"), label);

  const hidden = phase === "drawing" && !knows;
  const key = [phase === "drawing" || phase === "reveal", word, mask, mode].join("\n");
  if (key === wordShown) return;
  wordShown = key;
  $("word").replaceChildren();
  $("word").classList.toggle("mask", hidden);
  $("word").removeAttribute("aria-label");
  if (hidden && mask === undefined) $("word").textContent = "???";
  else if (hidden) {
    for (const part of mask.split(" ")) {
      const letters = [...part];
      const count = letters.filter((letter) => /[_\p{L}\p{N}]/u.test(letter)).length;
      $("word").append(el("span", "part", ...letters.map((letter) => el("i", letter === "_" ? "blank" : "", letter === "_" ? "" : letter)), ...(count ? [el("sup", "", String(count))] : [])));
    }
    $("word").setAttribute("role", "img");
    $("word").setAttribute("aria-label", mask.replaceAll("_", "blank "));
  } else if (phase === "drawing" || phase === "reveal") $("word").textContent = word ?? "";
}

let lastTick;
setInterval(() => {
  if (!state) return;
  const timed = state.phase === "drawing" || state.phase === "choosing";
  const left = Math.max(0, Math.ceil((state.endsAt - Date.now() - clockOffset) / 1000));
  setText($("clock"), timed ? left : 0);
  const hurry = state.phase === "drawing" && left <= 10 && left > 0;
  $("clock").classList.toggle("hurry", hurry);
  if (hurry && left !== lastTick) play("tick");
  lastTick = left;
}, 200);

const REASONS = { guessed: "Everyone guessed the word!", time: "Time is up!", left: "The drawer left." };
function podium() {
  if (!state.players.some((player) => player.score)) return [el("h1", "", "Nobody scored")];
  const best = state.players.filter((player) => player.rank <= 3).sort((a, b) => a.rank - b.rank).slice(0, 5);
  const winners = best.filter((player) => player.rank === 1).map((player) => player.name);
  const list = el("ol", "podium", ...best.map((player) => {
    const item = el("li", `place${player.rank}`, bust(player.avatar), el("b", "", player.name), el("span", "step", `#${player.rank}`, el("small", "", `${player.score} points`)));
    return item;
  }));
  return [el("h1", "", `${new Intl.ListFormat("en").format(winners)} ${winners.length > 1 ? "win" : "wins"}!`), list];
}
function overlayContent() {
  const { phase, drawer, choices, result, word, round, you } = state;
  if (phase === "round") return [picture("round"), el("h1", "", `Round ${round}`)];
  if (phase === "choosing" && drawer === you && choices) {
    const buttons = choices.map((choice, i) => {
      const button = el("button", "", choice);
      button.type = "button";
      button.addEventListener("click", () => socket.emit("choose", i));
      return button;
    });
    return [el("h1", "", "Choose a word"), el("div", "choices", ...buttons)];
  }
  if (phase === "choosing") {
    const player = state.players.find((one) => one.id === drawer);
    return [...(player ? [el("div", "portrait", bust(player.avatar))] : []), el("h1", "", `${nameOf(drawer)} is choosing a word`)];
  }
  if (phase === "reveal") {
    const points = state.players.map((player) => [player, result.points[player.id] ?? 0]).sort((a, b) => b[1] - a[1]);
    return [
      el("p", "", "The word was"), el("h1", "", word), el("p", "", REASONS[result.reason]),
      el("ul", "gains", ...points.map(([player, n]) => el("li", n ? "some" : "", el("span", "", player.name), el("b", "", n ? `+${n}` : "0")))),
    ];
  }
  if (phase === "end") return [picture("end"), ...podium()];
  return [];
}
let overlayShown;
function renderOverlay() {
  const { phase, round, drawer } = state;
  // A new turn or phase brings a new overlay. Anything else leaves it alone, so buttons keep their focus.
  const key = `${phase} ${round} ${drawer} ${state.choices?.length ?? ""}`;
  if (key === overlayShown) return;
  overlayShown = key;
  const show = phase !== "drawing";
  if (show) $("overlay").replaceChildren(...overlayContent());
  $("overlay").className = `overlay ${phase}${show ? " open" : ""}`;
  $("overlay").inert = !show;
}

let turnShown;
function render(old) {
  setText($("round"), `Round ${state.round} of ${state.rounds}`);
  renderPlayers();
  renderWord();
  renderOverlay();
  $("toolbox").hidden = !isDrawer();
  document.body.classList.toggle("drawing", isDrawer());
  if (!isDrawer()) {
    endStroke();
    queue = [];
    $("cursor").hidden = true;
  }
  const you = state.players.find((player) => player.id === state.you);
  const turn = `${state.round} ${state.drawer}`;
  const canRate = state.phase === "drawing" && !isDrawer();
  if (turnShown !== turn || !canRate) $("rate").hidden = !canRate;
  turnShown = turn;
  $("text").placeholder = isDrawer() || you?.guessed ? "Chat in secret" : "Your guess";
  if (!old || old.phase === state.phase) return;
  if (state.phase === "drawing") {
    play("start");
    if (isDrawer()) $("text").blur();
  }
  if (state.phase === "reveal") play(state.result.reason === "guessed" ? "good" : "over");
  if (state.phase === "end") play("win");
}

for (const [id, good] of [["like", true], ["dislike", false]]) {
  $(id).append(toolIcon(id));
  $(id).addEventListener("click", () => {
    socket.emit("rate", good);
    $("rate").hidden = true;
  });
}
function renderSound() {
  $("sound").replaceChildren(icon(ICONS[soundOn() ? "loud" : "mute"]));
  $("sound").title = soundOn() ? "Turn sound off" : "Turn sound on";
  $("sound").setAttribute("aria-label", $("sound").title);
}
$("sound").addEventListener("click", () => {
  toggleSound();
  renderSound();
});
renderSound();
// One loose line across the page, as in the game's banner
const page = drawing("0 0 1440 800", curve("M-80 620C80 380 260 400 240 600S60 780 190 480 560 560 620 700 480 900 700 660 1010 560 1060 700 960 900 1130 520 1360 330 1540 420", "#211c63", 44));
page.setAttribute("preserveAspectRatio", "xMidYMid slice");
$("ground").append(page);

// --- Connection ---
socket.on("state", (next) => {
  const old = state;
  state = next;
  clockOffset = next.now - Date.now();
  render(old);
});
socket.on("canvas", (ops) => {
  endStroke();
  queue = [];
  canvas.set(ops);
});
socket.on("draw", (ops) => canvas.add(ops));
socket.on("undo", () => canvas.undo());
socket.on("chat", addLine);
let offline;
let failures = 0;
socket.on("connect", () => {
  failures = 0;
  clearTimeout(offline);
  setText($("connection"), "");
});
socket.on("disconnect", () => {
  offline = setTimeout(() => setText($("connection"), "Reconnecting"), 1500);
});
socket.on("connect_error", () => {
  // A refused connection usually means the login has run out. Reloading the room shows the sign-in page.
  if (++failures === 2) fetch("/api/me").then((res) => res.status === 401 && parent.location.reload(), () => {});
});
