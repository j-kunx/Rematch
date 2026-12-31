import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
import { io } from "./socket.io.js";
import { play, soundOn, toggleSound } from "./sounds.js";

// Everything the page says. The lobby's language decides which one is used.
const TEXT = {
  en: {
    round: (n, of) => `Round ${n} of ${of}`, last: "The last round", worth: (n) => `${n} points for all votes`, gold: (n) => `${n} points for gold from everyone`,
    title: (n) => `Round ${n}`,
    rules: (two) => [
      `You get ${two ? "two prompts" : "a prompt"}. Write the funniest answer you can think of.`,
      "Someone else gets the same prompt. Then everyone votes for one of the two answers.",
    ],
    times: { 2: "Everything counts double now.", 3: "Everything counts three times now." },
    finalRules: ["Everyone gets the same prompt.", "Then you give gold, silver and bronze to the best answers."],
    task: (n, of) => (of > 1 ? `Prompt ${n} of ${of}` : "Your prompt"), answer: "Your answer", send: "Send",
    stock: "Give me one", half: "for half the points",
    done: "All sent!", waiting: "Waiting for the others", late: "You are in from the next round", lateMore: "You can already vote on what the others are writing.",
    duel: (n, of) => `Prompt ${n} of ${of}`, pick: "Which one is funnier?", picked: "You can still change your mind", mine: "One of these is yours, so you cannot vote", ready: "Get ready to vote",
    votes: (n) => (n === 1 ? "1 vote" : `${n} votes`),
    yours: "Yours", stockNote: "Ready-made, half the points", missed: "Too slow, so this one is ours",
    sweep: "Every single vote!", jinx: "Jinx!", jinxMore: "Both wrote the same, so nobody gets points", noVotes: "Nobody voted",
    medals: ["gold", "silver", "bronze"], give: (medal) => `Who gets your ${medal}?`, given: "All given. Tap an answer to take its medal back", medalCount: (n, medal) => `${n} ${medal}`, sent: (n) => (n === 1 ? "1 person is done" : `${n} people are done`),
    podium: "And the medals go to", scores: "Scores", wins: (names) => (names.length === 1 ? `${names[0]} wins!` : `${names.join(" and ")} win!`), nobody: "Nobody wins",
    best: "Best answer", blank: "blank",
    soundOn: "Turn sound on", soundOff: "Turn sound off", offline: "Reconnecting",
  },
  de: {
    round: (n, of) => `Runde ${n} von ${of}`, last: "Die letzte Runde", worth: (n) => `${n} Punkte für alle Stimmen`, gold: (n) => `${n} Punkte für Gold von allen`,
    title: (n) => `Runde ${n}`,
    rules: (two) => [
      `Du bekommst ${two ? "zwei Vorlagen" : "eine Vorlage"}. Schreib das Lustigste, was dir einfällt.`,
      "Jemand anderes bekommt dieselbe Vorlage. Dann stimmen alle für eine der beiden Antworten.",
    ],
    times: { 2: "Ab jetzt zählt alles doppelt.", 3: "Ab jetzt zählt alles dreifach." },
    finalRules: ["Alle bekommen dieselbe Vorlage.", "Dann vergebt ihr Gold, Silber und Bronze für die besten Antworten."],
    task: (n, of) => (of > 1 ? `Vorlage ${n} von ${of}` : "Deine Vorlage"), answer: "Deine Antwort", send: "Abschicken",
    stock: "Gib mir eine", half: "für halbe Punkte",
    done: "Alles abgeschickt!", waiting: "Warten auf die anderen", late: "Ab der nächsten Runde bist du dabei", lateMore: "Über die Antworten der anderen kannst du schon abstimmen.",
    duel: (n, of) => `Vorlage ${n} von ${of}`, pick: "Was ist lustiger?", picked: "Du kannst dich noch umentscheiden", mine: "Eine davon ist deine, also darfst du nicht abstimmen", ready: "Gleich wird abgestimmt",
    votes: (n) => (n === 1 ? "1 Stimme" : `${n} Stimmen`),
    yours: "Deine", stockNote: "Fertige Antwort, halbe Punkte", missed: "Zu langsam, darum ist die von uns",
    sweep: "Alle Stimmen!", jinx: "Zwei Dumme, ein Gedanke!", jinxMore: "Beide haben dasselbe geschrieben, also gibt es keine Punkte", noVotes: "Niemand hat abgestimmt",
    medals: ["Gold", "Silber", "Bronze"], give: (medal) => `Wer bekommt dein${medal === "Bronze" ? "e" : ""} ${medal}?`, given: "Alle vergeben. Tipp eine Antwort an, um ihre Medaille zurückzunehmen", medalCount: (n, medal) => `${n}-mal ${medal}`, sent: (n) => (n === 1 ? "1 Person ist fertig" : `${n} Leute sind fertig`),
    podium: "Und die Medaillen gehen an", scores: "Punktestand", wins: (names) => (names.length === 1 ? `${names[0]} gewinnt!` : `${names.join(" und ")} gewinnen!`), nobody: "Niemand gewinnt",
    best: "Beste Antwort", blank: "Lücke",
    soundOn: "Ton einschalten", soundOff: "Ton ausschalten", offline: "Verbinde neu",
  },
};
let t = TEXT.en;
const MAX_ANSWER = 60;

