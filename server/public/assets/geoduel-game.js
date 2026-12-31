import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { COAL, COAL_LIGHT, RED, RED_DARK, BONE, BONE_DARK, SUN, TONES, dot, pin as pinArt, rays, shape } from "./scene-parts.js";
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
  home: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>',
  undo: '<path d="M9 6 4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3"/>',
  checkpoint: '<path d="M12 21s7-6.500 7-11.500a7 7 0 0 0-14 0C5 14.500 12 21 12 21zM12 7v5M9.500 9.500h5"/>',
  larger: '<path d="M7 17 17 7M9 7h8v8"/>',
  smaller: '<path d="M17 7 7 17M15 17H7V9"/>',
  stay: '<path d="M9 3h6l-1 7 4 4H6l4-4zM12 14v7"/>',
  loud: '<path d="M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  mute: '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>',
};
for (const id of ["home", "undo", "checkpoint", "larger", "smaller", "stay"]) $(id).append(icon(ICONS[id]));
$("compass").append(drawing("0 0 40 40", shape("M20 3V20H13z", RED) + shape("M20 3 27 20H20z", RED_DARK) + shape("M20 37 13 20H20z", BONE) + shape("M20 37V20H27z", BONE_DARK)));

// The strip at the top runs past a full turn on both sides, so that it never shows an end.
for (let degrees = -90; degrees <= 450; degrees += 15) {
  const name = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][((degrees + 360) % 360) / 45];
  const mark = el("span", name === "N" ? "north" : name?.length === 1 ? "main" : "", name ?? "");
  mark.style.setProperty("--at", degrees);
  $("bearing").firstChild.append(mark);
}
function showHeading(heading) {
  $("compass").firstChild.style.transform = `rotate(${-heading}deg)`;
  $("bearing").firstChild.style.setProperty("--heading", ((heading % 360) + 360) % 360);
}

const number = (n) => Math.round(n).toLocaleString("en");
const far = (km) => (km < 1 ? `${number(km * 1000)} m` : km < 10 ? `${km.toFixed(1)} km` : `${number(km)} km`);
const times = (multiplier) => `×${multiplier}`;
const regions = new Intl.DisplayNames("en", { type: "region" });
const teamName = (team) => (team ? "Blue" : "Red");
const colour = (team) => (team ? "blue" : "red");

