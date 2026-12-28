import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";

// Everything the page says. The lobby's language decides which one is used.
const TEXT = {
  en: {
    categories: {
      food: "Food", drinks: "Drinks", animals: "Animals", home: "At home", clothes: "Clothes", places: "Places", jobs: "Jobs", sport: "Sport",
      screen: "Films, series, games", people: "People and characters", brands: "Brands and apps", nature: "Nature", travel: "On the road", music: "Music",
      life: "Parties and everyday life", own: "Your own words",
    },
    round: (n, all) => `Round ${n} of ${all}`, hintRound: (n, all) => `hint ${n} of ${all}`,
    yourWord: "Your word", imposter: "You are the imposter", noCategory: "No category for you", watching: "You are watching this round",
    hide: "Hide", unhide: "Always show", hold: "Hold to look", folded: "Your word is hidden",
    read: "Read your word", readRules: {
      clueless: (n) => [n === 1 ? "One of you is the imposter and does not know the word." : `${n} of you are imposters and do not know the word.`, "Show with your hint that you know it, but do not give it away."],
      undercover: (n) => [n === 1 ? "One of you has a slightly different word. It could be you!" : `${n} of you have a slightly different word. It could be you!`, "Give hints that fit your word, and watch out for those that do not fit."],
      imposter: (n) => [n === 1 ? "Listen to the others and act as if you knew the word." : `There are ${n} imposters. Act as if you knew the word.`, "If they catch you, you can still guess it."],
      watching: () => ["You came during this round. You play in the next one."],
    },
    ready: "Got it", yourTurn: "Your turn! Give a hint", turn: (name) => `${name} is thinking of a hint`,
    aloudTurn: "Your turn! Say your hint out loud", aloudOther: (name) => `${name} says a hint`, done: "Done",
    give: "Give hint", oneWord: "One word", words: (n) => `Up to ${n} words`,
    talk: "Who is the imposter? Talk about it", toVote: "Ready to vote", waiting: (n, all) => `${n} of ${all} are ready`,
    vote: (n) => (n === 1 ? "Who is the imposter? Pick one" : `Who are the imposters? Pick up to ${n}`), runoff: "It is a tie! Vote again",
    sendVote: "Vote", voted: "Your vote is in", votes: (n, all) => `${n} of ${all} have voted`, voteFor: (name) => `Vote for ${name}`, votedFor: (names) => `voted for by ${names}`, choose: "Tap someone",
    out: (names, n) => `${names} ${n === 1 ? "is" : "are"} voted out`, tie: "It is a tie!", nobody: "Nobody is voted out",
    guessMine: "Caught! What is the word?", guessYours: "Guess the secret word", exposed: (names, n) => `${names} ${n === 1 ? "is an imposter" : "are imposters"} and may guess the word`, innocent: "Not an imposter", guess: "Guess", guessed: "Your guess is in",
    was: (names, n) => `${names} ${n === 1 ? "was the imposter" : "were the imposters"}`,
    escaped: "Got away", caughtWrong: (text) => `Caught, and "${text}" was wrong`, caughtRight: (text) => `Caught, but "${text}" was right!`, caughtSilent: "Caught, and had no idea",
    left: "An imposter left. No points this round", few: "Too few players are left for this round", secret: "The word", result: "Result", final: "Final score", theirs: "The imposter's word",
    points: "Points", next: "Next round", toEnd: "See the winners",
    wins: (names, n) => `${names} ${n === 1 ? "wins" : "win"}!`, noWinner: "Nobody wins", roomWins: (n) => `${n} ${n === 1 ? "win" : "wins"} in this room`,
    refused: { word: "That is too close to your word", given: "Someone already gave this hint", many: (n) => (n === 1 ? "Only one word" : `Only up to ${n} words`), chat: "That would give your word away" },
    chatHint: "Write something", send: "Send", empty: "Nobody has written yet", none: "no hint", away: "away", watches: "watching", you: "you", and: "and",
    soundOn: "Turn sound on", soundOff: "Turn sound off", offline: "Reconnecting", players: "Players", seconds: (n) => `${n} seconds left`,
  },
  de: {
    categories: {
      food: "Essen", drinks: "Getränke", animals: "Tiere", home: "Zu Hause", clothes: "Kleidung", places: "Orte", jobs: "Berufe", sport: "Sport",
      screen: "Filme, Serien, Spiele", people: "Personen und Figuren", brands: "Marken und Apps", nature: "Natur", travel: "Unterwegs", music: "Musik",
      life: "Feiern und Alltag", own: "Eigene Wörter",
    },
    round: (n, all) => `Runde ${n} von ${all}`, hintRound: (n, all) => `Hinweis ${n} von ${all}`,
    yourWord: "Dein Wort", imposter: "Du bist der Imposter", noCategory: "Für dich ohne Kategorie", watching: "Du schaust in dieser Runde zu",
    hide: "Verstecken", unhide: "Immer zeigen", hold: "Zum Ansehen halten", folded: "Dein Wort ist versteckt",
    read: "Lies dein Wort", readRules: {
      clueless: (n) => [n === 1 ? "Einer von euch ist der Imposter und kennt das Wort nicht." : `${n} von euch sind Imposter und kennen das Wort nicht.`, "Zeig mit deinem Hinweis, dass du es kennst, aber verrate es nicht."],
      undercover: (n) => [n === 1 ? "Einer von euch hat ein etwas anderes Wort. Vielleicht du!" : `${n} von euch haben ein etwas anderes Wort. Vielleicht auch du!`, "Gib Hinweise, die zu deinem Wort passen, und achte auf die, die nicht passen."],
      imposter: (n) => [n === 1 ? "Hör den anderen gut zu und tu so, als würdest du das Wort kennen." : `Es gibt ${n} Imposter. Tu so, als würdest du das Wort kennen.`, "Wenn sie dich erwischen, darfst du es noch erraten."],
      watching: () => ["Du bist mitten in der Runde gekommen. In der nächsten spielst du mit."],
    },
    ready: "Alles klar", yourTurn: "Du bist dran! Gib einen Hinweis", turn: (name) => `${name} überlegt sich einen Hinweis`,
    aloudTurn: "Du bist dran! Sag deinen Hinweis laut", aloudOther: (name) => `${name} sagt einen Hinweis`, done: "Fertig",
    give: "Abschicken", oneWord: "Ein Wort", words: (n) => `Bis zu ${n} Wörter`,
    talk: "Wer ist der Imposter? Redet darüber", toVote: "Bereit zum Abstimmen", waiting: (n, all) => `${n} von ${all} sind bereit`,
    vote: (n) => (n === 1 ? "Wer ist der Imposter? Wähl eine Person" : `Wer sind die Imposter? Wähl bis zu ${n}`), runoff: "Gleichstand! Stimmt noch einmal ab",
    sendVote: "Abstimmen", voted: "Du hast abgestimmt", votes: (n, all) => `${n} von ${all} haben abgestimmt`, voteFor: (name) => `Für ${name} stimmen`, votedFor: (names) => `Stimmen von ${names}`, choose: "Tipp jemanden an",
    out: (names, n) => `${names} ${n === 1 ? "wurde" : "wurden"} rausgewählt`, tie: "Gleichstand!", nobody: "Niemand wurde rausgewählt",
    guessMine: "Erwischt! Wie heißt das Wort?", guessYours: "Errate das geheime Wort", exposed: (names, n) => `${names} ${n === 1 ? "ist Imposter und darf" : "sind Imposter und dürfen"} das Wort erraten`, innocent: "Kein Imposter", guess: "Raten", guessed: "Dein Tipp ist abgegeben",
    was: (names, n) => `${names} ${n === 1 ? "war der Imposter" : "waren die Imposter"}`,
    escaped: "Nicht erwischt", caughtWrong: (text) => `Erwischt, und „${text}“ war falsch`, caughtRight: (text) => `Erwischt, aber „${text}“ war richtig!`, caughtSilent: "Erwischt und keine Ahnung gehabt",
    left: "Ein Imposter ist gegangen. Diese Runde gibt es keine Punkte", few: "Für diese Runde sind zu wenige übrig", secret: "Das Wort", result: "Auflösung", final: "Endstand", theirs: "Das Wort des Imposters",
    points: "Punkte", next: "Nächste Runde", toEnd: "Zum Ergebnis",
    wins: (names, n) => `${names} ${n === 1 ? "gewinnt" : "gewinnen"}!`, noWinner: "Niemand gewinnt", roomWins: (n) => `${n} ${n === 1 ? "Sieg" : "Siege"} in diesem Raum`,
    refused: { word: "Das ist zu nah an deinem Wort", given: "Den Hinweis gab es schon", many: (n) => (n === 1 ? "Nur ein Wort" : `Höchstens ${n} Wörter`), chat: "Damit würdest du dein Wort verraten" },
    chatHint: "Schreib etwas", send: "Senden", empty: "Noch hat niemand geschrieben", none: "kein Hinweis", away: "weg", watches: "schaut zu", you: "du", and: "und",
    soundOn: "Ton einschalten", soundOff: "Ton ausschalten", offline: "Verbinde neu", players: "Spieler", seconds: (n) => `Noch ${n} Sekunden`,
  },
};
let t = TEXT.en;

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
const CHECK = '<path d="m5 13 5 5L19 7"/>';