const $ = (id) => document.getElementById(id);
const el = (tag, className, ...children) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
};
const button = (className, action, ...children) => {
  const element = el("button", className, ...children);
  element.type = "button";
  element.addEventListener("click", action);
  return element;
};
const setText = (element, text) => {
  if (element.textContent !== String(text)) element.textContent = text;
};
const number = (n) => n.toLocaleString(state.language);
const LOUD = '<path d="M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>';
const MUTE = '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>';
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// The curtain's lower edge, as wide as the page
const curtain = drawing("0 0 1 1", `<defs><pattern id="folds" width="88" height="34" patternUnits="userSpaceOnUse">
  <path d="M0 0h44v16a22 17 0 0 1-44 0z" fill="#ad4d14"/><path d="M44 0h44v16a22 17 0 0 1-44 0z" fill="#7d340a"/></pattern></defs><rect width="100%" height="34" fill="url(#folds)"/>`);
curtain.removeAttribute("viewBox");
$("curtain").append(curtain);

const MEDAL_COLORS = [["#ffd23f", "#7a5200"], ["#d5dae3", "#525a69"], ["#e39a63", "#6d3410"]];
const medal = (place) => {
  const [color, edge] = MEDAL_COLORS[place];
  const picture = drawing("0 0 40 40", `<circle cx="20" cy="20" r="17" fill="${color}" stroke="${edge}" stroke-width="3"/><text x="20" y="28" fill="${edge}" text-anchor="middle" font-family="Bagel" font-size="22">${place + 1}</text>`);
  picture.setAttribute("class", "medal");
  return picture;
};

/** A prompt with its blanks drawn as lines. */
function prompt(text) {
  const parts = text.split("___").flatMap((part, i) => {
    if (!i) return [part];
    const blank = el("span", "blank");
    blank.setAttribute("role", "img");
    blank.setAttribute("aria-label", t.blank);
    return [blank, part];
  });
  return el("p", "prompt", ...parts);
}
const face = (person) => {
  const element = el("span", "mug", bust(person.avatar));
  element.title = person.name;
  return element;
};

const socket = io({ path: "/punchline/socket.io", transports: ["websocket"] });
let state;

// --- Scenes. Each is made once, and the function it returns changes it with every new state. ---
let scene;
let timers = [];
const later = (ms, action) => timers.push(setTimeout(action, calm.matches ? 0 : ms));
const slam = () => {
  play("fold");
  play("putt");
};

function introScene() {
  const { round, final, worth, two } = state;
  const lines = final ? t.finalRules : round === 1 ? t.rules(two) : [t.times[round]];
  $("stage").append(el("div", "intro-card",
    el("h1", "", final ? t.last : t.title(round)),
    ...lines.map((line) => el("p", "", line)),
    el("p", "worth", (final ? t.gold : t.worth)(number(worth)))));
  play("start");
}

