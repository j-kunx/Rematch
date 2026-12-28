import { api } from "./api.js";

const $ = (id) => document.getElementById(id);
const next = new URLSearchParams(location.search).get("next") ?? "/";
// The invite sits behind the #, which browsers never send to servers or put in logs.
let invite = new URLSearchParams(location.hash.slice(1)).get("invite");
history.replaceState(null, "", location.pathname + location.search);

function showPassword(show) {
  $("password-field").hidden = !show;
  $("password").required = show;
  $("invited").hidden = show;
}
const code = next.match(/^\/room\/([a-z]{4})\/?$/i)?.[1];
if (code) $("invited").textContent = `You're invited to room ${code.toUpperCase()}.`;
showPassword(!invite);
$("name").value = localStorage.getItem("name") ?? "";
$("name").focus();

$("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("login").querySelector("button");
  button.disabled = true;
  $("error").textContent = "";
  const name = $("name").value;
  try {
    const result = await api("login", { name, password: $("password").value, invite, next });
    localStorage.setItem("name", name);
    location.replace(result.next);
  } catch (error) {
    $("error").textContent = error.message;
    if (invite && error.message.includes("invite")) {
      invite = null;
      showPassword(true);
      $("password").focus();
    }
    button.disabled = false;
  }
});
