import { Bomb, Book } from "./crosswired-bomb.js";
import { GESTURES, Hand, handTurn, LASTS, SHAPE, Solids, TIP, turnBy } from "./crosswired-hands.js";
import { Figure } from "./crosswired-people.js";
import { reflections } from "./crosswired-materials.js";
import { buildRoom, DEEP, duck, outline, stool, TABLE } from "./crosswired-room.js";
import { icon } from "./drawing.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";
import { canTalk, Voice } from "./voice.js";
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
const button = (className, key, action, ...children) => {
  const element = el("button", className, ...children);
  element.type = "button";
  element.dataset.key = key;
  element.addEventListener("click", action);
  return element;
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { PI, min, max, sin, cos, atan2 } = Math;

const LOUD = '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>';
const QUIET = '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>';
const MIC = '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>';
const MIC_OFF = `${MIC}<path d="M4 4l16 16"/>`;
const ROLES = {
  blind: {
    name: "Blind",
    game: "You do everything on the bomb, but you only feel shapes. Hold your finger on a small plate to count its bumps, and say what you feel. Do what Deaf tells you.",
    call: "Change nothing and stay unmuted.",
    test: "Press Ready when you hear Deaf and no longer hear Mute.",
    undo: "You have nothing to change.",
    voice: "During the bomb you hear Deaf, but not Mute.",
    start: "Describe what is in front of you",
  },
  deaf: {
    name: "Deaf",
    game: "You see the bomb and Mute's hands. Say out loud which colours, numbers and symbols you see. Then tell Blind what Mute shows you. You cannot hear any answers.",
    call: "In the Voice settings, set Output Volume to 0. Do not press Deafen, because that turns off your microphone as well.",
    test: "Say something, so that the others can check if they hear you. Press Ready when you hear nobody.",
    undo: "Turn your Output Volume back up.",
    voice: "During the bomb you hear nobody, but the others hear you. The game does that by itself.",
    start: "Say what you see on the bomb, and watch Mute",
  },
  mute: {
    name: "Mute",
    game: "You have the manual. Listen to both of them, look it up, and show Deaf the answer with your hands. Hold up fingers for numbers, and point at a mug for its colour.",
    call: "Mute your microphone.",
    test: "Press Ready when you are muted and hear the others.",
    undo: "Unmute your microphone.",
    voice: "During the bomb your microphone is off, but you hear the others. The game does that by itself.",
    start: "Look down for the manual, look up for Deaf",
  },
};
const time = (ms) => {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};
const counted = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

const socket = io({ path: "/crosswired/socket.io", transports: ["websocket"], autoConnect: false });
let state;
let arrivedAt = 0;
const me = () => state?.people.find((person) => person.id === state.you);
const playing = () => state?.phase === "play";
/** Deaf hears nothing during a bomb. */
const sound = (name) => playing() && me()?.role === "deaf" ? undefined : play(name);

// --- Voice chat ---
const voice = new Voice((packet) => socket.connected && socket.emit("talk", packet), () => {
  socket.emit("voice", voice.on);
  panelKey = undefined;
  if (state) render();
});
let joining = false;
async function joinVoice() {
  joining = true;
  panelKey = undefined;
  render();
  try {
    await voice.join();
  } catch (error) {
    console.error("Voice:", error);
    voice.leave();
  }
  joining = false;
  panelKey = undefined;
  render();
}
socket.on("talk", ([id, packet]) => {
  if (!(playing() && me()?.role === "deaf")) voice.hear(id, packet);
});
/** The server decides who hears whom. This also closes the microphone here, so that nothing is sent for nothing. */
const silenced = () => playing() && !["blind", "deaf"].includes(me()?.role);
function renderMic() {
  const mic = $("mic");
  mic.hidden = !voice.on;
  const off = voice.muted || silenced() || !voice.microphone;
  const title = !voice.microphone ? "No microphone" : silenced() ? "Your microphone is off during the bomb" : voice.muted ? "Turn your microphone on (M)" : "Turn your microphone off (M)";
  if (mic.title === title) return;
  mic.title = title;
  mic.setAttribute("aria-label", title);
  mic.classList.toggle("off", off);
  mic.replaceChildren(icon(off ? MIC_OFF : MIC));
}
function toggleMic() {
  if (!voice.on || !voice.microphone || silenced()) return;
  voice.muted = !voice.muted;
  renderMic();
}
$("mic").addEventListener("click", () => {
  toggleMic();
  $("mic").blur(); // Space is for looking closer
});
document.addEventListener("keydown", (event) => {
  if (event.code === "KeyM" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) toggleMic();
});
socket.on("gone", () => voice.leave());

// --- The world ---
await document.fonts.load("40px Bagel").catch(() => {}); // For the writing on signs, clocks and pages
const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.NeutralToneMapping;
const camera = new THREE.PerspectiveCamera(60, 1, 0.04, 30);
const scene = new THREE.Scene();
scene.background = new THREE.Color(DEEP);
scene.environment = reflections(renderer);
scene.environmentIntensity = 0.42;
const room = buildRoom();
scene.add(room.room);
const BOMB_AT = V(0, TABLE, 0.08);

camera.layers.enable(1); // Light and shade that only sighted people see

// --- What Blind knows: outlines in the dark ---
/** The bomb and my own hand. Everything else is drawn from the edges in the real scene. */
const dark = new THREE.Scene();
const darkLight = new THREE.DirectionalLight("#ffffff", 1.6);
darkLight.position.set(-1, 3, 1);
dark.add(darkLight, new THREE.HemisphereLight("#ffffff", "#9a9a9a", 1.9));
const surfaces = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
const shapes = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
const NEAR = 0.04;
const edges = new THREE.Scene();
edges.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { normals: { value: shapes.texture }, depths: { value: shapes.depthTexture }, near: { value: NEAR } },
  depthFunc: THREE.AlwaysDepth,
  vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
  // Along a flat surface 1 / distance changes evenly. Where it does not, or where the surface turns, there is an edge.
  fragmentShader: `
    uniform sampler2D normals; uniform sampler2D depths; uniform float near;
    float close(ivec2 at) { return 1.0 - texelFetch(depths, clamp(at, ivec2(0), textureSize(depths, 0) - 1), 0).r; }
    vec3 facing(ivec2 at) { return texelFetch(normals, clamp(at, ivec2(0), textureSize(depths, 0) - 1), 0).xyz * 2.0 - 1.0; }
    void main() {
      ivec2 at = ivec2(gl_FragCoord.xy);
      float here = close(at);
      float bend = 0.0;
      float turn = 0.0;
      for (int i = 0; i < 2; i++) {
        ivec2 step = i == 0 ? ivec2(1, 0) : ivec2(0, 1);
        bend = max(bend, abs(close(at + step) + close(at - step) - 2.0 * here) / max(here, 1e-5));
        turn = max(turn, 1.0 - dot(facing(at + step), facing(at - step)));
      }
      float edge = max(smoothstep(0.03, 0.08, bend), smoothstep(0.25, 0.7, turn));
      float far = near / max(here, 1e-5);
      gl_FragColor = vec4(vec3(edge * mix(0.72, 0.13, smoothstep(1.7, 3.7, far))), 1.0);
      gl_FragDepth = 1.0 - here;
    }`,
})));
function drawDark() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (shapes.width !== size.x || shapes.height !== size.y) shapes.setSize(size.x, size.y);
  const { background } = scene;
  scene.background = null;
  scene.overrideMaterial = surfaces;
  camera.layers.disable(1);
  renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0, 1);
  renderer.setRenderTarget(shapes);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = true;
  camera.layers.enable(1);
  scene.overrideMaterial = null;
  scene.background = background;
  renderer.render(edges, camera);
  renderer.autoClear = false;
  renderer.render(dark, camera);
  renderer.autoClear = true;
}