// --- Google Maps. Each page makes one map and one panorama, because Google counts how many are made. ---
const maps = new Promise((resolve) => {
  window.mapsReady = resolve;
  const script = document.createElement("script");
  script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(window.GEOBINGO?.mapsKey ?? "")}&language=en&loading=async&callback=mapsReady`;
  script.async = true;
  script.onerror = () => setText($("error"), "Google Maps did not load. Check your connection or ad blocker and reload the page.");
  document.head.append(script);
});
window.gm_authFailure = () => setText($("error"), "Google Maps refused the key. It may not allow this address, or the daily limit is used up.");

const socket = io({ path: "/geoduel/socket.io", transports: ["websocket"], autoConnect: false });
let state;
const me = () => state.players.find((player) => player.id === state.you);
const hasMates = () => state.players.some((player) => player.team === state.team && player.id !== state.you);

/** The server asks one browser at a time to look for a place. */
socket.on("find", async ({ id, points, radius }) => {
  await maps;
  const service = new google.maps.StreetViewService();
  const look = async (location) => {
    try {
      const { data } = await service.getPanorama({ location, radius, preference: "nearest", sources: ["google"] });
      // Without links it is a single picture or an indoor place.
      if (!data.links?.length) return;
      const at = data.location.latLng;
      return { pano: data.location.pano, heading: data.links[0].heading ?? 0, lat: at.lat(), lng: at.lng() };
    } catch {
      // There is no Street View here.
    }
  };
  const found = (await Promise.all(points.map(look))).filter(Boolean);
  socket.emit("found", id, found[Math.floor(Math.random() * found.length)] ?? null);
});

let panorama;
let start; // Where this round began
let trail = [];
let checkpoint;
let goingBack = false;
function showPlace({ pano, heading }, movement) {
  start = pano;
  trail = [];
  checkpoint = undefined;
  goingBack = false;
  const moving = movement === "moving";
  const options = { pano, pov: { heading, pitch: 0 }, zoom: 0, linksControl: moving, clickToGo: moving, scrollwheel: movement !== "frozen" };
  showHeading(heading);
  $("shield").hidden = movement !== "frozen";
  for (const button of document.querySelectorAll(".moves")) button.hidden = !moving;
  if (panorama) return panorama.setOptions(options);
  panorama = new google.maps.StreetViewPanorama($("street"), {
    ...options, disableDefaultUI: true, addressControl: false, showRoadLabels: false, motionTracking: false, motionTrackingControl: false,
  });
  panorama.addListener("pov_changed", () => showHeading(panorama.getPov().heading));
  let last = pano;
  panorama.addListener("pano_changed", () => {
    const now = panorama.getPano();
    if (now === last) return;
    if (now !== start && state.movement !== "moving") return panorama.setPano(start);
    if (now !== start && !goingBack) trail.push(last);
    goingBack = false;
    last = now;
  });
}
function goTo(pano) {
  if (!pano || state.movement !== "moving" || panorama.getPano() === pano) return;
  goingBack = true;
  panorama.setPano(pano);
}
function markCheckpoint() {
  if (state.movement !== "moving") return;
  checkpoint = checkpoint ? undefined : panorama.getPano();
  $("checkpoint").setAttribute("aria-pressed", Boolean(checkpoint));
  $("home").title = checkpoint ? "Return to checkpoint (R)" : "Return to start (R)";
}
const tools = {
  home: () => goTo(checkpoint ?? start),
  undo: () => goTo(trail.pop()),
  checkpoint: markCheckpoint,
  compass: () => state.movement !== "frozen" && panorama?.setPov({ heading: 0, pitch: 0 }),
};
for (const [id, run] of Object.entries(tools)) $(id).addEventListener("click", run);
const KEYS = { r: tools.home, z: tools.undo, c: tools.checkpoint, n: tools.compass, " ": () => $("lock").click() };
addEventListener("keydown", (event) => {
  if (state?.phase !== "play" || event.ctrlKey || event.metaKey || event.altKey) return;
  // Street View's own keys would walk away.
  if (state.movement !== "moving" && ["ArrowUp", "ArrowDown", "w", "s"].includes(event.key)) event.stopPropagation();
  const run = KEYS[event.key.toLowerCase()];
  if (!run || event.repeat) return;
  event.preventDefault();
  event.stopPropagation();
  run();
}, true);

// --- The map ---
let map;
let HtmlPin;
let pins = new Map();
let drawn = []; // The answer and the lines to it
function makeMap() {
  /** A pin made of HTML, so that it can show a character. */
  HtmlPin = class extends google.maps.OverlayView {
    constructor(element, at) {
      super();
      Object.assign(this, { element, at });
      this.setMap(map);
    }
    onAdd() {
      this.getPanes().floatPane.append(this.element);
    }
    draw() {
      const point = this.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(this.at));
      if (point) Object.assign(this.element.style, { left: `${point.x}px`, top: `${point.y}px` });
    }
    onRemove() {
      this.element.remove();
    }
    move(at) {
      if (at.lat === this.at.lat && at.lng === this.at.lng) return;
      this.at = at;
      this.draw();
    }
  };
  map = new google.maps.Map($("map"), {
    center: { lat: 20, lng: 0 }, zoom: 1, disableDefaultUI: true, zoomControl: true, clickableIcons: false,
    gestureHandling: "greedy", draggableCursor: "crosshair", keyboardShortcuts: false,
  });
  map.addListener("click", ({ latLng }) => {
    if (state.phase !== "play" || me().guessed) return;
    const at = { lat: latLng.lat(), lng: latLng.lng() };
    // The click may be half of a double click, so teammates see the pin a little later.
    const before = unsent ? unsent.before : me().pin;
    clearTimeout(unsent?.timer);
    const wait = !hasMates() || endsAt - performance.now() < 1500 ? 0 : DOUBLE_CLICK;
    unsent = { at, before, timer: setTimeout(sendPin, wait) };
    me().pin = at;
    if (!wait) sendPin();
    play("pass");
    renderPins();
    renderLock();
  });
  map.addListener("dblclick", ({ latLng }) => {
    if (state.phase !== "play" || !hasMates()) return;
    if (unsent) {
      clearTimeout(unsent.timer);
      me().pin = unsent.before;
      unsent = undefined;
      renderPins();
      renderLock();
    }
    const at = { lat: latLng.lat(), lng: latLng.lng() };
    socket.emit("ping", at.lat, at.lng);
    showPing(state.you, at);
  });
}
const DOUBLE_CLICK = 500;
/** Your pin before the server knows it, and where it was before. */
let unsent;
function sendPin() {
  if (!unsent) return;
  clearTimeout(unsent.timer);
  socket.emit("pin", unsent.at.lat, unsent.at.lng);
  unsent = undefined;
}

// --- Pings: a double click shows teammates a spot for a moment ---
const PING_TIME = 6000;
const pings = new Map(); // One for each person
function showPing(id, at) {
  const player = state.players.find((one) => one.id === id);
  if (!map || !player || state.phase !== "play") return;
  removePing(id);
  const own = id === state.you;
  const element = el("div", "ping", el("small", "", own ? "You" : player.name));
  pings.set(id, { overlay: new HtmlPin(element, at), timer: setTimeout(() => removePing(id), PING_TIME) });
  play("guessed");
  if (own) return;
  $("open").classList.add("pinged");
  if (map.getBounds()?.contains(at)) return;
  setText($("pinged"), `Show ${player.name}'s ping`);
  $("pinged").hidden = false;
  $("pinged").onclick = () => {
    map.panTo(at);
    $("pinged").hidden = true;
  };
}
function removePing(id) {
  const ping = pings.get(id);
  if (!ping) return;
  clearTimeout(ping.timer);
  ping.overlay.setMap(null);
  pings.delete(id);
  if ([...pings.keys()].some((other) => other !== state.you)) return;
  $("pinged").hidden = true;
  $("open").classList.remove("pinged");
}
socket.on("ping", ({ id, lat, lng }) => state && showPing(id, { lat, lng }));
const isWorld = ({ west, east }) => east - west >= 360;
function resetMap() {
  if (isWorld(state.bounds)) {
    map.setCenter({ lat: 20, lng: 0 });
    map.setZoom(1);
  } else fit([[state.bounds.south, state.bounds.west], [state.bounds.north, state.bounds.east]], 0);
}
function fit(corners, padding) {
  const [[south, west], [north, east]] = corners;
  map.fitBounds(new google.maps.LatLngBounds({ lat: south, lng: west }, { lat: north, lng: east }), padding);
}
function clearPins() {
  for (const { overlay } of pins.values()) overlay.setMap(null);
  for (const thing of drawn) thing.setMap(null);
  pins = new Map();
  drawn = [];
}
function renderPins() {
  if (!map) return;
  const open = state.phase === "result";
  const shown = state.players.filter((player) => player.pin);
  for (const [id, { overlay }] of pins) {
    if (shown.some((player) => player.id === id)) continue;
    overlay.setMap(null);
    pins.delete(id);
  }
  for (const { id, name, avatar, team, pin, guessed } of shown) {
    if (!pins.has(id)) {
      const element = el("div", `pin drop ${colour(team)}`, el("div", "head", bust(avatar)), el("i"));
      const label = el("small", "", name);
      element.append(label);
      pins.set(id, { element, label, overlay: new HtmlPin(element, pin) });
    }
    const { element, label, overlay } = pins.get(id);
    element.classList.toggle("open", !open);
    element.classList.toggle("sure", guessed || id === state.you);
    label.hidden = id === state.you && !open;
    overlay.move(pin);
  }
}
/** Draws where it was, and a line to every guess. */
function reveal({ answer }) {
  const at = { lat: answer.lat, lng: answer.lng };
  const flag = el("div", "pin answer", drawing("-38 -99 76 98.8", pinArt(COAL_LIGHT, COAL) + dot(0, -64, 23, SUN) + shape("M-10-79H14L7-70 14-61H-4V-48H-10z", COAL)));
  drawn.push(new HtmlPin(flag, at));
  const bounds = new google.maps.LatLngBounds(at, at);
  for (const { pin, team } of state.players) {
    if (!pin) continue;
    bounds.extend(pin);
    drawn.push(new google.maps.Polyline({
      map, path: [pin, at], strokeOpacity: 0, clickable: false,
      icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeWeight: 3, strokeColor: team ? "#3566d6" : "#d23a22", scale: 3 }, offset: "0", repeat: "14px" }],
    }));
  }
  // The map needs a moment to notice that it is larger now.
  setTimeout(() => {
    if (state.phase !== "result") return;
    map.fitBounds(bounds, { top: 130, bottom: Math.min(260, innerHeight / 3), left: 50, right: 50 });
    google.maps.event.addListenerOnce(map, "idle", () => map.getZoom() > 13 && map.setZoom(13));
  }, 80);
}

