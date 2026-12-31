import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { BONE, TONES, at, box, goggles, pixels, rays, shape, stand } from "./scene-parts.js";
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
const FOUND = '<path d="M4 12.5l5.5 5.5L20 6.5"/>';
const KINDS = { movies: "Movie", animated: "Animated movie", series: "Series", cartoons: "Cartoon series", anime: "Anime" };
const GENRES = { action: "Action", comedy: "Comedy", drama: "Drama", crime: "Crime", horror: "Horror", scifi: "Sci-fi and fantasy" };

const socket = io({ path: "/posterguess/socket.io", transports: ["websocket"] });
let state;
let clockOffset = 0;
const now = () => Date.now() + clockOffset;

// --- The backdrop ---
// Its height is 400 and always fills the stage. The dark hill is where the text stands.
const [ground, light, deep] = TONES.posterguess;
for (const [name, color] of Object.entries({ ground, light, deep, bone: BONE })) document.body.style.setProperty(`--${name}`, color);
/** Rays from `y`. They end at `end`, below the top of the hill, or they would shine through at the stage's round corners. */
const sky = (y, end) => `<svg x="-1500" y="0" width="3200" height="${end}" viewBox="-1500 0 3200 ${end}">${box(-1500, 0, 3200, end, ground)}${rays(100, y, 12, light, 2000)}</svg>`;
const hill = (y) => shape(`M-1500 ${y + 30}C-600 ${y + 30}-200 ${y} 100 ${y}S800 ${y + 30} 1700 ${y + 30}V600H-1500z`, deep);
const backdrop = drawing("0 0 200 400",
  `<g class="start">${sky(90, 190)}${at(142, 88, 7, box(-48, -62, 112, 150, deep, 4) + box(-53, -67, 112, 150, BONE, 4) + `<g transform="translate(-47 -61)">${pixels(12.5)}</g>`)}` +
  `${stand({ skin: "lilac", hair: "spaghetti", eyes: goggles({ look: [11, -5] }), mouth: "ooh", light: "right" }, 50, 176, 138, 6)}${hill(146)}</g>` +
  `<g class="finish">${sky(200, 116)}${hill(72)}</g>`);
backdrop.classList.add("backdrop");
backdrop.setAttribute("aria-hidden", "true");
$("stage").prepend(backdrop);

// --- The poster ---
// It arrives as pictures that are less and less blurred. The page only fades from one to the next.
const canvas = $("poster");
const brush = canvas.getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)");
let pictures = 0; // Counts them, as a small one can be ready before a big one that came first
let drawn; // Number of the poster on the canvas
let fading;

async function showPicture({ poster, image, fade }) {
  const mine = ++pictures;
  const next = await createImageBitmap(new Blob([image], { type: "image/webp" }));
  if (mine !== pictures) return next.close();
  cancelAnimationFrame(fading);
  const fresh = drawn !== poster;
  // The clear picture is bigger. Growing the canvas clears it, so what was there is painted again.
  let before;
  if (canvas.width !== next.width || canvas.height !== next.height) {
    if (!fresh) before = await createImageBitmap(canvas);
    if (mine !== pictures) return next.close();
    Object.assign(canvas, { width: next.width, height: next.height });
    if (before) brush.drawImage(before, 0, 0, canvas.width, canvas.height);
  }
  before ??= fresh ? undefined : await createImageBitmap(canvas);
  if (mine !== pictures) return next.close();
  drawn = poster;
  const start = performance.now();
  const paint = (time) => {
    const part = !before || still.matches || !fade ? 1 : Math.min(1, Math.max(0, (time - start) / fade));
    brush.globalAlpha = 1;
    if (before && part < 1) brush.drawImage(before, 0, 0, canvas.width, canvas.height);
    brush.globalAlpha = part;
    brush.drawImage(next, 0, 0);
    if (part < 1) fading = requestAnimationFrame(paint);
  };
  paint(start);
}
function clearPicture() {
  pictures++;
  cancelAnimationFrame(fading);
  drawn = undefined;
  brush.clearRect(0, 0, canvas.width, canvas.height);
}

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
      row.check = icon(FOUND);
      row.check.setAttribute("role", "img");
      row.check.setAttribute("aria-label", "Guessed it");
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
    row.found.replaceChildren(...(player.guessed ? [row.check] : [])); // It keeps its place in the row
    row.item.classList.toggle("you", player.id === state.you);
    row.item.classList.toggle("guessed", player.guessed);
    row.item.classList.toggle("away", !player.online);
    const list = $("players");
    if (list.children[i] !== row.item) list.insertBefore(row.item, list.children[i] ?? null);
  });
}