/** Slow computers get a coarser picture instead of a jerky one. */
let detail = 1;
const pace = { time: 0, frames: 0 };
function keepPace(ms) {
  // Long breaks come from the browser, for example in a tab that is hidden.
  if (ms > 150 || document.hidden) return void (pace.time = pace.frames = 0);
  pace.time += ms;
  if (++pace.frames < 90) return;
  if (pace.time / pace.frames > 24 && detail > 0.5) {
    detail *= 0.8;
    resize();
  }
  pace.time = pace.frames = 0;
}

function resize() {
  renderer.setPixelRatio(min(devicePixelRatio, 2) * detail);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
}
addEventListener("resize", resize);
resize();

// --- Who sits where ---
function seatOf(person) {
  const same = state.people.filter((other) => other.role === person.role);
  const s = same.indexOf(person) ? 1 : -1;
  const [x, z, tx, tz] = {
    blind: [same.length > 1 ? s * 0.48 : 0, 1.42, 0, 0],
    deaf: [s * 1.5, 0.45, s * 0.1, -0.5],
    mute: [s * 0.74, -1.34, s * 0.62, 0.2],
  }[person.role];
  const turn = atan2(tx - x, tz - z);
  return { x, z, s, turn, eye: V(x + sin(turn) * 0.34, person.role === "blind" ? 1.62 : 1.5, z + cos(turn) * 0.34) };
}
/** How far each role can look around, and where to when the mouse is in the middle. */
const VIEW = {
  blind: { pitch: -0.98, yawBy: 0.62, pitchBy: 0.5, up: 0.95 },
  deaf: { pitch: -0.42, yawBy: 1.05, pitchBy: 0.62 },
  mute: { pitch: -0.4, yawBy: 0.95, pitchBy: 0.62 },
};
/** The manual lies next to the mugs, not in front of them. */
const bookPlace = (seat) => ({ at: V(seat.eye.x + sin(seat.turn) * 0.33 - seat.s * 0.19, 1.05, seat.eye.z + cos(seat.turn) * 0.33), eye: seat.eye });

const figures = new Map();
const books = new Map();
function placePeople() {
  const seated = state.people.filter((person) => person.role);
  for (const [id, figure] of figures) if (!seated.some((person) => person.id === id && figure.key === keyOf(person))) {
    figure.leave();
    figure.stool.removeFromParent();
    books.get(id)?.group.removeFromParent();
    books.delete(id);
    figures.delete(id);
  }
  for (const person of seated) if (!figures.has(person.id)) {
    const seat = seatOf(person);
    const figure = new Figure(person.avatar, person.role);
    figure.key = keyOf(person);
    figure.solids = solids;
    figure.enter(scene, seat);
    figure.stool = stool();
    figure.stool.position.set(seat.x, 0, seat.z);
    scene.add(figure.stool);
    figures.set(person.id, figure);
    if (person.role === "mute") {
      const book = new Book();
      const { at, eye } = bookPlace(seat);
      book.group.position.copy(at);
      book.group.lookAt(eye);
      scene.add(book.group);
      books.set(person.id, book);
      // The left hand holds its left edge, with the fingers behind it and the thumb in front.
      const { matrixWorld, quaternion } = book.group;
      book.group.updateMatrixWorld();
      const slant = new THREE.Vector3(0.99, 0, -0.14);
      figure.holds = { at: V(-0.3, -0.07, 0.01).applyMatrix4(matrixWorld), turn: turnBy(slant, V(0, 1, 0), true).premultiply(quaternion) };
    }
  }
}
const keyOf = (person) => {
  const seat = seatOf(person);
  return [person.role, person.avatar, seat.x, seat.z].join();
};

// --- My own hand ---
const rig = { hand: new Hand(), left: new Hand(), shape: 0, yaw: 0, pitch: 0, lean: 0 };
rig.left.group.scale.set(-1, 1, 1);
/** What hands must not go through. Things on the bomb move, so it is read again now and then. */
const solids = new Solids();
let readAt = 0;
function readSolids() {
  if (clock - readAt < 0.4) return;
  readAt = clock;
  solids.read([...room.solid, ...(bomb?.group.visible ? [bomb.group] : []), ...[...books.values()].map(({ group }) => group)], bomb?.targets ?? []);
}
const pointer = { x: 0, y: 0, down: false };
const ray = new THREE.Raycaster();
let bomb;
let leaning = false;
let target; // What Blind's finger is on
let held; // A cable that is being cut
let dwell = 0;

