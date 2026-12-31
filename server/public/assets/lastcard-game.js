import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { back, COLORS, face, nameOfCard, pip } from "./lastcard-cards.js";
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
const cards = (count) => `${count} ${count === 1 ? "card" : "cards"}`;
const nth = (n) => `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n] ?? "th"}`;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const touch = matchMedia("(pointer: coarse)");

// Arrows on a circle around the cards. They show whose turn is next, and the colour that is wanted.
$("ring").append(drawing("0 0 200 200", `
  <circle cx="100" cy="100" r="91" fill="none" stroke="currentColor" stroke-width="7"/>
  <g class="turning">${[0, 120, 240].map((angle) => `<path transform="rotate(${angle} 100 100)" d="M90-5l19 14-19 14" fill="none" stroke="#26272b" stroke-width="22" stroke-linejoin="round" stroke-linecap="round"/><path transform="rotate(${angle} 100 100)" d="M91-3l17 12-17 12z" fill="currentColor" stroke="currentColor" stroke-width="7" stroke-linejoin="round"/>`).join("")}</g>`));
$("deck").prepend(back());

const socket = io({ path: "/lastcard/socket.io", transports: ["websocket"] });
let state;
const player = (id) => state.players.find((one) => one.id === id);
const nameOf = (id) => player(id)?.name ?? "Somebody";
const mine = () => state?.phase === "turn" && state.holder === state.you;
const scored = () => ["rounds", "points"].includes(state.rules.ending);

// --- Players ---
const rows = new Map();
const seated = () => state.players.filter((one) => one.role !== "watching");
function renderPlayers() {
  const here = seated();
  for (const [id, row] of rows) {
    if (here.some((one) => one.id === id)) continue;
    row.item.remove();
    rows.delete(id);
  }
  for (const one of here) {
    let row = rows.get(one.id);
    if (!row) {
      row = { face: el("span", "face"), count: el("span", "count"), name: el("b", "name"), points: el("span", "points"), said: el("span", "said") };
      row.item = el("li", "", row.said, el("span", "head", row.face, row.count), row.name, row.points);
      row.said.hidden = true;
      rows.set(one.id, row);
      $("players").append(row.item);
    }
    if (row.avatar !== String(one.avatar)) {
      row.avatar = String(one.avatar);
      row.face.replaceChildren(bust(one.avatar));
    }
    setText(row.name, one.name);
    setText(row.count, one.role === "out" ? nth(one.place) : one.cards);
    row.count.title = one.role === "out" ? "Out of cards" : cards(one.cards);
    setText(row.points, scored() ? `${one.points} points` : "");
    row.item.classList.toggle("you", one.id === state.you);
    row.item.classList.toggle("out", one.role === "out");
    row.item.classList.toggle("away", !one.online);
    row.item.classList.toggle("holder", state.phase === "turn" && one.id === state.holder);
    row.item.classList.toggle("one-left", one.role === "in" && one.cards === 1);
  }
  const watching = state.players.filter((one) => one.role === "watching");
  $("watching").hidden = !watching.length || state.phase === "ready";
  setText($("watching"), `${watching.length} watching`);
  $("watching").title = watching.map((one) => one.name).join(", ");
}
/** Seats everyone around the table, with you at the bottom. */
function place() {
  if (!state) return;
  const { clientWidth: width, clientHeight: height } = $("table");
  const here = seated();
  const start = Math.max(0, here.findIndex((one) => one.id === state.you));
  $("players").classList.toggle("many", here.length > 5);
  here.forEach(({ id }, i) => {
    const { item } = rows.get(id);
    const angle = ((((i - start + here.length) % here.length) / here.length) * 2 + 0.5) * Math.PI;
    const wide = width / 2 - item.offsetWidth / 2 - Math.max(4, (width - 700) * 0.05);
    const high = height / 2 - item.offsetHeight / 2 - 4;
    item.style.left = `${width / 2 + Math.cos(angle) * wide}px`;
    item.style.top = `${height / 2 + Math.sin(angle) * high}px`;
  });
  // A smaller ring if a large hand leaves little room between the players above and below
  $("middle").style.removeProperty("--card");
  const between = height - 2 * (rows.get(here[0]?.id)?.item.offsetHeight ?? 0) - 16;
  const size = Math.max(150, between);
  if ($("middle").offsetWidth > size) $("middle").style.setProperty("--card", `${size / 3.7}px`);
  spread();
}
function say(id, text) {
  const row = rows.get(id);
  if (!row) return;
  clearTimeout(row.timer);
  row.said.hidden = true;
  void row.said.offsetWidth; // Starts the animation again
  row.said.hidden = false;
  setText(row.said, text);
  row.timer = setTimeout(() => (row.said.hidden = true), 2200);
}

