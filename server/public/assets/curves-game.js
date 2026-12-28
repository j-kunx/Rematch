import { bust } from "./character.js";
import { Clock, FLAG, Track } from "./curves-motion.js";
import { drawing, icon } from "./drawing.js";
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
const LOUD = '<path d="M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>';
const MUTE = '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>';

// The first ten are the characters' skins, but stronger. The server decides who has which.
const COLORS = [
  "#97df34", "#45b4ff", "#b48cff", "#ffd21f", "#ff86c3", "#2fe0b0", "#ff8a2b", "#fff1d6", "#9aa5bd", "#bd7746",
  "#ff4040", "#4668ff", "#24a848", "#dc35dc", "#1298a8", "#c9265f", "#87981a", "#8446d6", "#ffb3a1", "#cdf7ad",
  "#b5e5ff", "#96666a", "#cfae5a", "#5c82a8",
];
const TEAM_COLORS = ["#ff5a45", "#4d9bff", "#ffd04d", "#5fd068"];
const TEAM_NAMES = ["Red", "Blue", "Yellow", "Green"];
/** Teammates get lighter (above 0) and darker shades. */
const SHADES = [0, 0.45, -0.35, 0.25, -0.2, 0.6];
const mix = (color, shade) => {
  const to = shade > 0 ? 255 : 0;
  const parts = [1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) * (1 - Math.abs(shade)) + to * Math.abs(shade)));
  return `rgb(${parts})`;
};

/** Who an item is for. The shape says the same as the colour. */
const SCOPES = {
  Self: { color: "#3a9544", text: "For whoever gets it", shape: "M12 0a12 12 0 1 0 0 24 12 12 0 1 0 0-24z" },
  Others: { color: "#d23a22", text: "For everyone else", shape: "M4 0h16q4 0 4 4v16q0 4-4 4H4q-4 0-4-4V4q0-4 4-4z" },
  All: { color: "#3577d4", text: "For all", shape: "M12-1.500 23.700 5.250v13.500L12 25.500.300 18.750V5.250z" },
};
const ICONS = {
  fast: "M6 6l6 6-6 6M13 6l6 6-6 6",
  slow: "M11 6l-6 6 6 6M18 6l-6 6 6 6",
  thin: "M5 12h14M12 3v5.500M12 15.500V21M9.500 6.500 12 9l2.500-2.500M9.500 17.500 12 15l2.500 2.500",
  thick: "M5 9h14M5 12h14M5 15h14",
  sharp: "M7 19V8h10M13.500 4.500 17 8l-3.500 3.500",
  reverse: "M5 8.500h13M14.500 5 18 8.500 14.500 12M19 15.500H6M9.500 12 6 15.500 9.500 19",
  walls: "M12 3.500v3.500M12 17v3.500M4.500 12h14M15 8.500l3.500 3.500-3.500 3.500",
  fly: "M4 12 20 5l-5 15-4-6zM20 5l-9 9",
  gaps: "M3.500 12h3M10.500 12h3M17.500 12h3",
  clear: "M6 6l12 12M18 6 6 18",
};
const EFFECTS = {
  fast: "faster", slow: "slower", thin: "thinner", thick: "thicker", sharp: "only right-angle turns", reverse: "reversed controls",
  walls: "no walls", fly: "flying", gaps: "more gaps",
};
const partsOf = (kind) => /^([a-z]+)(\w+)$/.exec(kind).slice(1);
const symbols = new Map();
/** The shape and the icon of an item. */
function symbolOf(kind) {
  const [what, scope] = partsOf(kind);
  if (!symbols.has(kind)) symbols.set(kind, { color: SCOPES[scope].color, shape: new Path2D(SCOPES[scope].shape), icon: new Path2D(ICONS[what]) });
  return symbols.get(kind);
}

const socket = io({ path: "/curves/socket.io", transports: ["websocket"] });
let state;
let track;
let mine = -1; // My place among the lines, or -1 when watching
let frame = 0; // The newest message about the field
let colors = [];
let names = [];
const nameOf = (id) => state?.players.find((player) => player.id === id)?.name ?? "Somebody";

