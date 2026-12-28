import { api } from "./api.js";
import { freeSeat } from "./art.js";
import { avatarSaver, bust, characterMaker } from "./character.js";
import { games, groups } from "./games.js";
import { lobbyFor } from "./lobbies.js";
import { scene } from "./scenes.js";

const $ = (id) => document.getElementById(id);
const code = location.pathname.split("/")[2].toUpperCase();
if (location.hash) history.replaceState(null, "", location.pathname);

let state = null;
let site = {};

/** Leaves unchanged text alone, so screen readers do not repeat it. */
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

let errorTimer;
function showError(message) {
  clearTimeout(errorTimer);
  setText($("error"), message);
  errorTimer = setTimeout(() => setText($("error"), ""), 6000);
}
/** Runs an action and tells whether it worked. If not, the page goes back to what the server knows. */
async function act(action, body = {}) {
  try {
    await api(`rooms/${code}/${action}`, body);
    return true;
  } catch (error) {
    showError(error.message);
    if (state) render();
    return false;
  }
}

// --- Live connection. Being connected is what puts you in the room. ---
let source;
let retryTimer;
let offlineTimer;
let leaving = false;

function connect() {
  disconnect();
  const mine = (source = new EventSource(`/api/rooms/${code}/events`));
  mine.addEventListener("open", online);
  mine.addEventListener("state", (event) => {
    state = JSON.parse(event.data);
    render();
  });
  mine.addEventListener("gone", (event) => {
    sessionStorage.setItem("message", JSON.parse(event.data).message);
    goTo("/");
  });
  mine.addEventListener("error", () => {
    // Short drops fix themselves before anyone needs to know.
    offlineTimer ??= setTimeout(() => setText($("connection"), "Reconnecting"), 1500);
    if (mine !== source || mine.readyState !== EventSource.CLOSED) return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, 2000);
    // EventSource hides the reason. This finds a closed room, and api() handles being signed out.
    api(`rooms/${code}`).catch((error) => {
      if (error.status === 404) goTo(`/?missing=${code}`);
    });
  });
}
function online() {
  clearTimeout(offlineTimer);
  offlineTimer = undefined;
  setText($("connection"), "");
}
function disconnect() {
  clearTimeout(retryTimer);
  source?.close();
}
function goTo(url) {
  leaving = true;
  disconnect();
  location.replace(url);
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !leaving && source?.readyState === EventSource.CLOSED) connect();
});

for (const button of document.querySelectorAll(".leave")) {
  button.addEventListener("click", async () => {
    leaving = true;
    disconnect(); // Otherwise the server tells this page that it left
    try {
      await api(`rooms/${code}/leave`, {});
    } catch (error) {
      // 403 and 404 mean we are out already.
      if (error.status !== 403 && error.status !== 404) {
        leaving = false;
        connect();
        return showError(error.message);
      }
    }
    goTo("/");
  });
}

// --- Lobby ---
let shownGame;
let lobby;
const picks = new Map();

function buildPicker() {
  for (const [id, game] of Object.entries(games)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pick";
    button.setAttribute("aria-label", `${game.name}: ${game.short}`);
    const art = document.createElement("span");
    art.className = "cover";
    art.append(scene(id));
    const name = document.createElement("b");
    name.textContent = game.name;
    const short = document.createElement("span");
    short.className = "short";
    short.textContent = game.short;
    button.append(art, name, short);
    button.addEventListener("click", () => {
      $("picker").close();
      if (state.game !== id) act("choose", { game: id });
    });
    picks.set(id, button);
    $("shelf").append(button);
  }
  for (const [id, name] of [["", "All"], ...Object.entries(groups)]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.dataset.group = id;
    button.addEventListener("click", () => filter(id));
    $("filters").append(button);
  }
}
function filter(group) {
  for (const button of $("filters").children) button.setAttribute("aria-pressed", button.dataset.group === group);
  for (const [id, button] of picks) button.hidden = Boolean(group) && games[id].group !== group;
}
$("change").addEventListener("click", () => {
  filter("");
  $("picker").showModal();
  picks.get(state.game).focus();
});
$("picker-close").addEventListener("click", () => $("picker").close());
// The content fills the dialog, so a click on the dialog itself is one beside it.
$("picker").addEventListener("click", (event) => event.target === $("picker") && $("picker").close());

function render() {
  const { members, host, you, playing } = state;
  const isHost = you === host;
  const hostName = members.find((member) => member.id === host)?.name ?? "the host";
  const game = games[state.game];

  if (shownGame !== state.game) {
    shownGame = state.game;
    lobby = lobbyFor(state.game, act, site);
    $("settings").replaceChildren(...lobby.elements);
    $("cover").replaceChildren(scene(state.game));
  }
  lobby.show(state.lobby, isHost, state.language, state);
  setText($("title"), isHost ? game.name : `${hostName} picked ${game.name}`);
  setText($("about"), game.about);
  setText($("wait"), `Waiting for ${hostName} to start`);
  $("start").hidden = $("change").hidden = !isHost;
  $("wait").hidden = isHost;

  for (const [id, button] of picks) button.setAttribute("aria-pressed", id === state.game);
  if ($("picker").open && (!isHost || playing)) $("picker").close();

  setText($("count"), `${members.length} ${members.length === 1 ? "player" : "players"} in the room`);
  renderPeople(isHost);
  if ($("member").open && (!isHost || !members.some((member) => member.id === openMember))) $("member").close("");

  $("cols").hidden = false;
  $("lobby").hidden = Boolean(playing);
  $("game").hidden = !playing;
  $("stop").hidden = !isHost;
  $("bar-leave").hidden = isHost;
  if ($("end").open && (!isHost || !playing)) $("end").close("");
  $("end-note").hidden = playing?.game !== "geobingo";
  if (playing) $("me").close();
  renderGame(playing);
}

