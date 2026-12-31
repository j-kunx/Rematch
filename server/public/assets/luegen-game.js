import { cardFace } from "./cards.js";
import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { ace, at, back as redBack, COAL, open, RED, RED_LIGHT, spade, stand } from "./scene-parts.js";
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
const RANKS = {
  2: ["two", "twos"], 3: ["three", "threes"], 4: ["four", "fours"], 5: ["five", "fives"], 6: ["six", "sixes"], 7: ["seven", "sevens"],
  8: ["eight", "eights"], 9: ["nine", "nines"], 10: ["ten", "tens"], J: ["jack", "jacks"], Q: ["queen", "queens"], K: ["king", "kings"], A: ["ace", "aces"],
};
const SUITS = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
const rankOf = (card) => card.slice(0, -2);
const nameOfCard = (card) => `${RANKS[rankOf(card)][0]} of ${SUITS[card.at(-2)]}`;
const some = (count, rank) => `${count} ${RANKS[rank][count === 1 ? 0 : 1]}`;
const cards = (count) => `${count} ${count === 1 ? "card" : "cards"}`;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const face = (card) => cardFace(rankOf(card), card.at(-2));
// The back: a grin that gives nothing away
const back = () =>
  el("span", "card back", drawing("0 0 70 100", `
    <rect x="6" y="6" width="58" height="88" rx="6" fill="none" stroke="#fff6df" stroke-width="3"/>
    <path d="M19 40q7-9 14 0M37 40q7-9 14 0" fill="none" stroke="#fff6df" stroke-width="4" stroke-linecap="round"/>
    <path d="M16 54q19 8 38 0-2 20-19 20T16 54z" fill="#fff6df"/>
    <path d="M27 57v16M35 58v16M43 57v16" stroke="#96399c" stroke-width="2"/>`));

const socket = io({ path: "/luegen/socket.io", transports: ["websocket"] });
let state;
const picked = new Set();
/** The rank to claim, once someone clicked one. Until then it follows the picked cards. */
let chosen;
const player = (id) => state.players.find((one) => one.id === id);
const nameOf = (id) => player(id)?.name ?? "Somebody";
const mine = () => state?.phase === "turn" && state.holder === state.you;

// --- Players ---
const rows = new Map();
function status(one) {
  if (one.role === "aces") return "Four aces!";
  if (one.role === "left") return "Gone";
  if (one.role === "watching") return "Watching";
  return cards(one.cards);
}
function renderPlayers() {
  for (const [id, row] of rows) {
    if (player(id)) continue;
    row.item.remove();
    rows.delete(id);
  }
  const { reveal, phase, last, claim, holder } = state;
  for (const one of state.players) {
    let row = rows.get(one.id);
    if (!row) {
      row = { face: el("span", "face"), name: el("b", "name"), count: el("span", "count"), said: el("span", "said") };
      row.item = el("li", "", row.said, row.face, row.name, row.count);
      rows.set(one.id, row);
      $("players").append(row.item);
    }
    if (row.avatar !== String(one.avatar)) {
      row.avatar = String(one.avatar);
      row.face.replaceChildren(bust(one.avatar));
    }
    setText(row.name, one.name);
    setText(row.count, status(one));
    const says = phase === "reveal" && one.id === reveal.caller ? "Liar!" : last?.id === one.id && phase !== "end" ? some(last.count, claim) : "";
    setText(row.said, says);
    row.said.hidden = !says;
    row.item.classList.toggle("you", one.id === state.you);
    row.item.classList.toggle("out", one.role !== "in");
    row.item.classList.toggle("away", !one.online);
    row.item.classList.toggle("holder", phase === "turn" && one.id === holder);
    row.item.classList.toggle("last-card", one.role === "in" && one.cards <= 1);
    row.item.classList.toggle("hit", phase === "reveal" && one.id === reveal.loser);
  }
}
/** Seats everyone who plays around the table, with you at the bottom. */
function place() {
  if (!state) return;
  const { clientWidth: width, clientHeight: height } = $("table");
  const seated = state.players.filter((one) => one.role !== "watching");
  const start = Math.max(0, seated.findIndex((one) => one.id === state.you));
  $("players").classList.toggle("many", seated.length > 5);
  seated.forEach(({ id }, i) => {
    const { item } = rows.get(id);
    const angle = ((((i - start + seated.length) % seated.length) / seated.length) * 2 + 0.5) * Math.PI;
    const wide = width / 2 - item.offsetWidth / 2 - Math.max(4, (width - 700) * 0.05);
    const high = height / 2 - item.offsetHeight / 2 - 4;
    item.style.left = `${width / 2 + Math.cos(angle) * wide}px`;
    item.style.top = `${height / 2 + Math.sin(angle) * high}px`;
  });
  const watching = state.players.filter((one) => one.role === "watching");
  watching.forEach(({ id }, i) => {
    rows.get(id).item.style.left = `${2.6 + i * 3.4}rem`;
    rows.get(id).item.style.top = "";
  });
  for (const one of state.players) rows.get(one.id).item.classList.toggle("watching", one.role === "watching");
  spread();
}

