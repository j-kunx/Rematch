import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import * as art from "./scene-parts.js";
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
const REASONS = {
  missing: (text, prompt) => `"${text}" does not contain ${prompt.toUpperCase()}`,
  unknown: (text) => `"${text}" is not in the dictionary`,
  used: (text) => `"${text}" was already said`,
};

// A stubby powder keg with a paper label, and a cord that burns on top
const keg = () => drawing("0 0 200 220", `
  <path class="cord" d="M100 50C98 22 128 36 134 14" fill="none" stroke="#e9dcc0" stroke-width="8" stroke-linecap="round"/>
  <path class="spark" d="M134-6l5 13 14-3-8 11 10 10-14 0-5 13-6-12-14 3 8-12-9-9 13-1z" fill="#ffd04d" stroke="#ff7a2e" stroke-width="3" stroke-linejoin="round"/>
  <path class="wood" d="M42 56q58-14 116 0 30 74 0 148-58 14-116 0-30-74 0-148z"/>
  <path d="M72 51q-12 79 0 160M128 51q12 79 0 160" fill="none" stroke="#0003" stroke-width="4"/>
  <path d="M35 76q65 15 130 0M35 184q65 15 130 0" fill="none" stroke="#2c2d33" stroke-width="13"/>
  <path d="M22 98q78 14 156 0v62q-78 14-156 0z" fill="#fff6df"/>
  <ellipse cx="100" cy="52" rx="16" ry="6" fill="#2c2d33"/>`);
const burst = () => drawing("0 0 200 200", `
  <path d="M100 4l18 42 38-28-8 46 48 0-36 34 34 32-48 0 10 46-40-26-16 44-18-44-40 26 10-46-48 0 34-32L4 64l48 0-8-46 38 28z" fill="#ff7a2e"/>
  <path d="M100 42l12 26 26-14-6 28 28 6-24 18 20 22-30 0 4 28-24-16-10 26-10-26-24 16 4-28-30 0 20-22-24-18 28-6-6-28 26 14z" fill="#ffd04d"/>`);
/** Behind the start and the result */
function rays() {
  const picture = drawing("-500 -500 1000 1000", art.rays(0, 0, 13, "currentColor", 2000));
  picture.setAttribute("preserveAspectRatio", "xMidYMid slice");
  return picture;
}
const heart = () => drawing("0 0 24 24", '<path d="M12 21C5 15.500 2 12 2 8a5 5 0 0 1 10-1.500A5 5 0 0 1 22 8c0 4-3 7.500-10 13z" fill="currentColor"/>');
$("keg").querySelector(".body").prepend(keg());
$("arrow").append(drawing("0 0 100 60", '<path d="M4 21h52V5l38 25-38 25V39H4z" fill="#ffd04d" stroke="#6a3503" stroke-width="5" stroke-linejoin="round"/>'));
$("burst").append(burst());

const socket = io({ path: "/fuse/socket.io", transports: ["websocket"] });
let state;
const mine = () => state?.phase === "turn" && state.holder === state.you;
const nameOf = (id) => state.players.find((player) => player.id === id)?.name ?? "Somebody";