function writeScene() {
  const box = el("div", "write");
  const people = el("ul", "people-row");
  people.setAttribute("aria-live", "off");
  $("stage").append(box, people);
  let shown;
  let draftTimer;
  return () => {
    const { tasks } = state;
    const at = tasks.findIndex((task) => task.answer === null);
    const key = tasks.length ? at : "late";
    if (shown !== key) {
      shown = key;
      clearTimeout(draftTimer);
      if (key === "late") box.replaceChildren(el("h1", "", t.late), el("p", "", t.lateMore));
      else if (at < 0) box.replaceChildren(el("h1", "", t.done), el("p", "", t.waiting));
      else {
        const task = tasks[at];
        const input = el("textarea");
        Object.assign(input, { maxLength: MAX_ANSWER, rows: 2, value: task.draft, placeholder: t.answer, autocomplete: "off", enterKeyHint: "send" });
        for (const [name, value] of Object.entries({ "aria-label": t.answer, "data-1p-ignore": "", "data-lpignore": "true", "data-bwignore": "", "data-form-type": "other" })) input.setAttribute(name, value);
        const left = el("span", "letters");
        left.setAttribute("aria-hidden", "true");
        const count = () => setText(left, MAX_ANSWER - input.value.length);
        count();
        const send = () => {
          clearTimeout(draftTimer);
          if (input.value.trim()) socket.emit("answer", at, input.value);
          else input.focus();
        };
        input.addEventListener("input", () => {
          count();
          clearTimeout(draftTimer);
          // Counts if the time runs out
          draftTimer = setTimeout(() => socket.emit("draft", at, input.value), 200);
        });
        input.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" || event.isComposing) return;
          event.preventDefault();
          send();
        });
        box.replaceChildren(
          el("p", "step", t.task(at + 1, tasks.length)),
          prompt(task.prompt),
          el("div", "paper", input, left),
          el("div", "actions",
            button("btn go", send, t.send),
            button("btn stock", () => {
              clearTimeout(draftTimer);
              socket.emit("stock", at);
            }, t.stock, el("small", "", t.half))));
        input.focus({ preventScroll: true });
        input.setSelectionRange(input.value.length, input.value.length);
      }
    }
    const writers = state.players.filter((player) => player.done !== undefined);
    const now = JSON.stringify(writers.map(({ id, name, avatar, done, online }) => [id, name, avatar, done, online]));
    if (people.dataset.now === now) return;
    people.dataset.now = now;
    people.replaceChildren(...writers.map((player) =>
      el("li", `${player.done ? "done" : ""} ${player.online ? "" : "away"}`, face(player), el("span", "who", player.name))));
  };
}

function duelScene() {
  const { duel } = state;
  const cards = duel.answers.map((text, side) => {
    const card = button("card", () => state.phase === "vote" && socket.emit("vote", side), el("span", "answer", text));
    const below = el("div", "below");
    return { card, below, half: el("div", `half side${side}`, card, below) };
  });
  const status = el("p", "status");
  const halves = el("div", "halves", ...cards.map(({ half }) => half));
  const box = el("div", `duel ${state.phase === "show" ? "arrive" : ""}`, el("p", "step", t.duel(duel.number, duel.of)), prompt(duel.prompt), status, halves);
  $("stage").append(box);
  if (state.phase === "show") {
    later(1500, slam);
    later(2700, slam);
  }
  let revealed = false;
  return () => {
    const { phase } = state;
    const { yours, vote, votes, sides, jinx } = state.duel;
    if (phase !== "show") box.classList.remove("arrive");
    box.classList.toggle("open", phase === "vote" && yours === null);
    cards.forEach(({ card }, side) => {
      card.disabled = phase !== "vote" || yours !== null;
      card.setAttribute("aria-pressed", vote === side);
    });
    if (phase !== "reveal") {
      if (yours !== null && !cards[yours].below.firstChild) cards[yours].below.append(el("p", "tag", t.yours));
      const text = yours !== null ? t.mine : phase === "show" ? t.ready : vote === null ? t.pick : t.picked;
      setText(status, votes ? `${text} (${t.votes(votes)})` : text);
      return;
    }
    if (revealed) return;
    revealed = true;
    box.classList.add("revealed");
    $("stage").classList.remove("still");
    // First the votes come in, then the authors and points
    const most = Math.max(...sides.map(({ voters }) => voters.length));
    const gap = Math.min(260, 1700 / Math.max(1, most));
    const authorsAt = jinx ? 900 : 700 + most * gap;
    cards.forEach(({ card, below }, side) => {
      const { author, kind, voters, points, sweep } = sides[side];
      if (voters.length < sides[1 - side].voters.length) {
        card.style.transitionDelay = `${authorsAt}ms`;
        card.classList.add("lost");
      }
      const row = el("ul", `voters ${voters.length > 6 ? "small" : ""}`, ...voters.map((voter, i) => {
        const item = el("li", "", face(voter), el("span", "who", voter.name));
        item.style.animationDelay = `${300 + i * gap}ms`;
        later(300 + i * gap, () => play("knock"));
        return item;
      }));
      const by = el("div", "by", face(author), el("div", "", el("b", "", author.name),
        kind === "missed" ? el("small", "", t.missed) : el("span", "points", `+${number(points)}`),
        ...(kind === "stock" ? [el("small", "", t.stockNote)] : []), ...(sweep ? [el("strong", "sweep", t.sweep)] : [])));
      by.style.animationDelay = `${authorsAt}ms`;
      const votesLabel = el("small", "tally", t.votes(voters.length));
      votesLabel.style.animationDelay = `${authorsAt}ms`;
      below.replaceChildren(by, ...(voters.length ? [votesLabel, row] : []));
    });
    if (jinx) {
      halves.append(el("strong", "jinx", t.jinx));
      play("bang");
    } else later(authorsAt, () => play(sides.some(({ sweep }) => sweep) ? "good" : "right"));
    setText(status, jinx ? t.jinxMore : votes ? "" : t.noVotes);
  };
}

