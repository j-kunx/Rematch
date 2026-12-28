import { api } from "./api.js";
import { cover } from "./art.js";
import { games } from "./games.js";

const $ = (id) => document.getElementById(id);
let savedName = "";

/** Runs an action and shows what went wrong in the given element. */
const attempt = (errorId, action) => async (event) => {
  event?.preventDefault();
  $(errorId).textContent = "";
  try {
    await action();
  } catch (error) {
    $(errorId).textContent = error.message;
  }
};

for (const [id, game] of Object.entries(games)) {
  const item = document.createElement("li");
  item.id = `game-${id}`;
  const art = document.createElement("div");
  art.className = "cover";
  art.append(cover(id));
  const name = document.createElement("h3");
  name.textContent = game.name;
  const about = document.createElement("p");
  about.textContent = game.about;
  item.append(art, name, about);
  $("games").append(item);
}

function show(me) {
  savedName = me.name;
  $("name").value = me.name;
  $("save").hidden = true;
  if (me.sourceUrl) $("source").href = me.sourceUrl;
  for (const id of Object.keys(games)) {
    if (me.games[id]) continue;
    const item = $(`game-${id}`);
    item.classList.add("missing");
    item.querySelector("p").textContent = "Not installed on this server.";
  }
}

$("create").addEventListener("click", attempt("create-error", async () => {
  const { code } = await api("rooms", {});
  location.href = `/room/${code}`;
}));

// Accepts a pasted invite link too and keeps only the code.
$("code").addEventListener("input", () => {
  const { value } = $("code");
  const code = value.match(/\/room\/([a-z]{4})/i)?.[1] ?? value.replace(/[^a-z]/gi, "").slice(0, 4);
  if (code !== value) $("code").value = code;
  $("join-error").textContent = "";
});
$("join").addEventListener("submit", attempt("join-error", async () => {
  const code = $("code").value.toUpperCase();
  $("code").focus();
  if (code.length !== 4) throw new Error("A room code has 4 letters.");
  try {
    await api(`rooms/${code}`);
  } catch (error) {
    throw error.status === 404 ? new Error(noRoom(code)) : error;
  }
  location.href = `/room/${code}`;
}));
const noRoom = (code) => `There is no room with the code ${code}.`;

$("name").addEventListener("input", () => {
  $("save").hidden = $("name").value.trim() === savedName;
  $("saved").textContent = "";
});
$("rename").addEventListener("submit", attempt("name-error", async () => {
  if ($("save").hidden) return;
  show(await api("name", { name: $("name").value }));
  localStorage.setItem("name", savedName);
  $("name").focus();
  $("saved").textContent = "Nickname saved.";
}));

$("logout").addEventListener("click", attempt("message", async () => {
  await api("logout", {});
  location.replace("/");
}));

const missing = new URLSearchParams(location.search).get("missing");
if (missing) $("join-error").textContent = noRoom(missing.toUpperCase());
if (location.search || location.hash) history.replaceState(null, "", "/");

// The room page leaves a message here when it had to send someone away.
$("message").textContent = sessionStorage.getItem("message") ?? "";
sessionStorage.removeItem("message");

api("me").then(show, (error) => ($("message").textContent = error.message));