// The map stays large for a moment after the pointer leaves it.
let shrink;
let stays = false;
const wide = (on) => $("guess").classList.toggle("wide", on);
$("guess").addEventListener("pointerenter", (event) => {
  clearTimeout(shrink);
  if (event.pointerType === "mouse") wide(true);
});
$("guess").addEventListener("pointerleave", (event) => {
  if (event.pointerType === "mouse" && !stays) shrink = setTimeout(() => wide(false), 600);
});
$("view").addEventListener("pointerdown", () => !stays && wide(false));
$("open").addEventListener("click", () => wide(true));
$("stay").addEventListener("click", () => {
  stays = !stays;
  $("stay").setAttribute("aria-pressed", stays);
  if (!stays && matchMedia("(hover: none)").matches) wide(false);
});
function resize(change) {
  const size = Math.min(4, Math.max(1, Number($("guess").dataset.size) + change));
  $("guess").dataset.size = size;
  localStorage.setItem("mapSize", size);
  $("larger").disabled = size === 4;
  $("smaller").disabled = size === 1;
}
$("guess").dataset.size = Number(localStorage.getItem("mapSize")) || 2;
resize(0);
$("larger").addEventListener("click", () => resize(1));
$("smaller").addEventListener("click", () => resize(-1));
$("lock").addEventListener("click", () => {
  if (state?.phase === "play" && me().pin && !me().guessed) {
    sendPin();
    socket.emit("guess");
  }
});
function renderLock() {
  const { pin, guessed } = me();
  $("lock").disabled = !pin || guessed;
  setText($("lock"), guessed ? "Waiting for the others" : pin ? "Guess" : "Place your pin on the map");
}
socket.on("pin", ({ id, lat, lng }) => {
  const mate = state?.players.find((player) => player.id === id);
  if (!mate) return;
  mate.pin = { lat, lng };
  renderPins();
});