// --- Players ---
const rows = new Map();
/** Shows a word with the wanted letters marked. */
function say(row, text, prompt) {
  const at = prompt ? text.toLowerCase().indexOf(prompt) : -1;
  row.said.replaceChildren(...(at < 0 ? [text] : [text.slice(0, at), el("mark", "", text.slice(at, at + prompt.length)), text.slice(at + prompt.length)]));
}
function renderPlayers() {
  for (const [id, row] of rows) {
    if (state.players.some((player) => player.id === id)) continue;
    row.item.remove();
    rows.delete(id);
  }
  const list = $("players");
  list.className = state.players.length > 14 ? "crowded" : state.players.length > 8 ? "many" : "";
  state.players.forEach((player, i) => {
    let row = rows.get(player.id);
    if (!row) {
      row = { face: el("span", "face"), name: el("b", "name"), lives: el("span", "lives"), charge: el("span", "charge", el("i")), said: el("span", "said") };
      row.item = el("li", "", row.face, row.name, row.lives, row.charge, row.said);
      rows.set(player.id, row);
      say(row, player.word);
    }
    if (row.avatar !== String(player.avatar)) {
      row.avatar = String(player.avatar);
      row.face.replaceChildren(bust(player.avatar));
    }
    setText(row.name, player.name);
    const lives = `${player.lives}/${state.maxLives}`;
    if (row.count !== lives) {
      row.count = lives;
      row.lives.replaceChildren(...Array.from({ length: state.maxLives }, (_, n) => {
        const one = heart();
        one.setAttribute("class", n < player.lives ? "" : "lost");
        return one;
      }));
      row.lives.setAttribute("role", "img");
      row.lives.setAttribute("aria-label", player.lives ? `${player.lives} ${player.lives === 1 ? "life" : "lives"}` : "Out");
    }
    row.charge.hidden = !state.comeback || !player.lives;
    row.charge.firstChild.style.width = `${player.charge * 100}%`;
    row.item.classList.toggle("you", player.id === state.you);
    row.item.classList.toggle("out", !player.lives);
    row.item.classList.toggle("away", !player.online);
    row.item.classList.toggle("holder", state.phase === "turn" && player.id === state.holder);
    row.item.classList.toggle("hit", state.phase === "bang" && player.id === state.holder);
    if (list.children[i] !== row.item) list.insertBefore(row.item, list.children[i] ?? null);
  });
}
let turned = -90; // Where the arrow points, in degrees
/** Seats everyone in a circle around the keg, and points the arrow at whoever has to find a word. */
function place() {
  if (!state) return;
  const crowd = $("crowd").getBoundingClientRect();
  const [x, y] = [crowd.width / 2, crowd.height / 2];
  const { offsetWidth: width, offsetHeight: height } = $("players").firstElementChild ?? { offsetWidth: 0, offsetHeight: 0 };
  const high = Math.min(y - height / 2 - 6, 330);
  // A circle for few people, wider for many
  const wide = Math.min(x - width / 2, high * (state.players.length > 8 ? 1.7 : 1.25));
  state.players.forEach(({ id }, i) => {
    const angle = ((i / state.players.length) * 2 - 0.5) * Math.PI;
    const [dx, dy] = [Math.cos(angle) * wide, Math.sin(angle) * high];
    const { item } = rows.get(id);
    item.style.left = `${x + dx}px`;
    item.style.top = `${y + dy}px`;
    if (id !== state.holder) return;
    // The short way around
    const change = (Math.atan2(dy, dx) * 180) / Math.PI - turned;
    turned += change - Math.round(change / 360) * 360;
    $("arrow").style.transform = `rotate(${turned}deg)`;
  });
}
new ResizeObserver(place).observe($("crowd"));

// --- Writing ---
$("text").addEventListener("input", () => {
  if (!state || state.phase === "end") return;
  socket.emit("type", $("text").value);
  say(rows.get(state.you), $("text").value, mine() ? state.prompt : "");
  setText($("hint"), "");
});
$("answer").addEventListener("submit", (event) => {
  event.preventDefault();
  if (mine()) {
    if ($("text").value.trim()) socket.emit("word", $("text").value);
    return;
  }
  $("text").value = "";
  $("text").dispatchEvent(new Event("input"));
});
document.addEventListener("keydown", (event) => {
  if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && document.activeElement.localName !== "button") $("text").focus();
});
socket.on("typed", ({ id, text }) => rows.has(id) && say(rows.get(id), text, id === state.holder ? state.prompt : ""));
socket.on("wrong", ({ id, text, reason }) => {
  const row = rows.get(id);
  if (!row) return;
  say(row, text, state.prompt);
  row.said.classList.remove("wrong");
  void row.said.offsetWidth; // Starts the animation again
  row.said.classList.add("wrong");
  play("wrong");
  if (id !== state.you) return;
  setText($("hint"), REASONS[reason](text, state.prompt));
  $("text").select(); // The next letter replaces it
});
socket.on("right", ({ id, word, life }) => {
  const row = rows.get(id);
  if (!row) return;
  row.said.classList.remove("wrong");
  say(row, word, state.prompt);
  if (id === state.you) $("text").value = "";
  play(life ? "right" : "pass");
});

