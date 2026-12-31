import { cardFace } from "./cards.js";
import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { ace, at as put, BONE, BONE_DARK, chip, COAL, COAL_LIGHT, dot, heart, RED, RED_DARK, spade, stand, SUN, TONES, visor } from "./scene-parts.js";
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
const RANKS = { T: "ten", J: "jack", Q: "queen", K: "king", A: "ace" };
const SUITS = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };
const nameOfCard = ([rank, suit]) => `${RANKS[rank] ?? rank} of ${SUITS[suit]}`;
const number = (n) => n.toLocaleString("en");
const upper = (text) => text[0].toUpperCase() + text.slice(1);
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// --- Cards ---
/** The back: one big diamond with a spade in it, and a darker side like everything on the table */
const back = () =>
  el("span", "card back", drawing("0 0 70 100", `
    <rect x="5" y="5" width="60" height="90" rx="4.500" fill="${RED}"/>
    <path d="M65 5v85.500a4.500 4.500 0 0 1-4.500 4.500H9.500z" fill="${RED_DARK}"/>
    <path d="M35 17 57 50 35 83 13 50z" fill="${BONE}"/>
    <g transform="translate(35 51) scale(.62)">${spade(RED_DARK)}</g>`));
/** A card that can be turned over. */
function makeCard() {
  const turning = el("span", "turning down", back());
  const element = el("span", "playing", turning);
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", "Card face down");
  return {
    element,
    up: undefined,
    /** Turns it to its face, or with nothing back over. */
    show(card) {
      if (this.up === card) return;
      this.up = card;
      if (card) {
        turning.querySelector(".front")?.remove();
        const front = cardFace(card[0] === "T" ? "10" : card[0], card[1].toLowerCase());
        front.classList.add("front");
        turning.append(front);
      }
      void turning.offsetWidth;
      turning.classList.toggle("down", !card);
      element.setAttribute("aria-label", card ? nameOfCard(card) : "Card face down");
    },
  };
}

// --- Chips ---
/** Worth, colour, and the same colour in the shade */
const CHIPS = [[25000, "#f05a96", "#a11f56"], [5000, "#ff7a2e", "#b83216"], [1000, SUN, "#c98a10"], [500, "#976df2", "#4f2a9e"], [100, COAL_LIGHT, COAL], [50, "#2f6fe0", "#163f8f"], [10, RED, RED_DARK]];
/** Chips worth this much, piled up in columns of five. */
function chips(amount, most = 5) {
  const pile = [];
  let rest = amount;
  for (const [worth, ...color] of CHIPS) {
    for (; rest >= worth && pile.length < most; rest -= worth) pile.push(color);
  }
  const columns = [];
  while (pile.length) columns.push(pile.splice(0, 5));
  const high = 8 * (columns[0]?.length ?? 0) + 26;
  const one = ([color, shade], x, y) => `
    <path d="M${x} ${y}v8a20 11 0 0 0 40 0v-8z" fill="${shade}"/>
    <path d="M${x + 5} ${y + 7}l5 2.500v8l-5-2.500zM${x + 17} ${y + 11}h6v8h-6zM${x + 30} ${y + 9.5}l5-2.500v8l-5 2.500z" fill="${BONE_DARK}"/>
    <ellipse cx="${x + 20}" cy="${y}" rx="20" ry="11" fill="${color}"/>
    <ellipse cx="${x + 20}" cy="${y}" rx="17" ry="9.200" fill="none" stroke="${BONE}" stroke-width="4.500" stroke-dasharray="7 6.800"/>
    <ellipse cx="${x + 20}" cy="${y}" rx="11" ry="5.700" fill="${shade}"/>`;
  const markup = columns.map((column, i) => column.map((color, n) => one(color, i * 43 + 1, high - 21 - n * 8)).join("")).join("");
  const width = Math.max(1, columns.length) * 43;
  const picture = drawing(`0 0 ${width} ${high}`, markup);
  picture.style.width = `${width / 21}em`;
  return picture;
}

const socket = io({ path: "/poker/socket.io", transports: ["websocket"] });
let state;
const player = (id) => state.players.find((one) => one.id === id);
const nameOf = (id) => player(id)?.name ?? "Somebody";
const mine = () => state?.phase === "turn" && state.holder === state.you && state.options;
const highest = () => Math.max(0, ...state.players.map((one) => one.bet));