// --- Time ---
// Lines are drawn where they are on the server right now. My own is drawn a little further ahead: at the time when
// steering that I send now arrives there. So it turns the moment I press, and the server turns it at the same place.
const clock = new Clock();
let lead = 4;
let leads = [];
const pings = new Map();
let pingId = Math.floor(Math.random() * 1e8);
function ping() {
  if (!socket.connected || !track) return;
  pings.set(++pingId, { at: clock.at(performance.now()), field: track.field });
  pings.delete(pingId - 20);
  socket.emit("ping", pingId, frame);
}
setInterval(ping, 500);
socket.on("pong", ([id, tick]) => {
  const sent = pings.get(id);
  pings.delete(id);
  if (!sent || sent.field !== track.field || state?.phase !== "round") return;
  leads = [...leads.slice(-7), tick - sent.at];
});
const goalLead = () => (leads.length ? Math.min(30, Math.max(1, Math.max(...leads) + 1)) : 4);
const now = () => clock.at(performance.now());
const others = () => Math.min(now(), track.tick + 10);
const ahead = () => Math.min(now() + lead, track.tick + 45);

// --- Steering ---
let turn = 0;
let steerId = Math.floor(Math.random() * 1e8);
/** Steering that the server has not confirmed yet. */
let pending = [];
/** Where my line is drawn beside its real place after a wrong guess. Shrinks to nothing. */
let off = { x: 0, y: 0 };
const held = new Map(); // What is pressed right now, the newest last
const isIn = () => mine >= 0 && track?.lines[mine].alive && state?.phase === "round";