// --- Health, faces and time ---
const sides = ["mine", "theirs"].map((id) => {
  const bar = el("div", "health", el("i"), el("i"), el("b"));
  const list = el("ul");
  const multiplier = el("span", "multiplier");
  $(id).append(bar, el("div", "under", list, multiplier));
  return { root: $(id), bar, list, multiplier };
});
function renderHealth(team, health) {
  const { root, bar } = sides[team === state.team ? 0 : 1];
  const old = root.dataset.health;
  for (const part of bar.querySelectorAll("i")) part.style.transform = `scaleX(${health / state.maxHealth})`;
  setText(bar.lastChild, number(health));
  root.dataset.health = health;
  if (old === undefined || health >= Number(old)) return;
  root.classList.remove("hit");
  void root.offsetWidth; // Starts the animation again
  root.classList.add("hit");
}
function renderSides() {
  sides.forEach((side, i) => {
    const team = i ? 1 - state.team : state.team;
    side.root.classList.toggle("blue", team === 1);
    side.root.setAttribute("aria-label", `Team ${teamName(team)}`);
    // After a round, the badge still shows what its damage was multiplied by.
    const last = state.phase === "result" ? state.rounds.at(-1) : undefined;
    const multiplier = last?.winner === team ? last.multiplier : state.teams[team].multiplier;
    side.multiplier.hidden = multiplier === 1;
    setText(side.multiplier, times(multiplier));
    side.list.replaceChildren(...state.players.filter((player) => player.team === team).map((player) => {
      const item = el("li", `${player.guessed ? "guessed" : ""} ${player.online ? "" : "away"}`, bust(player.avatar));
      item.title = player.name;
      return item;
    }));
  });
}
let endsAt;
let lastSecond;
function tick() {
  if (!state) return;
  const left = endsAt === undefined ? undefined : Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
  const { phase, rush } = state;
  $("clock").hidden = phase !== "play" || left === undefined;
  if (left !== undefined) for (const next of document.querySelectorAll(".next span")) setText(next, left);
  if (left === lastSecond || left === undefined) return;
  lastSecond = left;
  if (phase === "intro" && left <= 3 && left > 0) play("tick");
  if (phase !== "play") return;
  setText($("clock"), `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`);
  const short = rush || left <= 10;
  $("clock").classList.toggle("rush", short);
  $("clock").classList.remove("beat");
  if (!short || !left) return;
  void $("clock").offsetWidth;
  $("clock").classList.add("beat");
  play("tick");
}
setInterval(tick, 100);