/** A character in the hat that only imposters wear. */
const disguised = (avatar) => {
  const face = el("span", "disguised", bust(avatar), drawing("0 0 200 120", `
    <path d="M52 74C50 34 60 12 76 12c10 0 16 8 24 8s14-8 24-8c16 0 26 22 24 62z" fill="#2f3540"/>
    <path d="M51 58q49 14 98 0l1 18q-50 14-100 0z" fill="#d23a22"/>
    <path d="M12 72c20 12 156 12 176 0 6 14-30 30-88 30S6 86 12 72z" fill="#1d2129"/>`));
  return face;
};

const socket = io({ path: "/imposter/socket.io", transports: ["websocket"] });
let state;
/** The server's clock minus ours. */
let ahead = 0;
let picked = [];
const player = (id) => state.players.find((one) => one.id === id);
const me = () => player(state.you);
const names = (ids) => {
  const list = ids.map((id) => player(id)?.name).filter(Boolean);
  return list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} ${t.and} ${list.at(-1)}`;
};
const mayGuess = () => state.phase === "guess" && state.exposed.includes(state.you) && !me().done;
const myTurn = () => state.phase === "hint" && state.turn === state.you;
const mayVote = () => state.phase === "vote" && me()?.plays && !state.mine;

// --- The slip of paper with the word ---
// Its front looks the same for everyone while it is folded, so neighbours cannot tell who the imposter is.
const HIDE = "imposter-hide";
const folded = () => Boolean(localStorage.getItem(HIDE));

function slip() {
  const { word, category, imposter, phase } = state;
  const plays = me()?.plays;
  const front = el("div", "front",
    el("small", "", plays ? (category ? t.categories[category] : t.noCategory) : ""),
    el("strong", imposter ? "long" : (word?.length ?? 99) > 14 ? "long" : "", plays ? (imposter ? t.imposter : word) : t.watching));
  const paper = el("div", "paper");
  if (!plays) return el("div", "slip", (paper.append(front), paper));
  if (folded()) {
    const look = el("button", "cover-up", t.hold);
    look.type = "button";
    const open = (on) => paper.classList.toggle("open", on);
    look.addEventListener("pointerdown", (event) => {
      open(true);
      look.setPointerCapture(event.pointerId);
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture", "blur", "keyup"]) look.addEventListener(event, () => open(false));
    look.addEventListener("keydown", (event) => {
      if (event.key === " " || event.key === "Enter") open(true);
    });
    look.addEventListener("contextmenu", (event) => event.preventDefault());
    paper.classList.add("folded");
    paper.append(front, look);
  } else paper.append(front);
  const flip = el("button", "link", folded() ? t.unhide : t.hide);
  flip.type = "button";
  flip.addEventListener("click", () => {
    folded() ? localStorage.removeItem(HIDE) : localStorage.setItem(HIDE, "1");
    slipKey = undefined;
    sheetKey = undefined;
    render();
    $(phase === "deal" ? "sheet" : "slip").querySelector(".slip .link")?.focus();
  });
  return el("div", "slip", paper, flip);
}
let slipKey;
/** Builds the slip only if something on it changed, so it stays open while someone holds it. */
function renderSlip() {
  const { word, category, imposter, phase, language, round } = state;
  const shown = !["deal", "reveal", "end"].includes(phase);
  $("slip").hidden = !shown;
  const key = JSON.stringify([shown, word, category, imposter, language, round, me()?.plays]);
  if (key === slipKey) return;
  slipKey = key;
  $("slip").replaceChildren(...(shown ? [slip()] : []));
}

// --- Players ---
const rows = new Map();
function buildRow(id) {
  const row = {
    face: el("span", "face"), name: el("b", "name"), note: el("small"), hints: el("ol", "hints"), pins: el("div", "pins"),
    order: el("span", "order"), check: el("span", "check", icon(CHECK)), pick: el("button", "pick-one"),
  };
  row.pick.type = "button";
  row.pick.addEventListener("click", () => {
    if (picked.includes(id)) picked = picked.filter((other) => other !== id);
    // With one to pick, another tap moves the choice.
    else picked = [...picked, id].slice(-state.picks);
    play("tick");
    render();
  });
  row.item = el("li", "", row.face, row.name, row.note, row.hints, row.pins, row.order, row.check, row.pick);
  return row;
}
function renderPlayers() {
  const { phase, players, candidates, votes, accused = [], tied = [], exposed, hintRound, turn } = state;
  for (const [id, row] of rows) {
    if (player(id)) continue;
    row.item.remove();
    rows.delete(id);
  }
  const list = $("players");
  list.setAttribute("aria-label", t.players);
  list.className = players.length > 12 ? "crowded" : "";
  list.classList.toggle("voting", mayVote());
  list.hidden = ["deal", "reveal", "end"].includes(phase);
  players.forEach((one, i) => {
    const { id, name, avatar, online, plays, hints, done, score } = one;
    if (!rows.has(id)) rows.set(id, buildRow(id));
    const row = rows.get(id);
    const shown = Boolean(exposed?.includes(id));
    if (row.avatar !== `${avatar}${shown}`) {
      row.avatar = `${avatar}${shown}`;
      row.face.replaceChildren(shown ? disguised(avatar) : bust(avatar));
    }
    setText(row.name, name);
    const notes = [id === state.you && t.you, !plays && t.watches, !online && t.away, score > 0 && `${score}`].filter(Boolean);
    setText(row.note, notes.join(", "));
    const said = hints.map((hint) => hint ?? "");
    if (turn === id && !state.aloud) said.push("...");
    const key = JSON.stringify([said, state.aloud, state.language]);
    if (row.said !== key) {
      row.said = key;
      row.hints.replaceChildren(...(state.aloud ? [] : said.map((hint) => {
        const line = el("li", hint === "..." ? "thinking" : hint ? "" : "none", hint || t.none);
        return line;
      })));
    }
    const voters = players.filter((other) => votes?.[other.id]?.includes(id));
    const pins = voters.map((other) => other.id).join();
    if (row.voters !== pins) {
      row.voters = pins;
      row.pins.replaceChildren(...voters.map((other, n) => {
        const pin = el("span", "pin", bust(other.avatar));
        pin.title = other.name;
        pin.style.animationDelay = `${n * 180}ms`;
        return pin;
      }));
      row.pins.classList.toggle("heap", voters.length > 6);
      row.pins.setAttribute("role", "img");
      row.pins.setAttribute("aria-label", pins ? t.votedFor(names(voters.map((other) => other.id))) : "");
    }
    setText(row.order, i + 1);
    row.order.hidden = !plays || phase !== "hint";
    row.check.hidden = !(phase === "hint" ? plays && hints.length >= hintRound : done);
    const open = mayVote() && candidates.includes(id) && id !== state.you;
    row.pick.hidden = !open;
    row.pick.setAttribute("aria-label", t.voteFor(name));
    row.pick.setAttribute("aria-pressed", picked.includes(id));
    const { classList } = row.item;
    classList.toggle("you", id === state.you);
    classList.toggle("gone", !online || !plays);
    classList.toggle("turn", turn === id);
    classList.toggle("picked", phase === "vote" && (state.mine ?? picked).includes(id));
    classList.toggle("dim", (phase === "vote" && !candidates.includes(id)) || (phase === "guess" && !shown));
    classList.toggle("accused", phase === "tally" && accused.includes(id));
    classList.toggle("tied", phase === "tally" && tied.includes(id));
    if (list.children[i] !== row.item) list.insertBefore(row.item, list.children[i] ?? null);
  });
  place();
}
/** Finds the number of columns that leaves the most room for the faces, so that the table is always filled. */
function place() {
  const list = $("players");
  if (!state || list.hidden) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const small = matchMedia("(max-width: 860px)").matches;
  // On phones the chat takes half of the table while people talk, so cards lie down there.
  if (small && state.phase === "talk") {
    list.style.setProperty("--face", `${2.6 * rem}px`);
    return list.style.setProperty("--columns", 2);
  }
  const gap = (small || list.className.includes("crowded") ? 0.5 : 1) * rem;
  // Everything in a card besides the face: name, note, hints, and later the votes
  const rest = ((small ? 7.2 : 8.4) + (state.phase === "hint" ? 0 : small ? 2 : 3.2)) * rem;
  const least = (state.players.length > 12 ? 3 : 4) * rem;
  const narrowest = (small ? 6.4 : 9) * rem;
  const width = $("table").clientWidth - (small ? 1.4 : 2.8) * rem;
  const height = $("table").clientHeight - (small ? 1.2 : 2.4) * rem;
  const count = state.players.length;
  let best = { face: 0, columns: 1 };
  for (let columns = 1; columns <= count; columns++) {
    const lines = Math.ceil(count / columns);
    const wide = (width - gap * (columns - 1)) / columns;
    if (columns > 1 && wide < narrowest) break;
    const face = Math.min(wide * 0.68, (height - gap * (lines - 1)) / lines - rest, 17 * rem);
    // If nothing fits, the table scrolls: as many as have room next to each other
    if (face > best.face || (best.face < least && face < least)) best = { face, columns };
  }
  list.style.setProperty("--face", `${Math.max(least, best.face)}px`);
  list.style.setProperty("--columns", best.columns);
}
new ResizeObserver(place).observe($("table"));

// --- The sheet in front of the table: word, result and winners ---
const board = (points = {}) => {
  const ranked = [...state.players].sort((a, b) => b.score - a.score);
  return el("ul", "board", ...ranked.map(({ id, name, avatar, score }) =>
    el("li", id === state.you ? "you" : "", el("span", "mini", bust(avatar)), el("span", "who", name), el("span", "plus", points[id] ? `+${points[id]}` : ""), el("b", "", String(score)))));
};
const card = (title, word) => el("div", "word-card", el("small", "", title), el("strong", word.length > 14 ? "long" : "", word));

function sheet() {
  const { phase, mode, imposters, imposter, result, winners, round, rounds } = state;
  if (phase === "deal") {
    // While the word is hidden, the rules may not tell neighbours who the imposter is either.
    const kind = !me()?.plays ? "watching" : imposter && !folded() ? "imposter" : mode;
    return [el("div", "center deal", slip(), ...t.readRules[kind](imposters).map((text) => el("p", "", text)))];
  }
  if (phase === "reveal") {
    const outcome = ({ caught, guess }) => (result.reason !== "vote" ? "" : !caught ? t.escaped : guess ? (guess.right ? t.caughtRight : t.caughtWrong)(guess.text) : t.caughtSilent);
    const list = result.imposters.map(({ name }) => name);
    const joined = list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} ${t.and} ${list.at(-1)}`;
    return [
      el("div", "center",
        el("div", "portraits", ...result.imposters.map((one) => el("figure", "", disguised(one.avatar), el("figcaption", "", outcome(one))))),
        el("h2", "", t.was(joined, list.length)),
        ...(result.reason === "vote" ? [] : [el("p", "", t[result.reason])]),
        el("div", "words", card(t.secret, result.word), ...(result.similar === undefined ? [] : [card(t.theirs, result.similar)]))),
      el("div", "scores", el("h3", "", `${t.points}, ${t.round(round, rounds)}`), board(result.points)),
    ];
  }
  const best = state.players.filter(({ id }) => winners.includes(id));
  return [
    el("div", "center",
      el("div", "portraits", ...best.map(({ avatar, wins }) => el("figure", "", bust(avatar), el("figcaption", "", t.roomWins(wins))))),
      el("h2", "", best.length ? t.wins(names(winners), best.length) : t.noWinner)),
    el("div", "scores", el("h3", "", t.points), board()),
  ];
}
let sheetKey;
function renderSheet() {
  const { phase, round, players, language, word, category, imposter } = state;
  const shown = ["deal", "reveal", "end"].includes(phase);
  $("sheet").hidden = !shown;
  $("sheet").className = phase;
  if (!shown) return void (sheetKey = undefined);
  const key = JSON.stringify([phase, round, language, word, category, imposter, me()?.plays, phase === "deal" ? 0 : players.map(({ id, name, avatar }) => [id, name, avatar])]);
  if (key === sheetKey) return;
  sheetKey = key;
  $("sheet").replaceChildren(...sheet());
}