function turnNow() {
  const next = [...held.values()].at(-1) ?? 0;
  if (next === turn || !isIn()) return;
  turn = next;
  const tick = Math.ceil(ahead());
  pending.push({ turn, tick, id: ++steerId });
  socket.emit("steer", turn, tick, steerId);
}
const KEYS = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 };
addEventListener("keydown", (event) => {
  const to = KEYS[event.code];
  if (!to || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  if (event.repeat) return;
  held.set(event.code, to);
  turnNow();
});
const letGo = (key) => {
  if (held.delete(key)) turnNow();
};
addEventListener("keyup", (event) => letGo(event.code));
function showPads() {
  const fingers = [...held].filter(([key]) => typeof key === "number").map(([, to]) => to);
  $("left").classList.toggle("down", fingers.includes(-1));
  $("right").classList.toggle("down", fingers.includes(1));
}
addEventListener("pointerdown", (event) => {
  if (event.target.closest("button")) return;
  window.focus();
  if (event.pointerType === "mouse") return;
  held.set(event.pointerId, event.clientX < innerWidth / 2 ? -1 : 1);
  showPads();
  turnNow();
});
for (const type of ["pointerup", "pointercancel"]) {
  addEventListener(type, (event) => {
    letGo(event.pointerId);
    showPads();
  });
}
addEventListener("blur", () => {
  held.clear();
  showPads();
  turnNow();
});
addEventListener("contextmenu", (event) => event.preventDefault());
$("left").append(icon('<path d="M15 5l-7 7 7 7"/>'));
$("right").append(icon('<path d="M9 5l7 7-7 7"/>'));

// --- The field ---
const trails = $("trails").getContext("2d");
const top = $("top").getContext("2d");
let scale = 1; // Canvas pixels for one unit

/** Draws the finished parts of the lines. They stay on their own canvas, so each part is drawn once. */
const pen = {
  paths: new Map(),
  segment(i, from, to, radius) {
    let path = this.paths.get(i);
    if (path && (path.radius !== radius || path.x !== from.x || path.y !== from.y)) {
      this.stroke(i, path);
      path = undefined;
    }
    if (!path) this.paths.set(i, (path = { radius, points: [[from.x, from.y]] }));
    path.points.push([to.x, to.y]);
    path.x = to.x;
    path.y = to.y;
  },
  stroke(i, { points, radius }) {
    trails.beginPath();
    for (const [x, y] of points) trails.lineTo(x, y);
    trails.strokeStyle = colors[i];
    trails.lineWidth = radius * 2;
    trails.stroke();
  },
  flush() {
    for (const [i, path] of this.paths) this.stroke(i, path);
    this.paths.clear();
  },
  crash(i, x, y) {
    this.flush();
    trails.beginPath();
    trails.moveTo(x - 5, y - 5);
    trails.lineTo(x + 5, y + 5);
    trails.moveTo(x + 5, y - 5);
    trails.lineTo(x - 5, y + 5);
    for (const [color, width] of [["#1a1b1f", 6], [colors[i], 2.5]]) {
      trails.strokeStyle = color;
      trails.lineWidth = width;
      trails.stroke();
    }
  },
  clear() {
    this.paths.clear();
    trails.clearRect(0, 0, 1e4, 1e4);
  },
};

function redraw() {
  if (!track) return;
  pen.clear();
  track.replay(pen);
  pen.flush();
}
/** Makes the field as large as its place allows. */
function fit() {
  if (!track) return;
  const { width, height } = track.field;
  const { clientWidth, clientHeight } = $("stage");
  const size = Math.min(clientWidth / width, clientHeight / height);
  $("field").style.width = `${Math.floor(width * size)}px`;
  $("field").style.height = `${Math.floor(height * size)}px`;
  scale = (($("trails").clientWidth || 1) * Math.min(2, devicePixelRatio || 1)) / width;
  for (const context of [trails, top]) {
    context.canvas.width = Math.round(width * scale);
    context.canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.lineCap = context.lineJoin = "round";
  }
  redraw();
}
new ResizeObserver(fit).observe($("stage"));

function colorOf(player) {
  if (!player) return "#777a84";
  if (player.team === null) return COLORS[player.color];
  const place = state.players.filter(({ team }) => team === player.team).sort((a, b) => a.color - b.color).indexOf(player);
  return mix(TEAM_COLORS[player.team], SHADES[place % SHADES.length]);
}
/** Looks up everyone's colour and name. Returns whether a colour is new. */
function lookUp() {
  if (!track || !state) return false;
  const people = track.field.line.map((id) => state.players.find((player) => player.id === id));
  // The lines of people who left keep their colour.
  const next = people.map((player, i) => (player ? colorOf(player) : (colors[i] ?? colorOf())));
  const changed = String(next) !== String(colors);
  colors = next;
  names = people.map((player, i) => player?.name ?? names[i] ?? "Somebody");
  mine = track.field.line.indexOf(state.you);
  return changed;
}

function drawItem({ kind, x, y }) {
  const { color, shape, icon: lines } = symbolOf(kind);
  // A little larger on phones
  const size = Math.min(1.5, Math.max(1, (0.65 * Math.min(2, devicePixelRatio || 1)) / scale));
  top.save();
  top.translate(x, y);
  top.scale(size, size);
  top.translate(-12, -12);
  top.fillStyle = color;
  top.fill(shape);
  top.strokeStyle = "#fff";
  top.lineWidth = 2.6;
  top.stroke(lines);
  top.restore();
}
/** Rings around a line's end show how long each power-up still works. */
function drawEffects(line, time) {
  line.effects.filter(({ until }) => until > time).forEach(({ kind, from, until }, n) => {
    top.beginPath();
    top.arc(line.x, line.y, line.radius + 6 + n * 3.6, -Math.PI / 2, -Math.PI / 2 + Math.min(1, (until - time) / (until - from)) * 2 * Math.PI);
    top.strokeStyle = mix(symbolOf(kind).color, 0.3);
    top.lineWidth = 2.2;
    top.stroke();
  });
}
function drawHead(i, { line, path }, time) {
  const flies = line.flags & FLAG.fly;
  if (!(line.flags & (FLAG.gap | FLAG.fly)) && path.length > 1) {
    top.beginPath();
    for (const { x, y } of path) top.lineTo(x, y);
    top.strokeStyle = colors[i];
    top.lineWidth = line.radius * 2;
    top.stroke();
  }
  // Blinks shortly before it lands
  const landing = flies && Math.max(...line.effects.filter(({ kind }) => kind === "flySelf").map(({ until }) => until)) - time < 45;
  top.beginPath();
  top.arc(line.x, line.y, line.radius + (flies ? 3 : 1), 0, 2 * Math.PI);
  top.fillStyle = landing && Math.floor(time / 6) % 2 ? "#fff" : colors[i];
  top.fill();
  top.beginPath();
  top.arc(line.x, line.y, line.radius * 0.5, 0, 2 * Math.PI);
  top.fillStyle = flies ? "#1a1b1f" : "#fff";
  top.fill();
  drawEffects(line, time);
}
/** In the countdown: who is where, and where they are heading. */
function drawStart(i) {
  const { x, y, angle } = track.lines[i];
  // On small screens as large as on others
  const unit = Math.max(1, (0.8 * Math.min(2, devicePixelRatio || 1)) / scale);
  top.save();
  top.translate(x, y);
  top.scale(unit, unit);
  top.save();
  top.rotate(angle);
  top.beginPath();
  top.moveTo(8, 0);
  top.lineTo(30, 0);
  top.moveTo(23, -6);
  top.lineTo(30, 0);
  top.lineTo(23, 6);
  top.strokeStyle = colors[i];
  top.lineWidth = 3.5;
  top.stroke();
  top.restore();
  if (i === mine) {
    top.beginPath();
    top.arc(0, 0, 12, 0, 2 * Math.PI);
    top.strokeStyle = "#fff";
    top.lineWidth = 2.5;
    top.stroke();
  }
  // On phones there is no room for the names of a crowd.
  if (i !== mine && track.lines.length > 10 && unit > 1.4) return top.restore();
  // The name goes where the arrow is not, and stays inside the field
  const text = i === mine ? "You" : names[i].length > 14 ? `${names[i].slice(0, 13)}…` : names[i];
  top.font = "700 15px Schibsted, sans-serif";
  top.textAlign = "center";
  top.textBaseline = "middle";
  const half = top.measureText(text).width / 2 + 4;
  const left = Math.max(half - x / unit, Math.min((track.field.width - x) / unit - half, 0));
  const down = Math.sin(angle) > 0 ? -23 : 24;
  top.lineWidth = 4;
  top.strokeStyle = "#1a1b1f";
  top.strokeText(text, left, down);
  top.fillStyle = i === mine ? "#fff" : colors[i];
  top.fillText(text, left, down);
  top.restore();
}

let shownCount = "";
function countDown(time) {
  const left = state.phase === "round" && time < 0 ? String(Math.min(3, Math.ceil(-time / 60))) : "";
  if (left === shownCount) return;
  if (state.phase === "round") play(left ? "tick" : "start");
  shownCount = left;
  setText($("count"), left);
  renderBanner();
}

let last = 0;
function draw(at) {
  requestAnimationFrame(draw);
  if (!track || !state) return;
  const passed = Math.min(100, at - last);
  last = at;
  for (const axis of ["x", "y"]) off[axis] *= Math.exp(-passed / 60);
  pen.flush();
  top.clearRect(0, 0, track.field.width, track.field.height);
  const live = state.phase === "round";
  const time = live ? others() : track.tick;
  countDown(live ? now() : track.tick);
  for (const item of track.items.values()) drawItem(item);
  track.lines.forEach((line, i) => {
    if (!line.alive) return;
    if (time < 0) drawStart(i);
    if (i !== mine || !live) return drawHead(i, track.ahead(i, time), time);
    const guess = track.ahead(i, ahead(), pending);
    guess.path.forEach((point, n) => {
      const part = n / (guess.path.length - 1 || 1);
      point.x += off.x * part;
      point.y += off.y * part;
    });
    guess.line.x += off.x;
    guess.line.y += off.y;
    drawHead(i, guess, time);
  });
  // The border opens while I can go through it, or anyone if I am out
  const seen = isIn() ? [track.lines[mine]] : track.lines.filter(({ alive }) => alive);
  $("field").classList.toggle("open", seen.some(({ flags }) => flags & FLAG.wrap));
}
requestAnimationFrame(draw);

// --- What happens on the field ---
function news(text) {
  setText($("news"), text);
}
function onEvent([type, , ...rest]) {
  if (type === "pick") {
    const [, i, kind] = rest;
    const [what, scope] = partsOf(kind);
    news(what === "clear" ? `${names[i]} cleared the field` : `${scope === "Self" ? names[i] : scope === "All" ? "Everyone" : `Everyone but ${names[i]}`}: ${EFFECTS[what]}`);
    play("pass");
  } else if (type === "crash") {
    const [i, , , by] = rest;
    news(by === -2 ? `${names[i]} left` : `${names[i]} crashed into ${by === -1 ? "the wall" : by === i ? "their own line" : names[by]}`);
    play(i === mine ? "bang" : "out");
  } else if (type === "line" && rest[0] === mine) {
    const known = pending.findIndex(({ id }) => id === rest[8]);
    if (known >= 0) pending = pending.slice(known + 1);
  }
}
socket.on("round", (field) => {
  frame = field.frame;
  colors = [];
  names = [];
  pending = [];
  off = { x: 0, y: 0 };
  let ready = false; // No news about what is long past
  track = new Track(field, pen, (event) => ready && onEvent(event));
  ready = true;
  clock.reset(performance.now(), field.tick);
  $("field").hidden = false;
  news("");
  lookUp();
  fit();
  turn = track.lines[mine]?.turn ?? 0;
  turnNow();
  ping();
});
socket.on("frame", ([number, tick, events]) => {
  if (!track) return;
  frame = number;
  const time = ahead();
  const guess = () => track.ahead(mine, time, pending).line;
  const before = isIn() && time > 0 ? guess() : undefined;
  track.receive(tick, events);
  clock.hear(performance.now(), tick);
  // In small steps, so that nobody notices the change
  const change = goalLead() - lead;
  lead += tick < 0 ? change : Math.min(0.2, Math.max(-0.2, change));
  // Steering that never arrived, for example because the connection broke
  pending = pending.filter((one) => one.tick > track.tick - 60);
  if (!before || !isIn()) return;
  const after = guess();
  const [x, y] = [before.x - after.x, before.y - after.y];
  if (Math.hypot(x, y) < 40) off = { x: off.x + x, y: off.y + y };
});

// --- Points ---
const rows = new Map();
function rowOf(player) {
  let row = rows.get(player.id);
  if (!row) {
    row = { line: el("i", "line"), face: el("span", "face"), name: el("b", "name"), gained: el("span", "gained"), score: el("span", "score") };
    row.item = el("li", "", row.line, row.face, row.name, row.gained, row.score);
    rows.set(player.id, row);
  }
  if (row.avatar !== String(player.avatar)) {
    row.avatar = String(player.avatar);
    row.face.replaceChildren(bust(player.avatar));
  }
  row.line.style.background = colorOf(player);
  setText(row.name, player.name);
  setText(row.gained, player.gained ? `+${player.gained}` : "");
  setText(row.score, player.score);
  row.item.classList.toggle("you", player.id === state.you);
  row.item.classList.toggle("out", !player.alive && state.phase === "round");
  row.item.classList.toggle("away", !player.online);
  row.item.title = !player.online ? "Away" : !player.plays ? "Joins in the next round" : "";
  return row.item;
}
const byScore = (a, b) => b.score - a.score || a.color - b.color;
/** Players in the order of their points, in teams under the points of their team. */
function ranking(makeRow) {
  if (!state.teams) return [...state.players].sort(byScore).map(makeRow);
  return state.scores
    .map((score, team) => ({ score, team, players: state.players.filter((player) => player.team === team) }))
    .filter(({ players, score }) => players.length || score)
    .sort((a, b) => b.score - a.score)
    .flatMap(({ score, team, players }) => {
      const head = el("li", "side", el("b", "", TEAM_NAMES[team]), el("span", "score", String(score)));
      head.style.color = TEAM_COLORS[team];
      return [head, ...players.sort(byScore).map(makeRow)];
    });
}
function renderPlayers() {
  for (const id of rows.keys()) if (!state.players.some((player) => player.id === id)) rows.delete(id);
  const list = $("players");
  list.classList.toggle("many", state.players.length > 10);
  const items = ranking(rowOf);
  if (items.length !== list.children.length || items.some((item, i) => list.children[i] !== item)) list.replaceChildren(...items);
}

const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? ""));
/** The names of these people, or of their teams. */
function sideOf(ids) {
  const players = state.players.filter(({ id }) => ids.includes(id));
  if (state.teams && players.length) return listed([...new Set(players.map(({ team }) => team))].map((team) => `Team ${TEAM_NAMES[team]}`));
  return listed(ids.map(nameOf));
}
/** A headline and a hint on the field. */
function renderBanner() {
  const { phase, survivors, players, you, round } = state;
  const me = players.find(({ id }) => id === you);
  let headline = "";
  let hint = "";
  if (phase === "scores") {
    headline = survivors.length ? `${sideOf(survivors)} survived` : "Nobody survived";
    const best = [...(state.teams ? state.scores : players.map(({ score }) => score))].sort((a, b) => b - a);
    if (best[0] >= state.target && best[0] - best[1] < 2) hint = "A lead of 2 points wins";
  } else if (phase === "round" && me && !me.plays) hint = "You join in the next round";
  else if (phase === "round" && round === 1 && shownCount) hint = matchMedia("(pointer: coarse)").matches ? "Hold the left or right side to steer" : "Steer with the arrow keys or A and D";
  const banner = $("banner");
  banner.hidden = !headline && !hint;
  banner.classList.toggle("low", !headline);
  if (banner.dataset.text === headline + hint) return;
  banner.dataset.text = headline + hint;
  banner.replaceChildren(...(headline ? [el("strong", "", headline)] : []), ...(hint ? [el("span", "", hint)] : []));
}
function renderEnd() {
  const { phase, winners, players } = state;
  $("overlay").hidden = phase !== "end";
  if (phase !== "end") return;
  const best = players.filter(({ id }) => winners.includes(id));
  const list = ranking((player) => {
    const item = rowOf(player).cloneNode(true);
    item.querySelector(".gained").remove();
    return item;
  });
  $("overlay").replaceChildren(
    el("div", "portraits", ...best.slice(0, 5).map(({ avatar }) => bust(avatar))),
    el("h1", "", best.length ? `${sideOf(winners)} ${winners.length > 1 && !state.teams ? "win" : "wins"}!` : "Nobody wins"),
    el("p", "", best.length === 1 && !state.teams ? `${best[0].wins} ${best[0].wins === 1 ? "win" : "wins"} in this room` : ""),
    el("div", players.length > 10 ? "final many" : "final", el("ol", "", ...list)));
}

let shownPhase;
socket.on("state", (next) => {
  state = next;
  if (lookUp()) redraw();
  setText($("round"), `Round ${state.round}`);
  setText($("target"), `First to ${state.target}, 2 ahead`);
  $("legend").hidden = !state.powerups;
  renderPlayers();
  renderBanner();
  renderEnd();
  if (shownPhase && shownPhase !== state.phase && state.phase === "end") play("win");
  shownPhase = state.phase;
  turnNow();
});

$("legend").append(...Object.values(SCOPES).map(({ color, text, shape }) =>
  el("li", "", drawing("-1 -2 26 28", `<path d="${shape}" fill="${color}"/>`), text)));

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
  $("sound").title = soundOn() ? "Turn sound off" : "Turn sound on";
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
