import { bust } from "./character.js";
import { icon } from "./drawing.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";
import { createScene } from "./tanks-scene.js";
import { picture, WEAPONS } from "./tanks-weapons.js";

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
const WHOLE = '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>';
const CLOSE = '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>';
const LEFT = '<path d="m15 5-7 7 7 7"/>';
const RIGHT = '<path d="m9 5 7 7-7 7"/>';
const TURN_LEFT = '<path d="M5 10h9a5 5 0 0 1 0 10h-3M9 5l-5 5 5 5"/>';
const TURN_RIGHT = '<path d="M19 10h-9a5 5 0 0 0 0 10h3M15 5l5 5-5 5"/>';
const MINUS = '<path d="M5 12h14"/>';
const PLUS = '<path d="M5 12h14M12 5v14"/>';
const TEAMS = ["Red", "Blue", "Yellow", "Green"];
const ORDER = Object.keys(WEAPONS).filter((id) => id !== "crumb");
const FUEL = 130;

const scene = createScene($("view"));
const socket = io({ path: "/tanks/socket.io", transports: ["websocket"] });
let state;
let endsAt = 0;
let aim; // Your angle, power and weapon. They are kept from turn to turn.
const active = () => Boolean(state?.mine?.active) && !scene.busy();
const nameOf = (id) => state.players.find((player) => player.id === id)?.name ?? "Somebody";
const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

// --- Aiming ---
let sentAt = 0;
let sendTimer;
/** Tells the server while aiming, so that the shot counts even if time runs out. */
function send(event = "aim") {
  clearTimeout(sendTimer);
  const wait = event === "aim" ? sentAt + 90 - Date.now() : 0;
  if (wait > 0) return void (sendTimer = setTimeout(send, wait));
  if (!active()) return;
  sentAt = Date.now();
  socket.emit(event, aim.angle, aim.power, aim.weapon);
}
function setAim(change, tell = true) {
  if (!active()) return;
  Object.assign(aim, change);
  aim.angle = ((Math.round(aim.angle) % 360) + 360) % 360;
  aim.power = Math.min(100, Math.max(1, Math.round(aim.power)));
  scene.setAngle(state.mine.tank, aim.angle);
  if (tell) send();
  renderAim();
}
function fire() {
  if (!active()) return;
  send("fire");
  state.mine.active = false; // Until the server answers
  play("knock");
  renderAim();
}
$("fire").addEventListener("click", fire);

let pull; // A finger or the mouse on the field
let pulling = false;
const placeOf = (event) => {
  const box = $("view").getBoundingClientRect();
  return [event.clientX - box.left, event.clientY - box.top];
};
function aimAt([x, y]) {
  const [px, py] = scene.pivot(state.mine.tank);
  const length = Math.hypot(x - px, y - py);
  if (length > 12) setAim({ angle: (Math.atan2(py - y, x - px) * 180) / Math.PI, power: (length / scene.reach()) * 100 });
}
$("view").addEventListener("pointerdown", (event) => {
  if (pull || event.button || !state) return;
  const at = placeOf(event);
  const from = active() && aim.weapon !== "umbrella" ? scene.pivot(state.mine.tank) : undefined;
  // On a screen that shows only a part, everything away from the tank moves the view
  const aims = from && (!scene.canPan() || Math.hypot(at[0] - from[0], at[1] - from[1]) < 95);
  pull = { id: event.pointerId, aims, x: at[0] };
  $("view").setPointerCapture(event.pointerId);
  pulling = Boolean(aims);
  if (aims) aimAt(at);
  renderAim();
});
$("view").addEventListener("pointermove", (event) => {
  if (pull?.id !== event.pointerId) return;
  const at = placeOf(event);
  if (pull.aims) return void (active() && aimAt(at));
  scene.pan(at[0] - pull.x);
  pull.x = at[0];
});
for (const type of ["pointerup", "pointercancel"]) {
  $("view").addEventListener(type, (event) => {
    if (pull?.id !== event.pointerId) return;
    pull = undefined;
    pulling = false;
    renderAim();
  });
}