// --- Cards that move ---
const center = (rect) => [rect.x + rect.width / 2, rect.y + rect.height / 2];
/** How to move an element from its place `to` so that it is seen at `from`. */
function offset(from, to) {
  const [[ax, ay], [bx, by]] = [center(from), center(to)];
  return `translate(${ax - bx}px, ${ay - by}px)`;
}
const spot = (id) => rows.get(id)?.face.getBoundingClientRect();
/** Shows cards that move face down from one place to another. */
function fly(from, to, count, delay) {
  if (!from || !to || calm.matches) return;
  for (let i = 0; i < Math.min(count, 8); i++) {
    const card = back();
    card.classList.add("flying");
    $("middle").append(card);
    const at = card.getBoundingClientRect();
    card.animate([{ transform: offset(from, at), opacity: 1 }, { transform: `${offset(to, at)} scale(0.5)`, opacity: 1 }], { duration: 360, delay: delay + i * 60, easing: "ease-in-out" })
      .finished.finally(() => card.remove());
  }
}
const SHOWN = 4; // Older cards are hidden below anyway
function putDown(card, from, delay) {
  const element = face(card, card === state.top ? state.color : undefined);
  const turn = `rotate(${((Number(card.slice(3)) * 47) % 26) - 13}deg)`;
  element.style.transform = turn;
  element.dataset.card = card;
  $("pile").append(element);
  while ($("pile").children.length > SHOWN) $("pile").firstChild.remove();
  if (!from || calm.matches) return;
  element.animate([{ transform: `${offset(from, element.getBoundingClientRect())} rotate(0)` }, { transform: turn }], { duration: 300, delay, easing: "ease-out", fill: "backwards" });
}

let seen;
/** Shows what has happened since the last state. `before` tells where your cards were. */
function showMoves(old, before) {
  const fresh = state.moves.filter((move) => move.n > (seen ?? 0));
  seen = state.moves.at(-1)?.n ?? 0;
  if (!old) fresh.length = 0; // Someone who reloads the page has seen it all
  const { you } = state;
  const news = [];
  let delay = 0;
  for (const move of fresh) {
    const { id } = move;
    const who = id === you ? "You" : nameOf(id);
    const verb = (word) => (id === you ? word : `${word}s`);
    if (move.type === "play") {
      putDown(move.card, id === you ? before.get(move.card) : spot(id), delay);
      play("card");
      if (move.jump) {
        say(id, "Jumps in!");
        news.push(`${who} ${verb("jump")} in with a ${nameOfCard(move.card)}.`);
      }
      delay += 250;
    } else if (move.type === "draw") {
      // Your own cards fly in on their own
      if (id !== you) fly($("deck").getBoundingClientRect(), spot(id), move.count, delay);
      play("fold");
      if (move.why !== "turn" || move.count > 1) say(id, `+${move.count}`);
      const why = { bluff: "It was a bluff! ", wrong: "It was no bluff. " }[move.why] ?? "";
      if (move.why !== "caught") news.push(`${why}${who} ${verb("draw")} ${cards(move.count)}.`);
    } else if (move.type === "skip") {
      say(id, "Skipped");
      news.push(`${who} ${id === you ? "are" : "is"} skipped.`);
    } else if (move.type === "call") {
      say(id, "Last card!");
      play("right");
    } else if (move.type === "catch") {
      play("wrong");
      news.push(`${move.by === you ? "You" : nameOf(move.by)} caught ${id === you ? "you" : nameOf(id)}: 2 more cards.`);
    } else if (move.type === "swap") {
      fly(spot(id), spot(move.other), 4, delay);
      fly(spot(move.other), spot(id), 4, delay);
      news.push(`${who} ${verb("swap")} hands with ${move.other === you ? "you" : nameOf(move.other)}.`);
    } else if (move.type === "around") {
      const here = state.players.filter((one) => one.role === "in");
      here.forEach((one, i) => fly(spot(one.id), spot(here.at((i + state.direction) % here.length).id), 3, delay));
      news.push("All hands move on.");
    } else if (move.type === "out") {
      say(id, "No cards left!");
      play("good");
      if (state.rules.ending === "places") news.push(`${who} ${id === you ? "are" : "is"} out in ${nth(move.place)} place!`);
    }
  }
  if (fresh.length) setText($("news"), news.join(" "));
  // After a reload or in a new round
  if (state.top && $("pile").lastChild?.dataset.card !== state.top) {
    $("pile").replaceChildren();
    putDown(state.top);
  }
}