// --- After a round ---
let show = []; // Timers of the running animation
function countUp(element, to) {
  const began = performance.now();
  const step = () => {
    const done = Math.min(1, (performance.now() - began) / 1100);
    setText(element, number(to * (1 - (1 - done) ** 3)));
    if (done < 1 && element.isConnected) requestAnimationFrame(step);
  };
  step();
}
function renderResult() {
  const last = state.rounds.at(-1);
  const { points, best, winner, multiplier, damage, before, answer } = last;
  const order = [state.team, 1 - state.team];
  const over = state.teams.some(({ health }) => !health);
  const scores = order.map((team) => {
    const player = state.players.find(({ id }) => id === best[team]);
    const value = el("b", "", "0");
    const note = player ? `${player.id === state.you ? "You" : player.name}, ${far(player.km)} away` : "No guess";
    return { value, to: points[team], element: el("div", `score ${colour(team)}`, value, el("small", "", note)) };
  });
  const hit = el("div", "damage", el("b", "", damage ? `−${number(damage)}` : "Draw"),
    winner === null ? "Nobody takes damage" : `${teamName(1 - winner)} takes damage`);
  if (winner !== null) {
    const difference = `${number(points[winner])} − ${number(points[1 - winner])}`;
    hit.append(el("small", "", multiplier === 1 ? difference : `(${difference}) × ${multiplier}`));
  }
  $("result").replaceChildren(
    el("h2", "", answer.country ? regions.of(answer.country) : "Here it was"),
    el("div", "duel", scores[0].element, hit, scores[1].element),
    el("p", "next", over ? "Final result in " : "Next round in ", el("span")));
  before.forEach((health, team) => renderHealth(team, health));
  show = [
    setTimeout(() => scores.forEach(({ value, to }) => countUp(value, to)), 700),
    setTimeout(() => {
      hit.classList.add("show");
      play(winner === null ? "guessed" : winner === state.team ? "good" : "over");
    }, 2100),
    setTimeout(() => {
      state.teams.forEach(({ health }, team) => renderHealth(team, health));
      if (damage) play("bang");
    }, 3000),
  ];
}
// --- Backdrops, in the game's own tones ---
const [, , DEEP] = TONES.geoduel;
const LIGHTER = "#4d560b"; // Dark enough for white text
function backdrop(rayed) {
  const art = drawing("0 0 480 400", shape("M-2000-2000H2480V2400H-2000z", DEEP) + (rayed ? rays(240, 150, 12, "#343b07", 2000) : shape("M-2000-2000H420L60 2400H-2000z", LIGHTER)));
  art.setAttribute("class", "backdrop");
  art.setAttribute("preserveAspectRatio", "xMidYMid slice");
  return art;
}
/** The top of the world from the game's picture, with a pin in it. */
function planet() {
  const art = drawing("0 0 480 130", dot(240, 1482, 1412, DEEP) + dot(240, 1482, 1400, "#3fa9ea") +
    shape("M-60 200C-30 128 20 106 86 100S190 104 176 122 130 136 96 150 60 200 40 260zM262 92C330 86 470 104 560 132S600 220 520 200 420 160 350 154 244 116 262 92z", "#6fc94f") +
    `<g transform="translate(316 112)">${pinArt()}</g>`);
  art.setAttribute("class", "planet");
  art.setAttribute("preserveAspectRatio", "xMidYMin meet");
  return art;
}
function versus() {
  // A team is empty after everyone in it left.
  const teams = [state.team, 1 - state.team].filter((team) => state.players.some((player) => player.team === team)).map((team) =>
    el("ul", colour(team), ...state.players.filter((player) => player.team === team).map((player) => el("li", "", bust(player.avatar), player.name))));
  return el("div", `versus ${state.players.length > 6 ? "crowded" : ""}`, ...(teams[1] ? [teams[0], el("b", "", "vs"), teams[1]] : teams));
}
function renderOverlay() {
  const { phase, round, rounds, movement, winner, team, teams } = state;
  $("overlay").hidden = phase === "play" || phase === "result";
  if (phase === "search") $("overlay").replaceChildren(el("h1", "", "Finding a place"), versus());
  if (phase === "intro") {
    const strongest = Math.max(...teams.map(({ multiplier }) => multiplier));
    const rule = { moving: "You can move around", still: "No moving. You can turn and zoom", frozen: "No moving, turning or zooming" }[movement];
    $("overlay").replaceChildren(el("h1", "", `Round ${round}`), versus(), el("p", "", strongest > 1 ? `Up to ${times(strongest)} damage` : rule));
    if (hasMates()) $("overlay").append(el("p", "", "Double-click the map to ping a spot for your team"));
  }
  if (phase === "search" || phase === "intro") $("overlay").prepend(backdrop(), ...(state.players.length > 6 ? [] : [planet()]));
  if (phase !== "end") return;
  const table = el("table", "", el("tr", "", ...["Round", "Place", "You", "They", "Damage"].map((text) => el("th", "", text))));
  for (const { round: n, answer, points, damage, winner: won } of rounds) {
    table.append(el("tr", "", ...[
      n, answer.country ? regions.of(answer.country) : "Unknown", number(points[team]), number(points[1 - team]),
      won === null ? "None" : `${number(damage)} to ${won === team ? "them" : "you"}`,
    ].map((text) => el("td", "", String(text)))));
  }
  $("overlay").replaceChildren(
    backdrop(winner === team),
    el("h1", "", winner === team ? "Victory" : "Defeat"),
    el("p", "", `${teamName(winner)} wins with ${number(teams[winner].health)} health left`),
    versus(), ...(rounds.length ? [table] : []), el("p", "next", "Back to the lobby in ", el("span")));
}

