import { drawSvg } from "./blast-draw.js";
import { bust } from "./character.js";
import { icon } from "./drawing.js";
import { TEAMS } from "./lobby-parts.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";
import { Land } from "./turf-land.js";
import { ANGLE, cellAt, PLACE, step, TICK } from "./turf-rules.js";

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

const COLORS = [
  "#97df34", "#45b4ff", "#ff8a2b", "#b48cff", "#ffd21f", "#ff86c3", "#2fe0b0", "#ff4040", "#fff1d6", "#9aa5bd", "#bd7746",
  "#4668ff", "#24a848", "#dc35dc", "#1298a8", "#c9265f", "#87981a", "#8446d6", "#ffb3a1", "#cdf7ad",
  "#b5e5ff", "#96666a", "#cfae5a", "#5c82a8",
];
const TEAM_COLORS = ["#ff5a45", "#4d9bff", "#ffd04d", "#5fd068"];
const colorOf = (side) => (state?.teams ? TEAM_COLORS[side - 1] : COLORS[(side - 1) % COLORS.length]) ?? "#9aa5bd";
/** A lighter colour above 0, a darker one below. */
const mix = (color, shade) => {
  const to = shade > 0 ? 255 : 0;
  return `rgb(${[1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) * (1 - Math.abs(shade)) + to * Math.abs(shade)))})`;
};

const socket = io({ path: "/turf/socket.io", transports: ["websocket"] });
let state;
let field; // The last "land" message
let land;
let newest = 0; // The newest tick from the server
const me = () => state?.people.find(({ id }) => id === state.you);
const inSlot = (slot) => state?.people.find((person) => person.slot === slot);
const nameOf = (slot) => inSlot(slot)?.name ?? "Somebody";

// --- Time ---
// Everyone is drawn where they will be when steering that I send now arrives at the server. The rules say how people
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
let pointer; // The mouse, if it was used last
let stick; // The finger that steers: where it went down and where it is
const held = new Set();
const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };

addEventListener("keydown", (event) => {
  if (!KEYS[event.code] || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  held.add(event.code);
  pointer = undefined;
  steerByKeys();
});
addEventListener("keyup", (event) => {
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
  if (event.pointerType === "mouse") pointer = { x: event.clientX, y: event.clientY };
  else {
    pointer = undefined;
    stick = { id: event.pointerId, x: event.clientX, y: event.clientY, toX: event.clientX, toY: event.clientY };
  }
});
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
    if (stick?.id === event.pointerId) stick = undefined;
  });
}
addEventListener("blur", () => held.clear());
addEventListener("contextmenu", (event) => event.preventDefault());

setInterval(() => {
  const mine = me();
  if (!mine || !field || !socket.connected || (state.phase !== "ready" && state.phase !== "play")) return;
  const view = views.get(mine.slot);
  if (pointer && view?.shown) {
    const [x, y] = [pointer.x - innerWidth / 2 - (view.shown.x - camera.x) * camera.scale, pointer.y - innerHeight / 2 - (view.shown.y - camera.y) * camera.scale];
    if (Math.hypot(x, y) > camera.scale) goal = Math.atan2(y, x);
  }
  const next = Math.round((goal ?? view?.goal ?? 0) * ANGLE);
  const now = performance.now();
  // A few times a second even without news, for the time and to show that I am here
  if (next === sentGoal && now - sentAt < 200) return;
  const tick = Math.floor(shownTime()) + 1;
  [sentGoal, sentAt] = [next, now];
  if (goal !== undefined) pending.push({ tick, goal: next / ANGLE });
  socket.emit("steer", tick, next);
}, TICK);

// --- Everyone on the land ---
/** By slot: the last news from the server, the trail, and how far the drawing is off after a wrong guess. */
const views = new Map();