// --- Your cards ---
const held = new Map();
/** A card that was tapped once. On touch screens the second tap plays it when the cards are narrow. */
let lifted;
let narrow = false;
function choose(card) {
  if (!state.playable.includes(card)) {
    lifted = undefined;
    renderActions();
    const item = held.get(card);
    item.classList.remove("wrong");
    void item.offsetWidth;
    item.classList.add("wrong");
    return;
  }
  if (touch.matches && narrow && lifted !== card) {
    lifted = card;
    return renderActions();
  }
  lifted = undefined;
  if (card[0] === "x") ask(card, "Which colour?", Object.entries(COLORS).map(([color, { name }]) => [color, pip(color, color === "y" ? "#3a2600" : "#fff"), name, `color ${color}`]), (color) => socket.emit("play", card, color));
  else if (state.rules.swap && card[1] === "7" && state.hand.length > 1) {
    const others = state.players.filter((one) => one.role === "in" && one.id !== state.you);
    ask(card, "Swap hands with whom?", others.map((one) => [one.id, bust(one.avatar), one.name, "person", one.cards]), (id) => socket.emit("play", card, null, id));
  } else socket.emit("play", card);
}
function renderHand(isNew) {
  const { hand } = state;
  const focused = [...held.values()].findIndex((item) => item.contains(document.activeElement));
  for (const [card, item] of held) {
    if (hand.includes(card)) continue;
    item.remove();
    held.delete(card);
  }
  const added = [];
  hand.forEach((card, i) => {
    let item = held.get(card);
    if (!item) {
      const button = el("button", "", face(card));
      button.type = "button";
      button.setAttribute("aria-label", nameOfCard(card));
      button.addEventListener("click", () => choose(card));
      item = el("li", "", button);
      held.set(card, item);
      added.push(item);
    }
    if ($("hand").children[i] !== item) $("hand").insertBefore(item, $("hand").children[i] ?? null);
  });
  spread();
  if (focused >= 0 && !$("hand").contains(document.activeElement)) $("hand").children[Math.min(focused, hand.length - 1)]?.firstChild.focus();
  if (isNew || calm.matches) return;
  const from = $("deck").getBoundingClientRect();
  added.forEach((item, i) => {
    item.animate([{ transform: `${offset(from, item.getBoundingClientRect())} scale(0.8)` }, { transform: "none" }], { duration: 340, delay: Math.min(i, 12) * 60, easing: "ease-out", fill: "backwards" });
  });
}
/** Overlaps the cards as much as needed, and starts a new row before they get too narrow to hit. */
function spread() {
  const count = $("hand").children.length;
  if (!count) return;
  const card = $("hand").querySelector(".lc").offsetWidth;
  const room = $("mine").clientWidth - 26; // Its padding, and room for rounding
  const least = Math.max(26, card * 0.46);
  const lines = Math.min(3, Math.ceil(count / (Math.floor((room - card) / least) + 1)));
  const each = Math.ceil(count / lines);
  const step = Math.min(card + 6, each > 1 ? (room - card) / (each - 1) : card);
  narrow = step < 40;
  $("hand").style.width = `${Math.ceil(step * (each - 1) + card) + 1}px`;
  $("hand").style.setProperty("--step", `${step}px`);
  $("hand").classList.toggle("lines", lines > 1);
  [...$("hand").children].forEach((item, i) => item.classList.toggle("last", i % each === each - 1));
}
function renderActions() {
  const yours = mine();
  const { playable, penalty, drew, players, you, rules, mayCall, mayChallenge } = state;
  if (!playable.includes(lifted)) lifted = undefined;
  for (const [card, item] of held) {
    item.classList.toggle("fits", playable.includes(card));
    item.classList.toggle("lifted", card === lifted);
    item.firstChild.setAttribute("aria-disabled", !playable.includes(card));
  }
  const silent = players.find((one) => one.open && one.id !== you);
  const plays = player(you)?.role !== "watching";
  $("call").hidden = !mayCall;
  $("catch").hidden = !silent || !plays;
  if (silent) setText($("catch"), `Catch ${silent.name}!`);
  $("challenge").hidden = !mayChallenge;
  $("draw").hidden = !yours || Boolean(drew);
  setText($("draw"), penalty ? `Take ${cards(penalty)}` : rules.drawing === "until" ? "Draw cards" : "Draw a card");
  $("keep").hidden = !yours || !drew;
  $("deck").disabled = !yours || Boolean(drew);
  $("deck").setAttribute("aria-label", $("draw").textContent);
  $("deck").classList.toggle("needed", yours && !drew && !playable.length);
  setText($("task"), task());
}
$("draw").addEventListener("click", () => mine() && socket.emit("draw"));
$("deck").addEventListener("click", () => mine() && socket.emit("draw"));
$("keep").addEventListener("click", () => mine() && socket.emit("pass"));
$("challenge").addEventListener("click", () => mine() && socket.emit("challenge"));
$("call").addEventListener("click", () => socket.emit("call"));
$("catch").addEventListener("click", () => {
  const silent = state.players.find((one) => one.open && one.id !== state.you);
  if (silent) socket.emit("catch", silent.id);
});