/** Runs an action again and again while a button or key is down. */
function hold(action, every, faster = every) {
  let timer;
  let count = 0;
  const run = () => {
    action(count++);
    timer = setTimeout(run, count === 1 ? every : faster);
  };
  return {
    start() {
      if (timer === undefined) run();
    },
    stop() {
      clearTimeout(timer);
      timer = undefined;
      count = 0;
    },
  };
}
const drive = (direction) => () => active() && state.mine.fuel > 0 && socket.emit("drive", direction);
const step = (part, by) => (count) => active() && setAim({ [part]: aim[part] + by * (count > 25 ? 3 : 1) });
const holds = {
  left: hold(drive(-1), 55), right: hold(drive(1), 55),
  turnLeft: hold(step("angle", 1), 260, 45), turnRight: hold(step("angle", -1), 260, 45),
  less: hold(step("power", -1), 260, 45), more: hold(step("power", 1), 260, 45),
};
function dial(id, label, [before, beforeLabel, beforeIcon], [after, afterLabel, afterIcon], ...middle) {
  const button = (name, title, d) => {
    const key = el("button", "key", icon(d));
    key.type = "button";
    key.title = title;
    key.setAttribute("aria-label", title.replace(/ \(.*/, ""));
    key.addEventListener("pointerdown", (event) => {
      if (event.button) return;
      key.setPointerCapture(event.pointerId);
      holds[name].start();
    });
    for (const type of ["pointerup", "pointercancel", "blur"]) key.addEventListener(type, holds[name].stop);
    key.addEventListener("contextmenu", (event) => event.preventDefault());
    key.addEventListener("click", (event) => {
      if (event.detail) return; // Only for the keyboard and screen readers
      holds[name].start();
      holds[name].stop();
    });
    return key;
  };
  $(id).append(button(before, beforeLabel, beforeIcon), el("div", "value", el("span", "", label), ...middle), button(after, afterLabel, afterIcon));
}
const fuelBar = el("i");
const angleText = el("b");
const powerText = el("b");
dial("drive", "Drive", ["left", "Drive left (A)", LEFT], ["right", "Drive right (D)", RIGHT], el("span", "fuel", fuelBar));
dial("angle", "Angle", ["turnLeft", "Turn left (Left arrow)", TURN_LEFT], ["turnRight", "Turn right (Right arrow)", TURN_RIGHT], angleText);
dial("power", "Power", ["less", "Less power (Down arrow)", MINUS], ["more", "More power (Up arrow)", PLUS], powerText);

const KEYS = { KeyA: "left", KeyD: "right", ArrowLeft: "turnLeft", ArrowRight: "turnRight", ArrowDown: "less", ArrowUp: "more" };
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || !state) return;
  if (KEYS[event.code]) {
    event.preventDefault();
    holds[KEYS[event.code]].start();
  } else if (event.code === "KeyQ" || event.code === "KeyE") choose(event.code === "KeyE" ? 1 : -1);
  else if (event.code === "Space" && (document.activeElement.localName !== "button" || document.activeElement.role === "radio")) {
    event.preventDefault();
    if (!event.repeat) fire();
  }
});
document.addEventListener("keyup", (event) => KEYS[event.code] && holds[KEYS[event.code]].stop());
const stopAll = () => Object.values(holds).forEach(({ stop }) => stop());
addEventListener("blur", stopAll);