// One row per person that stays in place, so focus survives updates.
const rows = new Map();

function renderPeople(isHost) {
  const { members, host, you, maxPlayers } = state;
  const list = $("people");
  const anyPoints = Object.keys(state.lobby.points ?? {}).length > 0;
  for (const [id, row] of rows) {
    if (members.some((member) => member.id === id)) continue;
    row.item.remove();
    rows.delete(id);
  }
  members.forEach(({ id, name, avatar, online }, i) => {
    const isYou = id === you;
    let row = rows.get(id);
    if (!row) {
      row = { item: document.createElement("li"), name: document.createElement("span"), note: document.createElement("small"), points: document.createElement("small") };
      row.name.className = "name";
      row.points.className = "points";
      row.item.append(row.name, row.note, row.points);
      rows.set(id, row);
    }
    const tag = isYou || isHost ? "button" : "span";
    if (row.face?.localName !== tag) {
      row.face?.remove();
      row.face = document.createElement(tag);
      row.face.className = "face";
      row.avatar = undefined;
      row.item.prepend(row.face);
      if (tag === "button") {
        row.face.type = "button";
        row.face.addEventListener("click", () => (isYou ? showMaker() : showMember(id)));
      }
    }
    if (row.avatar !== String(avatar)) {
      row.avatar = String(avatar);
      row.face.replaceChildren(bust(avatar));
      if (isYou) row.face.append(pencil());
    }
    if (tag === "button") {
      row.face.title = isYou ? "Change your character" : `Options for ${name}`;
      row.face.setAttribute("aria-label", row.face.title);
    }
    setText(row.name, name);
    row.name.title = name;
    const notes = [isYou && "You", id === host && "Host", !online && "Away"].filter(Boolean);
    setText(row.note, notes.map((note, n) => (n ? note.toLowerCase() : note)).join(", "));
    const points = state.lobby.points?.[id] ?? 0;
    setText(row.points, anyPoints ? `${points} ${points === 1 ? "point" : "points"}` : "");
    row.item.classList.toggle("away", !online);
    if (list.children[i] !== row.item) list.insertBefore(row.item, list.children[i]);
  });
  $("free").hidden = members.length >= maxPlayers;
}

// --- Your own character ---
const pencil = () => {
  const badge = document.createElement("span");
  badge.className = "edit";
  badge.append($("pencil").content.cloneNode(true));
  return badge;
};
const saver = avatarSaver((error) => showError(error.message));
function showMaker() {
  const { avatar } = state.members.find((member) => member.id === state.you);
  characterMaker($("character"), avatar, saver.save);
  $("me").showModal();
}

let openMember;
function showMember(id) {
  openMember = id;
  $("member-name").textContent = state.members.find((member) => member.id === id).name;
  $("member").returnValue = "";
  $("member").showModal();
}
$("member").addEventListener("close", () => {
  const action = $("member").returnValue;
  if (action) act(action, { id: openMember });
});

$("start").addEventListener("click", async () => {
  $("start").disabled = true;
  await act("start");
  $("start").disabled = false;
});

// --- Invite link. The token is fetched ahead because browsers only allow copying right after a click. ---
let link;
async function loadInvite() {
  const { invite } = await api("invite", {});
  link = `${location.origin}/room/${code}#invite=${invite}`;
}
loadInvite().catch(() => {});
setInterval(() => loadInvite().catch(() => {}), 6 * 60 * 60 * 1000); // They work for 24 hours

const copyLabel = [...$("copy-text").childNodes];
let copyTimer;
$("copy").addEventListener("click", async () => {
  try {
    if (!link) await loadInvite();
  } catch (error) {
    return showError(error.message);
  }
  try {
    await navigator.clipboard.writeText(link);
    $("manual").hidden = true;
    $("copy-text").textContent = "Link copied";
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => $("copy-text").replaceChildren(...copyLabel), 1500);
  } catch {
    $("manual").hidden = false;
    $("manual-link").value = link;
    $("manual-link").select();
  }
});
$("manual-link").addEventListener("focus", () => $("manual-link").select());

// --- Running game ---
let frame;
let frameUrl;
function renderGame(playing) {
  const url = playing?.url;
  if (url === frameUrl) return;
  frameUrl = url;
  frame?.remove();
  frame = undefined;
  if (!url) return;
  frame = document.createElement("iframe");
  frame.title = games[playing.game].name;
  frame.allow = "fullscreen; clipboard-write; gyroscope; accelerometer";
  frame.allowFullscreen = true;
  frame.addEventListener("load", (event) => event.target.focus(), { once: true });
  frame.src = url;
  $("game").append(frame);
}
// A phone's keyboard covers the page. This keeps the game in the part that is left.
visualViewport?.addEventListener("resize", () => {
  const covered = visualViewport.scale === 1 && innerHeight - visualViewport.height > 100;
  $("game").style.height = covered ? `${visualViewport.height}px` : "";
  if (covered && !$("game").hidden) scrollTo(0, 0);
});
$("stop").addEventListener("click", () => {
  $("end").returnValue = "";
  $("end").showModal();
});
$("end").addEventListener("close", () => {
  if ($("end").returnValue === "stop") act("stop");
});

// --- Start ---
sessionStorage.removeItem("message"); // Left over from another room
document.title = `Room ${code} on Rematch`;
$("code").textContent = code;
$("bar-code").textContent = code;
$("free").querySelector(".face").append(freeSeat());
try {
  site = await api("me");
} catch (error) {
  showError(error.message);
}
buildPicker();
connect();
