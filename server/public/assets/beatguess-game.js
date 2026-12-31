import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { at, BONE, box, dot, headphones, joy, rays, shape, stand, SUN, TONES } from "./scene-parts.js";
import { io } from "./socket.io.js";
import { play } from "./sounds.js";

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
  loud: '<path d="M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  mute: '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>',
  title: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  artist: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>',
};

const socket = io({ path: "/beatguess/socket.io", transports: ["websocket"] });
let state;
let clockOffset = 0;
const now = () => Date.now() + clockOffset;

// --- Music ---
const FADE = 0.25;
const context = new AudioContext();
const analyser = new AnalyserNode(context, { fftSize: 1024, smoothingTimeConstant: 0.8 });
const volume = new GainNode(context, { gain: 0 });
analyser.connect(volume).connect(context.destination);
const clips = new Map(); // Address to decoded clip
let playing; // { url, source, fade }

async function fetchClip(url, tries = 3) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    return await context.decodeAudioData(await res.arrayBuffer());
  } catch (error) {
    if (tries <= 1 || state?.audio !== url) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return fetchClip(url, tries - 1);
  }
}
function loadClip(url) {
  if (clips.has(url)) return;
  clips.clear(); // Only the current one is needed
  clips.set(url, undefined);
  fetchClip(url).then((buffer) => {
    if (!clips.has(url)) return;
    clips.set(url, buffer);
    updateMusic();
  }, () => {
    if (state?.audio === url) showError("The music did not load. You can still guess by the hints.");
  });
}
function stopMusic() {
  if (!playing) return;
  const { source, fade } = playing;
  playing = undefined;
  fade.gain.setTargetAtTime(0, context.currentTime, FADE / 3);
  source.stop(context.currentTime + FADE * 2);
}
/** Plays what everyone should hear now, from the same place for everyone. */
function updateMusic() {
  const on = state && (state.phase === "playing" || state.phase === "reveal");
  if (playing && (!on || playing.url !== state.audio)) stopMusic();
  $("unlock").hidden = context.state === "running" || !state || state.phase === "end";
  const buffer = on && clips.get(state.audio);
  if (!buffer || playing || context.state !== "running") return;
  const source = new AudioBufferSourceNode(context, { buffer, loop: true });
  const fade = new GainNode(context);
  source.connect(fade).connect(analyser);
  source.start(0, (Math.max(0, now() - state.startedAt) / 1000) % buffer.duration);
  playing = { url: state.audio, source, fade };
}
// Browsers may keep sound off until the first click or key on this page.
const unlock = () => {
  if (context.state !== "running") context.resume().catch(() => {});
};
context.addEventListener("statechange", updateMusic);
for (const type of ["pointerdown", "keydown", "click"]) document.addEventListener(type, unlock);
unlock();

const savedVolume = Number(localStorage.getItem("beat-volume") ?? 60);
$("volume").value = savedVolume;
function setVolume() {
  const value = $("volume").valueAsNumber;
  volume.gain.setTargetAtTime((value / 100) ** 2, context.currentTime, 0.02); // Ears are not linear
  $("volume-icon").replaceChildren(icon(ICONS[value ? "loud" : "mute"]));
}
$("volume").addEventListener("input", setVolume);
$("volume").addEventListener("change", () => localStorage.setItem("beat-volume", $("volume").value));
setVolume();

// --- Bars that move with the music ---
const BARS = 36;
const bars = Array.from({ length: BARS }, () => el("i"));
$("bars").append(...bars);
const levels = new Uint8Array(analyser.frequencyBinCount);
const still = matchMedia("(prefers-reduced-motion: reduce)");
function drawBars() {
  requestAnimationFrame(drawBars);
  if (still.matches) return;
  analyser.getByteFrequencyData(levels);
  // Low notes on the left. Each bar covers more notes than the one before.
  const edge = (i) => Math.round(1 + (levels.length * 0.6) ** (i / BARS)) + i / 4;
  bars.forEach((bar, i) => {
    const from = Math.floor(edge(i));
    const to = Math.max(from + 1, Math.floor(edge(i + 1)));
    let most = 0;
    for (let k = from; k < to; k++) most = Math.max(most, levels[k]);
    bar.style.transform = `scaleY(${Math.max(0.03, (most / 255) ** 1.6)})`;
  });
}
drawBars();