const setShape = (shape) => {
  rig.shape = rig.shape === shape ? SHAPE.point : shape;
  renderGestures();
};

function aim(dt) {
  const { role } = me();
  const seat = seatOf(me());
  const view = VIEW[role];
  const ease = 1 - Math.exp(-9 * dt);
  rig.lean += ((leaning ? 1 : 0) - rig.lean) * ease;
  // Leaning in: Deaf looks at the bomb, Mute at the manual.
  const goal = role === "mute" ? books.get(state.you).group.position : BOMB_AT;
  const close = role === "mute" ? seat.eye.clone().lerp(goal, 0.32) : role === "deaf" ? V(seat.s * 0.5, 1.42, 0.62) : V(seat.eye.x * 0.6, 1.4, 0.62);
  const eye = seat.eye.clone().lerp(close, rig.lean);
  const to = goal.clone().sub(close).normalize();
  let leanYaw = atan2(to.x, to.z) - seat.turn;
  leanYaw = atan2(sin(leanYaw), cos(leanYaw));
  const mix = (a, b) => a + (b - a) * (leaning ? 1 : 0);
  const yaw = mix(role === "deaf" ? seat.s * -0.13 : 0, leanYaw) - pointer.x * mix(view.yawBy, 0.24);
  const pitch = mix(view.pitch, Math.asin(to.y)) + pointer.y * mix(pointer.y > 0 ? view.up ?? view.pitchBy : view.pitchBy, 0.2);
  rig.yaw += (yaw - rig.yaw) * ease;
  rig.pitch += (pitch - rig.pitch) * ease;
  const turn = seat.turn + rig.yaw;
  const look = V(sin(turn) * cos(rig.pitch), sin(rig.pitch), cos(turn) * cos(rig.pitch));
  camera.position.copy(eye);
  if (shake > 0.002) camera.position.add(V(sin(clock * 71), sin(clock * 83), sin(clock * 67)).multiplyScalar(shake * 0.03));
  camera.lookAt(eye.clone().add(look));
  camera.updateMatrixWorld();

  // The hand is where the pointer is.
  ray.setFromCamera(pointer, camera);
  const direction = ray.ray.direction.clone();
  let distance = role === "blind" ? 1.1 : 0.6;
  let next;
  if (role === "blind") {
    const hit = ray.intersectObjects(bomb.targets, false)[0];
    const solid = ray.intersectObject(bomb.group, true).find(({ object }) => object.visible && !object.userData.plain);
    if (solid) distance = solid.distance;
    if (hit && (!solid || hit.distance < solid.distance + 0.06)) next = hit.object;
  } else if (role === "mute") {
    const page = ray.intersectObjects(books.get(state.you).pages.map(({ page }) => page), false)[0];
    if (page) distance = page.distance;
  }
  if (role !== "blind" && rig.shape === SHAPE.point) {
    // Pointing really touches things that are close enough, so that the others see what is meant.
    const thing = ray.intersectObjects([...room.solid, bomb.group], true).find(({ object }) => object.visible && !object.userData.plain);
    const free = distance === 0.6;
    if (thing && thing.distance < (free ? 1.25 : distance)) distance = thing.distance;
  }
  const spot = ray.ray.at(distance - 0.004, V());
  // Fingers find the middle of what they touch, so that Deaf can tell which cable it is.
  if (next) spot.copy(next.getWorldPosition(V())).add(V(0, next.userData.top ?? 0.012, 0));
  const right = V(-cos(turn), 0, sin(turn));
  const down = V(0, role === "blind" ? -0.62 : -0.42, 0);
  const shoulder = eye.clone().addScaledVector(right, role === "blind" ? 0.38 : 0.64).add(down);
  const shape = role === "blind" ? (held ? SHAPE.fist : SHAPE.point) : rig.shape;
  const pointing = shape === SHAPE.point || role === "blind";
  // My own hand is smaller up close, so that it does not hide so much.
  const size = role === "blind" ? 0.62 : leaning && pointing ? 0.6 : 0.9;
  press *= Math.exp(-10 * dt);
  /** The middle of the hand, if its finger is on the spot. */
  const palmAt = (quaternion, scale) => spot.clone().sub(TIP.clone().multiplyScalar(scale).applyQuaternion(quaternion));
  let quaternion = handTurn(shape, direction);
  let place = () => spot;
  if (pointing) {
    // From the lower right if there is room for the hand, so that the finger can be seen. Otherwise from higher up.
    const up = V(0, 1, 0).applyQuaternion(camera.quaternion);
    const from = (ahead, side, rise) => direction.clone().multiplyScalar(ahead).addScaledVector(right, -side).addScaledVector(up, rise).normalize();
    const line = spot.clone().sub(shoulder).normalize();
    const ways = [line, from(0.7, 0.55, 0.5), from(1, 0.55, 0.4), from(1, 0.6, 0), direction, ...[2, 4, 6, 8].map((n) => line.clone().lerp(V(0, -1, 0), n / 8).normalize())];
    let best = -9;
    for (const way of ways) {
      if (best >= 0) break;
      const turned = handTurn(SHAPE.point, way);
      const palm = palmAt(turned, 1.1);
      const free = min(solids.room(palm, 0.055), solids.room(palm.clone().lerp(spot, 0.32).add(V(0, -0.018, 0).applyQuaternion(turned)), 0.032), solids.room(palm.lerp(spot, 0.6), 0.01));
      if (free <= best) continue;
      best = free;
      quaternion = turned;
    }
    place = (scale) => palmAt(quaternion, scale);
  } else {
    // Signs stay in front of everything.
    for (let far = distance; far > 0.3 && solids.room(spot, 0.11) < 0; far -= 0.03) ray.ray.at(far, spot);
  }
  const { hand } = rig;
  const mine = doing && gestureHands(eye, turn);
  const { group } = hand;
  if (mine?.[1]) {
    hand.shape = mine[1].shape;
    group.position.lerp(mine[1].at, ease);
    group.quaternion.slerp(mine[1].turn, ease);
    group.scale.setScalar(0.8);
  } else {
    hand.shape = shape;
    const goal = place(size).clone();
    // On its way it goes around things. The place it goes to is free already.
    if (group.position.distanceTo(goal) > 0.07) solids.push(group.position, 0.05 * size);
    group.position.lerp(goal.addScaledVector(direction, press * 0.02), 1 - Math.exp(-(pointing ? 32 : 18) * dt));
    group.quaternion.slerp(quaternion, 1 - Math.exp(-22 * dt));
    group.scale.setScalar(size);
  }
  hand.tick(dt);
  // The left hand holds the manual, or helps with a gesture.
  const { left } = rig;
  const holds = figures.get(state.you).holds;
  const other = mine?.[0] ?? (holds && { ...holds, shape: SHAPE.grip });
  left.group.visible = Boolean(other);
  if (other) {
    left.shape = other.shape;
    left.group.position.lerp(other.at, ease);
    left.group.quaternion.slerp(other.turn, ease);
    const scale = mine?.[0] ? 0.8 : 1;
    left.group.scale.set(-scale, scale, scale);
    left.tick(dt);
  }
  if (role === "blind") feel(next, dt);
  // The others see it in full size.
  sendPose(shape, place(shape ? 1.45 : 1.1), quaternion);
}
let press = 0;