// --- What there is to do ---
function task() {
  const { phase, turn, aloud, picks, runoff, accused, tied, exposed } = state;
  if (phase === "deal") return me()?.plays ? t.read : t.watching;
  if (phase === "hint") return myTurn() ? (aloud ? t.aloudTurn : t.yourTurn) : (aloud ? t.aloudOther : t.turn)(player(turn)?.name ?? "");
  if (phase === "talk") return t.talk;
  if (phase === "vote") return runoff ? t.runoff : t.vote(picks);
  if (phase === "tally") {
    const out = accused.length && t.out(names(accused), accused.length);
    return [out, tied.length && t.tie].filter(Boolean).join(". ") || t.nobody;
  }
  if (phase === "guess") return exposed.includes(state.you) ? t.guessMine : t.exposed(names(exposed), exposed.length);
  return phase === "reveal" ? t.result : t.final;
}
let refusal = "";
function renderBar() {
  const { phase, players, hintWords, picks, round, rounds, aloud } = state;
  const plays = me()?.plays;
  const active = players.filter((one) => one.plays);
  const typing = (myTurn() && !aloud) || mayGuess();
  $("answer").hidden = !typing;
  setText($("give"), phase === "guess" ? t.guess : t.give);
  $("text").placeholder = phase === "guess" ? t.guessYours : hintWords === 1 ? t.oneWord : t.words(hintWords);
  $("text").maxLength = phase === "guess" ? 60 : 30;

  const label = phase === "deal" && plays && !me().done ? t.ready
    : myTurn() && aloud ? t.done
    : phase === "talk" && plays && !me().done ? t.toVote
    : mayVote() ? t.sendVote
    : phase === "reveal" && !me().done ? (round < rounds && players.length > 2 ? t.next : t.toEnd) : "";
  $("act").hidden = !label;
  if (label) setText($("act"), label);
  $("act").disabled = mayVote() && !picked.length;

  const count = (list) => list.filter((one) => one.done).length;
  const info = refusal ? refusal
    : phase === "deal" || phase === "talk" ? (count(active) ? t.waiting(count(active), active.length) : "")
    : phase === "reveal" ? (count(players) ? t.waiting(count(players), players.length) : "")
    : phase === "vote" ? (mayVote() && !picked.length ? t.choose : `${state.mine ? `${t.voted}. ` : ""}${t.votes(count(active), active.length)}`)
    : phase === "guess" && state.exposed.includes(state.you) && me().done ? t.guessed : "";
  setText($("note"), info);
  $("note").classList.toggle("error", Boolean(refusal));
  $("bar").hidden = !typing && !label && !info;
}
$("answer").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (text) socket.emit(state.phase === "guess" ? "guess" : "hint", text);
});
$("text").addEventListener("input", () => refuse(""));
$("act").addEventListener("click", () => {
  if (state.phase === "vote") socket.emit("vote", picked);
  else socket.emit(state.phase === "hint" ? "done" : "ready");
});
function refuse(text) {
  if (refusal === text) return;
  refusal = text;
  if (state) renderBar();
}
let refusalTimer;
socket.on("refused", ({ reason }) => {
  const text = reason === "many" ? t.refused.many(state.hintWords) : t.refused[reason];
  play("wrong");
  refuse(text);
  clearTimeout(refusalTimer);
  refusalTimer = setTimeout(() => refuse(""), 5000);
  if (reason === "chat") return void ($("line").value ||= lastLine);
  $("text").select(); // The next letter replaces it
});

