import { api } from "./api.js";
import { avatarSaver, bust, characterMaker } from "./character.js";
import { crowd } from "./scenes.js";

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

const { picture, mine, show: showInCrowd } = crowd();
$("crowd").append(picture);

function showName(name) {
  savedName = name;
  $("name").textContent = name;
}
function showAvatar(avatar) {
  $("portrait").replaceChildren(bust(avatar));
  showInCrowd(avatar);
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

// --- Your name and character. The character saves itself, the name saves with the button. ---
function openMe() {
  if (!maker) return;
  $("nick").value = savedName;
  $("name-error").textContent = "";
  $("me").showModal();
}
$("account").addEventListener("click", openMe);
mine.addEventListener("click", openMe);
$("rename").addEventListener("submit", attempt("name-error", async () => {
  await saver.done();
  if ($("nick").value.trim() !== savedName) {
    showName((await api("me", { name: $("nick").value, avatar: maker.get() })).name);
    localStorage.setItem("name", savedName);
  }
  $("me").close();
}));

$("logout").addEventListener("click", attempt("name-error", async () => {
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
  if (me.sourceUrl) $("source").href = me.sourceUrl;
  showName(me.name);
  showAvatar(me.avatar);
  maker = characterMaker($("character"), me.avatar, (avatar) => {
    showAvatar(avatar);
    saver.save(avatar);
  });
  $("account").hidden = false;
}, (error) => ($("message").textContent = error.message));