function medalsScene() {
  const { finale } = state;
  let picks = [...finale.picks];
  const status = el("p", "status");
  const cards = finale.answers.map((text, i) => {
    const slot = el("span", "slot");
    const card = button("card", () => {
      if (picks.includes(i)) picks = picks.filter((pick) => pick !== i);
      else if (picks.length < state.finale.medals) picks = [...picks, i];
      else return;
      socket.emit("medals", picks);
      play("pass");
      update();
    }, slot, el("span", "answer", text));
    if (i === finale.yours) {
      card.disabled = true;
      card.append(el("small", "", t.yours));
    }
    return { card, slot };
  });
  const box = el("div", `choices ${cards.length > 8 ? "many" : ""}`, ...cards.map(({ card }) => card));
  $("stage").append(el("div", "finale", prompt(finale.prompt), status, box));
  slam();
  function update() {
    const { medals, votes } = state.finale;
    const full = picks.length >= medals;
    cards.forEach(({ card, slot }, i) => {
      const place = picks.indexOf(i);
      card.setAttribute("aria-pressed", place >= 0);
      card.classList.toggle("spare", full && place < 0);
      if (slot.dataset.place === String(place)) return;
      slot.dataset.place = place;
      slot.replaceChildren(...(place < 0 ? [] : [medal(place)]));
    });
    const text = full ? t.given : t.give(t.medals[picks.length]);
    setText(status, votes ? `${text} (${t.sent(votes)})` : text);
  }
  return update;
}

function podiumScene() {
  const { places } = state.finale;
  const counts = (place) => el("span", "counts", ...place.medals.flatMap((n, i) => {
    if (!n) return [];
    const count = el("span", "count", medal(i), String(n));
    count.setAttribute("role", "img");
    count.setAttribute("aria-label", t.medalCount(n, t.medals[i]));
    return [count];
  }));
  const row = (place) => el("li", "", el("div", "card", el("span", "answer", place.text)),
    el("div", "by", face(place.author), el("div", "", el("b", "", place.author.name), el("span", "points", `+${number(place.points)}`), ...(place.stock ? [el("small", "", t.stockNote)] : [])), counts(place)));
  // From the third to the first
  const best = places.slice(0, 3).map((place, i, { length }) => {
    const item = row(place);
    const at = 600 + (length - 1 - i) * 1900;
    item.style.animationDelay = `${at}ms`;
    later(at, () => (i ? slam() : play("win")));
    return item;
  });
  const rest = el("ol", "rest", ...places.slice(3).map(row));
  rest.style.animationDelay = `${600 + best.length * 1900}ms`;
  $("stage").append(el("div", "podium", prompt(state.finale.prompt), el("p", "status", t.podium), el("ol", "best", ...best), ...(places.length > 3 ? [rest] : [])));
}

/** Everyone with their place, from first to last. */
function ranking(score) {
  const list = [...state.players].sort((a, b) => score(b) - score(a));
  return list.map((player) => [player, 1 + list.filter((other) => score(other) > score(player)).length]);
}
const scoreRow = (player, place, points, gain) =>
  el("li", player.id === state.you ? "you" : "", el("span", "rank", String(place)), face(player), el("span", "who", player.name),
    ...(gain ? [el("span", "gain", `+${number(gain)}`)] : []), el("b", "sum", number(points)));
