import { api } from "./api.js";
import { characterMaker, isAvatar, randomAvatar } from "./character.js";

const $ = (id) => document.getElementById(id);
const next = new URLSearchParams(location.search).get("next") ?? "/";
// The invite sits behind the #, which browsers never send to servers or put in logs.
let invite = new URLSearchParams(location.hash.slice(1)).get("invite");
history.replaceState(null, "", location.pathname + location.search);

function showPassword(show) {
  $("key-field").hidden = !show;
  $("site-key").required = show;
  $("invited").hidden = show;
}
const code = next.match(/^\/room\/([a-z]{4})\/?$/i)?.[1];
if (code) $("invited").textContent = `You're invited to room ${code.toUpperCase()}.`;
sessionStorage.removeItem("message"); // Signing out in a room leaves one
// A plain text field with dots, because browsers offer to save real password fields.
if (!CSS.supports("-webkit-text-security", "disc")) $("site-key").type = "password";
showPassword(!invite);
let avatar;
try {
  avatar = JSON.parse(localStorage.getItem("avatar"));
} catch {}
const maker = characterMaker($("character"), isAvatar(avatar) ? avatar : randomAvatar(), (next) => {
  localStorage.setItem("avatar", JSON.stringify(next));
});
$("nick").value = localStorage.getItem("name") ?? "";
$("nick").focus();

$("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("login").querySelector("[type=submit]");
  button.disabled = true;
  $("error").textContent = "";
  const name = $("nick").value;
  try {
    const result = await api("login", { name, avatar: maker.get(), password: $("site-key").value, invite, next });
    localStorage.setItem("name", name);
    localStorage.setItem("avatar", JSON.stringify(maker.get()));
    location.replace(result.next);
  } catch (error) {
    $("error").textContent = error.message;
    if (invite && error.message.includes("invite")) {
      invite = null;
      showPassword(true);
      $("site-key").focus();
    }
    button.disabled = false;
  }
});