// --- The pile ---
const SHOWN = 24; // More cards would look the same
function renderPile() {
  const count = Math.min(state.pile, SHOWN);
  while ($("pile").children.length > count) $("pile").lastChild.remove();
  while ($("pile").children.length < count) {
    const card = back();
    const n = $("pile").children.length;
    // Untidy, but the same for everyone
    card.style.transform = `translate(${((n * 37) % 23) - 11}px, ${((n * 53) % 19) - 9}px) rotate(${((n * 67) % 90) - 45}deg)`;
    $("pile").append(card);
  }
}
/** Moves cards between a player and the pile. */
function fly(id, count, toPlayer) {
  const seat = rows.get(id)?.item.querySelector(".face");
  if (!seat || calm.matches) return;
  const [a, b] = [seat.getBoundingClientRect(), $("pile").getBoundingClientRect()];
  const away = `translate(${a.x + a.width / 2 - b.x - b.width / 2}px, ${a.y + a.height / 2 - b.y - b.height / 2}px)`;
  if (!toPlayer) {
    [...$("pile").children].slice(-count).forEach((card, i) => {
      card.animate([{ transform: `${away} rotate(0)` }, { transform: card.style.transform }], { duration: 320, delay: i * 70, easing: "ease-out", fill: "backwards" });
    });
    return;
  }
  for (let i = 0; i < Math.min(count, 10); i++) {
    const card = back();
    card.classList.add("flying");
    $("middle").append(card);
    card.animate([{ transform: "none" }, { transform: `${away} scale(0.5)` }], { duration: 380, delay: i * 45, easing: "ease-in", fill: "both" })
      .finished.finally(() => card.remove());
  }
}

// --- Your cards ---
const held = new Map();
function renderHand() {
  const { hand } = state;
  for (const [card, item] of held) {
    if (hand.includes(card)) continue;
    item.remove();
    held.delete(card);
    picked.delete(card);
  }
  hand.forEach((card, i) => {
    let item = held.get(card);
    if (!item) {
      const button = el("button", "", face(card));
      button.type = "button";
      button.setAttribute("aria-label", nameOfCard(card));
      button.addEventListener("click", () => {
        if (!picked.delete(card) && picked.size < 4) picked.add(card);
        renderActions();
      });
      item = el("li", "", button);
      held.set(card, item);
    }
    if ($("hand").children[i] !== item) $("hand").insertBefore(item, $("hand").children[i] ?? null);
  });
  spread();
}
/** Overlaps the cards as much as needed, and starts a new row before they get too narrow to hit. */
function spread() {
  const count = $("hand").children.length;
  if (!count) return;
  const card = $("hand").querySelector(".card").offsetWidth;
  const room = $("mine").clientWidth - 26; // Its padding, and room for rounding
  const least = Math.max(26, card * 0.44);
  const rows = Math.ceil(count / (Math.floor((room - card) / least) + 1));
  const each = Math.ceil(count / rows);
  const step = Math.min(card + 6, each > 1 ? (room - card) / (each - 1) : card);
  $("hand").style.width = `${Math.ceil(step * (each - 1) + card) + 1}px`;
  $("hand").style.setProperty("--step", `${step}px`);
  $("hand").classList.toggle("rows", rows > 1);
  [...$("hand").children].forEach((item, i) => item.classList.toggle("last", i % each === each - 1));
}
/** What the picked cards will be called. */
function claim() {
  if (state.claim) return state.claim;
  if (chosen && !state.closed.includes(chosen)) return chosen;
  const first = state.hand.find((card) => picked.has(card));
  return first && rankOf(first);
}
function renderActions() {
  const yours = mine();
  const rank = claim();
  for (const [card, item] of held) item.firstChild.setAttribute("aria-pressed", picked.has(card));
  $("ranks").hidden = !yours || Boolean(state.claim);
  if ($("ranks").children.length !== state.ranks.length) {
    $("ranks").replaceChildren(...state.ranks.map((one) => {
      const button = el("button", "", one);
      button.type = "button";
      button.setAttribute("aria-label", RANKS[one][1]);
      button.addEventListener("click", () => {
        chosen = one;
        renderActions();
      });
      return button;
    }));
  }
  state.ranks.forEach((one, i) => {
    $("ranks").children[i].disabled = state.closed.includes(one);
    $("ranks").children[i].setAttribute("aria-pressed", one === rank);
  });
  $("actions").classList.toggle("idle", !yours);
  $("lay").disabled = !picked.size || !rank;
  setText($("lay"), picked.size && rank ? `Say "${some(picked.size, rank)}"` : "Pick 1 to 4 cards");
  $("call").hidden = !state.last;
}
$("lay").addEventListener("click", () => {
  if (!mine() || !picked.size || !claim()) return;
  socket.emit("lay", [...picked], claim());
  picked.clear();
  chosen = undefined;
  renderActions();
});
$("call").addEventListener("click", () => mine() && socket.emit("call"));

