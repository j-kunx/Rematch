// Everything around the board of Cloudstead: turn, players and log on the right, offers on the left, the dock at the bottom.
import { bust } from "./character.js";
import { good, icons } from "./cloudstead-art.js";
import { CHARMS, GOODS, SEATS } from "./cloudstead-look.js";
import { drawing, icon } from "./drawing.js";

export const el = (tag, className, ...children) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
};
/** `key` keeps the focus on a button when its panel is drawn again. */
const button = (className, action, key, ...children) => {
  const element = Object.assign(el("button", className, ...children), { type: "button" });
  if (key) element.dataset.key = key;
  element.addEventListener("click", action);
  return element;
};
const many = (count, one) => `${count} ${count === 1 ? one : `${one}s`}`;
const KINDS = Object.keys(GOODS);
const NOTHING = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
const sum = (goods) => KINDS.reduce((all, kind) => all + goods[kind], 0);
export const COSTS = {
  bridge: { wood: 1, brick: 1 },
  house: { wood: 1, brick: 1, wool: 1, grain: 1 },
  city: { grain: 2, ore: 3 },
  charm: { wool: 1, grain: 1, ore: 1 },
};
const ACTIONS = { bridge: "Bridge", house: "House", city: "City", charm: "Charms", trade: "Trade" };
const DOTS = { 1: [[50, 50]], 2: [[29, 29], [71, 71]], 3: [[27, 27], [50, 50], [73, 73]], 4: [[29, 29], [71, 29], [29, 71], [71, 71]], 5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], 6: [[29, 25], [71, 25], [29, 50], [71, 50], [29, 75], [71, 75]] };
const die = (n) => el("span", "die", drawing("0 0 100 100", DOTS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9.500" fill="currentColor"/>`).join("")));
/** Goods as pictures with their count. */
const heap = (goods) => el("span", "heap", ...KINDS.filter((kind) => goods[kind]).map((kind) => {
  const one = el("span", "", good(kind), String(goods[kind]));
  one.title = `${goods[kind]} ${GOODS[kind].name}`;
  return one;
}));

/** `send` sends an event to the server, `select(action)` tells what was chosen in the dock. */
export function createHud(root, { send, select }) {
  const status = el("section", "surface status");
  const clock = el("i", "clock");
  const players = el("ul", "surface players");
  players.setAttribute("aria-label", "Players");
  const log = el("section", "surface log");
  log.setAttribute("aria-label", "What happened");
  const offers = el("section", "offers");
  offers.setAttribute("aria-live", "polite");
  const panel = el("section", "surface panel");
  const cost = el("p", "surface cost");
  const hand = el("ul", "hand");
  hand.setAttribute("aria-label", "Your goods");
  const actions = el("div", "actions");
  const main = button("main", () => send(state.phase === "roll" ? "roll" : "end"));
  const dock = el("section", "surface dock", hand, actions, main);
  // Phones have no room for the log and details of the players, so a button opens them
  const LIST = '<path d="M4 6h16M4 12h16M4 18h10"/>';
  const more = button("surface tool more", () => showMore(!rail.classList.contains("open")));
  const tools = el("div", "corner", more);
  const rail = el("aside", "rail", status, players, tools, log);
  function showMore(open) {
    rail.classList.toggle("open", open);
    more.replaceChildren(icon(open ? '<path d="M6 6l12 12M18 6 6 18"/>' : LIST));
    more.title = open ? "Close" : "Players and log";
    more.setAttribute("aria-label", more.title);
    more.setAttribute("aria-expanded", String(open));
  }
  showMore(false);
  root.hidden = true; // Until there is a game to show
  root.append(rail, offers, el("div", "bottom", panel, cost, dock));

  let state;
  let selected;
  let pointed;
  let give = { ...NOTHING };
  let want = { ...NOTHING };
  /** A question that has to be answered before anything else: { title, text, count, answer, options, cancel }. */
  let question;
  let picked = [];
  const me = () => state.players.find((one) => one.id === state.you);
  const nameOf = (id) => state.players.find((one) => one.id === id)?.name ?? "Somebody";
  const mine = () => state.holder === state.you;

  const buttons = Object.fromEntries(Object.entries(ACTIONS).map(([id, name]) => {
    const one = button("action", () => select(selected === id ? undefined : id), "", el("span", "icon"), el("span", "", name));
    for (const [event, value] of [["pointerenter", id], ["focus", id], ["pointerleave", undefined], ["blur", undefined]]) one.addEventListener(event, () => {
      pointed = value;
      renderCost();
    });
    actions.append(one);
    return [id, one];
  }));
  const allowed = (id) => ({ charm: state.can.buy || state.charms.some((one) => one.usable), trade: state.can.trade })[id] ?? state.can[id].length > 0;

  const pills = (id) => Object.entries(COSTS[id]).map(([kind, count]) => {
    const enough = state.goods[kind] >= count;
    return el("span", `pill${enough ? "" : " short"}`, good(kind), `${count} ${GOODS[kind].name}`, ...(enough ? [] : [el("small", "", `you have ${state.goods[kind]}`)]));
  });
  function renderCost() {
    const id = pointed ?? selected;
    cost.hidden = !COSTS[id] || !panel.hidden || state.phase === "setup";
    if (!cost.hidden) cost.replaceChildren(el("b", "", id === "charm" ? "New charm" : ACTIONS[id]), ...(id === "bridge" && state.free ? [el("span", "pill", `${state.free} for free`)] : pills(id)));
  }

  // --- Panels: a question, trading or your charms ---
  function goodsRow(title, hint, goods, most, note) {
    return el("div", "row", el("h3", "", title, el("small", "", hint)), el("div", "tiles", ...KINDS.map((kind) => {
      const add = button("tile", () => {
        goods[kind] += 1;
        renderPanel();
      }, title + kind, good(kind), el("span", "", note?.(kind) ?? GOODS[kind].name));
      add.disabled = goods[kind] >= most(kind);
      add.setAttribute("aria-label", `${title}: one more ${GOODS[kind].name}, now ${goods[kind]}`);
      add.style.setProperty("--good", GOODS[kind].color);
      const less = button("less", () => {
        goods[kind] -= 1;
        renderPanel();
      }, `${title}less${kind}`, "−");
      less.setAttribute("aria-label", `${title}: one less ${GOODS[kind].name}`);
      less.hidden = !goods[kind];
      return el("div", goods[kind] ? "taken" : "", add, ...(goods[kind] ? [el("b", "", goods[kind])] : []), less);
    })));
  }
  function tradePanel() {
    const turn = mine();
    for (const kind of KINDS) give[kind] = Math.min(give[kind], state.goods[kind]);
    const [from, to] = [KINDS.filter((kind) => give[kind]), KINDS.filter((kind) => want[kind])];
    const ready = from.length > 0 && to.length > 0;
    const offer = button("btn-main", () => {
      send("offer", give, want);
      [give, want] = [{ ...NOTHING }, { ...NOTHING }];
      select(undefined);
    }, "offer", turn ? "Offer to everyone" : `Offer to ${nameOf(state.holder)}`);
    offer.disabled = !ready;
    const swaps = turn && from.length === 1 && to.length === 1 && sum(want) === 1 && give[from[0]] === state.rates[from[0]];
    const swap = button("btn-second", () => {
      send("swap", from[0], to[0]);
      [give, want] = [{ ...NOTHING }, { ...NOTHING }];
    }, "swap", "Swap at a harbour");
    swap.disabled = !swaps;
    const { breezes } = me();
    const breeze = button("btn-second", () => ask({ title: "Three breezes for one good", text: "Which one would you like?", count: 1, answer: ([kind]) => send("breeze", kind) }), "breeze", `Use 3 breezes`);
    breeze.disabled = !turn || breezes < 3;
    return [
      el("div", "rows", goodsRow("You give", turn ? "The number: how many for one at a harbour" : "", give, (kind) => (want[kind] ? 0 : state.goods[kind]), turn ? (kind) => `${state.rates[kind]} : 1` : undefined),
      goodsRow("You get", "", want, (kind) => (give[kind] ? 0 : 9))),
      el("div", "foot", offer, ...(turn ? [swap] : []), ...(turn && state.rules.breezes ? [breeze, el("span", "quiet", `You have ${breezes}. Rolls that give you nothing bring one.`)] : [])),
    ];
  }
  function charmPanel() {
    const buy = button("btn-main", () => send("buy"), "buy", state.deck ? "Take a new charm" : "No charms left");
    buy.disabled = !state.can.buy;
    const kinds = Map.groupBy(state.charms, (one) => one.charm);
    return [
      el("div", "foot", buy, ...pills("charm")),
      ...(kinds.size ? [el("ul", "charms", ...[...kinds].map(([charm, list]) => {
        const use = button("btn-second", () => useCharm(charm), charm, "Play");
        use.disabled = !list.some((one) => one.usable);
        return el("li", "", el("div", "", el("b", "", CHARMS[charm].name, ...(list.length > 1 ? [` × ${list.length}`] : [])), el("span", "", CHARMS[charm].text)), ...(charm === "star" ? [] : [use]));
      }))] : [el("p", "quiet", "You have no charms yet. Each one is a surprise.")]),
      el("p", "quiet", "One charm each turn, and not in the turn you took it."),
    ];
  }
  function useCharm(charm) {
    if (charm === "gust") ask({ title: CHARMS.gust.name, text: "Take any two goods.", count: 2, answer: (goods) => send("use", charm, goods) });
    else if (charm === "echo") ask({ title: CHARMS.echo.name, text: "Everyone who has this good gives you one.", count: 1, answer: (goods) => send("use", charm, goods) });
    else {
      send("use", charm, []);
      select(charm === "kites" ? "bridge" : undefined);
    }
  }
  function questionPanel() {
    const { title, text, count, options, answer } = question;
    const done = (value) => {
      question = undefined;
      picked = [];
      renderPanel();
      answer(value);
    };
    const choices = options
      ? options.map((id) => button("person", () => done(id), id, bust(state.players.find((one) => one.id === id).avatar), el("span", "", nameOf(id))))
      : KINDS.map((kind) => {
        const tile = button("tile", () => {
          picked.push(kind);
          picked.length === count ? done(picked) : renderPanel();
        }, kind, good(kind), el("span", "", GOODS[kind].name));
        tile.style.setProperty("--good", GOODS[kind].color);
        return tile;
      });
    return [
      el("h3", "", title), el("p", "quiet", count > 1 && picked.length ? `${GOODS[picked[0]].name}, and one more.` : text), el("div", "tiles", ...choices),
      el("div", "foot", button("btn-second", () => {
        question = undefined;
        picked = [];
        renderPanel();
      }, "cancel", "Cancel")),
    ];
  }
  function ask(next) {
    question = next;
    picked = [];
    renderPanel();
    panel.querySelector("button")?.focus();
  }
  function renderPanel() {
    const key = panel.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
    const content = question ? questionPanel() : selected === "trade" && state.can.trade ? tradePanel() : selected === "charm" ? charmPanel() : undefined;
    panel.hidden = !content;
    panel.replaceChildren(...(content ?? []));
    if (key) (panel.querySelector(`[data-key="${CSS.escape(key)}"]:not(:disabled)`) ?? panel.querySelector("button:not(:disabled)"))?.focus();
    renderCost();
  }

  // --- Offers ---
  let shownOffers = new Set();
  function renderOffers() {
    const { you, holder } = state;
    const plays = me()?.seat >= 0;
    offers.replaceChildren(...state.offers.map((offer) => {
      const from = state.players.find((one) => one.id === offer.from);
      const own = offer.from === you;
      const enough = KINDS.every((kind) => state.goods[kind] >= offer.want[kind]);
      const foot = el("div", "foot");
      if (own) {
        for (const id of offer.yes) if (mine()) foot.append(button("btn-main", () => send("deal", id), `deal${id}`, `Deal with ${nameOf(id)}`));
        if (!offer.yes.length) foot.append(el("span", "quiet", offer.no.length && offer.no.length >= state.players.filter((one) => one.seat >= 0 && !one.gone).length - 1 ? "Nobody wants it" : mine() ? "Waiting for answers" : `${nameOf(holder)} decides`));
        foot.append(button("btn-second", () => send("withdraw"), "withdraw", "Take back"));
      } else if (plays && mine()) {
        const deal = button("btn-main", () => send("deal", offer.from), `deal${offer.from}`, "Accept");
        deal.disabled = !enough;
        foot.append(deal, button("btn-second", () => send("decline", offer.from), `decline${offer.from}`, "No"));
      } else if (plays) {
        const [yes, no] = [button("btn-main", () => send("answer", true), "yes", offer.yes.includes(you) ? "You said yes" : "Accept"), button("btn-second", () => send("answer", false), "no", offer.no.includes(you) ? "You said no" : "No")];
        yes.disabled = !enough || offer.yes.includes(you);
        no.disabled = offer.no.includes(you);
        foot.append(yes, no);
      }
      const box = el("article", "surface offer", el("h3", "", el("i", "swatch"), own ? "Your offer" : `${from.name} offers`),
        el("dl", "", el("dt", "", "You give"), el("dd", "", heap(own ? offer.give : offer.want)), el("dt", "", "You get"), el("dd", "", heap(own ? offer.want : offer.give))), foot);
      box.style.setProperty("--seat", SEATS[from.seat].color);
      if (!shownOffers.has(offer.from)) box.classList.add("new");
      return box;
    }));
    shownOffers = new Set(state.offers.map((offer) => offer.from));
  }

  // --- Status, players and dock ---
  function hint() {
    const { phase, can, free, holder } = state;
    if (!mine()) {
      if (phase === "setup") return "chooses a place to start";
      if (phase === "storm") return "moves the storm";
      return phase === "roll" ? "is about to roll" : state.can.trade ? "You can make an offer" : "builds and trades";
    }
    if (phase === "setup") return can.house.length ? "Choose a place for a house" : "Now a bridge next to it";
    if (phase === "roll") return "Roll the dice";
    if (phase === "storm") return "Choose a new field for the storm";
    if (free) return `Place ${many(free, "free bridge")}`;
    if (["bridge", "house", "city"].includes(selected) && can[selected].length) return `Choose a place for your ${ACTIONS[selected].toLowerCase()}`;
    return holder && "Build, trade or end your turn";
  }
  function renderPlayers() {
    const { you, holder, rules, explorer, charmer } = state;
    const seated = state.players.filter((one) => one.seat >= 0);
    const most = Math.max(...seated.map((one) => one.stars));
    players.classList.toggle("many", seated.length > 4);
    players.replaceChildren(...seated.sort((a, b) => b.stars - a.stars || a.seat - b.seat).map((one) => {
      const badges = [one.id === explorer && ["Explorer", `Touches the most fields: ${one.isles}. 2 stars`], one.id === charmer && ["Charmer", `Played the most charms: ${one.played}. 2 stars`]].filter(Boolean).map(([text, title]) => Object.assign(el("em", "", text), { title }));
      const item = el("li", [one.id === holder && "now", one.stars === most && "lead", (one.gone || !one.online) && "away"].filter(Boolean).join(" "),
        el("span", "face", bust(one.avatar)),
        el("div", "who", el("b", "", one.name, ...(one.id === you ? [el("small", "", "you")] : [])),
          el("span", "", one.gone ? "Has left" : `${many(one.goods, "good")} · ${many(one.charms, "charm")}`), ...(badges.length ? [el("span", "badges", ...badges)] : [])),
        el("div", "stars", el("b", "", one.stars), el("small", "", `of ${rules.target}`)));
      item.dataset.id = one.id;
      item.style.setProperty("--seat", SEATS[one.seat].color);
      if (one.id === holder) item.setAttribute("aria-current", "true");
      return item;
    }));
  }
  function renderStatus() {
    const { holder, phase, dice, left, total } = state;
    const turn = state.players.find((one) => one.id === holder);
    status.hidden = !turn;
    if (!turn) return;
    status.style.setProperty("--seat", SEATS[turn.seat].color);
    status.replaceChildren(el("i", "swatch"), el("div", "", el("b", "", mine() ? "Your turn" : turn.name), el("span", "", hint())), ...(dice && phase !== "setup" ? [el("div", "rolled", ...dice.map(die))] : []), clock);
    clock.getAnimations().forEach((one) => one.cancel());
    if (left !== undefined) clock.animate([{ transform: `scaleX(${left / total})` }, { transform: "scaleX(0)" }], { duration: left, fill: "forwards" });
  }
  function render(next, chosen) {
    const before = state;
    state = next;
    selected = chosen;
    root.hidden = false;
    if (question && (state.holder !== before?.holder || state.phase !== before?.phase)) question = undefined;
    const plays = me()?.seat >= 0;
    renderStatus();
    renderPlayers();
    dock.hidden = !plays;
    if (!plays) {
      panel.hidden = cost.hidden = true;
      return renderOffers();
    }
    hand.replaceChildren(...KINDS.map((kind) => {
      const { name, color } = GOODS[kind];
      const card = el("li", `${state.goods[kind] ? "" : "none"}${before && state.goods[kind] > before.goods[kind] ? " more" : ""}`, good(kind), el("span", "", name), el("b", "", state.goods[kind]));
      card.style.setProperty("--good", color);
      return card;
    }));
    for (const [id, one] of Object.entries(buttons)) {
      const icon = one.querySelector(".icon");
      icon.replaceChildren(icons[id](SEATS[me().seat].color));
      if (id === "charm" && state.charms.length) icon.append(el("b", "", state.charms.length));
      one.classList.toggle("off", !allowed(id));
      one.setAttribute("aria-pressed", String(selected === id));
    }
    main.textContent = state.can.roll ? "Roll dice" : "End turn";
    main.disabled = !state.can.roll && !state.can.end;
    main.classList.toggle("ready", state.can.roll);
    renderPanel();
    renderOffers();
  }
  /** Shows next to the players what they just got. */
  function got(gains) {
    for (const [id, list] of Map.groupBy(gains, (one) => one.id)) {
      const goods = { ...NOTHING };
      for (const { good: kind, count = 1 } of list) goods[kind] += count;
      const note = heap(goods);
      note.classList.add("got");
      players.querySelector(`[data-id="${CSS.escape(id)}"]`)?.append(note);
    }
  }
  /** `turns` are the latest turns, newest first: { name, seat, dice, lines }. A line is a list of texts and goods like { good: "wood" }. */
  function renderLog(turns) {
    log.replaceChildren(...turns.map(({ name, seat, dice, lines }) => {
      const head = el("h3", "", ...(SEATS[seat] ? [el("i", "swatch")] : []), name, ...(dice ? [el("span", "", `rolled ${dice}`)] : []));
      head.style.setProperty("--seat", SEATS[seat]?.color ?? "#fff");
      return el("section", "", head, ...lines.map((line) => el("p", "", ...line.map((part) => (typeof part === "string" ? part : good(part.good))))));
    }));
  }
  /** How much of the page the rails cover, for the board. */
  function insets() {
    const wide = matchMedia("(min-width: 901px)").matches;
    const rail = root.querySelector(".rail").getBoundingClientRect();
    return {
      top: wide ? 24 : rail.bottom + 8, right: wide ? innerWidth - rail.left + 24 : 16, left: wide ? 24 : 16,
      bottom: dock.hidden ? 24 : innerHeight - dock.getBoundingClientRect().top + 72, // With room for the costs
    };
  }
  return { render, renderLog, got, ask, insets, tools };
}
