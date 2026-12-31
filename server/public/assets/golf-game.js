import { bust, skinOf } from "./character.js";
import { Aim } from "./golf-aim.js";
import { Course, groundAt } from "./golf-scene.js";
import { outline, warmUp } from "./golf-surfaces.js";
import { icon } from "./drawing.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";
import * as THREE from "./three.module.js";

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
const TEAM_COLORS = ["#ff5a45", "#4d9bff", "#ffd04d", "#5fd068"];
const TEAM_NAMES = ["Red", "Blue", "Yellow", "Green"];
const DELAY = 0.075; // Balls are shown this many seconds late, so that they move smoothly.
const RADIUS = 0.2;
const TRAIL = 22; // Points in the stripe behind a fast ball
const touch = matchMedia("(pointer: coarse)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const socket = io({ path: "/golf/socket.io", transports: ["websocket"] });
let state;
let hole; // The last "hole" event
let endsAt = 0;
let lasts = 1; // Length of the phase in milliseconds
let skipped = false; // This player does not want to see the reveal of the hole.

const myBall = () => state?.balls.find((ball) => ball.owners.includes(state.you));
const playerOf = (id) => state.players.find((player) => player.id === id);
const shown = (ball) => balls.get(ball?.key);
const canShoot = () => {
  const ball = myBall();
  return (state?.phase === "play" || (state?.phase === "intro" && skipped)) && ball?.shooter === state.you && shown(ball)?.still;
};

// --- The view ---
const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1300);
const course = new Course(scene, renderer);
let sharpness = 2; // Most pixels drawn for each pixel of the page, along one side
function resize() {
  const { clientWidth: width, clientHeight: height } = document.body;
  renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(document.body);
const pace = { frames: 0, time: 0, before: undefined, done: false };
/** Slow devices draw fewer pixels, because a smooth picture matters more for aiming. */
function keepPace(took) {
  if (pace.done || took > 0.25 || document.hidden) return; // A new hole, or the page was in the background
  pace.frames += 1;
  pace.time += took;
  if (pace.frames < 90) return;
  const average = pace.time / pace.frames;
  pace.frames = pace.time = 0;
  const now = Math.min(devicePixelRatio, sharpness);
  if (pace.before && average > pace.before.average * 0.9) {
    // Fewer pixels did not help, so something else sets the pace, such as a browser that saves power.
    sharpness = pace.before.sharpness;
    pace.done = true;
    resize();
  } else if (average > 1 / 40 && now > 0.75) {
    pace.before = { average, sharpness };
    sharpness = Math.max(0.75, now * 0.75);
    resize();
  } else pace.before = undefined;
}

const view = { yaw: -Math.PI / 2, pitch: 0.45, distance: 11, target: new THREE.Vector3(), shown: undefined, far: undefined, since: 0 };
let overview = false;
let watching; // The key of a ball picked on the right

/** Moves a value towards a goal, the same way at every frame rate. */
const ease = (from, to, rate, passed) => to + (from - to) * Math.exp(-rate * passed);
const goal = new THREE.Vector3();
function moveCamera(passed) {
  const mine = myBall();
  const others = state?.balls.filter((ball) => !ball.done) ?? [];
  const followed = !mine || mine.done ? others.find((ball) => ball.key === watching) ?? others[0] : others.find((ball) => ball.key === watching) ?? mine;
  const ball = shown(followed);
  const far = !ball || overview || !(state.phase === "play" || (state.phase === "intro" && skipped));
  const subject = far ? "hole" : followed.key;
  const now = performance.now();
  if (view.shown !== subject) {
    view.shown = subject;
    view.since = now;
  }
  goal.copy(far ? course.center : ball.ahead ?? ball.mesh.position);
  // The camera glides to something new, and then holds on to it: a fast ball must not run away from it.
  const gliding = Math.max(0, 1 - (now - view.since) / 900);
  const jumped = !far && !gliding && view.target.distanceTo(goal) > 12;
  if (jumped) view.since = now;
  const hold = calm.matches ? 1000 : far ? 4 : gliding || jumped ? 5 + (1 - gliding) * 20 : 25;
  view.target.x = ease(view.target.x, goal.x, hold, passed);
  view.target.z = ease(view.target.z, goal.z, hold, passed);
  // Hops and steps are followed more softly.
  view.target.y = ease(view.target.y, goal.y, Math.min(hold, 9), passed);

  // It moves back a little while the ball is fast, and closes in as the ball comes to rest.
  const speed = far ? 0 : Math.min(1, Math.hypot(...(ball.speed ?? [0, 0])) / 45);
  view.rush = ease(view.rush ?? 0, ball?.still ? 0 : speed, speed > (view.rush ?? 0) ? 5 : 1.8, passed);
  // Tall screens need more distance to show the whole hole.
  const distance = far ? course.size * Math.max(0.95, 1.25 / camera.aspect) + 5 : view.distance * (1 + view.rush * 0.4);
  const settle = calm.matches ? 1000 : performance.now() - turned < 300 ? 30 : 6;
  view.away = ease(view.away ?? distance, distance, settle, passed);
  view.tilt = ease(view.tilt ?? 0.95, far ? 0.95 : view.pitch, settle, passed);

  const flat = Math.cos(view.tilt) * view.away;
  camera.position.set(
    view.target.x - Math.cos(view.yaw) * flat, view.target.y + Math.sin(view.tilt) * view.away + 0.4, view.target.z - Math.sin(view.yaw) * flat);
  // It never sinks into a higher part of the hole.
  const under = far || !hole ? undefined : groundAt(hole.hole, camera.position.x, camera.position.z);
  view.lift = ease(view.lift ?? 0, under === undefined ? 0 : Math.max(0, under + 1.4 - camera.position.y), 8, passed);
  camera.position.y += view.lift;
  camera.lookAt(view.target.x, view.target.y + (far ? 0 : 0.8), view.target.z);
  course.light(goal, far, view.yaw);
}

// --- Balls ---
const balls = new Map();
const spot = picture();
function picture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, 64, 64);
  c.fillStyle = "#0003";
  for (let x = 4; x < 64; x += 12) for (let y = 4; y < 64; y += 12) c.fillRect(x + ((y - 4) % 24 ? 6 : 0), y, 4, 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A soft dark spot right below a ball. It shows where on the ground a flying ball is. */
const contact = (() => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d");
  const shade = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, "#000");
  shade.addColorStop(0.45, "#000a");
  shade.addColorStop(1, "#0000");
  c.fillStyle = shade;
  c.fillRect(0, 0, 64, 64);
  return { map: new THREE.CanvasTexture(canvas), shape: new THREE.PlaneGeometry(RADIUS * 3.2, RADIUS * 3.2).rotateX(-Math.PI / 2) };
})();
function moveShadows() {
  for (const { mesh, below } of balls.values()) {
    const { x, y, z } = mesh.position;
    const h = hole && groundAt(hole.hole, x, z, y);
    const open = hole && [[hole.hole.cup, 0.6], ...(hole.hole.tunnels ?? []).map((tunnel) => [tunnel.at, 0.85])].some(([at, r]) => Math.hypot(at[0] - x, at[1] - z) < r);
    below.visible = mesh.visible && h !== undefined && !open;
    if (!below.visible) continue;
    const up = Math.max(0, y - RADIUS - h);
    below.position.set(x, h + 0.03, z);
    below.scale.setScalar(1 + Math.min(1.2, up * 0.25));
    below.material.opacity = (0.75 * mesh.material.opacity) / (1 + up * 0.5);
  }
}