// --- Chat ---
let lastLine = "";
const line = ({ id, name, avatar, text }) =>
  el("li", id === state?.you ? "you" : "", el("span", "mini", bust(avatar)), el("p", "", el("b", "", name), " ", text));
function addLines(lines) {
  const list = $("lines");
  const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  list.append(...lines.map(line));
  while (list.children.length > 80) list.firstChild.remove();
  if (atEnd) list.scrollTop = list.scrollHeight;
}
socket.on("chats", (lines) => {
  $("lines").replaceChildren();
  addLines(lines);
  $("lines").scrollTop = $("lines").scrollHeight;
});
socket.on("chat", (lines) => {
  addLines(lines);
  if (lines.some(({ id }) => id !== state.you)) play("knock");
});
$("say").addEventListener("submit", (event) => {
  event.preventDefault();
  lastLine = $("line").value.trim();
  if (lastLine) socket.emit("chat", lastLine);
  $("line").value = "";
});

// --- Time ---
let lastSecond;
function renderClock() {
  if (!state) return;
  const { phase, endsAt } = state;
  const left = Math.max(0, Math.ceil((endsAt - Date.now() - ahead) / 1000));
  $("clock").hidden = phase === "tally" || phase === "end";
  if (left === lastSecond) return;
  lastSecond = left;
  setText($("clock"), left);
  $("clock").setAttribute("aria-label", t.seconds(left));
  $("clock").classList.toggle("late", left <= 5);
  if (left > 0 && left <= 5 && (myTurn() || mayVote() || mayGuess())) play("tick");
}
setInterval(renderClock, 200);