// --- Everything around it ---
function task() {
  const { phase, holder, you, last, claim: rank, reveal } = state;
  if (phase === "turn") {
    const empty = last && !player(last.id)?.cards;
    if (holder !== you) return empty ? `${nameOf(last.id)} has no cards left. Does ${nameOf(holder)} believe it?` : `${nameOf(holder)} ${rank ? "plays or doubts" : "starts a new round"}`;
    if (!rank) return "Pick cards and say what they are. You may lie.";
    if (empty) return `${nameOf(last.id)} wins if you do not doubt this!`;
    return `More ${RANKS[rank][1]}, or is ${nameOf(last.id)} lying?`;
  }
  if (phase === "reveal") {
    const { accused, loser, lie } = reveal;
    const who = accused === you ? "You" : nameOf(accused);
    return `${who} ${lie ? "lied" : "told the truth"}. ${loser === you ? "You take" : `${nameOf(loser)} takes`} ${cards(state.pile)}.`;
  }
  return "";
}
function news() {
  return state.news.map(({ id, rank }) => {
    const you = id === state.you;
    if (rank === "A") return `${you ? "You have" : `${nameOf(id)} has`} four aces and ${you ? "are" : "is"} out!`;
    return `${you ? "You lay" : `${nameOf(id)} lays`} four ${RANKS[rank][1]} aside.`;
  }).join(" ");
}
/** The liar from the game's picture, with an ace among the cards */
function cheat() {
  const picture = drawing("0 0 480 300", stand({ skin: "cream", hair: "hat", eyes: open({ look: [-13, 1], brow: "cocky" }), mouth: "sly" }, 214, 326, 290, -3) +
    [-26, -9, 8, 25].map((turn, i) => at(330, 500, turn, at(0, -238, 0, i === 2 ? ace(spade, COAL) : redBack(RED, RED_LIGHT), 1.25))).join(""));
  picture.setAttribute("preserveAspectRatio", "xMidYMax meet");
  return picture;
}
function renderOverlay() {
  const { phase, winner, liar, spare } = state;
  $("overlay").hidden = phase !== "ready" && phase !== "end";
  if (phase === "ready") {
    $("overlay").replaceChildren(...[
      el("h1", "", "Get ready"),
      el("p", "", "Get rid of all your cards. Say what you play, and lie if you have to."),
      el("p", "", "Whoever holds four aces loses."),
      spare ? el("p", "", `${spare} cards stay out of the game, and nobody knows which.`) : "",
      el("div", "cheat", cheat()),
    ].filter(Boolean));
  } else if (phase === "end") {
    const best = player(winner);
    $("overlay").replaceChildren(
      ...(best ? [el("div", "portrait", bust(best.avatar))] : []),
      el("h1", "", best ? `${best.name} wins!` : "Nobody wins"),
      ...(best ? [el("p", "", `${best.wins} ${best.wins === 1 ? "win" : "wins"} in this room`)] : []),
      ...(liar ? [el("p", "", `Best liar: ${liar.name} got away with ${liar.lies} ${liar.lies === 1 ? "lie" : "lies"}`)] : []));
  }
}
let countdown;
function renderClock() {
  countdown?.cancel();
  $("clock").hidden = state.left === undefined;
  if (state.left === undefined) return;
  countdown = $("clock").firstChild.animate(
    [{ transform: `scaleX(${state.left / state.total})` }, { transform: "scaleX(0)" }], { duration: state.left, fill: "forwards" });
}
socket.on("state", (next) => {
  const old = state;
  state = next;
  const { phase, turn, last, reveal, holder, you, claim: rank } = state;
  if (old && (old.turn !== turn || old.phase !== phase)) chosen = undefined;
  renderPlayers();
  renderPile();
  renderHand();
  place();
  setText($("task"), task());
  setText($("news"), news());
  $("mine").classList.toggle("turn", mine());
  $("mine").classList.toggle("empty", !state.hand.length);
  $("table").classList.toggle("revealing", phase === "reveal");
  setText($("claim"), rank ? RANKS[rank][1] : "");
  renderActions();
  renderClock();

  if (old?.phase !== phase) {
    renderOverlay();
    $("shown").hidden = phase !== "reveal";
    if (phase === "reveal") {
      $("shown").className = reveal.lie ? "lie" : "truth";
      $("shown").replaceChildren(el("div", "row", ...reveal.cards.map(face)), el("strong", "", reveal.lie ? "A lie!" : "The truth!"));
    }
  }
  if (!old) return;
  if (last && old.turn !== turn && phase === "turn" && state.pile > old.pile) {
    fly(last.id, last.count, false);
    play("knock");
  }
  if (old.phase === "reveal" && phase !== "reveal") fly(old.reveal.loser, old.pile, true);
  if (old.phase !== phase && phase === "reveal") play(reveal.loser === you ? "over" : "good");
  else if (old.phase !== phase && phase === "end") play("win");
  else if (state.news.some(({ rank: one }) => one === "A") && old.phase === "reveal") play("bang");
  else if (mine() && old.holder !== holder) play("pass");
});
new ResizeObserver(place).observe($("table"));
new ResizeObserver(spread).observe($("mine"));

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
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