let sentAt = 0;
let sent = "";
function sendPose(shape, at, quaternion) {
  const now = performance.now();
  if (now - sentAt < 70) return;
  const pose = [rig.yaw, rig.pitch, ...at, ...quaternion].map((n) => Math.round(n * 1000) / 1000);
  const text = JSON.stringify([pose, shape]);
  if (text === sent && now - sentAt < 1000) return;
  sent = text;
  sentAt = now;
  socket.emit("pose", pose, shape);
}

// --- What Blind does ---
const act = (part, what, n) => socket.emit("act", part, what, n);
const CUT = 0.55; // Seconds, so that nobody cuts by accident
function feel(next, dt) {
  if (next !== target) {
    for (const [mesh, color] of [[target?.userData.mesh, 0xffffff], [next?.userData.mesh, 0xffd04d]]) mesh?.userData.lines?.material.color.set(color);
    target = next;
    dwell = 0;
    held = undefined;
    if (next) sound("tick");
  }
  dwell += dt;
  const data = target?.userData;
  const part = data && state.felt[data.part];
  if (data?.touch && dwell > 0.35 && !part.solved) {
    if (part.kind === "dial" ? part.bumps === null : part.bumps[data.n] === null) {
      act(data.part, "touch", data.n);
      dwell = -1; // Asks again only if there is no answer
    }
  }
  if (held !== undefined) {
    held += dt;
    if (held >= CUT) {
      act(data.part, "cut", data.n);
      held = undefined;
    }
  }
  let words = "";
  if (part?.solved) words = "done";
  else if (data) {
    const bumps = data.touch && (part.kind === "dial" ? part.bumps : part.bumps[data.n]);
    words = bumps ? counted(bumps, "bump") : { cable: part.cut?.[data.n] ? "cut" : "cable, hold to cut", lever: "lever", plate: "feeling it", key: "key" }[data.name] ?? data.name;
    if (data.name === "lever") words = `lever, ${part.up[data.n] ? "up" : "down"}${bumps ? `, ${words}` : ""}`;
  }
  const tip = $("tip");
  tip.hidden = !words;
  setText(tip, words);
  tip.style.transform = `translate(${((pointer.x + 1) / 2) * innerWidth + 26}px, ${((1 - pointer.y) / 2) * innerHeight - 84}px)`;
  tip.style.setProperty("--cut", held === undefined ? 0 : held / CUT);
}

function pressDown() {
  press = 1;
  const { role } = me();
  if (role === "blind" && target) {
    const data = target.userData;
    if (state.felt[data.part].solved || !data.what) return;
    if (data.hold) return void (held = state.felt[data.part].cut[data.n] ? undefined : 0);
    bomb.use(data);
    act(data.part, data.what, data.n);
    sound("knock");
  }
  if (role === "mute") {
    const book = books.get(state.you);
    ray.setFromCamera(pointer, camera);
    const page = ray.intersectObjects(book.pages.map(({ page }) => page), false)[0];
    if (page) {
      book.turn(page.object.userData.turn);
      sound("card");
    }
  }
}

const follow = (event) => {
  pointer.x = (event.clientX / innerWidth) * 2 - 1;
  pointer.y = 1 - (event.clientY / innerHeight) * 2;
};
$("view").addEventListener("pointermove", follow);
$("view").addEventListener("pointerdown", (event) => {
  follow(event);
  if (!playing() || !me()?.role) return;
  if (event.button === 2) return void (leaning = true);
  if (event.pointerType === "touch") {
    // The view and the finger have to get there first.
    setTimeout(() => playing() && pressDown(), 280);
  } else pressDown();
});
addEventListener("pointerup", (event) => {
  held = undefined;
  if (event.button === 2) leaning = false;
});
document.addEventListener("contextmenu", (event) => event.preventDefault());
addEventListener("blur", () => (leaning = false));

const SIGNS = [["1", 1], ["2", 2], ["3", 3], ["4", 4], ["5", 5], ["Q", SHAPE.up], ["E", SHAPE.down], ["R", SHAPE.fist]];
document.addEventListener("keydown", (event) => {
  if (!playing() || !me()?.role || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === "Space") {
    leaning = true;
    return event.preventDefault();
  }
  if (event.repeat) return;
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(event.code)?.[1];
  const shape = SIGNS.find(([key]) => key === (digit ?? event.key.toUpperCase()))?.[1];
  if (shape && me().role !== "blind") setShape(shape);
  if (event.code === "KeyF") throwDuck();
  if (me().role === "mute" && (event.code === "KeyA" || event.code === "KeyD")) books.get(state.you).turn(event.code === "KeyA" ? -1 : 1);
});
document.addEventListener("keyup", (event) => event.code === "Space" && (leaning = false));