// --- Where everything is ---
/** Seats on the left from the bottom up, by how many others there are. The right mirrors them, and one more sits at the top. */
const WIDE = [[], [], [[0.22, 0.16]], [[0.08, 0.46]], [[0.08, 0.52], [0.3, 0.13]], [[0.08, 0.56], [0.24, 0.15]], [[0.1, 0.72], [0.08, 0.32], [0.33, 0.12]],
  [[0.1, 0.74], [0.075, 0.38], [0.27, 0.13]], [[0.2, 0.85], [0.065, 0.56], [0.12, 0.2], [0.35, 0.12]], [[0.2, 0.85], [0.065, 0.56], [0.11, 0.21], [0.3, 0.12]]];
const TALL = [[], [], [[0.22, 0.12]], [[0.14, 0.24]], [[0.14, 0.64], [0.25, 0.1]], [[0.14, 0.64], [0.14, 0.23]], [[0.14, 0.64], [0.14, 0.26], [0.3, 0.08]],
  [[0.14, 0.64], [0.14, 0.27], [0.2, 0.09]], [[0.12, 0.77], [0.12, 0.6], [0.12, 0.25], [0.3, 0.08]], [[0.12, 0.77], [0.12, 0.6], [0.12, 0.25], [0.21, 0.09]]];
let spots = new Map();

const at = (element, [x, y]) => {
  element.style.left = `${x}px`;
  element.style.top = `${y}px`;
};
/** Seats everyone around the table, with you at the bottom. */
function place() {
  if (!state) return;
  const people = state.players;
  const { clientWidth: width, clientHeight: height } = $("table");
  const tall = width < height * 0.95;
  // Everything on the table grows with this size.
  const u = Math.min(tall ? Math.min(width / 30, height / 44) : Math.min(width / 58, height / 35.5), 21);
  $("table").style.fontSize = `${u}px`;
  $("table").classList.toggle("tall", tall);
  $("table").classList.toggle("crowded", people.length > 8);
  const start = Math.max(0, people.findIndex((one) => one.id === state.you));
  const others = people.length - 1;
  const left = (tall ? TALL : WIDE)[others] ?? [];
  const seats = [
    [0.5, undefined],
    ...left,
    ...(others % 2 ? [[0.5, tall ? 0.085 : 0.12]] : []),
    ...left.map(([x, y]) => [1 - x, y]).reverse(),
  ];
  spots = new Map();
  people.forEach((_, i) => {
    const one = people[(start + i) % people.length];
    const [fx, fy] = seats[i] ?? seats[0];
    const inward = fx < 0.5 ? 1 : -1;
    const x = fx * width;
    let y = fy * height;
    let bet;
    let button;
    if (!i) {
      y = height - 5.9 * u;
      bet = [x, y - 7.6 * u];
      button = [x - 7.4 * u, y - 1.6 * u];
    } else {
      y = Math.max(y, 4.1 * u);
      if (!tall && fy > 0.7) bet = [x + inward * 5 * u, y - 4.6 * u];
      else if (fx === 0.5) bet = tall ? [x, y + 5.3 * u] : [x + 6.9 * u, y + 1.4 * u];
      else if (fy < 0.25) bet = tall ? [x + inward * 5.4 * u, y + 4.9 * u] : [x + inward * 3.4 * u, y + 5.7 * u];
      else bet = tall ? [x + inward * 8 * u, y + 2 * u] : [x + inward * 7 * u, y + 0.6 * u];
      button = fx === 0.5 ? (tall ? [x + 3.9 * u, y + 4.6 * u] : [x - 5.3 * u, y + 2.2 * u]) : [x + inward * 5.2 * u, y + (fy < 0.25 ? 1.6 : 3) * u];
    }
    const row = rows.get(one.id);
    at(row.item, [x, y]);
    at(row.bet, bet);
    spots.set(one.id, { seat: [x, y], bet, button });
  });
  const middle = height * (tall ? 0.43 : 0.445);
  at($("board"), [width / 2, middle]);
  at($("pot"), [width / 2, middle - (tall ? 5.6 : 5.1) * u]);
  at($("news"), [width / 2, middle + 4 * u]);
  if (spots.has(state.dealer)) at($("button"), spots.get(state.dealer).button);
}