// --- The stage ---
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
  if (!state.players.some((player) => player.score)) return [el("h1", "", state.failed ? "The posters did not load" : "Nobody scored")];
  const best = state.players.filter((player) => player.rank <= 3).slice(0, 5);
  const winners = best.filter((player) => player.rank === 1).map((player) => player.name);
  const list = el("ol", "podium", ...best.map((player) =>
    el("li", `place${player.rank}`, bust(player.avatar), el("b", "", player.name), el("span", "step", `#${player.rank}`, el("small", "", `${player.score} points`)))));
  return [el("h1", "", `${new Intl.ListFormat("en").format(winners)} ${winners.length > 1 ? "win" : "wins"}!`), list];
}
function revealed() {
  const { title, year, result, players } = state;
  const link = el("a", "link", `Open on ${{ "en.wikipedia.org": "Wikipedia", "www.tvmaze.com": "TVmaze", "anilist.co": "AniList" }[new URL(result.link).hostname] ?? "its page"}`);
  Object.assign(link, { href: result.link, target: "_blank", rel: "noreferrer" });
  const points = players.map((player) => [player, result.points[player.id] ?? 0]).sort((a, b) => b[1] - a[1]);
  return [
    el("div", "about poster", el("h1", "", title), el("p", "", String(year)), link),
    el("p", "", result.everyone ? "Everyone got it!" : "Time is up!"),
    el("ul", "gains", ...points.map(([player, n]) => el("li", n ? "some" : "", el("span", "", player.name), el("b", "", n ? `+${n}` : "0")))),
  ];
}
function stage() {
  const { phase, poster, endsAt, title, mask, kind } = state;
  if (phase === "ready") return [el("h1", "", `Poster ${poster}`), el("p", "", endsAt ? "Get ready" : "Finding a poster")];
  if (phase === "playing") {
    if (title) return [el("p", "known", "You guessed it"), el("div", "tune", title)];
    const question = { movies: "What movie is this?", animated: "What animated movie is this?", series: "What series is this?", cartoons: "What cartoon series is this?", anime: "What anime is this?" }[kind];
    return [el("p", "", question), ...(mask ? [maskElement(mask)] : [])];
  }
  return phase === "reveal" ? revealed() : podium();
}
let stageShown;
function renderStage() {
  const { phase, poster, title, mask, endsAt } = state;
  const key = JSON.stringify([phase, poster, title, title ? "" : mask, phase === "ready" && Boolean(endsAt)]);
  if (key === stageShown) return;
  stageShown = key;
  $("stage").className = `stage ${phase}`;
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
  setText($("count"), `Poster ${state.poster} of ${state.posters}`);
  setText($("category"), state.kind ? `${KINDS[state.kind]}, ${GENRES[state.genre]}` : "");
  if (state.phase === "ready" || state.phase === "end") clearPicture();
  renderPlayers();
  renderStage();
  canvas.setAttribute("aria-label", state.title ? `The poster of ${state.title}` : "A blurred poster");
  const you = state.players.find((player) => player.id === state.you);
  $("text").placeholder = state.phase !== "playing" ? "Chat" : you?.guessed ? "Chat in secret" : "Your guess";
  if (old && old.phase !== state.phase && state.phase === "end") play("win");
}

// --- Connection ---
socket.on("state", (next) => {
  const old = state;
  state = next;
  clockOffset = next.now - Date.now();
  render(old);
});
socket.on("picture", (picture) => void showPicture(picture).catch(() => {})); // The next one comes soon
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