// --- The gesture wheel ---
/** My own gesture, and how long it has been going on. */
let doing;
let chosen;
let wheelAt;
const wheel = $("wheel");
/** Where my own hands are during a gesture, in front of my eyes. */
function gestureHands(eye, turn) {
  const facing = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn);
  const front = camera.getWorldDirection(V());
  const side = V(cos(turn), 0, -sin(turn));
  return [1, -1].map((s) => {
    const pose = GESTURES[doing.n].hands(doing.t, s);
    if (!pose) return;
    const [shape, [x, y], fingers, thumb] = pose;
    const [, [x0, y0]] = GESTURES[doing.n].hands(0, s);
    const at = eye.clone().addScaledVector(front, 0.5).addScaledVector(side, s * 0.15 + (x - x0) * 0.6).add(V(0, -0.09 + (y - y0) * 0.6, 0));
    return { shape, at: solids.push(at, 0.06), turn: turnBy(V(...fingers), V(...thumb), s > 0).premultiply(facing) };
  });
}
function gesture(n) {
  if (!me()?.role) return;
  doing = { n, t: 0 };
  figures.get(state.you)?.show(n);
  socket.emit("gesture", n);
  sound("join");
}
socket.on("gesture", ([id, n]) => figures.get(id)?.show(n));

let wanted;
const faces = GESTURES.map(({ name }, n) => {
  const face = el("canvas");
  Object.assign(face, { width: 240, height: 240 });
  const item = button("face", `gesture-${n}`, () => {
    chosen = n;
    closeWheel(true);
  }, face, el("span", "", name));
  const angle = (n / GESTURES.length) * 2 * PI;
  item.style.setProperty("--x", sin(angle).toFixed(3));
  item.style.setProperty("--y", (-cos(angle)).toFixed(3));
  wheel.append(item);
  return face;
});
/** Takes a picture of my own character for each gesture. It is drawn into a corner of the view before the real picture. */
function drawFaces() {
  const { avatar, role } = wanted;
  wanted = undefined;
  const studio = new THREE.Scene();
  studio.background = new THREE.Color("#f3eee2");
  studio.environment = scene.environment;
  studio.environmentIntensity = 0.7;
  const lamp = new THREE.DirectionalLight("#fff3e0", 2.6);
  lamp.position.set(-1.5, 3, 4);
  studio.add(lamp, new THREE.HemisphereLight("#ffffff", "#b9a58c", 1.5));
  const eye = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  eye.layers.enable(1);
  eye.position.set(0, 1.2, 3.3);
  eye.lookAt(0, 1.16, 0);
  const size = Math.floor(min(240, innerWidth, innerHeight));
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, size, size);
  renderer.setScissor(0, 0, size, size);
  const ratio = renderer.getPixelRatio();
  const view = $("view");
  GESTURES.forEach((_, n) => {
    const figure = new Figure(avatar, role);
    figure.enter(studio, { x: 0, z: 0, turn: 0 });
    figure.phase = 0;
    figure.blink = 9;
    figure.show(n);
    for (let i = 0; i < 45; i++) figure.tick(i / 50, 1 / 50);
    renderer.render(studio, eye);
    faces[n].getContext("2d").drawImage(view, 0, view.height - size * ratio, size * ratio, size * ratio, 0, 0, 240, 240);
    figure.leave();
  });
  renderer.setScissorTest(false);
  resize();
}
const openWheel = () => {
  if (!wheel.hidden || !me()?.role) return;
  chosen = undefined;
  held = undefined;
  leaning = false;
  const half = min(250, innerWidth / 2, innerHeight / 2);
  const within = (at, size) => max(half, min(size - half, at));
  wheelAt = [within(((pointer.x + 1) / 2) * innerWidth, innerWidth), within(((1 - pointer.y) / 2) * innerHeight, innerHeight)];
  wheel.style.setProperty("--left", `${wheelAt[0]}px`);
  wheel.style.setProperty("--top", `${wheelAt[1]}px`);
  wheel.hidden = false;
  mark();
};
function closeWheel(play) {
  if (wheel.hidden) return;
  wheel.hidden = true;
  if (play && chosen !== undefined) gesture(chosen);
}
const mark = () => [...wheel.children].forEach((item, n) => item.classList.toggle("chosen", n === chosen));
// It is enough to move the mouse in the right direction.
wheel.addEventListener("pointermove", (event) => {
  const [x, y] = [event.clientX - wheelAt[0], event.clientY - wheelAt[1]];
  chosen = Math.hypot(x, y) < 55 ? undefined : Math.round((atan2(x, -y) / (2 * PI)) * GESTURES.length + GESTURES.length) % GESTURES.length;
  mark();
});
wheel.addEventListener("click", (event) => event.target === wheel && closeWheel(true));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeWheel(false);
  if (event.code === "KeyG" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) openWheel();
});
document.addEventListener("keyup", (event) => event.code === "KeyG" && closeWheel(true));
addEventListener("blur", () => closeWheel(false));

