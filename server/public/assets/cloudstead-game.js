import { bust } from "./character.js";
import { createBoard } from "./cloudstead-board.js";
import { createHud, el } from "./cloudstead-hud.js";
import { CHARMS, SEA_LIGHT, SEATS } from "./cloudstead-look.js";
import { hexVertices } from "./cloudstead-geometry.js";
import { drawing, icon } from "./drawing.js";
import { rays } from "./scene-parts.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";

const $ = (id) => document.getElementById(id);
const LOUD = '<path d="M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>';
const MUTE = '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>';
const socket = io({ path: "/cloudstead/socket.io", transports: ["websocket"] });
const send = (event, ...args) => socket.emit(event, ...args);

let state;
let board;
/** What was chosen in the dock. */
let selected;
const player = (id) => state.players.find((one) => one.id === id);
const you = (id) => id === state.you;
const nameOf = (id) => (you(id) ? "You" : player(id)?.name ?? "Somebody");
/** The same in the middle of a sentence. */
const whom = (id) => (you(id) ? "you" : nameOf(id));
const mine = () => state.holder === state.you;
const hud = createHud($("hud"), { send, select(action) {
  selected = action;
  render();
} });

// --- The board ---
let marked;
function renderTargets() {
  const { phase, can, free } = state;
  let kind = can[selected] instanceof Array ? selected : undefined;
  if (phase === "setup") kind = can.house.length ? "house" : "bridge";
  else if (phase === "storm") kind = "storm";
  else if (free) kind = "bridge";
  const ids = (mine() && kind && can[kind]) || [];
  // Drawing them again would take away the focus
  const now = `${kind}:${ids.join(" ")}`;
  if (now === marked) return;
  marked = now;
  if (!ids.length) return board.targets();
  board.targets(kind, ids, SEATS[player(state.you).seat].color, (id) => {
    if (kind === "storm") return moveStorm(Number(id));
    send("place", kind, id);
    if (phase !== "setup" && !free) selected = undefined;
  });
}
function moveStorm(isle) {
  const { q, r } = state.board.isles[isle];
  const around = hexVertices(q, r);
  const victims = [...new Set(state.buildings.filter((one) => around.includes(one.vertex)).map((one) => one.id))].filter((id) => !you(id) && player(id).goods);
  if (victims.length < 2) return send("storm", isle, victims[0] ?? null);
  hud.ask({ title: "The storm takes a good", text: "Who loses one to you?", options: victims, answer: (id) => send("storm", isle, id) });
}
const fit = () => board?.fit(innerWidth, innerHeight, hud.insets());

// --- What happened ---
const turns = [];
let seen = 0;
const pictures = (goods) => Object.entries(goods).flatMap(([kind, count]) => Array.from({ length: count }, () => ({ good: kind })));
const listed = (gains) => gains.flatMap(({ good, count = 1 }) => Array.from({ length: count }, () => ({ good })));
function tell(move) {
  const { id, type } = move;
  const who = nameOf(id);
  if (type === "turn") return void turns.unshift({ name: who, seat: player(id)?.seat, lines: [] });
  if (!turns.length) turns.unshift({ name: "The start", lines: [] });
  const { lines } = turns[0];
  if (type === "roll") {
    turns[0].dice = move.dice[0] + move.dice[1];
    for (const [one, gains] of Map.groupBy(move.gains, (gain) => gain.id)) lines.push([`${nameOf(one)} got`, ...listed(gains)]);
    if (move.breezes.includes(state.you)) lines.push(["Nothing for you, but a breeze"]);
    if (!move.gains.length && turns[0].dice !== 7) lines.push(["Nobody got anything"]);
  } else if (type === "blown") lines.push([`${who} lost ${move.count} to the wind`]);
  else if (type === "place") lines.push([`${who} built a ${move.kind}`]);
  else if (type === "start") lines.push([`${who} got`, ...listed(move.gains)]);
  else if (type === "storm") lines.push([move.victim ? `${who} moved the storm and took a good from ${whom(move.victim)}` : `${who} moved the storm`]);
  else if (type === "deal") lines.push([`${who} gave`, ...pictures(move.give), "for", ...pictures(move.want), `to ${whom(move.other)}`]);
  else if (type === "swap") lines.push([`${who} swapped`, ...pictures({ [move.give]: move.count }), "for", { good: move.want }]);
  else if (type === "breeze") lines.push([`${who} got`, { good: move.good }, "for breezes"]);
  else if (type === "buy") lines.push([`${who} took a charm`]);
  else if (type === "use") lines.push([`${who} played ${CHARMS[move.charm].name}`, ...move.goods.map((good) => ({ good })), ...(move.count === undefined ? [] : [`and got ${move.count}`])]);
  else if (type === "bonus") lines.push([move.bonus === "explorer" ? `${who} reached the most fields: 2 stars` : `${who} played the most charms: 2 stars`]);
}
const SOUNDS = { place: "knock", start: "chips", storm: "bang", deal: "right", swap: "chips", breeze: "chips", buy: "card", use: "good", bonus: "good", blown: "fold" };
function showMoves(fresh, live) {
  fresh.forEach(tell);
  turns.length = Math.min(turns.length, 30);
  if (fresh.length) hud.renderLog(turns);
  if (!live) return;
  for (const move of fresh) {
    if (move.type === "roll") {
      play("putt");
      board.glow([...new Set(move.gains.map((gain) => gain.isle))]);
      hud.got(move.gains);
      if (move.gains.some((gain) => you(gain.id))) setTimeout(play, 250, "chips");
    } else if (move.type === "start") hud.got(move.gains.map((gain) => ({ ...gain, id: move.id })));
    else if (move.type === "turn" && you(move.id)) play("pass");
    if (SOUNDS[move.type]) play(SOUNDS[move.type]);
  }
}