/** Moves a copy of something across the table. Times in milliseconds. */
function slide(element, from, to, { duration = 420, delay = 0 } = {}) {
  if (calm.matches || !from || !to) return Promise.resolve();
  element.classList.add("sliding");
  at(element, from);
  $("table").append(element);
  return element
    .animate([{ translate: "0 0" }, { translate: `${to[0] - from[0]}px ${to[1] - from[1]}px` }], { duration, delay, easing: "cubic-bezier(.3,.1,.2,1)", fill: "both" })
    .finished.finally(() => element.remove());
}
/** Lets a card on the table arrive from the dealer. */
function dealIn(element, delay) {
  const from = spots.get(state.dealer)?.seat;
  if (calm.matches || !from) return;
  const [table, box] = [$("table").getBoundingClientRect(), element.getBoundingClientRect()];
  const [x, y] = [table.x + from[0] - box.x - box.width / 2, table.y + from[1] - box.y - box.height / 2];
  element.animate([{ transform: `translate(${x}px, ${y}px) rotate(-200deg) scale(0.5)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: "none" }],
    { duration: 380, delay, easing: "cubic-bezier(.2,.6,.3,1)", fill: "backwards" });
}
const later = (ms, run) => setTimeout(run, calm.matches ? 0 : ms);

// --- Players ---
const rows = new Map();
function buildRow(id) {
  const row = {
    face: el("span", "face"), hole: el("span", "hole"), name: el("b", "name"), count: el("span", "count"), did: el("span", "did"),
    clock: el("i"), bet: el("span", "bet"), cards: [], hand: 0, paid: 0,
  };
  row.item = el("li", "", row.face, row.hole, el("div", "plate", row.name, row.count, el("span", "time", row.clock)), row.did);
  rows.set(id, row);
  $("seats").append(row.item);
  $("bets").append(row.bet);
  return row;
}
function renderPlayers(old) {
  for (const [id, row] of rows) {
    if (player(id)) continue;
    row.item.remove();
    row.bet.remove();
    rows.delete(id);
  }
  const { phase, holder, best, you } = state;
  for (const one of state.players) {
    const row = rows.get(one.id) ?? buildRow(one.id);
    if (row.avatar !== String(one.avatar)) {
      row.avatar = String(one.avatar);
      row.face.replaceChildren(bust(one.avatar));
    }
    setText(row.name, one.name);
    setText(row.count, one.out ? "Out" : number(one.chips));
    const said = one.won ? `+${number(one.won)}` : one.hand ? upper(one.hand.split(",")[0]) : one.did || (one.away && !one.out ? "Away" : "");
    setText(row.did, said);
    row.did.hidden = !said;
    row.did.className = `did ${one.won ? "won" : one.hand ? "" : one.did === "All in" ? "allin" : one.folded ? "gone" : ""}`;
    row.item.className = [
      one.id === you && "you", one.folded && "folded", one.out && "out", one.away && "away", one.won && "winner",
      phase === "turn" && one.id === holder && "holder", Array.isArray(one.cards) && "shown",
    ].filter(Boolean).join(" ");
    renderHole(one, row, best);
    row.clock.getAnimations().forEach((animation) => animation.cancel());
    if (phase === "turn" && one.id === holder) runClock(row.clock);
    renderBet(one, row, old);
  }
}
function runClock(bar) {
  bar.animate([{ transform: `scaleX(${state.left / state.time})` }, { transform: "scaleX(0)" }], { duration: Math.max(1, state.left), fill: "forwards" });
}
function renderHole(one, row, best) {
  if (!one.cards) {
    // Folded cards slide to the middle and are gone.
    if (row.cards.length && one.folded && state.phase !== "ready") {
      const target = [$("table").clientWidth / 2, $("table").clientHeight * 0.4];
      slide(el("span", "muck", back(), back()), spots.get(one.id)?.seat, target, { duration: 450 });
    }
    row.cards = [];
    row.hole.replaceChildren();
    return;
  }
  if (!row.cards.length || row.hand !== state.hand) {
    row.cards = [makeCard(), makeCard()];
    row.hole.replaceChildren(...row.cards.map((card) => card.element));
    row.fresh = true;
  }
  row.hand = state.hand;
  if (row.fresh) return; // Dealt once everybody sits
  row.cards.forEach((card, i) => card.show(Array.isArray(one.cards) ? one.cards[i] : undefined));
  markBest(row.cards, best);
}
function markBest(cards, best) {
  for (const card of cards) {
    card.element.classList.toggle("best", Boolean(best?.includes(card.up)));
    card.element.classList.toggle("dim", Boolean(best) && Boolean(card.up) && !best.includes(card.up));
  }
}
function renderBet(one, row, old) {
  if (row.paid === one.bet) return;
  const before = row.paid;
  row.paid = one.bet;
  const show = () => row.bet.replaceChildren(...(row.paid ? [chips(row.paid), el("b", "", number(row.paid))] : []));
  if (one.bet > before && old) {
    slide(chips(one.bet - before), spots.get(one.id)?.seat, spots.get(one.id)?.bet, { duration: 260 }).then(show);
  } else show();
}
/** The cards of a new hand, one round after the other. */
function deal() {
  const start = Math.max(0, state.players.findIndex((one) => one.id === state.dealer) + 1);
  const order = [...state.players.slice(start), ...state.players.slice(0, start)].filter((one) => rows.get(one.id).fresh);
  // Someone who opens the page during a hand finds the cards on the table.
  const fast = state.phase !== "deal" || state.board.length || calm.matches;
  const step = Math.min(110, 1000 / (order.length * 2));
  order.forEach((one, i) => {
    const row = rows.get(one.id);
    row.fresh = false;
    row.cards.forEach((card, n) => {
      const delay = (i + n * order.length) * step;
      const turn = () => Array.isArray(one.cards) && card.show(one.cards[n]);
      if (fast) return turn();
      dealIn(card.element, delay);
      later(delay, () => play("card"));
      later(order.length * 2 * step + 330 + n * 90, turn);
    });
  });
}

// --- The middle ---
const board = [];
let shownHand;
function renderBoard() {
  if (shownHand !== state.hand || state.board.length < board.length) {
    shownHand = state.hand;
    board.length = 0;
    $("board").replaceChildren(...Array.from({ length: 5 }, () => el("span", "slot")));
  }
  const first = board.length;
  state.board.slice(first).forEach((value, i) => {
    const card = makeCard();
    board.push(card);
    $("board").children[first + i].replaceChildren(card.element);
    if (state.phase !== "deal") return card.show(value);
    dealIn(card.element, i * 110);
    later(i * 110, () => play("card"));
    later(330 + i * 130, () => card.show(value));
  });
  markBest(board, state.best);
}
let potShown = -1;
function showPot(amount) {
  if (potShown === amount) return;
  potShown = amount;
  $("pot").classList.toggle("empty", !amount);
  $("pot-chips").replaceChildren(...(amount ? [chips(amount, 15)] : []));
  setText($("pot-count"), amount ? number(amount) : "");
}
function movePot(old) {
  const pot = [parseFloat($("pot").style.left), parseFloat($("pot").style.top)];
  const collected = old ? old.players.filter((one) => one.bet && !player(one.id)?.bet) : [];
  if (collected.length && state.pot > old.pot) {
    const moves = collected.map((one) => slide(chips(one.bet), spots.get(one.id)?.bet, pot));
    play("chips");
    const amount = state.pot;
    Promise.all(moves).then(() => state.pot === amount && showPot(amount));
    return;
  }
  const won = state.phase === "result" && old && old.phase !== "result" ? state.players.filter((one) => one.won) : [];
  for (const one of won) slide(chips(one.won), pot, spots.get(one.id)?.seat, { duration: 650, delay: 350 });
  showPot(state.pot);
}
/** Who won, in one sentence. */
function news() {
  const { phase, players, you } = state;
  if (phase === "pause") return "Waiting for someone to come back";
  if (phase !== "result") return "";
  const winners = players.filter((one) => one.won);
  const who = (one) => (one.id === you ? "You" : one.name);
  if (winners.length === 1) {
    const [one] = winners;
    return `${who(one)} ${one.id === you ? "win" : "wins"} ${number(one.won)}${one.hand ? ` with ${/^(pair|straight|flush|full|royal)/.test(one.hand) ? "a " : /^(ace|eight)/.test(one.hand) ? "an " : ""}${one.hand}` : ""}`;
  }
  return winners.map((one) => `${who(one)} ${number(one.won)}`).join(", ");
}
let raisesAt;
function renderInfo() {
  const { blinds, hand, hands, raisesIn, watching } = state;
  setText($("blinds"), `Blinds ${number(blinds[0])}/${number(blinds[1])}`);
  raisesAt = raisesIn === undefined ? undefined : performance.now() + raisesIn;
  $("next").dataset.rest = [hands ? `Hand ${Math.max(1, hand)} of ${hands}` : "", watching ? `${watching} watching` : ""].filter(Boolean).join(", ");
  renderNext();
}
function renderNext() {
  const { rest } = $("next").dataset;
  const seconds = Math.ceil((raisesAt - performance.now()) / 1000);
  const up = raisesAt === undefined ? "" : seconds > 0 ? `Up in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "Up next hand";
  setText($("next"), [up, rest].filter(Boolean).join(", "));
}
setInterval(() => state && renderNext(), 1000);

// --- Your turn ---
let ahead; // "fold" or "call", decided before your turn
let sizedTurn;
const act = (kind, amount = 0) => {
  if (!mine()) return;
  socket.emit("act", kind, amount, state.turn);
  delete state.options; // One answer is enough
  renderControls();
};
const me = () => player(state.you);
const toAmount = (part) => {
  const { call } = state.options;
  const pot = state.pot + state.players.reduce((sum, one) => sum + one.bet, 0) + call;
  return Math.round((highest() + pot * part) / 10) * 10;
};
function setAmount(value) {
  const { min, max } = state.options.raise;
  $("amount").value = Math.min(max, Math.max(min, value));
  renderRaise();
}
function renderRaise() {
  const { max } = state.options.raise;
  const value = $("amount").valueAsNumber;
  const allIn = value === me().bet + me().chips;
  setText($("raise"), allIn ? `All in ${number(value)}` : `${highest() ? "Raise to" : "Bet"} ${number(value)}`);
  $("amount").setAttribute("aria-valuetext", number(value));
  for (const [id, target] of [["half", toAmount(0.5)], ["full", toAmount(1)], ["all", max]]) $(id).setAttribute("aria-pressed", target === value);
}
function task() {
  const { phase, holder, you, yours } = state;
  const one = me();
  const hand = yours ? upper(yours) : "";
  if (!one) return phase === "end" ? "" : "You are watching";
  if (one.out) return "You are out of chips";
  if (one.away) return "You were away, so the game plays on without you";
  if (phase === "turn" && holder === you) return hand ? `Your turn. ${hand}` : "Your turn";
  if (hand) return hand;
  if (one.folded && phase !== "result") return "You folded";
  return "";
}
function renderControls() {
  const yours = Boolean(mine());
  const one = me();
  const inHand = Boolean(one?.cards) && !one.folded && ["turn", "deal"].includes(state.phase);
  const canPlan = inHand && !yours && one.chips > 0 && !one.away && state.holder !== state.you;
  setText($("task"), task());
  $("controls").classList.toggle("turn", yours);
  $("actions").hidden = !yours;
  $("sizes").hidden = !yours || !state.options.raise;
  $("ahead").hidden = !canPlan;
  $("show").hidden = !state.canShow;
  $("back").hidden = !one?.away || one.out || state.phase === "end";
  $("ahead-fold").setAttribute("aria-pressed", ahead === "fold");
  $("ahead-call").setAttribute("aria-pressed", ahead === "call");
  $("clock").hidden = !yours;
  if (!yours) return;
  const { call, raise } = state.options;
  setText($("call"), call ? (call === one.chips ? `All in ${number(call)}` : `Call ${number(call)}`) : "Check");
  $("raise").hidden = !raise;
  if (raise && sizedTurn !== state.turn) {
    sizedTurn = state.turn;
    Object.assign($("amount"), raise);
    setAmount(raise.min);
  }
}
$("fold").addEventListener("click", () => act("fold"));
$("call").addEventListener("click", () => act("call"));
$("raise").addEventListener("click", () => act("raise", $("amount").valueAsNumber));
$("amount").addEventListener("input", () => mine() && renderRaise());
$("half").addEventListener("click", () => mine() && setAmount(toAmount(0.5)));
$("full").addEventListener("click", () => mine() && setAmount(toAmount(1)));
$("all").addEventListener("click", () => mine() && setAmount(state.options.raise.max));
for (const kind of ["fold", "call"]) {
  $(`ahead-${kind}`).addEventListener("click", () => {
    ahead = ahead === kind ? undefined : kind;
    renderControls();
  });
}
$("show").addEventListener("click", () => socket.emit("show"));
$("back").addEventListener("click", () => socket.emit("back"));

// --- Before and after the game ---
/** Cards and chips on a bright circle, with the dealer or room for the winner in the middle */
const scene = (dealer) => drawing("0 0 480 300", dot(240, 150, 146, TONES.poker[1]) +
  (dealer ? stand({ skin: "grey", hair: "hat", eyes: visor, mouth: "grin", rim: BONE }, 236, 300, 270, -3) : "") +
  put(394, 196, 15, ace(heart, RED), 1.25) + put(86, 196, -15, ace(spade, COAL), 1.25) + put(98, 66, -20, chip("#2f6fe0"), 0.9) + put(392, 62, 18, chip(RED), 0.9));
function renderOverlay() {
  const { phase, ranking, hands, players } = state;
  $("overlay").hidden = phase !== "ready" && phase !== "end";
  if (phase === "ready") {
    $("overlay").replaceChildren(
      el("div", "scene", scene(true)),
      el("h1", "", "Shuffle up and deal"),
      el("p", "", `Texas hold'em with ${number(players[0]?.chips ?? 0)} chips each`),
      el("p", "", hands ? `Whoever has won the most after ${hands} hands wins. Out of chips? You get new ones.` : "Lose all your chips and you are out. The last one at the table wins."));
  } else if (phase === "end") {
    const [first, ...others] = ranking;
    const net = ({ net: n }) => (n === undefined ? "" : `${n > 0 ? "+" : ""}${number(n)}`);
    const list = el("ol", "ranking", ...others.map((one, i) => el("li", "", el("span", "", `${i + 2}`), el("span", "face", bust(one.avatar)), el("b", "", one.name), el("span", "", net(one)))));
    const wins = first && player(first.id)?.wins;
    $("overlay").replaceChildren(
      ...(first ? [el("div", "portrait", scene(false), bust(first.avatar))] : []),
      el("h1", "", first ? `${first.name} wins!` : "Nobody wins"),
      el("p", "", [first && net(first) && `${net(first)} chips`, wins && `${wins} ${wins === 1 ? "win" : "wins"} in this room`].filter(Boolean).join(", ")),
      list);
  }
}

const SOUNDS = { Check: "knock", Fold: "fold", Call: "chips", Bet: "chips", Raise: "chips", "All in": "chips" };
socket.on("state", (next) => {
  const old = state;
  state = next;
  const { phase, turn, you, hand } = state;
  if (old?.hand !== hand) ahead = undefined;
  renderPlayers(old);
  place();
  deal();
  renderBoard();
  movePot(old);
  $("button").hidden = !spots.has(state.dealer);
  setText($("news"), news());
  renderInfo();
  if (old?.phase !== phase) renderOverlay();

  $("clock").firstChild.getAnimations().forEach((animation) => animation.cancel());
  if (mine()) runClock($("clock").firstChild);
  if (mine() && ahead && old?.turn !== turn) {
    const plan = ahead;
    ahead = undefined;
    if (plan === "call") act("call");
    else act(state.options.call ? "fold" : "call");
  } else {
    renderControls();
    if (mine() && old?.turn !== turn) play("pass");
  }

  if (!old || old.hand !== hand) return;
  const actor = state.players.find((one) => one.id === old.holder);
  if (actor?.did && old.phase === "turn" && (old.turn !== turn || phase !== "turn")) play(SOUNDS[actor.did] ?? "fold");
  if (old.phase !== phase && phase === "result") play(player(you)?.won ? "good" : "chips");
  if (old.phase !== phase && phase === "end") play("win");
});
new ResizeObserver(place).observe($("table"));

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