// --- Rubber ducks ---
const flying = [];
let shake = 0;
function throwDuck() {
  const look = camera.getWorldDirection(V());
  let best;
  for (const person of state.people) {
    if (!person.role || person.id === state.you) continue;
    const seat = seatOf(person);
    const angle = V(seat.x, 1.2, seat.z).sub(camera.position).normalize().angleTo(look);
    if (!best || angle < best.angle) best = { angle, id: person.id };
  }
  if (best) socket.emit("duck", best.id);
}
socket.on("duck", ([from, to]) => {
  const hitMe = to === state.you && playing();
  const start = from === state.you && playing() ? rig.hand.group.position.clone() : figures.get(from)?.hands[1].group.position.clone();
  const person = state.people.find((one) => one.id === to);
  if (!start || !person?.role) return;
  const seat = seatOf(person);
  const end = hitMe ? camera.position.clone().add(camera.getWorldDirection(V()).multiplyScalar(0.25)) : V(seat.x + sin(seat.turn) * 0.3, 1.32, seat.z + cos(seat.turn) * 0.3);
  const mesh = duck(1.5);
  scene.add(mesh);
  flying.push({ mesh, start, end, at: 0, to, hitMe });
});
function fly(dt) {
  for (const one of [...flying]) {
    one.at += dt;
    const part = one.at / 0.5;
    if (part >= 1 && !one.fall) {
      one.fall = V((Math.random() - 0.5) * 1.2, 1.4, (Math.random() - 0.5) * 1.2);
      sound("quack");
      if (one.hitMe) shake = 1;
      else figures.get(one.to)?.hit();
    }
    if (one.fall) {
      one.mesh.position.addScaledVector(one.fall, dt);
      one.fall.y -= 7 * dt;
      if (one.mesh.position.y < 0) {
        one.mesh.removeFromParent();
        flying.splice(flying.indexOf(one), 1);
      }
    } else {
      one.mesh.position.lerpVectors(one.start, one.end, part);
      one.mesh.position.y += sin(part * PI) * 0.35;
    }
    one.mesh.rotation.x += dt * 13;
    one.mesh.rotation.y += dt * 5;
  }
}

// --- Bang, and confetti ---
const bits = [];
function burst(kind) {
  const bang = kind === "bang";
  const colors = bang ? ["#ffd43b", "#ff8a2b", "#f0432e", "#4a4d55", "#26282e"] : ["#f0432e", "#ffc62b", "#3fb950", "#2f7ff0", "#ff8fc4"];
  for (let i = 0; i < 90; i++) {
    const material = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true });
    const mesh = new THREE.Mesh(bang ? new THREE.IcosahedronGeometry(0.1 + Math.random() * 0.16, 1) : new THREE.BoxGeometry(0.05, 0.004, 0.03), material);
    mesh.position.set((Math.random() - 0.5) * 0.4, 1, (Math.random() - 0.5) * 0.4);
    const angle = Math.random() * 2 * PI;
    const speed = bang ? 1 + Math.random() * 3 : 0.4 + Math.random() * 1.5;
    scene.add(mesh);
    bits.push({ mesh, bang, speed: V(cos(angle) * speed, 1 + Math.random() * 3, sin(angle) * speed), life: bang ? 0.9 + Math.random() * 1.5 : 3.5 });
  }
}
function scatter(dt) {
  for (const bit of [...bits]) {
    bit.life -= dt;
    bit.mesh.position.addScaledVector(bit.speed, dt);
    bit.speed.multiplyScalar(Math.exp(-(bit.bang ? 1.8 : 1.4) * dt));
    bit.speed.y -= (bit.bang ? -0.5 : 1.7) * dt;
    if (bit.bang) bit.mesh.scale.multiplyScalar(1 + dt * 0.9);
    else bit.mesh.rotation.set(bit.life * 5, bit.life * 3, bit.life * 4);
    bit.mesh.material.opacity = min(1, bit.life * 1.6);
    if (bit.life > 0) continue;
    bit.mesh.removeFromParent();
    bit.mesh.geometry.dispose();
    bit.mesh.material.dispose();
    bits.splice(bits.indexOf(bit), 1);
  }
}

// --- Each picture ---
let clock = 0;
let last = performance.now();
let ticked = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = min(0.05, (now - last) / 1000);
  if (state) keepPace(now - last);
  last = now;
  clock += dt;
  if (!state) return;
  shake *= Math.exp(-5 * dt);
  const mine = me()?.role;
  const inside = playing() && mine;
  room.tick(clock);
  fly(dt);
  scatter(dt);
  if (voice.on) {
    for (const [id, figure] of figures) figure.talk += (min(1, (id === state.you ? voice.level : voice.levelOf(id)) * 9) - figure.talk) * 0.4;
    for (const item of $("people").children) item.classList.toggle("talks", (item.dataset.id === state.you ? voice.level : voice.levelOf(item.dataset.id)) > 0.01);
    $("mic").style.setProperty("--level", min(1, voice.level * 9).toFixed(2));
  }
  for (const [id, figure] of figures) if (!(inside && id === state.you)) figure.tick(clock, dt);
  bomb?.tick(dt);
  readSolids();
  if (doing && (doing.t += dt) > LASTS) doing = undefined;
  if (inside) {
    camera.fov = camera.aspect < 0.8 ? 84 : 66;
    camera.clearViewOffset();
    aim(dt);
  } else {
    // From the side, with everyone in the picture. The text stands on the left.
    const wide = camera.aspect > 1.1;
    camera.fov = wide ? 46 : 62;
    const angle = 1.16 + sin(clock * 0.17) * 0.1;
    // With two Deafs, one of them sits right here, so look over their head.
    const full = state.people.filter((person) => person.role === "deaf").length > 1;
    camera.position.set(sin(angle) * (full ? 2.9 : 3.3), full ? 2.8 : 2.15, cos(angle) * (full ? 2 : 2.3));
    if (shake > 0.002) camera.position.add(V(sin(clock * 71), sin(clock * 83), sin(clock * 67)).multiplyScalar(shake * 0.09));
    camera.lookAt(0, 1.0, 0);
    if (wide && !playing()) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.2, 0, innerWidth, innerHeight);
    else if (!playing()) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.27, innerWidth, innerHeight);
    else camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();
  if (playing()) {
    if (state.seen) {
      const left = max(0, state.seen.left - (now - arrivedAt) * state.rate);
      bomb.setClock(time(left), state.strikes, left < 30_000 && (left < 10_000 ? left % 500 > 250 : true));
    }
    if (mine !== "deaf" && now - ticked > 1000 / state.rate) {
      ticked = now;
      sound("tick");
    }
  }
  if (wanted) drawFaces();
  if (inside && mine === "blind") drawDark();
  else renderer.render(scene, camera);
}