// --- Chat ---
function addLine({ kind, id, name, text }) {
  const list = $("chat");
  const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  const spoken = kind === "chat" || kind === "secret";
  const line = el("li", "", ...(spoken ? [el("b", "", `${name}: `)] : []), text);
  line.dataset.kind = kind;
  list.append(line);
  while (list.children.length > 200) list.firstChild.remove();
  if (atEnd) list.scrollTop = list.scrollHeight;
  if (kind === "guessed") play(id === state?.you ? "right" : "guessed");
  if (kind === "join" || kind === "leave") play(kind);
}
$("guess").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (text) socket.emit("chat", text);
  $("text").value = "";
  $("chat").scrollTop = $("chat").scrollHeight;
});
document.addEventListener("keydown", (event) => {
  if (event.target === $("text") || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.length === 1 && event.key !== " ") $("text").focus(); // Typing always goes into the guess
});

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
      row = { face: el("span", "face"), rank: el("span", "rank"), name: el("b"), score: el("small"), found: el("span", "found") };
      for (const what of ["title", "artist"]) {
        row[what] = el("span", "", icon(ICONS[what]));
        row[what].setAttribute("role", "img");
        row[what].setAttribute("aria-label", `Guessed the ${what}`);
        row[what].title = `Guessed the ${what}`;
        row.found.append(row[what]);
      }
      row.item = el("li", "", row.rank, el("span", "who", row.name, row.score), row.found, row.face);
      rows.set(player.id, row);
    }
    if (row.avatar !== String(player.avatar)) {
      row.avatar = String(player.avatar);
      row.face.replaceChildren(bust(player.avatar));
    }
    setText(row.rank, `#${player.rank}`);
    setText(row.name, player.name);
    setText(row.score, `${player.score} points`);
    row.title.hidden = !player.title;
    row.artist.hidden = !player.artist;
    row.item.classList.toggle("you", player.id === state.you);
    row.item.classList.toggle("guessed", player.title);
    row.item.classList.toggle("away", !player.online);
    const list = $("players");
    if (list.children[i] !== row.item) list.insertBefore(row.item, list.children[i] ?? null);
  });
}