// --- Weapons ---
const owned = () => ORDER.filter((id) => id === "shell" || state.mine?.ammo[id]);
function choose(way) {
  if (!active()) return;
  const all = owned();
  setAim({ weapon: all[(all.indexOf(aim.weapon) + way + all.length) % all.length] });
}
let shownWeapons;
function renderWeapons() {
  const now = JSON.stringify([state.mine?.ammo]);
  if (now !== shownWeapons) {
    shownWeapons = now;
    $("weapons").replaceChildren(...(state.mine ? owned() : []).map((id) => {
      const button = el("button", "", picture(id), ...(id === "shell" ? [] : [el("small", "", state.mine.ammo[id])]));
      button.type = "button";
      button.role = "radio";
      button.dataset.weapon = id;
      button.title = `${WEAPONS[id][0]}: ${WEAPONS[id][1]}`;
      button.setAttribute("aria-label", button.title);
      button.addEventListener("click", () => setAim({ weapon: id }));
      return button;
    }));
  }
  for (const button of $("weapons").children) button.setAttribute("aria-checked", button.dataset.weapon === aim?.weapon);
}

function renderAim() {
  const on = active();
  const { mine } = state;
  document.body.classList.toggle("watching", !mine);
  document.body.classList.toggle("idle", !on);
  scene.aim = on ? { tank: mine.tank, ...aim, pulling } : undefined;
  $("fire").disabled = !on;
  if (!mine || !aim) return;
  if (!on) stopAll();
  // 0 is level, 90 is straight up, on both sides
  const { angle } = aim;
  setText(angleText, `${angle <= 90 ? angle : angle <= 270 ? 180 - angle : angle - 360}°`);
  setText(powerText, aim.power);
  fuelBar.style.width = `${(mine.fuel / FUEL) * 100}%`;
  setText($("fire"), aim.weapon === "umbrella" ? "Open" : "Fire");
  const [name, about] = WEAPONS[aim.weapon];
  if ($("weapon").dataset.id !== aim.weapon) {
    $("weapon").dataset.id = aim.weapon;
    $("weapon").replaceChildren(el("b", "", name), ` ${about}`);
  }
  renderWeapons();
}

// --- Everything around it ---
function status() {
  const { phase, together, tanks, current, you, mine, round, rust } = state;
  const alive = tanks.filter(({ hp }) => hp);
  const tank = tanks[mine?.tank];
  const note = !mine ? "You watch this game and play in the next one"
    : round >= rust && phase === "aim" ? "The tanks are rusting: 10 health less every round" : "";
  if (phase === "fly" || phase === "ready" || phase === "end") return ["", phase === "fly" && !mine ? note : ""];
  if (!together) {
    const gunner = tanks[current].gunner;
    return [gunner === you ? "Your turn" : `${nameOf(gunner)}'s turn`, tank && !tank.hp ? "You are out" : note];
  }
  const waiting = alive.filter(({ locked }) => !locked);
  if (!tank) return ["Everyone is aiming", note];
  if (!tank.hp) return ["You are out", `${alive.length} tanks left`];
  if (tank.locked) return ["Locked in", waiting.length === 1 ? `Waiting for ${nameOf(waiting[0].gunner)}` : `Waiting for ${waiting.length} others`];
  if (tank.gunner !== you) return [`${nameOf(tank.gunner)} aims this time`, "You take turns with your tank"];
  return ["Aim and fire", note];
}
function renderWind() {
  const strength = Math.round((Math.abs(state.wind) * state.windForce) / 900); // 0 to 10
  $("wind").hidden = !state.windForce || state.phase === "ready" || state.phase === "end";
  const way = state.wind < 0 ? "left" : "right";
  $("wind").setAttribute("aria-label", strength ? `Wind to the ${way}, ${strength} of 10` : "No wind");
  const arrow = icon(strength ? `<path d="M${12 - strength * 0.9} 12H20M14 6l6 6-6 6"/>` : '<path d="M5 12h14"/>');
  arrow.classList.toggle("back", state.wind < 0);
  $("wind").replaceChildren(el("span", "", "Wind"), arrow, el("b", "", strength));
}
function renderOverlay() {
  const { phase, winners, tanks, teams, together, you } = state;
  $("overlay").hidden = phase !== "ready" && phase !== "end";
  $("overlay").classList.toggle("start", phase === "ready");
  if (phase === "ready") {
    const mates = state.mine && tanks[state.mine.tank].crew.filter((id) => id !== you).map(nameOf);
    $("overlay").replaceChildren(el("div", "card",
      el("h1", "", "Get ready"),
      el("p", "", together ? "Drag from your tank to aim, then fire. All shots fly together." : "Drag from your tank to aim, then fire. One tank after another."),
      el("p", "keys", "Keyboard: arrows aim, A and D drive, Q and E change the weapon, space fires."),
      ...(mates?.length ? [el("p", "", `You share a tank with ${list(mates)} and take turns.`)] : [])));
  } else if (phase === "end") {
    const best = winners.map((id) => tanks[id]);
    const crew = best.flatMap(({ crew }) => crew).map((id) => state.players.find((player) => player.id === id)).filter(Boolean);
    const title = !best.length ? "Nobody is left" : teams ? `${TEAMS[best[0].team]} wins!` : `${list(crew.map(({ name }) => name))} ${crew.length > 1 ? "win" : "wins"}!`;
    const ranking = [...tanks].filter(({ crew }) => crew.length).sort((a, b) => b.dealt - a.dealt);
    const table = el("ol", "", ...ranking.map((tank) => {
      const spot = el("i");
      spot.style.background = scene.colorOf(tank.id);
      return el("li", "", spot, el("span", "", list(tank.crew.map(nameOf))), el("b", "", tank.dealt));
    }));
    $("overlay").replaceChildren(el("div", "card",
      ...(crew.length ? [el("div", "winners", ...crew.slice(0, 8).map(({ avatar }) => bust(avatar)))] : []),
      el("h1", "", title),
      ...(crew.length === 1 ? [el("p", "", `${crew[0].wins} ${crew[0].wins === 1 ? "win" : "wins"} in this room`)] : []),
      el("h2", "", "Damage dealt"), table));
  }
}
function renderClock() {
  const running = state?.phase === "aim";
  $("clock").hidden = !running;
  if (!running) return;
  const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  if ($("clock").textContent === String(seconds)) return;
  setText($("clock"), seconds);
  $("clock").classList.toggle("late", seconds <= 5);
  if (seconds <= 5 && seconds && active()) play("tick");
}
setInterval(renderClock, 200);