/** Someone's way from the last news to `time`. The last point is where they are. */
function wayOf(slot, view, time) {
  const one = { x: view.x, y: view.y, angle: view.angle, goal: view.goal };
  const way = [{ ...one }];
  if (!view.moving) return way;
  const steers = slot === me()?.slot ? pending : [];
  for (let tick = newest + 1; tick < time + 1; tick++) {
    for (const steer of steers) if (steer.tick <= tick) one.goal = steer.goal;
    step(one, field.speed, field.radius);
    const last = way.at(-1);
    const part = Math.min(1, time - tick + 1);
    way.push({ x: last.x + (one.x - last.x) * part, y: last.y + (one.y - last.y) * part, angle: one.angle });
  }
  return way;
}

function takeActors(actors) {
  const seen = new Set();
  for (let i = 0; i < actors.length; i += 6) {
    const [slot, x, y, angle, to, flags] = actors.slice(i, i + 6);
    seen.add(slot);
    let view = views.get(slot);
    if (!view) views.set(slot, (view = { trail: [], off: { x: 0, y: 0 }, born: performance.now() }));
    const before = { x: view.x ?? x / PLACE, y: view.y ?? y / PLACE };
    Object.assign(view, { x: x / PLACE, y: y / PLACE, angle: angle / ANGLE, goal: to / ANGLE, moving: Boolean(flags & 2) });
    if (!(flags & 1)) view.trail = [];
    else {
      if (!view.trail.length) view.trail.push(before);
      view.trail.push({ x: view.x, y: view.y });
    }
  }
  for (const slot of views.keys()) if (!seen.has(slot)) views.delete(slot);
}

socket.on("land", (next) => {
  field = next;
  newest = next.tick;
  samples = [];
  earlies = [];
  pending = [];
  sentGoal = undefined;
  hear(performance.now(), next.tick);
  land = new Land(next.radius, colorOf);
  land.set(next.cells);
  views.clear();
  takeActors(next.actors);
  for (const [slot, points] of next.trails) {
    const view = views.get(slot);
    if (view) view.trail = points.flatMap((x, i) => (i % 2 ? [] : [{ x: x / PLACE, y: points[i + 1] / PLACE }]));
  }
  const mine = views.get(me()?.slot);
  if (mine) Object.assign(camera, { x: mine.x, y: mine.y });
  fit();
  renderRanking();
});