/** Puts the right bomb on the table, and my own hand into the room. */
let bombKey;
function setBomb() {
  const role = playing() ? me()?.role ?? "watch" : "none";
  const key = `${role} ${state.bomb} ${playing()} ${JSON.stringify(state.manual ?? "")}`;
  if (key === bombKey) return;
  bombKey = key;
  bomb?.group.removeFromParent();
  bomb = new Bomb({ blind: "felt", deaf: "seen" }[role] ?? "shut");
  bomb.group.position.copy(BOMB_AT);
  bomb.onSolved = () => sound("right");
  target = held = undefined;
  rig.shape = SHAPE.point;
  $("tip").hidden = true;
  (role === "blind" ? dark : scene).add(bomb.group);
  readAt = -9;
  bomb.group.visible = !(state.phase === "after" && !state.result.defused);
  for (const { group } of [rig.hand, rig.left]) {
    if (ROLES[role]) (role === "blind" ? dark : scene).add(group);
    else group.removeFromParent();
  }
  if (role === "mute") books.get(state.you).load(state.manual);
  else if (!playing()) for (const book of books.values()) book.load();
}

// --- Text over the picture ---
const names = (roles) => new Intl.ListFormat("en").format(roles.map((role) => ROLES[role].name));
function readyPanel() {
  const you = me();
  if (!you?.role) return [el("h1", "", "The others are getting ready"), el("p", "", "You can play in the next game, or take over if someone leaves."), ...(state.voice ? voiceParts() : [])];
  const { name, game, call, test, voice: rule } = ROLES[you.role];
  const ready = button(you.ready || (state.voice && !voice.on && canTalk()) ? "btn" : "btn go", "ready", () => socket.emit("ready", !you.ready), you.ready ? "Not ready after all" : "Ready");
  const waiting = state.people.filter((person) => person.role && !person.ready && person.id !== you.id).map((person) => person.name);
  const status = state.missing.length ? `Nobody is ${names(state.missing)}. The game waits for someone to come back.`
    : you.ready && waiting.length ? `Waiting for ${new Intl.ListFormat("en").format(waiting)}` : "";
  if (state.voice) return [
    el("h1", "", `You are ${name}`), el("p", "", game), el("h2", "", "Voice chat"), el("p", "call", rule), ...voiceParts(), ready, el("p", "quiet", status),
  ];
  return [el("h1", "", `You are ${name}`), el("p", "", game), el("h2", "", "In your Discord call"), el("p", "call", call), el("p", "", test), ready, el("p", "quiet", status)];
}
/** The button to join, and what to know about it. */
function voiceParts() {
  if (voice.on) return voice.microphone ? [] : [el("p", "", "Your browser gave no microphone, so nobody hears you. Allow it next to the address bar, then reload this page.")];
  if (!canTalk()) return [el("p", "", "This browser cannot do voice chat. Use a current Chrome, Edge, Firefox or Safari.")];
  const join = button("btn go", "voice", joinVoice, joining ? "Waiting for your microphone" : "Join voice chat");
  join.disabled = joining;
  return [join, el("p", "", "Use headphones, and leave your Discord call, or you hear everyone twice.")];
}
const undo = () => {
  if (state.voice) return voice.on ? [el("p", "call", "Everyone can hear everyone now.")] : voiceParts();
  const role = me()?.role;
  return role ? [el("h2", "", "You can all talk now"), el("p", "call", ROLES[role].undo)] : [];
};
function afterPanel() {
  const { defused, why, left } = state.result;
  const text = defused ? `With ${time(left)} left and ${counted(state.strikes, "mistake")}.`
    : `${why === "time" ? "The time ran out" : "That was the third mistake"}. ${state.solved} of ${counted(state.parts, "part")} were done.`;
  const next = button("btn go", "next", () => socket.emit("next"), defused && state.bomb === state.bombs ? "See the result" : defused ? "Next bomb" : "Try another one");
  return [el("h1", defused ? "good" : "bad", defused ? "Defused!" : "Boom!"), el("p", "", text), ...undo(), ...(me()?.role ? [next] : [])];
}
function endPanel() {
  const { ms, strikes, booms } = state.total;
  const back = button("btn go", "next", () => socket.emit("next"), "Back to the lobby");
  return [
    el("h1", state.complete ? "good" : "", state.complete ? (state.bombs === 1 ? "The bomb is defused!" : `All ${state.bombs} bombs are defused!`) : "The game stopped, because a role was missing"),
    el("p", "", `${time(ms)} on the bombs, ${counted(strikes, "mistake")}, ${counted(booms, "explosion")}`), ...undo(), ...(me()?.role ? [back] : [])];
}

function renderGestures() {
  for (const key of $("gestures").querySelectorAll("[data-shape]")) key.setAttribute("aria-pressed", String(Number(key.dataset.shape) === rig.shape));
}
const LABELS = { [SHAPE.up]: "Thumb up", [SHAPE.down]: "Thumb down", [SHAPE.fist]: "Fist" };
const THUMB = '<path d="M7 11v9H4v-9zM7 11l4-8c2 0 3 1.500 2.500 3.500L13 9h5.500c1.500 0 2.300 1.300 2 2.600l-1.500 6.500c-.300 1.200-1 1.900-2.200 1.900H7"/>';
const PICTURES = { [SHAPE.up]: THUMB, [SHAPE.down]: `<g transform="rotate(180 12 12)">${THUMB}</g>`, [SHAPE.fist]: '<rect x="5" y="8" width="14" height="11" rx="4"/><path d="M9.500 8v5M14 8v5"/>' };
function buildGestures() {
  const { role } = me();
  const list = role === "blind" ? [] : SIGNS.map(([key, shape]) => {
    const element = button("sign", key, () => setShape(shape), PICTURES[shape] ? icon(PICTURES[shape]) : el("b", "", key), ...(PICTURES[shape] ? [el("kbd", "", key)] : []));
    element.dataset.shape = shape;
    element.title = LABELS[shape] ?? counted(shape, "finger");
    element.setAttribute("aria-label", element.title);
    return element;
  });
  const toss = button("sign duck", "duck", throwDuck, "Duck", el("kbd", "", "F"));
  toss.title = "Throw a rubber duck at whoever you look at";
  const close = button("sign duck", "lean", () => (leaning = !leaning), "Closer", el("kbd", "", "Space"));
  close.title = role === "mute" ? "Closer to the manual" : "Closer to the bomb";
  const more = button("sign duck", "wheel", () => {
    more.blur();
    openWheel();
  }, "Gestures", el("kbd", "", "G"));
  more.title = "Hold G, move the mouse to a gesture, and let go";
  $("gestures").replaceChildren(...list, more, close, toss);
  renderGestures();
}
let calls;
function callout(text, ms = 2500) {
  setText($("callout"), text);
  clearTimeout(calls);
  calls = setTimeout(() => setText($("callout"), ""), ms);
}