function renderBalls() {
  for (const [key, ball] of balls) {
    if (state.balls.some((b) => b.key === key)) continue;
    ball.mesh.removeFromParent();
    ball.mesh.material.dispose();
    ball.below.removeFromParent();
    ball.below.material.dispose();
    ball.line.geometry.dispose();
    ball.line.material.dispose();
    ball.trail.removeFromParent();
    ball.trail.geometry.dispose();
    ball.trail.material.dispose();
    ball.tag.remove();
    balls.delete(key);
  }
  for (const { key, owners, strokes, done } of state.balls) {
    const owner = playerOf(owners[0]);
    let ball = balls.get(key);
    if (!ball) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 24, 16), new THREE.MeshPhysicalMaterial({ map: spot, transparent: true, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08 }));
      mesh.castShadow = true;
      mesh.renderOrder = 6; // Above the aim
      mesh.visible = false;
      const line = outline(mesh, "#5b6472", { transparent: true, wide: 1.3 });
      line.renderOrder = 5;
      const below = new THREE.Mesh(contact.shape, new THREE.MeshBasicMaterial({ map: contact.map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      below.renderOrder = 2;
      scene.add(mesh, below);
      const trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }));
      trail.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage));
      trail.geometry.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [0, 1, 2, 2, 1, 3].map((n) => i * 2 + n)).flat());
      trail.frustumCulled = false;
      scene.add(trail);
      ball = { mesh, line, below, trail, path: [], face: el("span"), name: el("div"), still: true, sink: 0 };
      ball.tag = el("div", "tag", ball.face, ball.name);
      $("tags").append(ball.tag);
      balls.set(key, ball);
    }
    const mine = owners.includes(state.you);
    const shared = state.format === "shared";
    ball.mesh.material.color.set(owner.team === null ? skinOf(owner.avatar) : TEAM_COLORS[owner.team]);
    ball.trail.material.color.copy(ball.mesh.material.color);
    ball.mesh.material.opacity = mine || strokes || done ? 1 : 0.35;
    ball.line.visible = ball.mesh.material.opacity === 1; // It would show through a ball that waits.
    ball.labelled = !mine && !done && strokes > 0;
    setText(ball.name, shared ? `Team ${TEAM_NAMES[owner.team]}` : owner.name);
    if (ball.avatar !== String(owner.avatar)) {
      ball.avatar = String(owner.avatar);
      ball.face.replaceChildren(bust(owner.avatar));
    }
  }
}

