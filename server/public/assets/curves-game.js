import { bust } from "./character.js";
import { drawFloor, drawFood, drawSnake, placesOf } from "./curves-draw.js";
import { ANGLE, layBody, MASS, PLACE, radiusOf, sprints, step, TICK } from "./curves-rules.js";
import { icon } from "./drawing.js";
import { TEAMS } from "./lobby-parts.js";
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
const BOLT = '<path d="M13 3 5 13.500h6L10 21l9-11h-6.500z"/>';
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const COLORS = [
  "#97df34", "#45b4ff", "#ff8a2b", "#b48cff", "#ffd21f", "#ff86c3", "#2fe0b0", "#ff4040", "#fff1d6", "#9aa5bd", "#bd7746",
  "#4668ff", "#24a848", "#dc35dc", "#1298a8", "#c9265f", "#87981a", "#8446d6", "#ffb3a1", "#cdf7ad",
  "#b5e5ff", "#96666a", "#cfae5a", "#5c82a8",
];
const TEAM_COLORS = ["#ff5a45", "#4d9bff", "#ffd04d", "#5fd068"];
const FOOD = ["#ff6b5a", "#5ab4ff", "#ffd94d", "#7be07b", "#c08bff", "#ff8fd0", "#4fe3d0", "#ffa04d"];
const colorOf = (side) => (state?.teams ? TEAM_COLORS[side - 1] : COLORS[(side - 1) % COLORS.length]) ?? "#9aa5bd";

const socket = io({ path: "/curves/socket.io", transports: ["websocket"] });
let state;
let arena; // The last "arena" message
let newest = 0; // The newest tick from the server
const me = () => state?.people.find(({ id }) => id === state.you);
const inSlot = (slot) => state?.people.find((person) => person.slot === slot);
const nameOf = (slot) => inSlot(slot)?.name ?? "Somebody";

// --- Time ---
// Everyone is drawn where their head will be when steering that I send now arrives at the server. The rules say how people
// move, so only a change of direction in the last moment can be guessed wrong.
let base = 0;
let samples = [];
let lead = 3;
/** The quickest messages of the last seconds tell the server's time best. */
function hear(now, tick) {
  samples = [...samples.slice(-39), now - tick * TICK];
  base = samples.length === 1 ? samples[0] : base + (Math.min(...samples) - base) * 0.15;
}
const shownTime = () => (state?.phase === "play" ? Math.min(newest + 25, Math.max(newest, (performance.now() - base) / TICK + lead)) : newest);
let earlies = [];
/** The server tells how early my steering arrived. One tick is enough. */
function adjust(early) {
  if (early === null || state?.phase !== "play") return;
  earlies = [...earlies.slice(-29), early];
  if (early < 1) lead += Math.min(0.6, (1 - early) * 0.15);
  else if (earlies.length === 30 && Math.min(...earlies) > 2) lead -= 0.05;
  lead = Math.min(18, Math.max(0, lead));
}

// --- Steering ---
let goal; // In radians. Undefined until I steer for the first time
let sentGoal;
let sentAt = 0;
/** Steering that the server has not worked through yet. */
let pending = [];
/** What asks for a sprint right now: keys, the mouse button or fingers. */
const sprinting = new Set();
let sentSprint = 0;
let pointer; // The mouse, if it was used last
let stick; // The finger that steers: where it went down and where it is
const held = new Set();
const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };

const isSprintKey = ({ code }) => code === "Space" || code === "ShiftLeft" || code === "ShiftRight";
addEventListener("keydown", (event) => {
  if (isSprintKey(event)) {
    event.preventDefault();
    sprinting.add(event.code);
    return;
  }
  if (!KEYS[event.code] || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  held.add(event.code);
  pointer = undefined;
  steerByKeys();
});
addEventListener("keyup", (event) => {
  sprinting.delete(event.code);
  if (held.delete(event.code)) steerByKeys();
});
function steerByKeys() {
  let [x, y] = [0, 0];
  for (const code of held) {
    x += KEYS[code][0];
    y += KEYS[code][1];
  }
  if (x || y) goal = Math.atan2(y, x);
}
addEventListener("pointerdown", (event) => {
  if (event.target.closest("button, #overlay")) return;
  window.focus();
  if (event.pointerType === "mouse") {
    pointer = { x: event.clientX, y: event.clientY };
    sprinting.add(event.pointerId);
  } else if (stick) sprinting.add(event.pointerId); // The second finger
  else {
    pointer = undefined;
    stick = { id: event.pointerId, x: event.clientX, y: event.clientY, toX: event.clientX, toY: event.clientY };
  }
});
$("sprint").append(icon(BOLT));
$("sprint").addEventListener("pointerdown", (event) => sprinting.add(event.pointerId));
addEventListener("pointermove", (event) => {
  if (event.pointerType === "mouse") {
    // A bump against the table is not steering
    if (pointer || Math.hypot(event.movementX, event.movementY) > 2) pointer = { x: event.clientX, y: event.clientY };
    return;
  }
  if (stick?.id !== event.pointerId) return;
  Object.assign(stick, { toX: event.clientX, toY: event.clientY });
  const [x, y] = [stick.toX - stick.x, stick.toY - stick.y];
  const far = Math.hypot(x, y);
  if (far > 10) goal = Math.atan2(y, x);
  // The middle follows, so that turning around never takes a long way
  if (far > 50) {
    stick.x = stick.toX - (x / far) * 50;
    stick.y = stick.toY - (y / far) * 50;
  }
});
for (const type of ["pointerup", "pointercancel"]) {
  addEventListener(type, (event) => {
    sprinting.delete(event.pointerId);
    if (stick?.id === event.pointerId) stick = undefined;
  });
}
addEventListener("blur", () => {
  held.clear();
  sprinting.clear();
});
addEventListener("contextmenu", (event) => event.preventDefault());

setInterval(() => {
  const mine = me();
  if (!mine || !arena || !socket.connected || (state.phase !== "ready" && state.phase !== "play")) return;
  const view = views.get(mine.slot);
  if (pointer && view?.shown) {
    const [x, y] = [pointer.x - innerWidth / 2 - (view.shown.x - camera.x) * camera.scale, pointer.y - innerHeight / 2 - (view.shown.y - camera.y) * camera.scale];
    if (Math.hypot(x, y) > camera.scale * 0.7) goal = Math.atan2(y, x);
  }
  const next = Math.round((goal ?? view?.goal ?? 0) * ANGLE);
  const sprint = sprinting.size && state.phase === "play" ? 1 : 0;
  const now = performance.now();
  // A few times a second even without news, for the time and to show that I am here
  if (next === sentGoal && sprint === sentSprint && now - sentAt < 200) return;
  const tick = Math.floor(shownTime()) + 1;
  [sentGoal, sentSprint, sentAt] = [next, sprint, now];
  pending.push({ tick, goal: next / ANGLE, boost: Boolean(sprint) });
  socket.emit("steer", tick, next, sprint);
}, TICK);

// --- The snakes ---
/** By slot: the last news from the server, the body, and how far the drawing is off after a wrong guess. */
const views = new Map();
const food = new Map();
let swallowed = []; // Food on its way into a mouth

/** A head's way from the last news to `time`. The last point is where it is. */
function wayOf(slot, view, time) {
  const one = { x: view.x, y: view.y, angle: view.angle, goal: view.goal, mass: view.mass, boost: view.boost };
  const way = [{ ...one }];
  if (!view.moving) return way;
  const steers = slot === me()?.slot ? pending : [];
  for (let tick = newest + 1; tick < time + 1; tick++) {
    for (const steer of steers) if (steer.tick <= tick) Object.assign(one, { goal: steer.goal, boost: steer.boost });
    step(one, arena.speed);
    const last = way.at(-1);
    const part = Math.min(1, time - tick + 1);
    way.push({ x: last.x + (one.x - last.x) * part, y: last.y + (one.y - last.y) * part, angle: one.angle, goal: one.goal, boost: one.boost });
  }
  return way;
}

function takeSnakes(snakes) {
  const seen = new Set();
  for (let i = 0; i < snakes.length; i += 7) {
    const [slot, x, y, angle, to, mass, flags] = snakes.slice(i, i + 7);
    seen.add(slot);
    let view = views.get(slot);
    const next = { x: x / PLACE, y: y / PLACE, angle: angle / ANGLE, goal: to / ANGLE, mass: mass / MASS, boost: Boolean(flags & 1), moving: Boolean(flags & 2) };
    if (!view) views.set(slot, (view = { body: layBody(next), size: next.mass, off: { x: 0, y: 0 }, born: performance.now() }));
    else if (Math.hypot(view.x - next.x, view.y - next.y) > 0.01) view.body.push({ x: next.x, y: next.y });
    Object.assign(view, next);
    // Far more than what is ever shown
    if (view.body.length > 2000) view.body.splice(0, 1000);
  }
  for (const slot of views.keys()) if (!seen.has(slot)) views.delete(slot);
}
function takeFood(pieces) {
  for (let i = 0; i < pieces.length; i += 5) {
    const [id, x, y, worth, side] = pieces.slice(i, i + 5);
    food.set(id, { id, x: x / PLACE, y: y / PLACE, worth, color: side ? colorOf(side) : FOOD[id % FOOD.length], born: performance.now() });
  }
}

socket.on("arena", (next) => {
  arena = next;
  newest = next.tick;
  samples = [];
  earlies = [];
  pending = [];
  sentGoal = undefined;
  hear(performance.now(), next.tick);
  views.clear();
  food.clear();
  swallowed = [];
  takeFood(next.food);
  takeSnakes(next.snakes);
  for (const [slot, points] of next.bodies) {
    const view = views.get(slot);
    if (view) view.body = points.flatMap((x, i) => (i % 2 ? [] : [{ x: x / PLACE, y: points[i + 1] / PLACE }]));
  }
  const mine = views.get(me()?.slot);
  if (mine) Object.assign(camera, { x: mine.x, y: mine.y });
  fit();
  renderRanking();
});

socket.on("tick", ([tick, early, snakes, pieces, eaten, events]) => {
  if (!arena) return;
  const time = shownTime();
  const before = new Map([...views].map(([slot, view]) => [slot, wayOf(slot, view, time).at(-1)]));
  if (tick > newest || state?.phase !== "play") {
    newest = Math.max(tick, newest);
    hear(performance.now(), tick);
  }
  adjust(early);
  for (const event of events) onOut(event);
  takeFood(pieces);
  for (let i = 0; i < eaten.length; i += 2) {
    const one = food.get(eaten[i]);
    if (!one) continue;
    food.delete(one.id);
    swallowed.push({ ...one, slot: eaten[i + 1], pulled: one.pulled ?? performance.now() });
  }
  takeSnakes(snakes);
  // What is already in the goal from the server. The last one stays until the next.
  pending = pending.filter((one, i) => one.tick > newest || (i === pending.length - 1 && one.tick > newest - 30));
  for (const [slot, view] of views) {
    const old = before.get(slot);
    if (!old) continue;
    const now = wayOf(slot, view, time).at(-1);
    const [x, y] = [view.off.x + old.x - now.x, view.off.y + old.y - now.y];
    view.off = Math.hypot(x, y) < 5 ? { x, y } : { x: 0, y: 0 };
  }
});

let bits = []; // What flies around after a crash
let crashed; // What happened to me
function onOut([slot, by, why]) {
  const mine = me();
  const view = views.get(slot);
  const [person, other] = [inSlot(slot), inSlot(by)];
  if (view?.shown && person && !calm.matches) {
    for (let i = 0; i < 18; i++) {
      const [angle, speed] = [Math.random() * 7, 4 + Math.random() * 12];
      bits.push({ x: view.shown.x, y: view.shown.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color: colorOf(person.side), size: 0.3 + Math.random() * 0.5, at: performance.now() });
    }
  }
  views.delete(slot);
  const [name, into] = [nameOf(slot), nameOf(by)];
  if (slot === mine?.slot) {
    const length = view ? `, ${Math.floor(view.mass)} long` : "";
    crashed = { body: `You ran into ${into}${length}`, head: `You and ${into} bumped heads`, edge: `You ran into the edge${length}`, left: "You were away" }[why];
    pending = [];
    play("bang");
  } else if (by === mine?.slot) play("good");
  // What the computer's snakes do among themselves is not news
  if (person?.bot && (!other || other.bot)) return;
  news(slot, by, { body: `${name} ran into ${into}`, head: `${name} and ${into} bumped heads`, edge: `${name} ran into the edge`, left: `${name} is gone` }[why]);
}
function news(slot, by, text) {
  const mine = me()?.slot;
  const item = el("li", slot === mine || by === mine ? "mine" : "", text);
  $("news").append(item);
  while ($("news").children.length > 4) $("news").firstChild.remove();
  setTimeout(() => item.remove(), 5000);
}

// --- Drawing ---
const ctx = $("view").getContext("2d");
const map = $("map").getContext("2d");
const camera = { x: 0, y: 0, scale: 20 };
let ratio = 1;
function fit() {
  ratio = Math.min(2, devicePixelRatio || 1);
  $("view").width = Math.round(innerWidth * ratio);
  $("view").height = Math.round(innerHeight * ratio);
  $("map").width = $("map").height = Math.round($("map").clientWidth * ratio);
}
addEventListener("resize", fit);
/** Whether a place is on the screen, or this close to it. */
const seen = (x, y, margin) =>
  Math.abs(x - camera.x) < innerWidth / 2 / camera.scale + margin && Math.abs(y - camera.y) < innerHeight / 2 / camera.scale + margin;

const massOf = ({ slot }) => Math.floor(views.get(slot)?.mass ?? 0);
/** Whom the camera follows: me, or the longest one if I do not come back. */
function followed() {
  const mine = me();
  if (!mine || views.has(mine.slot)) return views.get(mine?.slot);
  if (mine.back !== null) return;
  const best = state.people.filter(({ slot }) => views.has(slot))
    .sort((a, b) => (b.side === mine.side) - (a.side === mine.side) || a.bot - b.bot || massOf(b) - massOf(a) || a.slot - b.slot)[0];
  return best && views.get(best.slot);
}
function moveCamera(passed) {
  const all = state.phase === "over" || state.phase === "end";
  const one = followed();
  // Everyone sees the same amount, whatever the shape of their screen. Large snakes see a little more.
  const wide = 40 + 13 * (radiusOf(one?.size ?? 10) - 0.9);
  const scale = all ? Math.min(innerWidth, innerHeight) / (arena.radius * 2 + 6) : one ? Math.sqrt(innerWidth * innerHeight) / wide : camera.scale;
  const target = all ? { x: 0, y: 0 } : one?.shown;
  const soft = (time) => 1 - Math.exp(-passed / time);
  camera.scale += (scale - camera.scale) * soft(350);
  if (!target) return;
  const close = !all && views.get(me()?.slot)?.shown === target && Math.hypot(target.x - camera.x, target.y - camera.y) < 8;
  camera.x += (target.x - camera.x) * soft(close ? 60 : 350);
  camera.y += (target.y - camera.y) * soft(close ? 60 : 350);
}

/** Names have the same size on every screen, so they are drawn without the camera. */
function drawName(person, view) {
  const { x: atX, y: atY } = view.shown;
  if (!seen(atX, atY, 5)) return;
  const x = innerWidth / 2 + (atX - camera.x) * camera.scale;
  const y = innerHeight / 2 + (atY - camera.y + radiusOf(view.size)) * camera.scale + 18;
  const name = person.name.length > 14 ? `${person.name.slice(0, 13)}…` : person.name;
  ctx.font = "700 14px Schibsted, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#15161acc";
  ctx.strokeText(name, x, y);
  ctx.fillStyle = person.bot ? "#bbbdc4" : "#fff";
  ctx.fillText(name, x, y);
}
/** Food disappears into the mouth. */
function drawPulled(one, head, now) {
  const part = Math.min(1, (now - one.pulled) / 130);
  if (part < 1) drawFood(ctx, { ...one, x: one.x + (head.x - one.x) * part, y: one.y + (head.y - one.y) * part }, now, 1 - part * 0.6);
}
function drawAllFood(now) {
  const mine = views.get(me()?.slot);
  const reach = mine?.shown && state.phase === "play" ? radiusOf(mine.mass) + 1 : 0;
  for (const one of food.values()) {
    if (!seen(one.x, one.y, 2)) continue;
    // My head is a little ahead of the server, so it does not have to wait for its answer
    if (reach && one.pulled === undefined && Math.hypot(one.x - mine.shown.x, one.y - mine.shown.y) < reach) one.pulled = now;
    if (one.pulled !== undefined && (now - one.pulled > 700 || !mine?.shown)) one.pulled = undefined;
    if (one.pulled === undefined) drawFood(ctx, one, now, Math.min(1, (now - one.born) / 300));
    else drawPulled(one, mine.shown, now);
  }
  swallowed = swallowed.filter(({ pulled }) => now - pulled < 130);
  for (const one of swallowed) {
    const head = views.get(one.slot)?.shown;
    if (head && seen(one.x, one.y, 2)) drawPulled(one, head, now);
  }
}
function drawBits(now) {
  bits = bits.filter(({ at }) => now - at < 700);
  for (const { x, y, vx, vy, color, size, at } of bits) {
    const age = (now - at) / 1000;
    ctx.globalAlpha = 1 - age / 0.7;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + vx * age, y + vy * age, size, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

let last = 0;
let mapAt = 0;
function draw(now) {
  requestAnimationFrame(draw);
  if (!arena || !state) return;
  const passed = Math.min(100, now - last);
  last = now;
  const time = shownTime();
  const people = state.people.filter(({ slot }) => views.has(slot));
  for (const { slot } of people) {
    const view = views.get(slot);
    const way = wayOf(slot, view, time);
    for (const axis of ["x", "y"]) view.off[axis] *= Math.exp(-passed / 80);
    view.way = way.map((point, i) => ({ ...point, x: point.x + (view.off.x * (i + 1)) / way.length, y: point.y + (view.off.y * (i + 1)) / way.length }));
    view.shown = view.way.at(-1);
    view.size += (view.mass - view.size) * (1 - Math.exp(-passed / 150));
  }
  moveCamera(passed);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  ctx.translate(innerWidth / 2, innerHeight / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x, -camera.y);
  drawFloor(ctx, arena.radius);
  drawAllFood(now);
  // Larger ones are on top, and I am above all
  people.sort((a, b) => (a.id === state.you) - (b.id === state.you) || views.get(a.slot).mass - views.get(b.slot).mass);
  for (const { slot, side } of people) {
    const view = views.get(slot);
    const { angle, goal: look, boost } = view.shown;
    drawSnake(ctx, {
      places: placesOf(view.way, view.body, view.size), mass: view.size, color: colorOf(side), angle, goal: look, now,
      sprint: state.phase === "play" && sprints({ boost, mass: view.mass }), grown: calm.matches ? 1 : Math.min(1, (now - view.born) / 250),
    }, seen);
  }
  drawBits(now);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  for (const person of people) if (person.id !== state.you || state.phase === "ready") drawName(person, views.get(person.slot));
  if (stick && views.has(me()?.slot)) drawStick();
  if (now - mapAt > 200) {
    mapAt = now;
    drawMap(people);
    renderTime();
    renderBanner();
  }
}
requestAnimationFrame(draw);

function drawStick() {
  ctx.fillStyle = "#fff3";
  ctx.beginPath();
  ctx.arc(stick.x, stick.y, 50, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#fff8";
  ctx.beginPath();
  ctx.arc(stick.toX, stick.toY, 20, 0, 7);
  ctx.fill();
}
function drawMap(people) {
  const { width } = map.canvas;
  map.setTransform(1, 0, 0, 1, 0, 0);
  map.clearRect(0, 0, width, width);
  const scale = width / (arena.radius * 2 + 2);
  map.setTransform(scale, 0, 0, scale, width / 2, width / 2);
  map.lineCap = map.lineJoin = "round";
  for (const { id, slot, side } of people) {
    const view = views.get(slot);
    const mine = id === state.you;
    const color = mine ? "#fff" : colorOf(side);
    map.beginPath();
    // The gap between two of them is always the same
    placesOf(view.way, view.body, view.size).forEach(({ x, y }, i) => i % 4 === 0 && map.lineTo(x, y));
    map.strokeStyle = color;
    map.lineWidth = Math.max(2 * radiusOf(view.size), (2 * ratio) / scale);
    map.stroke();
    map.beginPath();
    map.arc(view.shown.x, view.shown.y, ((mine ? 3.5 : 2.2) * ratio) / scale, 0, 7);
    map.fillStyle = color;
    map.fill();
  }
}

// --- Words and numbers ---
const totalOf = (people) => people.reduce((sum, person) => sum + massOf(person), 0);
const byLength = (a, b) => massOf(b) - massOf(a) || a.slot - b.slot;
const hitsOf = (hits) => el("span", "hits", hits ? `${hits} ${hits === 1 ? "kill" : "kills"}` : "");

/** The list of all snakes, at the end without the computer's and with faces. */
function rankingRows(final) {
  const rowOf = (person) => {
    const chip = el("i", "chip");
    chip.style.background = colorOf(person.side);
    const row = el("li", person.id === state.you ? "you" : "", final ? el("span", "face", bust(person.avatar)) : chip, el("b", "name", person.name), hitsOf(person.hits), el("span", "share", String(massOf(person))));
    if (!final && !views.has(person.slot)) row.classList.add("out");
    if (person.bot) row.classList.add("bot");
    if (!person.online) row.classList.add("away");
    return row;
  };
  const people = state.people.filter(({ bot }) => !bot);
  if (!state.teams) {
    const all = [...(final ? people : state.people)].sort(byLength);
    // In a crowd only the best, and me
    return all.filter(({ id }, i) => final || i < 8 || id === state.you).map(rowOf);
  }
  return [...Map.groupBy(people, ({ side }) => side)].sort(([, a], [, b]) => totalOf(b) - totalOf(a)).flatMap(([side, members]) => {
    const head = el("li", "side", el("b", "", TEAMS[side - 1]), el("span", "share", String(totalOf(members))));
    head.style.color = colorOf(side);
    // With many people only my own team
    const shown = final || people.length <= 8 || side === me()?.side ? members.sort(byLength) : [];
    return [head, ...shown.map(rowOf)];
  });
}
function renderRanking() {
  if (!state || !arena) return;
  $("ranking").replaceChildren(...rankingRows(false));
  const mine = me();
  const living = state.people.filter(({ slot }) => views.has(slot)).sort(byLength);
  $("mine").hidden = !mine || !views.has(mine.slot);
  if (!$("mine").hidden) $("mine").replaceChildren("Length ", el("b", "", String(massOf(mine))), ", place ", el("b", "", String(living.indexOf(mine) + 1)), ` of ${living.length}`);
}
setInterval(renderRanking, 250);

let shownTimeLeft;
function renderTime() {
  $("time").hidden = state.phase !== "play";
  const left = Math.max(0, Math.ceil(((arena.length - newest) * TICK) / 1000));
  if (left === shownTimeLeft) return;
  shownTimeLeft = left;
  setText($("time"), `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`);
  $("time").classList.toggle("soon", left <= 10);
  if (state.phase === "play" && left <= 10) play("tick");
}

let readyUntil = 0;
let shownCount;
function renderBanner() {
  const mine = me();
  let headline = "";
  let hint = "";
  if (state.phase === "ready") {
    const left = Math.max(1, Math.ceil((readyUntil - performance.now()) / 1000));
    if (left !== shownCount && left <= 3) play("tick");
    shownCount = left;
    headline = String(left);
    hint = matchMedia("(pointer: coarse)").matches ? "Drag a finger to steer, hold the button to sprint" : "Steer with the mouse. Hold the button or space to sprint, which costs length";
  } else if (state.phase === "play" && mine && !views.has(mine.slot)) {
    if (mine.back !== null) {
      headline = crashed ?? "";
      hint = `Back in ${Math.max(1, Math.ceil(((mine.back - newest) * TICK) / 1000))}`;
    } else if (!mine.alive) hint = crashed ? `${crashed}. You watch the rest` : "You watch this game";
  } else if (state.phase === "over") headline = state.winners.length ? `${winnersText()}!` : "Nobody wins";
  const banner = $("banner");
  banner.hidden = !headline && !hint;
  banner.classList.toggle("low", state.phase !== "ready" && !headline);
  const text = `${headline}|${hint}`;
  if (banner.dataset.text === text) return;
  banner.dataset.text = text;
  banner.replaceChildren(...(headline ? [el("strong", "", headline)] : []), ...(hint ? [el("span", "", hint)] : []));
}

const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "Nobody"));
function winnersText() {
  const { winners, teams, people } = state;
  const names = teams ? winners.map((side) => `Team ${TEAMS[side - 1]}`) : people.filter(({ side }) => winners.includes(side)).map(({ name }) => name);
  return `${listed(names)} ${names.length > 1 ? "win" : "wins"}`;
}
function renderEnd() {
  $("overlay").hidden = state.phase !== "end";
  if (state.phase !== "end" || !arena) return;
  const best = state.people.filter(({ side }) => state.winners.includes(side));
  $("overlay").replaceChildren(
    el("div", "portraits", ...best.slice(0, 5).map(({ avatar }) => bust(avatar))),
    el("h1", "", state.winners.length ? `${winnersText()}!` : "Nobody wins"),
    el("p", "", best.length === 1 ? `${best[0].wins} ${best[0].wins === 1 ? "win" : "wins"} in this room` : ""),
    el("ol", "final", ...rankingRows(true)));
}

let shownPhase;
socket.on("state", (next) => {
  const teams = state?.teams;
  state = next;
  readyUntil = performance.now() + next.left;
  if (arena && teams !== undefined && teams !== next.teams) arena = undefined; // A new game, its arena is about to come
  if (me()?.alive) crashed = undefined;
  if (shownPhase !== next.phase) {
    if (next.phase === "play") {
      // The server's time starts now
      samples = [];
      hear(performance.now(), newest);
      if (shownPhase) play("start");
    }
    if (shownPhase && next.phase === "over") play("win");
    shownPhase = next.phase;
  }
  document.body.classList.toggle("done", next.phase === "over" || next.phase === "end");
  renderRanking();
  if (arena) renderBanner();
  renderEnd();
});

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
  $("sound").title = soundOn() ? "Turn sound off" : "Turn sound on";
  $("sound").setAttribute("aria-label", $("sound").title);
}
$("sound").addEventListener("click", () => {
  toggleSound();
  $("sound").blur(); // Space is for sprinting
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