function render() {
  const [text, note] = status();
  setText($("status"), text);
  setText($("note"), note);
  renderWind();
  renderAim();
  renderClock();
}
let turn;
socket.on("field", scene.setField);
socket.on("state", (next) => {
  const old = state;
  state = next;
  const { mine, phase } = state;
  endsAt = Date.now() + state.left;
  if (mine) {
    // What you are aiming right now is newer than what the server knows
    if (!aim) aim = { angle: state.tanks[mine.tank].angle, power: mine.power, weapon: mine.weapon };
    if (aim.weapon !== "shell" && !mine.ammo[aim.weapon]) aim.weapon = "shell";
  }
  scene.setState(state);
  if (mine?.active) scene.setAngle(mine.tank, aim.angle);
  else if (pulling) pull = pulling = undefined;
  if (turn !== state.turn || old?.phase !== phase) {
    turn = state.turn;
    if (phase === "aim" && mine?.active && old) play("pass");
    renderOverlay();
    if (old && phase === "end") play("win");
  }
  render();
});
socket.on("moved", (move) => {
  scene.moved(move);
  if (move.tank !== state?.mine?.tank) return;
  state.mine.fuel = move.fuel;
  renderAim();
});
socket.on("aimed", ({ tank, angle }) => scene.setAngle(tank, angle));
socket.on("shots", (shots) => {
  scene.play(shots);
  pull = undefined;
  pulling = false;
});

const zoomable = () => {
  $("zoom").hidden = !scene.small;
  $("zoom").replaceChildren(icon(scene.wide ? CLOSE : WHOLE));
  $("zoom").title = scene.wide ? "Go closer" : "Show the whole field";
  $("zoom").setAttribute("aria-label", $("zoom").title);
};
$("zoom").addEventListener("click", () => {
  scene.zoom();
  zoomable();
});
new ResizeObserver(() => requestAnimationFrame(zoomable)).observe($("view"));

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