socket.on("tick", ([tick, early, actors, cells, events]) => {
  if (!land) return;
  const time = shownTime();
  const before = new Map([...views].map(([slot, view]) => [slot, wayOf(slot, view, time).at(-1)]));
  if (tick > newest || state?.phase !== "play") {
    newest = Math.max(tick, newest);
    hear(performance.now(), tick);
  }
  adjust(early);
  land.set(cells);
  for (const event of events) onEvent(event, cells);
  takeActors(actors);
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

let bits = []; // What flies around after someone was caught
let flashes = []; // Land that someone just got
let caught; // What happened to me
function onEvent([type, slot, ...rest], cells) {
  const mine = me();
  if (type === "take") {
    const [count] = rest;
    if (slot !== mine?.slot) return;
    if (count > 25) flashes.push({ side: mine.side, cells, at: performance.now() });
    play(count > 250 ? "right" : "pass");
    return;
  }
  const [by, why] = rest;
  const view = views.get(slot);
  const person = inSlot(slot);
  if (view?.shown && person && !calm.matches) {
    for (let i = 0; i < 18; i++) {
      const [angle, speed] = [Math.random() * 7, 4 + Math.random() * 12];
      bits.push({ x: view.shown.x, y: view.shown.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color: colorOf(person.side), size: 0.4 + Math.random() * 0.6, at: performance.now() });
    }
  }
  views.delete(slot);
  const [name, other] = [nameOf(slot), nameOf(by)];
  if (slot === mine?.slot) {
    caught = {
      cut: `${other} cut your trail`, own: "You ran into your own trail", crash: `You ran into ${other}`,
      land: by < 0 ? "All your land is gone" : `${other} took all your land`, left: "You were away",
    }[why];
    pending = [];
    play("bang");
  } else if (by === mine?.slot && why !== "own") play("good");
  news(slot, by, {
    cut: `${other} caught ${name}`, own: `${name} ran into their own trail`, crash: `${name} ran into ${other}`,
    land: by < 0 ? `${name} has no land left` : `${other} took all of ${name}'s land`, left: `${name} is gone`,
  }[why]);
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
const sprites = new Map();
/** A character on its own canvas. */
function spriteOf(avatar) {
  const key = String(avatar);
  if (!sprites.has(key)) {
    const canvas = Object.assign(document.createElement("canvas"), { width: 160, height: 160 });
    const paint = canvas.getContext("2d");
    paint.scale(0.8, 0.8);
    for (const part of bust(avatar).children) drawSvg(paint, part);
    sprites.set(key, canvas);
  }
  return sprites.get(key);
}

function fit() {
  ratio = Math.min(2, devicePixelRatio || 1);
  $("view").width = Math.round(innerWidth * ratio);
  $("view").height = Math.round(innerHeight * ratio);
  $("map").width = $("map").height = Math.round($("map").clientWidth * ratio);
}
addEventListener("resize", fit);

/** Whom the camera follows: me, or the one with the most land if I do not come back. */
function followed() {
  const mine = me();
  if (!mine || views.has(mine.slot)) return views.get(mine?.slot);
  if (mine.back !== null) return;
  const best = state.people.filter(({ slot }) => views.has(slot))
    .sort((a, b) => (b.side === mine.side) - (a.side === mine.side) || land.counts[b.side] - land.counts[a.side] || a.slot - b.slot)[0];
  return best && views.get(best.slot);
}
function moveCamera(passed) {
  const all = state.phase === "over" || state.phase === "end";
  // Everyone sees the same amount of land, whatever the shape of their screen
  const scale = all ? Math.min(innerWidth, innerHeight) / (field.radius * 2 + 6) : Math.sqrt(innerWidth * innerHeight) / 46;
  const target = all ? { x: 0, y: 0 } : followed()?.shown;
  const mine = views.get(me()?.slot);
  const soft = (time) => 1 - Math.exp(-passed / time);
  camera.scale += (scale - camera.scale) * soft(350);
  if (!target) return;
  const close = !all && mine?.shown === target && Math.hypot(target.x - camera.x, target.y - camera.y) < 8;
  camera.x += (target.x - camera.x) * soft(close ? 60 : 350);
  camera.y += (target.y - camera.y) * soft(close ? 60 : 350);
}

function drawTrail(points, color) {
  ctx.beginPath();
  for (const { x, y } of points) ctx.lineTo(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.72;
  ctx.stroke();
  ctx.globalAlpha = 1;
}
function drawHead(person, view, now) {
  const { x, y } = view.shown;
  const color = colorOf(person.side);
  const grown = calm.matches ? 1 : Math.min(1, (now - view.born) / 250);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(grown, grown);
  ctx.beginPath();
  ctx.ellipse(0, 1.15, 1.3, 0.5, 0, 0, 7);
  ctx.fillStyle = "#0005";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 1.35, 0, 7);
  ctx.fillStyle = mix(color, -0.35);
  ctx.fill();
  ctx.strokeStyle = person.id === state.you ? "#fff" : mix(color, 0.35);
  ctx.lineWidth = 0.25;
  ctx.stroke();
  ctx.drawImage(spriteOf(person.avatar), -1.6, -2.15, 3.2, 3.2);
  ctx.restore();
}
/** Names have the same size on every screen, so they are drawn without the camera. */
function drawName(person, view) {
  const x = innerWidth / 2 + (view.shown.x - camera.x) * camera.scale;
  const y = innerHeight / 2 + (view.shown.y - camera.y - 2.5) * camera.scale;
  const name = person.name.length > 14 ? `${person.name.slice(0, 13)}…` : person.name;
  ctx.font = "700 14px Schibsted, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#1a1b1f";
  ctx.strokeText(name, x, y);
  ctx.fillStyle = "#fff";
  ctx.fillText(name, x, y);
}

function drawFloor() {
  const { radius } = field;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 7);
  ctx.fillStyle = "#3a3d45";
  ctx.fill();
  // Lines, so that one can see how fast one is
  const [w, h] = [innerWidth / 2 / camera.scale, innerHeight / 2 / camera.scale];
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  for (let x = Math.ceil((camera.x - w) / 5) * 5; x < camera.x + w; x += 5) {
    ctx.moveTo(x, camera.y - h);
    ctx.lineTo(x, camera.y + h);
  }
  for (let y = Math.ceil((camera.y - h) / 5) * 5; y < camera.y + h; y += 5) {
    ctx.moveTo(camera.x - w, y);
    ctx.lineTo(camera.x + w, y);
  }
  ctx.strokeStyle = "#444750";
  ctx.lineWidth = 0.15;
  ctx.stroke();
  const start = -land.width / 2;
  ctx.drawImage(land.canvas, start, start, land.width, land.width);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, radius + 0.35, 0, 7);
  ctx.strokeStyle = "#a9acb6";
  ctx.lineWidth = 0.7;
  ctx.stroke();
}
function drawFlashes(now) {
  flashes = flashes.filter(({ at }) => now - at < 450);
  for (const { side, cells, at } of flashes) {
    ctx.beginPath();
    let cell = 0;
    for (let i = 0; i < cells.length; i += 3) {
      cell += cells[i + 1];
      if (cells[i] === side) ctx.rect((cell % land.width) - land.width / 2, Math.floor(cell / land.width) - land.width / 2, cells[i + 2], 1);
      cell += cells[i + 2];
    }
    ctx.fillStyle = `rgb(255 255 255 / ${0.45 * (1 - (now - at) / 450)})`;
    ctx.fill();
  }
}
function drawBits(now) {
  bits = bits.filter(({ at }) => now - at < 700);
  for (const { x, y, vx, vy, color, size, at } of bits) {
    const age = (now - at) / 1000;
    ctx.globalAlpha = 1 - age / 0.7;
    ctx.fillStyle = color;
    ctx.fillRect(x + vx * age - size / 2, y + vy * age - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
}

let last = 0;
let mapAt = 0;
function draw(now) {
  requestAnimationFrame(draw);
  if (!land || !state) return;
  const passed = Math.min(100, now - last);
  last = now;
  const time = shownTime();
  const trails = [];
  for (const [slot, view] of views) {
    const way = wayOf(slot, view, time);
    const at = way.at(-1);
    for (const axis of ["x", "y"]) view.off[axis] *= Math.exp(-passed / 80);
    view.shown = { x: at.x + view.off.x, y: at.y + view.off.y };
    const side = inSlot(slot)?.side;
    if (!side) continue;
    // The part that the server has not told about yet. It ends at home.
    const outside = way.map(({ x, y }) => land.cells[cellAt(field.radius, x, y)] !== side);
    const home = view.trail.length ? outside.indexOf(false, 1) : -1;
    const next = way.map((point, i) => ({ x: point.x + (view.off.x * i) / (way.length - 1 || 1), y: point.y + (view.off.y * i) / (way.length - 1 || 1) }));
    if (view.trail.length || outside.at(-1)) trails.push([[...view.trail, ...(home < 0 ? next : next.slice(0, home + 1))], mix(colorOf(side), 0.3)]);
  }
  moveCamera(passed);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  ctx.translate(innerWidth / 2, innerHeight / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x, -camera.y);
  ctx.lineCap = ctx.lineJoin = "round";
  drawFloor();
  drawFlashes(now);
  for (const [points, color] of trails) drawTrail(points, color);
  const people = state.people.filter(({ slot }) => views.get(slot)?.shown);
  // Whoever is further down is in front
  people.sort((a, b) => views.get(a.slot).shown.y - views.get(b.slot).shown.y);
  for (const person of people) drawHead(person, views.get(person.slot), now);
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
  const scale = width / (land.width + 1);
  map.setTransform(scale, 0, 0, scale, width / 2, width / 2);
  map.beginPath();
  map.arc(0, 0, field.radius, 0, 7);
  map.fillStyle = "#3a3d45";
  map.fill();
  map.drawImage(land.canvas, -land.width / 2, -land.width / 2, land.width, land.width);
  for (const { id, slot, side } of people) {
    const { x, y } = views.get(slot).shown;
    const mine = id === state.you;
    map.beginPath();
    map.arc(x, y, (mine ? 4.5 : 3) * ratio / scale, 0, 7);
    map.fillStyle = mine ? "#fff" : colorOf(side);
    map.fill();
    map.strokeStyle = "#1a1b1f";
    map.lineWidth = (1.5 * ratio) / scale;
    map.stroke();
  }
}

// --- Words and numbers ---
const shareOf = (side) => (land ? (100 * land.counts[side]) / land.total : 0);
const percent = (side) => `${shareOf(side).toFixed(1)}%`;
/** Sides in the order of their land, each with its people. */
const sides = () =>
  [...Map.groupBy(state.people, ({ side }) => side)].map(([side, people]) => ({ side, people })).sort((a, b) => land.counts[b.side] - land.counts[a.side] || a.side - b.side);
const hitsOf = (hits) => el("span", "hits", hits ? `${hits} caught` : "");

/** The list of all people, at the end with their faces. */
function rankingRows(final) {
  const rowOf = (person, value) => {
    const chip = el("i", "chip");
    chip.style.background = colorOf(person.side);
    const row = el("li", person.id === state.you ? "you" : "", final ? el("span", "face", bust(person.avatar)) : chip, el("b", "name", person.name), hitsOf(person.hits), el("span", "share", value));
    if (!final && !views.has(person.slot)) row.classList.add("out");
    if (!person.online) row.classList.add("away");
    return row;
  };
  if (!state.teams) {
    const rows = sides().map(({ side, people: [person] }, i) => ({ place: i, person, row: rowOf(person, percent(side)) }));
    // In a crowd only the best, and me
    return rows.filter(({ place, person }) => final || place < 6 || person.id === state.you).map(({ row }) => row);
  }
  return sides().flatMap(({ side, people }) => {
    const head = el("li", "side", el("b", "", TEAMS[side - 1]), el("span", "share", percent(side)));
    head.style.color = colorOf(side);
    // With many people only my own team
    const shown = final || state.people.length <= 8 || side === me()?.side ? people : [];
    return [head, ...shown.map((person) => rowOf(person, ""))];
  });
}
function renderRanking() {
  if (!state || !land) return;
  $("ranking").replaceChildren(...rankingRows(false));
}
setInterval(renderRanking, 400);

let shownTimeLeft;
function renderTime() {
  $("time").hidden = state.phase !== "play";
  const left = Math.max(0, Math.ceil(((field.length - newest) * TICK) / 1000));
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
    hint = matchMedia("(pointer: coarse)").matches ? "Drag your finger to steer" : "Steer with the mouse, the arrow keys or WASD";
  } else if (state.phase === "play" && mine && !views.has(mine.slot)) {
    if (mine.back !== null) {
      headline = caught ?? "";
      hint = `Back in ${Math.max(1, Math.ceil(((mine.back - newest) * TICK) / 1000))}`;
    } else if (!mine.alive) hint = caught ? `${caught}. You watch the rest` : "You watch this game";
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
  if (state.phase !== "end" || !land) return;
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
  if (land && teams !== undefined && teams !== next.teams) land = undefined; // A new game, its land is about to come
  if (me()?.alive) caught = undefined;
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
  if (land) renderBanner();
  renderEnd();
});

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
