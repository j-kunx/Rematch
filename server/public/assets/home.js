import { api } from "./api.js";
import { cover } from "./art.js";
import { avatarSaver, characterMaker } from "./character.js";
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
  const name = document.createElement("h3");
  name.className = "cover";
  name.setAttribute("aria-label", game.name);
  name.append(cover(id));
  const about = document.createElement("p");
  about.textContent = game.about;
  item.append(name, about);
  $("games").append(item);
}

function show(me) {
  savedName = me.name;
  $("nick").value = me.name;
  $("save").hidden = true;
  if (me.sourceUrl) $("source").href = me.sourceUrl;
}

$("create").addEventListener("click", attempt("create-error", async () => {
  await saver.done();
  const { code } = await api("rooms", {});
  location.href = `/room/${code}`;
}));

// Accepts a pasted invite link too and keeps only the code.
$("room").addEventListener("input", () => {
  const { value } = $("room");
  const code = value.match(/\/room\/([a-z]{4})/i)?.[1] ?? value.replace(/[^a-z]/gi, "").slice(0, 4);
  if (code !== value) $("room").value = code;
  $("join-error").textContent = "";
});
$("join").addEventListener("submit", attempt("join-error", async () => {
  const code = $("room").value.toUpperCase();
  $("room").focus();
  if (code.length !== 4) throw new Error("A room code has 4 letters.");
  try {
    await saver.done();
    await api(`rooms/${code}`);
  } catch (error) {
    throw error.status === 404 ? new Error(noRoom(code)) : error;
  }
  location.href = `/room/${code}`;
}));
const noRoom = (code) => `There is no room with the code ${code}.`;

$("nick").addEventListener("input", () => {
  $("save").hidden = $("nick").value.trim() === savedName;
  $("saved").textContent = "";
});
$("rename").addEventListener("submit", attempt("name-error", async () => {
  if ($("save").hidden) return;
  await saver.done();
  show(await api("me", { name: $("nick").value, avatar: maker?.get() }));
  localStorage.setItem("name", savedName);
  $("nick").focus();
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

let maker;
const saver = avatarSaver((error) => ($("name-error").textContent = error.message));
api("me").then((me) => {
  show(me);
  maker = characterMaker($("character"), me.avatar, saver.save);
}, (error) => ($("message").textContent = error.message));