// --- The stage ---
// The picture behind it. The rays always show, the listener only while everyone waits for a song.
{
  const [ground, light, deep] = TONES.beatguess;
  const back = drawing("-500 -500 1000 1000", rays(0, 0, 14, "#420d27", 2400));
  back.setAttribute("preserveAspectRatio", "xMidYMid slice");
  const listener = drawing("0 0 480 330",
    dot(240, 200, 192, ground) + dot(240, 200, 180, deep) + [164, 138].map((r) => `<circle cx="240" cy="200" r="${r}" fill="none" stroke="${light}" stroke-width="5"/>`).join("") +
    stand({ skin: "mint", eyes: joy, mouth: "shout", over: headphones(SUN, "#d99a12") }, 240, 344, 280, -5) +
    at(60, 170, -14, dot(0, 0, 22, BONE) + box(13, -98, 10, 98, BONE) + shape("M13-98C34-90 58-80 54-46 44-62 32-66 13-66z", BONE)) +
    at(414, 158, 12, dot(-26, 0, 18, BONE) + dot(30, -8, 18, BONE) + box(-17, -76, 9, 76, BONE) + box(39, -84, 9, 76, BONE) + shape("M-17-76L48-86V-66L-17-56z", BONE)));
  listener.setAttribute("preserveAspectRatio", "xMidYMax meet");
  listener.classList.add("listener");
  $("art").append(back, listener);
}
function maskElement(mask) {
  const parts = mask.split(" ").map((part) => {
    const letters = [...part];
    const count = letters.filter((letter) => /[_\p{L}\p{N}]/u.test(letter)).length;
    return el("span", "part", ...letters.map((letter) => el("i", letter === "_" ? "blank" : "", letter === "_" ? "" : letter)), ...(count ? [el("sup", "", String(count))] : []));
  });
  const word = el("div", "tune mask", ...parts);
  word.setAttribute("role", "img");
  word.setAttribute("aria-label", mask.replaceAll("_", "blank "));
  return word;
}
function podium() {
  if (!state.players.some((player) => player.score)) return [el("h1", "", state.failed ? "The music stopped" : "Nobody scored")];
  const best = state.players.filter((player) => player.rank <= 3).slice(0, 5);
  const winners = best.filter((player) => player.rank === 1).map((player) => player.name);
  const list = el("ol", "podium", ...best.map((player) =>
    el("li", `place${player.rank}`, bust(player.avatar), el("b", "", player.name), el("span", "step", `#${player.rank}`, el("small", "", `${player.score} points`)))));
  return [el("h1", "", `${new Intl.ListFormat("en").format(winners)} ${winners.length > 1 ? "win" : "wins"}!`), list];
}
function revealed() {
  const { title, artist, result, players } = state;
  const text = el("div", "about", el("h1", "", title), el("p", "", `by ${artist}`));
  if (result.link) {
    const link = el("a", "link", new URL(result.link).hostname.endsWith("apple.com") ? "Open in Apple Music" : "Open on Deezer");
    Object.assign(link, { href: result.link, target: "_blank", rel: "noreferrer" });
    text.append(link);
  }
  const song = el("div", "song", text);
  if (result.cover) {
    const cover = Object.assign(new Image(), { src: result.cover, alt: "" });
    song.prepend(cover);
  }
  const points = players.map((player) => [player, result.points[player.id] ?? 0]).sort((a, b) => b[1] - a[1]);
  return [
    song,
    el("p", "", result.everyone ? "Everyone got it!" : "Time is up!"),
    el("ul", "gains", ...points.map(([player, n]) => el("li", n ? "some" : "", el("span", "", player.name), el("b", "", n ? `+${n}` : "0")))),
  ];
}
function stage() {
  const { phase, song, endsAt, title, artist, mask, withArtist } = state;
  if (phase === "ready") return [el("h1", "", `Song ${song}`), el("p", "", endsAt ? "Get ready" : "Finding a song")];
  if (phase === "playing") {
    return [
      el("p", "", title ? "You guessed it" : "What song is this?"),
      title ? el("div", "tune", title) : maskElement(mask),
      ...(withArtist ? [el("p", artist ? "artist known" : "artist", artist ? `by ${artist}` : "And who is the artist?")] : []),
    ];
  }
  return phase === "reveal" ? revealed() : podium();
}
let stageShown;
function renderStage() {
  const { phase, song, title, artist, mask, endsAt } = state;
  const key = JSON.stringify([phase, song, title, artist, title ? "" : mask, phase === "ready" && Boolean(endsAt), state.result?.cover]);
  if (key === stageShown) return;
  stageShown = key;
  $("show").className = `show ${phase}`;
  $("art").className = `art ${phase}`;
  $("show").replaceChildren(...stage());
}

let lastTick;
setInterval(() => {
  if (!state) return;
  const timed = state.phase === "playing" || (state.phase === "ready" && state.endsAt > 0);
  const left = timed ? Math.max(0, Math.ceil((state.endsAt - now()) / 1000)) : 0;
  setText($("clock"), left);
  $("clock").classList.toggle("hurry", state.phase === "playing" && left <= 5 && left > 0);
  if (state.phase === "ready" && left !== lastTick && left > 0) play("tick");
  lastTick = left;
}, 200);

function render(old) {
  setText($("count"), `Song ${state.song} of ${state.songs}`);
  renderPlayers();
  renderStage();
  if (state.audio) loadClip(state.audio);
  updateMusic();
  const you = state.players.find((player) => player.id === state.you);
  const done = you?.title && (you.artist || !state.withArtist);
  $("text").placeholder = state.phase !== "playing" ? "Chat" : done ? "Chat in secret" : you?.title ? "Now the artist" : "Your guess";
  if (old && old.phase !== state.phase) {
    if (state.phase === "end") play("win");
    if (state.phase === "ready") setText($("error"), "");
  }
}
function showError(text) {
  setText($("error"), text);
  setTimeout(() => setText($("error"), ""), 5000);
}

// --- Connection ---
socket.on("state", (next) => {
  const old = state;
  state = next;
  clockOffset = next.now - Date.now();
  render(old);
});
socket.on("gone", stopMusic);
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