// --- What the server says ---
let ready = false;
let shownRound;
let shownPhase;
function render(old) {
  const { phase, round, place, left } = state;
  endsAt = left === null ? undefined : performance.now() + left;
  const changed = phase !== shownPhase || round !== shownRound;
  // Without teammates, a double click zooms in as usual.
  map.setOptions({ disableDoubleClickZoom: hasMates() });
  if (phase !== "play") for (const id of [...pings.keys()]) removePing(id);
  setText($("round"), round ? `Round ${round}` : "Get ready");
  renderSides();
  document.body.classList.toggle("revealed", phase === "result" || phase === "end");
  $("result").hidden = phase !== "result";
  if (place && round !== shownRound) {
    clearPins();
    showPlace(place, state.movement);
    $("checkpoint").setAttribute("aria-pressed", false);
    $("home").title = "Return to start (R)";
    resetMap();
    if (!stays) wide(false);
  }
  shownRound = round;
  shownPhase = phase;
  if (changed) {
    show.forEach(clearTimeout);
    lastSecond = undefined;
    if (phase !== "result") state.teams.forEach(({ health }, team) => renderHealth(team, health));
    renderOverlay();
    if (phase === "play") {
      play("start");
      $("view").querySelector("[tabindex]")?.focus({ preventScroll: true });
    }
    if (phase === "result") {
      reveal(state.rounds.at(-1));
      renderResult();
    }
    if (phase === "end" && old) play(state.winner === state.team ? "win" : "over");
  } else if (old?.players.length !== state.players.length) renderOverlay();
  renderPins();
  if (me()) renderLock();
  const count = (one) => one?.players.filter((player) => player.guessed).length ?? 0;
  if (phase === "play" && !changed && count(state) > count(old)) play("guessed");
  tick();
}
socket.on("state", (next) => {
  const old = state;
  state = next;
  if (unsent) {
    const mine = me();
    if (next.phase === "play" && next.round === old.round && mine && !mine.guessed) mine.pin = unsent.at;
    else {
      clearTimeout(unsent.timer);
      unsent = undefined;
    }
  }
  if (ready) render(old);
});
maps.then(() => {
  makeMap();
  ready = true;
  if (state) render();
});

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? ICONS.loud : ICONS.mute));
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
socket.connect();