// --- Everything around it ---
function task() {
  const { phase, prompt, holder, you, players, example } = state;
  if (phase === "ready") return "The bomb is about to be lit";
  if (phase === "turn") return holder === you ? `Your turn! Type a word with ${prompt.toUpperCase()}` : `${nameOf(holder)} needs a word with ${prompt.toUpperCase()}`;
  if (phase === "bang") {
    const out = !players.find((player) => player.id === holder)?.lives;
    return `${holder === you ? "You" : nameOf(holder)} ${out ? (holder === you ? "are out" : "is out") : "lost a life"}.${example ? ` "${example}" would have worked.` : ""}`;
  }
  return "";
}
function renderOverlay() {
  const { phase, winner, players, longest } = state;
  $("overlay").hidden = phase !== "ready" && phase !== "end";
  if (phase === "ready") {
    $("overlay").replaceChildren(el("div", "rays", rays()), el("h1", "", "Get ready"), el("p", "", "Type a word with the letters on the bomb before it goes off."), el("p", "", state.comeback ? "Long words fill your bar and win back a life." : "The last one standing wins."));
  } else if (phase === "end") {
    const best = players.find((player) => player.id === winner);
    $("overlay").replaceChildren(
      el("div", "rays", rays()),
      ...(best ? [el("div", "winner", bust(best.avatar))] : []),
      el("h1", "", best ? `${best.name} wins!` : "Nobody wins"),
      ...(best ? [el("p", "", `${best.wins} ${best.wins === 1 ? "win" : "wins"} in this room`)] : []),
      ...(longest ? [el("p", "", `Longest word: ${longest.word} (${longest.name})`)] : []));
  }
}
let lastTurn;
let lastBomb;
socket.on("state", (next) => {
  const old = state;
  state = next;
  const { phase, turn, bomb, holder, you, typed, prompt } = state;
  renderPlayers();
  setText($("task"), task());
  setText($("letters"), prompt.toUpperCase());
  const begins = phase === "turn" && turn !== lastTurn;
  if (begins) {
    lastTurn = turn;
    say(rows.get(holder), typed, prompt);
    setText($("hint"), "");
    if (holder === you) {
      $("text").value = typed;
      $("text").focus();
    }
    const hop = $("keg").querySelector(".hop");
    hop.classList.remove("fly");
    void hop.offsetWidth;
    hop.classList.add("fly");
  }
  // A new bomb begins cold and turns red. That says how old it is, not when it goes off.
  if (phase === "turn" && bomb !== lastBomb) {
    lastBomb = bomb;
    $("keg").classList.remove("lit");
    void $("keg").offsetWidth;
    $("keg").classList.add("lit");
  }
  $("keg").hidden = phase !== "turn";
  $("arrow").hidden = phase !== "turn";
  $("burst").hidden = phase !== "bang";
  $("answer").classList.toggle("mine", mine());
  place();
  if (old?.phase !== phase) {
    renderOverlay();
    if (phase === "bang" && holder === you) {
      $("text").value = "";
      setText($("hint"), "");
    }
    if (old && phase === "bang") play("bang");
    if (old && phase === "end") play("win");
  }
});
setInterval(() => state?.phase === "turn" && play("tick"), 1000);

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
  $("sound").title = soundOn() ? "Turn sound off" : "Turn sound on";
  $("sound").setAttribute("aria-label", $("sound").title);
}
$("sound").addEventListener("click", () => {
  toggleSound();
  renderSound();
  $("text").focus();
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