/** What the server sent, oldest first, and how its clock differs from ours. */
let moves = [];
let clock;
socket.on("move", (move) => {
  const offset = move.t - performance.now() / 1000;
  clock = clock === undefined || offset > clock || offset < clock - 1 ? offset : clock + (offset - clock) * 0.03;
  moves.push(move);
  if (moves.length > 60) moves.shift();
});
const step = new THREE.Vector3();
function moveBalls(t, passed) {
  while (moves.length > 2 && moves[1].t <= t) moves.shift();
  const [from, to = from] = moves;
  if (!from) return;
  const k = to.t > from.t ? Math.min(1, Math.max(0, (t - from.t) / (to.t - from.t))) : 1;
  const before = new Map(from.balls.map((b) => [b[0], b]));
  for (const [key, x, y, z, hidden] of to.balls) {
    const ball = balls.get(key);
    if (!ball) continue;
    const old = before.get(key) ?? [key, x, y, z, hidden];
    const jump = Math.hypot(x - old[1], z - old[3]) > 6 || (old[4] && !hidden);
    const [px, py, pz] = jump ? [x, y, z] : [1, 2, 3].map((i) => old[i] + ([x, y, z][i - 1] - old[i]) * k);
    // In a tunnel: the ball drops in where it is, while the camera already moves to the other end.
    if (hidden && Math.hypot(x - ball.mesh.position.x, z - ball.mesh.position.z) > 2) {
      ball.ahead = new THREE.Vector3(x, y + RADIUS, z);
      ball.sink += passed;
      ball.mesh.position.y -= passed * 3;
      ball.mesh.visible = ball.sink < 0.16; // Down at the bottom of the hole
      ball.still = false;
      ball.speed = undefined;
      continue;
    }
    if (ball.ahead && !hidden) {
      ball.ahead = undefined;
      ball.path.length = 0;
      ball.pop = 0.15;
      play("putt");
    }
    ball.pop = Math.max(0, (ball.pop ?? 0) - passed);
    ball.mesh.scale.setScalar(1 - ball.pop * 4);
    const gone = hidden && k > 0.5;
    ball.sink = gone ? ball.sink + passed : 0;
    ball.mesh.visible = ball.sink < 0.16; // Down at the bottom of the hole
    step.set(px, py + RADIUS - ball.sink * 3, pz).sub(ball.mesh.position);
    ball.mesh.position.add(step);
    const way = Math.hypot(step.x, step.z);
    if (way > 1e-4 && way < 3) {
      ball.mesh.rotateOnWorldAxis(new THREE.Vector3(step.z / way, 0, -step.x / way), way / RADIUS);
    }
    ball.still = !hidden && Math.hypot(x - old[1], y - old[2], z - old[3]) < 1e-3;
    // A sudden turn means that it hit something.
    const speed = [(x - old[1]) / (to.t - from.t || 1), (z - old[3]) / (to.t - from.t || 1)];
    if (ball.sample !== to && !hidden && !jump) {
      const change = Math.hypot(speed[0] - (ball.speed?.[0] ?? 0), speed[1] - (ball.speed?.[1] ?? 0));
      const was = Math.hypot(...(ball.speed ?? [0, 0]));
      if (change > 7 && was > 4) play("knock");
      if (change > 7 || y - old[2] > 0.2) course.touch(x, z);
      ball.speed = speed;
      ball.sample = to;
    }
  }
}
/** Draws a stripe behind each ball that gets thinner towards its end. */
function moveTrails(t) {
  for (const { mesh, trail, path } of balls.values()) {
    const { x, y, z } = mesh.position;
    if (path.length && Math.hypot(x - path[0][0], z - path[0][2]) > 6) path.length = 0;
    path.unshift([x, y - RADIUS * 0.5, z, t]);
    while (path.length > TRAIL || path.at(-1)[3] < t - 0.35) path.pop();
    trail.visible = mesh.visible && !calm.matches && path.length > 2;
    if (!trail.visible) continue;
    const at = trail.geometry.attributes.position;
    for (let i = 0; i < TRAIL; i++) {
      const here = path[Math.min(i, path.length - 1)];
      const ahead = path[Math.max(0, Math.min(i, path.length - 1) - 1)];
      const behind = path[Math.min(i + 1, path.length - 1)];
      const [dx, dz] = [ahead[0] - behind[0], ahead[2] - behind[2]];
      const length = Math.hypot(dx, dz);
      const half = length > 1e-4 ? (RADIUS * 0.8 * Math.max(0, 1 - i / (path.length - 1))) / length : 0;
      at.setXYZ(i * 2, here[0] - dz * half, here[1], here[2] + dx * half);
      at.setXYZ(i * 2 + 1, here[0] + dz * half, here[1], here[2] - dx * half);
    }
    at.needsUpdate = true;
  }
}
const point = new THREE.Vector3();
function moveTags() {
  for (const { mesh, tag, labelled } of balls.values()) {
    point.copy(mesh.position).y += 0.45;
    point.project(camera);
    tag.hidden = !labelled || !mesh.visible || point.z > 1 || !$("overlay").hidden;
    if (!tag.hidden) tag.style.transform = `translate(${((point.x + 1) / 2) * innerWidth}px, ${((1 - point.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
  }
}

// --- Hitting the ball ---
// A mouse is caught by the page: moving it turns the view, and the ball goes where the view points.
// Holding the button and moving forward sets the power, moving back lowers it. On touch screens this begins at the ball.
let power; // While pushing: 0 to 1
let pushed; // How far, in pixels
let turned = 0; // When the view was last turned by hand
let charging; // When the space bar went down
const LEAST_PUSH = 12;
const fullPush = () => Math.min(280, innerHeight * 0.36);
const pointers = new Map();
const aim = new Aim(scene, $("meter"));
const canvas = $("view");
let refused = false; // The browser does not let the page catch the mouse.
const caught = () => document.pointerLockElement === canvas;
const onScreen = (position) => {
  point.copy(position).project(camera);
  return [((point.x + 1) / 2) * innerWidth, ((1 - point.y) / 2) * innerHeight];
};

function showAim() {
  const mine = shown(myBall());
  if (mine && canShoot() && !overview && !watching) aim.show(mine.mesh.position, view.yaw, power);
  else aim.hide();
  canvas.classList.toggle("pushing", pushed !== undefined);
}
function push(dy) {
  // Forward adds power, back takes it away, at once and at any time.
  pushed = Math.min(LEAST_PUSH + fullPush(), Math.max(0, pushed - dy));
  power = pushed <= LEAST_PUSH ? undefined : (pushed - LEAST_PUSH) / fullPush();
}
function turn(dx, dy, speed = 1) {
  turned = performance.now();
  view.yaw += dx * 0.004 * speed;
  view.pitch = Math.min(1.35, Math.max(0.12, view.pitch + dy * 0.003 * speed));
}
function shoot() {
  if (power !== undefined && canShoot()) {
    socket.emit("shoot", Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw)), power);
  }
  cancel();
}
function cancel() {
  power = pushed = charging = undefined;
}
/** Ends the reveal of the hole for this player. */
function skip() {
  if (state?.phase !== "intro" || skipped) return false;
  skipped = true;
  renderInfo();
  return true;
}
async function catchMouse() {
  if (caught()) return;
  try {
    await canvas.requestPointerLock();
    refused = false;
  } catch {
    refused = true; // Everything also works by dragging.
  }
  if (state) renderInfo();
}
function freeMouse() {
  if (caught()) document.exitPointerLock();
}
document.addEventListener("pointerlockchange", () => {
  if (!caught()) cancel();
  if (state) renderInfo();
});

canvas.addEventListener("contextmenu", (event) => event.preventDefault());
canvas.addEventListener("pointerdown", (event) => {
  const mouse = event.pointerType === "mouse";
  const mine = shown(myBall());
  pointers.set(event.pointerId, [event.clientX, event.clientY]);
  if (!caught()) canvas.setPointerCapture(event.pointerId);
  if (skip()) return void (mouse && catchMouse());
  if (pointers.size > 1 || event.button) return cancel();
  watching = myBall()?.done ? watching : undefined;
  if (overview) return setOverview(false);
  if (mouse && !myBall()?.done) catchMouse();
  if (!mine || !canShoot()) return;
  const [x, y] = onScreen(mine.mesh.position);
  if (mouse || Math.hypot(x - event.clientX, y - event.clientY) < 90) pushed = 0;
});
canvas.addEventListener("pointermove", (event) => {
  const last = pointers.get(event.pointerId);
  if (!last && !caught()) return;
  const now = [event.clientX, event.clientY];
  const [dx, dy] = caught() ? [event.movementX, event.movementY] : [now[0] - last[0], now[1] - last[1]];
  if (last) pointers.set(event.pointerId, now);
  if (pointers.size === 2) {
    const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
    const apart = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
    return zoom(apart(last) / Math.max(1, apart(now)));
  }
  if (pushed === undefined) return turn(dx, dy);
  push(dy);
  turn(dx, 0, 0.35); // Fine aim
});
for (const type of ["pointerup", "pointercancel"]) {
  canvas.addEventListener(type, (event) => {
    pointers.delete(event.pointerId);
    // The right button calls a shot off.
    if (event.button > 0) return;
    if (pushed !== undefined) type === "pointerup" ? shoot() : cancel();
  });
}
const zoom = (factor) => (view.distance = Math.min(45, Math.max(4, view.distance * factor)));
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  zoom(Math.exp(event.deltaY * 0.001));
}, { passive: false });

const held = new Set();
addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const { code } = event;
  if (code.startsWith("Arrow")) {
    held.add(code);
    event.preventDefault();
  } else if ((code === "Space" || code === "Enter") && skip()) event.preventDefault();
  else if (code === "Space" && document.activeElement.localName !== "button") {
    event.preventDefault();
    if (!event.repeat && canShoot() && !overview) charging = performance.now();
  } else if (event.repeat) return;
  else if (code === "KeyV") setOverview(!overview);
  else if (code === "Escape") cancel();
});
addEventListener("keyup", ({ code }) => {
  held.delete(code);
  if (code === "Space" && charging !== undefined) shoot();
});
addEventListener("blur", () => {
  held.clear();
  cancel();
});
function readKeys(passed) {
  const way = (held.has("ArrowRight") ? 1 : 0) - (held.has("ArrowLeft") ? 1 : 0);
  if (way) turn(way * passed * 320, 0);
  if (held.has("ArrowUp")) zoom(1 - passed);
  if (held.has("ArrowDown")) zoom(1 + passed);
  // The power goes up and down while the space bar is held.
  if (charging !== undefined) power = 0.5 - 0.5 * Math.cos((performance.now() - charging) / 550);
}

function setOverview(on) {
  overview = on;
  $("overview").setAttribute("aria-pressed", on);
  cancel();
}
$("overview").addEventListener("click", () => {
  setOverview(!overview);
  $("overview").blur();
});

// --- Everything around it ---
function hint() {
  const ball = myBall();
  if (state.phase === "intro" && !skipped) return touch.matches ? "Tap to start" : "Click to start";
  if ((state.phase !== "play" && state.phase !== "intro") || !ball) return "";
  if (ball.done) return state.balls.some((b) => !b.done) ? "Pick a name on the right to watch them" : "";
  if (ball.shooter !== state.you) return `${playerOf(ball.shooter)?.name ?? "A teammate"} hits next`;
  if (touch.matches) return ball.strokes || hole?.index > 1 ? "" : "Push forward from your ball and let go. Drag beside it to aim.";
  if (!caught() && !refused) return "Click to aim with the mouse";
  if (!ball.strokes && hole?.index < 2) return `${refused ? "Drag with the right button" : "Move the mouse"} to aim. Hold the left button, push forward and let go.`;
  return ball.owners.length > 1 ? "Your turn" : "";
}
const number = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
function renderInfo() {
  const ball = myBall();
  setText($("keys"), caught() ? "Right click calls a shot off. Esc frees the mouse." : "");
  const me = playerOf(state.you);
  setText($("me"), me?.name ?? "");
  if (me && $("face").dataset.avatar !== String(me.avatar)) {
    $("face").dataset.avatar = me.avatar;
    $("face").replaceChildren(bust(me.avatar));
  }
  setText($("strokes"), ball ? `${ball.strokes} of ${state.limit} strokes` : "");
  setText($("hint"), hint());
  if (!hole) return;
  setText($("name"), hole.hole.name);
  setText($("where"), `Hole ${hole.index + 1} of ${hole.pars.length}, par ${hole.hole.par}`);
}
function renderBoard() {
  const rows = [];
  for (const side of state.sides) {
    if (side.team !== null) rows.push(el("li", "", el("div", `team team${side.team}`, el("span", "", side.name), el("span", "", number(side.total)))));
    for (const id of side.members) {
      const player = playerOf(id);
      const ball = state.balls.find((b) => b.owners.includes(id));
      const face = el("span", "face", bust(player.avatar));
      const now = !ball ? "" : ball.holed ? `in ${ball.strokes}` : ball.done ? "out" : String(ball.strokes);
      const row = el("button", id === state.you ? "you" : "", face, el("b", "", player.name), el("span", "now", now), el("span", "total", side.team === null ? number(side.total) : ""));
      row.type = "button";
      row.title = `Watch ${player.name}`;
      row.classList.toggle("away", !player.online);
      row.addEventListener("click", () => (watching = id === state.you && !myBall()?.done ? undefined : ball?.key));
      rows.push(el("li", "", row));
    }
  }
  $("board").replaceChildren(...rows);
}
function renderOverlay() {
  const { phase, sides, winners, you } = state;
  $("overlay").hidden = phase !== "score" && phase !== "end";
  if ($("overlay").hidden || !hole) return;
  const played = sides[0]?.holes.length ?? 0;
  const head = el("tr", "", el("th"), ...hole.pars.slice(0, played).map((_, i) => el("th", "", String(i + 1))), el("th", "", "Total"));
  const pars = el("tr", "", el("th", "", "Par"), ...hole.pars.slice(0, played).map((par) => el("td", "", String(par))), el("td", "", String(hole.pars.slice(0, played).reduce((a, b) => a + b, 0))));
  const rows = sides.map((side) => el("tr", side.members.includes(you) ? "you" : "",
    el("th", "", side.name),
    ...side.holes.map((score, i) => el("td", score === null ? "" : score < hole.pars[i] ? "under" : score > hole.pars[i] ? "over" : "", score === null ? "-" : number(score))),
    el("td", "", number(side.total))));
  const table = el("div", "scroll", el("table", "", el("thead", "", head, pars), el("tbody", "", ...rows)));
  if (phase === "score") return $("overlay").replaceChildren(el("h1", "", hole.hole.name), table, onward());
  const best = sides.filter((side) => winners.includes(side.id));
  const title = !best.length ? "Round finished" : best.length > 1 ? `${best.map((side) => side.name).join(" and ")} tie` : `${best[0].name} wins!`;
  const faces = el("div", "winners", ...best.flatMap((side) => side.members).slice(0, 8).map((id) => el("span", "", bust(playerOf(id).avatar))));
  $("overlay").replaceChildren(faces, el("h1", "", title), table, onward());
}
/** What comes after the scores, how soon, and a button to get there earlier. */
function onward() {
  const { next, ready, players, you } = state;
  const here = players.filter((player) => player.online).length;
  const text = next ? el("p", "", el("small", "", `Hole ${hole.index + 2} of ${hole.pars.length}`), next) : el("p", "", el("small", "", "Then"), "Back to the lobby");
  const seconds = el("b");
  seconds.id = "seconds";
  const bar = el("i");
  bar.id = "bar";
  const button = el("button", "btn go", ready.includes(you) ? "Ready" : next ? "Next hole" : "Lobby");
  button.type = "button";
  button.disabled = ready.includes(you);
  button.addEventListener("click", () => socket.emit("ready", hole.index));
  const count = el("small", "count", ready.length && here > 1 ? `${ready.length} of ${here} players are ready` : "");
  return el("div", "onward", text, seconds, button, el("span", "track", bar), count);
}
let calloutTimer;
function callout(text, small) {
  const box = $("callout");
  box.replaceChildren(text, ...(small ? [el("small", "", small)] : []));
  box.classList.remove("show");
  void box.offsetWidth; // Starts the animation again
  box.classList.add("show");
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => box.classList.remove("show"), 3000);
}

socket.on("hole", (next) => {
  const again = hole && hole.index === next.index && hole.hole.name === next.hole.name;
  hole = next;
  moves = [];
  clock = undefined;
  if (again) return;
  course.build(next);
  warmUp();
  watching = undefined;
  skipped = false;
  setOverview(false);
  view.yaw = -Math.PI / 2; // Every hole leads away from its tee in this direction.
  view.pitch = 0.45;
});
socket.on("state", (next) => {
  const old = state;
  state = next;
  endsAt = performance.now() + state.left;
  if (old?.phase !== state.phase) lasts = Math.max(1, state.left);
  // Names and buttons need a free mouse.
  if (state.phase === "score" || state.phase === "end" || myBall()?.done) freeMouse();
  renderBalls();
  renderInfo();
  renderBoard();
  if (old?.phase !== state.phase || state.phase === "score" || state.phase === "end") renderOverlay();
  if (old && old.phase !== state.phase) {
    if (state.phase === "play") play("start");
    if (state.phase === "end") play("win");
    if (state.phase !== "play") cancel();
  }
});
socket.on("fx", ({ type, ball: key, tricks = [] }) => {
  const ball = state?.balls.find((b) => b.key === key);
  // Balls are drawn a little late, and so are their sounds.
  setTimeout(() => {
    play(type);
    if (!ball || !state) return;
    const mine = ball.owners.includes(state.you);
    const owner = playerOf(ball.owners[0]);
    const name = !owner ? "Somebody" : state.format === "shared" ? `Team ${TEAM_NAMES[owner.team]}` : owner.name;
    if (type === "cup") {
      const { strokes } = state.balls.find((b) => b.key === key) ?? ball;
      const special = tricks.filter((trick) => trick !== "Hole in one");
      const ace = tricks.includes("Hole in one");
      if (mine) callout(ace ? "Hole in one!" : `In after ${strokes}`, special.join(" + "));
      else if (ace || special.length > 1) callout(ace ? `${name}: hole in one!` : `${name} sinks it`, special.join(" + "));
      if (ace) play("good");
    } else if (mine && type === "splash") callout("Splash!", "Back to where you were");
    else if (mine && type === "out") callout("Out of bounds", "Back to where you were");
  }, DELAY * 1000);
});

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
  $("sound").title = soundOn() ? "Turn sound off" : "Turn sound on";
  $("sound").setAttribute("aria-label", $("sound").title);
}
$("sound").addEventListener("click", () => {
  toggleSound();
  renderSound();
  $("sound").blur();
});
renderSound();

let lastFrame = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now();
  keepPace((now - lastFrame) / 1000);
  const passed = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!state || !hole) return;
  const t = clock === undefined ? 0 : now / 1000 + clock - DELAY;
  readKeys(passed);
  course.animate(t, passed, camera);
  moveBalls(t, passed);
  moveShadows();
  moveTrails(now / 1000);
  moveCamera(passed);
  showAim();
  canvas.classList.toggle("ready", Boolean(canShoot()));
  renderer.render(scene, camera);
  moveTags();
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  if (!$("overlay").hidden) {
    setText($("seconds"), left);
    $("bar").style.transform = `scaleX(${Math.max(0, Math.min(1, (endsAt - now) / lasts))})`;
  }
  setText($("clock"), state.phase === "play" ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "");
  $("clock").classList.toggle("late", left <= 10);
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
  offline = setTimeout(() => setText($("connection"), "Reconnecting"), 1500);
});
socket.on("connect_error", () => {
  // A refused connection usually means the login has run out. Reloading the room shows the sign-in page.
  if (++failures === 2) fetch("/api/me").then((res) => res.status === 401 && parent.location.reload(), () => {});
});