let panelKey;
let builtFor;
function render() {
  const role = me()?.role;
  document.body.dataset.role = playing() ? role ?? "watch" : "";
  renderMic();
  setText($("role"), role ? ROLES[role].name : "Watching");
  setText($("count"), `Bomb ${state.bomb} of ${state.bombs}`);
  setText($("strikes"), playing() && state.strikes ? `${counted(state.strikes, "mistake")} of 3` : "");
  const key = playing() ? "play" : JSON.stringify([state.phase, state.bomb, state.people.map((p) => [p.id, p.name, p.role, p.ready, p.voice, p.online]), state.missing, state.result]);
  if (key !== panelKey) {
    panelKey = key;
    const focus = document.activeElement?.dataset.key;
    $("panel").hidden = playing();
    if (!playing()) {
      $("panel").replaceChildren(...{ ready: readyPanel, after: afterPanel, end: endPanel }[state.phase]());
      if (focus) $("panel").querySelector(`[data-key="${focus}"]`)?.focus();
    }
    $("people").replaceChildren(...(!playing() ? state.people.map((person) => {
        const item = el("li", `${person.online ? "" : "away"} ${person.ready ? "ready" : ""}`, el("b", "", person.name), ` ${person.role ? ROLES[person.role].name : "watches"}${state.voice && !person.voice ? ", no voice" : ""}${person.ready ? ", ready" : ""}`);
        item.dataset.id = person.id;
        return item;
      }) : []));
  }
  $("gestures").hidden = !playing() || !role;
  $("status").hidden = !playing();
  if (playing() && role && builtFor !== `${role} ${state.bomb}`) buildGestures();
  builtFor = playing() ? `${role} ${state.bomb}` : undefined;
}

let pictured;
socket.on("state", (next) => {
  const old = state;
  state = next;
  arrivedAt = performance.now();
  voice.silenced = silenced();
  if (playing() && me()?.role === "deaf") voice.hush(); // Also what is still on its way to the speakers
  renderMic();
  placePeople();
  setBomb();
  const you = me();
  const looks = you?.role && JSON.stringify([you.avatar, you.role]);
  if (looks && looks !== pictured) {
    pictured = looks;
    wanted = you;
  }
  if (!you?.role) closeWheel(false);
  const parts = next.felt ?? next.seen?.parts;
  if (parts) {
    bomb.update(parts);
    if (next.felt) outlineNew();
  }
  for (const [id, figure] of figures) {
    figure.group.visible = !(playing() && id === next.you);
    for (const hand of figure.hands) hand.group.visible = figure.group.visible;
    if (next.phase === "after" || next.phase === "end") figure.mood = next.result?.defused || next.complete ? "joy" : "sad";
  }
  render();
  const began = old && old.phase !== next.phase;
  if (next.phase !== "after" || !old || began) for (const person of next.people) {
    const figure = figures.get(person.id);
    if (!figure) continue;
    if (next.phase === "ready" || next.phase === "play") {
      if (began || !old) figure.reset();
      figure.uncharr(person.avatar);
    }
  }
  if (began) {
    leaning = false;
    closeWheel(false);
    if (next.phase === "play") {
      play("start");
      if (me()?.role) callout(ROLES[me().role].start, 6000);
    }
    if (next.phase === "after") {
      const { defused } = next.result;
      play(defused ? "good" : "bang");
      burst(defused ? "party" : "bang");
      if (!defused) {
        shake = 1.6;
        for (const figure of figures.values()) figure.char();
      }
    }
    if (next.phase === "end" && next.complete) {
      play("win");
      burst("party");
    }
  } else if (old && playing() && next.strikes > old.strikes) {
    sound("wrong");
    shake = 1;
    callout("That was wrong");
  } else if (old && playing() && me()?.role === "mute" && next.solved > old.solved) sound("right");
});
/** New parts of Blind's bomb become lines too. */
function outlineNew() {
  const fresh = [];
  bomb.group.traverse((object) => object.isMesh && !object.userData.lines && !object.userData.plain && fresh.push(object));
  for (const mesh of fresh) {
    const holder = new THREE.Group();
    const parent = mesh.parent;
    const children = [...mesh.children];
    // outline() goes through everything below, so each mesh is given to it alone.
    children.forEach((child) => mesh.remove(child));
    holder.add(mesh);
    outline(holder, 0xffffff, 1);
    children.forEach((child) => mesh.add(child));
    parent.add(mesh);
  }
}
socket.on("pose", ([id, pose, shape]) => {
  const figure = figures.get(id);
  if (!figure) return;
  const [yaw, pitch, x, y, z, ...quaternion] = pose;
  figure.look = { yaw, pitch: pitch + 0.35 };
  if (pose.length < 9) return void (figure.hand = figure.idle); // Blind does not see what Mute's hand does
  figure.hand = { at: V(x, y, z), turn: new THREE.Quaternion(...quaternion), shape };
});

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : QUIET));
  $("sound").title = soundOn() ? "Turn sound off" : "Turn sound on";
  $("sound").setAttribute("aria-label", $("sound").title);
}
$("sound").addEventListener("click", () => {
  toggleSound();
  renderSound();
  $("sound").blur(); // Space is for looking closer
});
renderSound();

// --- Connection ---
let offline;
let failures = 0;
socket.on("connect", () => {
  failures = 0;
  if (voice.on) socket.emit("voice", true);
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
requestAnimationFrame(frame);
socket.connect();