// --- Before and after ---
/** Rays behind the winner, who stands at 48, 48. */
function glory() {
  const picture = drawing("0 0 480 96", rays(48, 60, 12, SEA_LIGHT));
  picture.setAttribute("preserveAspectRatio", "xMinYMin slice");
  picture.setAttribute("class", "rays");
  return picture;
}
const nth = (n) => `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n] ?? "th"}`;
function renderOverlay() {
  const { phase, rules, results } = state;
  $("overlay").hidden = phase !== "ready" && phase !== "end";
  if (phase === "ready") {
    $("overlay").replaceChildren(el("div", "surface card", el("h1", "", "Welcome to Cloudstead"), el("p", "", `Build houses and cities, trade with everyone, and be the first with ${rules.target} stars.`),
      el("ul", "", ...[
        "The dice decide which fields give goods. More dots, better odds",
        "A house brings one good and one star, a city two of each",
        "Bridges lead to new places. Houses need some distance",
        "On a 7 the storm moves, and all you hold above 8 goods is blown away",
        rules.breezes && "A roll without goods brings a breeze. Three of them buy any good",
        "2 stars for the most fields, from 8, and for the most charms, from 3",
      ].filter(Boolean).map((text) => el("li", "", text)))));
  } else if (phase === "end") {
    const winner = results.find((one) => one.place === 1);
    $("overlay").replaceChildren(el("div", "surface card", el("div", "winner", glory(), bust(winner.avatar)), el("h1", "", you(winner.id) ? "You win!" : `${winner.name} wins!`),
      el("ol", "", ...results.map((one) => {
        const parts = [[one.houses, "house", "houses"], [one.cities, "city", "cities"], [one.charms, "fallen star", "fallen stars"]].filter(([count]) => count).map(([count, single, more]) => `${count} ${count === 1 ? single : more}`);
        if (one.bonuses) parts.push(`${one.bonuses} bonus`);
        const item = el("li", "", el("span", "rank", nth(one.place)), el("span", "face", bust(one.avatar)), el("div", "", el("b", "", one.name), el("span", "", parts.join(", "))), el("b", "stars", `★ ${one.stars}`));
        item.style.setProperty("--seat", SEATS[one.seat].color);
        return item;
      }))));
  }
}

function render() {
  hud.render(state, selected);
  renderTargets();
}
socket.on("state", (next) => {
  const old = state;
  state = next;
  if (!board) {
    board = createBoard(state.board);
    $("board").replaceChildren(board.svg);
  }
  if (selected && (state.phase !== "build" || (Array.isArray(state.can[selected]) && !state.can[selected].length) || (selected === "trade" && !state.can.trade))) selected = undefined;
  if (old && old.phase !== "build" && selected === "charm" && !mine()) selected = undefined;
  board.show(state);
  render();
  const fresh = state.moves.filter((move) => move.n > seen);
  seen = state.moves.at(-1)?.n ?? seen;
  showMoves(fresh, Boolean(old));
  if (old && state.offers.some((offer) => !you(offer.from) && !old.offers.some((one) => one.from === offer.from))) play("join");
  if (old?.phase !== state.phase) {
    renderOverlay();
    if (old && state.phase === "end") play("win");
  }
  if (!old || old.phase === "ready" || old.players.length !== state.players.length) fit();
});
addEventListener("resize", fit);
document.fonts.ready.then(fit);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && selected) {
    selected = undefined;
    render();
  } else if (event.key === "F2" && board) {
    // Ids of all hexes, vertices and edges, and whether everything is where it belongs
    const on = !document.body.classList.contains("debug");
    document.body.classList.toggle("debug", on);
    board.debug(on);
    $("checks").hidden = !on;
    $("checks").replaceChildren(...(on ? board.check().map(({ name, ok, detail }) => {
      console.assert(ok, name, detail);
      return el("li", ok ? "" : "bad", el("span", "", name), el("small", "", detail));
    }) : []));
  }
});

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
hud.tools.prepend($("sound"));

// --- Connection ---
let offline;
let failures = 0;
socket.on("connect", () => {
  failures = 0;
  clearTimeout(offline);
  $("connection").textContent = "";
});
socket.on("disconnect", () => {
  offline = setTimeout(() => ($("connection").textContent = "Reconnecting"), 1500);
});
socket.on("connect_error", () => {
  // A refused connection usually means the login has run out. Reloading the room shows the sign-in page.
  if (++failures === 2) fetch("/api/me").then((res) => res.status === 401 && parent.location.reload(), () => {});
});