// --- A colour for a wild card, or someone to swap with ---
let asked;
function ask(card, question, options, answer) {
  asked = card;
  setText($("question"), question);
  $("options").replaceChildren(...options.map(([value, picture, text, className, count]) => {
    const button = el("button", className, picture, el("span", "", text));
    button.type = "button";
    if (count) {
      button.append(el("b", "count", count));
      button.setAttribute("aria-label", `${text}, ${cards(count)}`);
    }
    button.addEventListener("click", () => {
      close();
      answer(value);
    });
    return button;
  }));
  $("options").className = options[0][3].split(" ")[0];
  $("picker").hidden = false;
  $("options").firstChild.focus();
}
function close() {
  if (!asked) return;
  $("picker").hidden = true;
  held.get(asked)?.firstChild.focus();
  asked = undefined;
}
$("cancel").addEventListener("click", close);
document.addEventListener("keydown", (event) => event.key === "Escape" && close());

// --- Everything around it ---
function task() {
  const { phase, holder, you, hand, playable, penalty, drew, rules, top, mayChallenge } = state;
  if (phase !== "turn") return "";
  const me = player(you);
  if (holder === you) {
    if (lifted) return `Tap the ${nameOfCard(lifted)} again to play it`;
    if (drew) return `Play the ${nameOfCard(drew)} or keep it?`;
    if (mayChallenge) return `Was that +4 a bluff? If not, you take ${cards(penalty)}`;
    if (penalty) return playable.length ? `Answer the ${top[1] === "f" ? "+4" : "+2"} or take ${cards(penalty)}` : `You have to take ${cards(penalty)}`;
    if (!playable.length) return "No card fits. You have to draw";
    return rules.call && hand.length === 2 && !me.called ? 'Your turn! Do not forget to say "Last card!"' : "Your turn!";
  }
  if (me?.role === "in" && playable.length) return `You can jump in with your ${nameOfCard(playable[0])}!`;
  const turn = `${nameOf(holder)}'s turn`;
  if (me?.role === "watching") return `You are watching. ${turn}`;
  return turn;
}
function rulesInPlay() {
  const { stacking, drawing: draws, call, jump, swap, challenge } = state.rules;
  return [
    stacking === "same" && "Answer a +2 with a +2 and a +4 with a +4",
    stacking === "mixed" && "Answer a +2 or +4 with any of the two",
    draws === "play" && "A card you draw can be played at once",
    draws === "until" && "Draw until a card fits",
    call && 'Say "Last card!" when you play your second to last card',
    jump && "Jump in with exactly the same card",
    swap && "A 7 swaps hands, a 0 passes all hands on",
    challenge && "A +4 can be challenged",
  ].filter(Boolean);
}
function resultRow({ id, name, avatar, place: rank, cards: left, gained, points }) {
  const item = el("li", `${id === state.you ? "you" : ""} ${rank === 1 ? "best" : ""}`, el("b", "rank", rank), el("span", "face", bust(avatar)), el("span", "name", name));
  if (scored()) item.append(el("span", "gained", gained ? `+${gained}` : ""), el("b", "points", points));
  else if (left) item.append(el("span", "gained", `${cards(left)} left`));
  return item;
}
function renderOverlay() {
  const { phase, results, rules, round } = state;
  $("overlay").hidden = phase === "turn";
  if (phase === "ready") {
    $("overlay").replaceChildren(
      el("h1", "", "Get ready"), el("p", "", "Match the colour or the number, and get rid of all your cards."),
      el("ul", "rules", ...rulesInPlay().map((text) => el("li", "", text))));
  } else if (phase === "score") {
    const more = rules.ending === "rounds" ? `Round ${round} of ${rules.rounds}` : `First to ${rules.target} points`;
    $("overlay").replaceChildren(el("h1", "", more), el("ol", "results", ...results.map(resultRow)), el("p", "", "The next round is about to begin"));
  } else if (phase === "end") {
    const best = results.filter((one) => one.place === 1);
    const names = new Intl.ListFormat("en").format(best.map((one) => one.name));
    $("overlay").replaceChildren(
      el("div", "portraits", ...best.slice(0, 3).map((one) => el("div", "portrait", bust(one.avatar)))),
      el("h1", "", best.length ? `${names} ${best.length > 1 ? "win" : "wins"}!` : "Nobody wins"),
      el("ol", "results", ...results.map(resultRow)));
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
  const { phase, turn, holder, color, direction, penalty, top, hand } = state;
  const before = new Map([...held].map(([card, item]) => [card, item.getBoundingClientRect()]));
  if (asked && !state.playable.includes(asked)) close();
  if (old?.round !== state.round) $("pile").replaceChildren();
  $("mine").classList.toggle("turn", mine());
  $("mine").classList.toggle("empty", !hand.length);
  renderPlayers();
  renderHand(!old);
  place();
  $("middle").hidden = !top;
  $("middle").dataset.color = color ?? "";
  $("ring").classList.toggle("backwards", direction < 0);
  if (color) $("color").replaceChildren(pip(color), COLORS[color].name);
  if (top) $("pile").setAttribute("aria-label", `On the pile: ${nameOfCard(top)}. Wanted: ${COLORS[color].name}`);
  $("penalty").hidden = !penalty;
  setText($("penalty"), `+${penalty}`);
  showMoves(old, before);
  renderActions();
  renderClock();
  if (old?.phase !== phase) {
    renderOverlay();
    if (old && phase === "end") play("win");
  }
  if (old && mine() && (old.holder !== holder || old.turn !== turn)) play("pass");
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