// --- Everything ---
function render() {
  const { phase, round, rounds, hintRound, hintRounds, aloud, language } = state;
  document.documentElement.lang = language;
  document.body.dataset.phase = phase;
  setText($("round"), [t.round(round, rounds), phase === "hint" && hintRounds > 1 && t.hintRound(hintRound, hintRounds)].filter(Boolean).join(", "));
  setText($("task"), task());
  document.body.classList.toggle("mine", myTurn() || mayGuess());
  // Out loud nobody needs the chat. While someone guesses, it would only help them.
  $("chat").hidden = aloud || !["talk", "vote", "tally", "reveal"].includes(phase);
  document.body.classList.toggle("chatting", !$("chat").hidden);
  $("line").placeholder = t.chatHint;
  $("line").setAttribute("aria-label", t.chatHint);
  $("lines").dataset.empty = t.empty;
  setText($("send"), t.send);
  renderSlip();
  renderPlayers();
  renderSheet();
  renderBar();
  renderClock();
}
socket.on("state", (next) => {
  const old = state;
  state = next;
  ahead = state.now - Date.now();
  t = TEXT[state.language];
  const { phase, turn, players } = state;
  const step = (one) => one && `${one.round} ${one.phase} ${one.turn} ${one.hintRound} ${one.runoff}`;
  const moved = step(old) !== step(state);
  if (moved) {
    picked = [];
    refusal = "";
    lastSecond = undefined;
  }
  picked = picked.filter((id) => state.candidates.includes(id));
  render();
  if (old?.language !== state.language) renderSound();
  if (!moved) return;
  if (myTurn() || mayGuess()) {
    $("text").value = "";
    if (!$("answer").hidden) $("text").focus();
    else $("act").focus();
  }
  if (turn) rows.get(turn)?.item.scrollIntoView({ block: "nearest" });
  $("lines").scrollTop = $("lines").scrollHeight;
  if (!old) return;
  const { result, winners } = state;
  if (myTurn() || phase === "deal") play("start");
  else if (phase === "hint") play("pass");
  else if (phase === "vote") play("start");
  else if (phase === "tally") players.some((one) => state.votes[one.id]) && play("knock");
  else if (phase === "guess") play("over");
  else if (phase === "reveal") play(result.points[state.you] ? "good" : "over");
  else if (phase === "end" && winners.length) play("win");
});

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
  $("sound").title = soundOn() ? t.soundOff : t.soundOn;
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
  offline = setTimeout(() => setText($("connection"), t.offline), 1500);
});
socket.on("connect_error", () => {
  // A refused connection usually means the login has run out. Reloading the room shows the sign-in page.
  if (++failures === 2) fetch("/api/me").then((res) => res.status === 401 && parent.location.reload(), () => {});
});