/** Fills its columns from top to bottom, two on wide screens and more for many people. */
const board = (rows) => {
  const list = el("ol", `board ${rows.length <= 10 ? "large" : ""}`, ...rows);
  list.style.setProperty("--two", Math.ceil(rows.length / 2));
  list.style.setProperty("--three", Math.ceil(rows.length / (rows.length > 12 ? 3 : 2)));
  return list;
};

function scoresScene() {
  // The old order first. Then everyone moves to their new place.
  const old = ({ score, gain }) => score - gain;
  const rows = new Map(ranking(old).map(([player, place]) => [player.id, scoreRow(player, place, old(player), player.gain)]));
  const list = board([...rows.values()]);
  $("stage").append(el("div", "scores", el("h1", "", t.scores), list));
  later(1500, () => {
    const from = new Map([...rows].map(([id, row]) => [id, row.getBoundingClientRect()]));
    for (const [{ id, score }, place] of ranking((player) => player.score)) {
      const row = rows.get(id);
      if (!row) continue; // Came a moment ago
      setText(row.querySelector(".rank"), place);
      setText(row.querySelector(".sum"), number(score));
      list.append(row);
    }
    play("cup");
    if (calm.matches) return;
    for (const [id, row] of rows) {
      const [was, is] = [from.get(id), row.getBoundingClientRect()];
      const [x, y] = [was.left - is.left, was.top - is.top];
      if (x || y) row.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], { duration: 700, easing: "cubic-bezier(.3, 1.2, .6, 1)" });
    }
  });
}

function endScene() {
  const { winners, best, players } = state;
  const people = players.filter((player) => winners.includes(player.id));
  const answers = best.filter(Boolean).slice(0, 2);
  $("stage").append(el("div", "end",
    el("div", "champion",
      el("div", "portraits", ...people.slice(0, 4).map(face)),
      el("h1", "", people.length ? t.wins(people.map(({ name }) => name)) : t.nobody),
      ...(answers.length ? [el("p", "status", t.best), ...answers.map((answer) => el("div", "quote", prompt(answer.prompt), el("div", "card", el("span", "answer", answer.text))))] : [])),
    board(ranking(({ score }) => score).map(([player, place]) => scoreRow(player, place, player.score)))));
  play("win");
}

const SCENES = {
  intro: introScene, write: writeScene, show: duelScene, vote: duelScene, reveal: duelScene,
  medals: medalsScene, podium: podiumScene, scores: scoresScene, end: endScene,
};

// --- The clock ---
let until = 0;
let lastSecond;
function renderClock() {
  if (!state) return;
  const running = ["write", "vote", "medals"].includes(state.phase);
  $("clock").hidden = !running;
  if (!running) return;
  const seconds = Math.max(0, Math.ceil((until - performance.now()) / 1000));
  if (seconds === lastSecond) return;
  lastSecond = seconds;
  setText($("clock"), seconds);
  $("clock").classList.toggle("late", seconds <= 5);
  if (seconds && seconds <= 5) play("tick");
}
setInterval(renderClock, 100);

function renderSound() {
  const label = soundOn() ? t.soundOff : t.soundOn;
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
  $("sound").title = label;
  $("sound").setAttribute("aria-label", label);
}
$("sound").addEventListener("click", () => {
  toggleSound();
  renderSound();
});
renderSound();

socket.on("state", (next) => {
  state = next;
  const { language, phase, round, rounds, final, duel, left, total } = state;
  if (t !== TEXT[language]) {
    t = TEXT[language];
    document.documentElement.lang = language;
    renderSound();
  }
  until = performance.now() + left;
  // The three parts of a duel are one scene
  const name = duel ? `duel ${round} ${duel.number}` : `${phase} ${round}`;
  if (scene?.name !== name) {
    timers.forEach(clearTimeout);
    timers = [];
    $("stage").replaceChildren();
    $("stage").scrollTop = 0;
    // For someone who came in later nothing has to arrive any more
    $("stage").classList.toggle("still", left < total - 1500);
    scene = { name };
    scene.update = SCENES[phase]();
  }
  scene.update?.();
  setText($("round"), final ? t.last : t.round(round, rounds));
  renderClock();
});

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
