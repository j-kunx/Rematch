import { BURNING, BOMB, BOOTS, DIRS, FLAME, FLAMES, FLOOR, GLOVE, KICK, NO_BOMBS, REMOTE, SKULL, speedOf, spiral, step, TICK, TILE, tileOf, WALL, wayOf } from "./blast-rules.js";
import { COLORS, CURSES, itemPicture, Painter, TEAM_COLORS } from "./blast-draw.js";
import { boom } from "./blast-sounds.js";
import { bust } from "./character.js";
import { drawing, icon } from "./drawing.js";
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
const TEAM_NAMES = ["Red", "Blue", "Yellow", "Green"];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(pointer: coarse)").matches;
const painter = new Painter($("view"), calm);

const socket = io({ path: "/blast/socket.io", transports: ["websocket"] });
let state;
/** The arena as this page knows it. Made anew from every "state" event and changed by "tick" events. */
let world;
let me = -1; // Your place in world.actors
const personOf = (id) => state.people.find((person) => person.id === id);
const colorOf = (person) => (person ? (person.team === null ? COLORS[person.color] : TEAM_COLORS[person.team]) : "#8d929f");
const nameOf = (who) => personOf(world.actors[who]?.id)?.name ?? "Somebody";
const running = () => state?.phase === "play" || state?.phase === "over";

// --- The server's clock. Others are shown a little late, so that they move smoothly on a shaky connection. ---
let offset; // Server time minus page time, by the quickest message
let shake = 0; // How much later messages can come
function listen(tick) {
  const sample = tick * TICK - performance.now();
  if (offset === undefined || Math.abs(sample - offset) > 1000) {
    offset = sample;
    shake = 0;
    return;
  }
  shake = Math.max(offset - sample, shake * 0.985);
  offset = Math.max(sample, offset - 0.2);
}
const serverTime = (now) => now + (offset ?? 0);
const delay = () => Math.min(250, 70 + shake);

// --- Your own player moves at once. The server's word comes later and corrects it. ---
let seq = 0;
let base = { x: 0, y: 0 }; // Where the server has you, after the last command it handled
let pos = { ...base };
let before = { ...base }; // One step earlier, to draw what is in between
let slip = { x: 0, y: 0 }; // What a correction moved you by. It fades out.
let pending = []; // Commands the server has not handled yet
let laid = []; // Bombs of yours the server has not confirmed
let outbox = [];
let lastCommand = 0;
let myFace = 3;

const self = () => world?.actors[me];
/** Where you may go with the command of this number. */
const freeAt = (number) => (x, y) => {
  if (self().life === 2) return x >= -1 && y >= -1 && x <= world.w && y <= world.h && (x === -1 || y === -1 || x === world.w || y === world.h);
  if (x < 0 || y < 0 || x >= world.w || y >= world.h || world.cells[y * world.w + x] !== FLOOR) return false;
  for (const bomb of world.bombs.values()) if (!inAir(bomb) && tileOf(bomb.x) === x && tileOf(bomb.y) === y) return false;
  return !laid.some((bomb) => bomb.seq < number && tileOf(bomb.x) === x && tileOf(bomb.y) === y);
};
const inAir = (bomb) => bomb.flight && performance.now() < bomb.flight.at + bomb.flight.lasts;
const walk = (from, dir, number) => step(from.x, from.y, wayOf(dir, self().curse), speedOf(self().gear[2], self().curse), freeAt(number));

function correct(acked) {
  pending = pending.filter((command) => command.seq > acked);
  laid = laid.filter((bomb) => bomb.seq > acked);
  if (!self()?.life) return;
  let next = { x: base.x, y: base.y };
  for (const { seq: number, dir } of pending) if (dir) next = walk(next, dir, number);
  const [dx, dy] = [pos.x - next.x, pos.y - next.y];
  if (!dx && !dy) return;
  pos = next;
  before = { x: before.x - dx, y: before.y - dy };
  slip = Math.hypot(slip.x + dx, slip.y + dy) > TILE * 1.5 ? { x: 0, y: 0 } : { x: slip.x + dx, y: slip.y + dy };
}

const held = []; // Directions on the screen, the newest last
let wantsBomb = false;
let wantsAction = false;
/** The newest direction that leads somewhere. So you can hold the next one before you reach the corner. */
function direction() {
  const ways = held.map((dir) => (painter.flip ? [0, 4, 3, 2, 1][dir] : dir)).reverse();
  return ways.find((dir) => {
    const { x, y } = walk(pos, dir, seq + 1);
    return x !== pos.x || y !== pos.y;
  }) ?? ways[0] ?? 0;
}
/** One tick of your player. */
function act() {
  before = pos;
  const actor = self();
  if (!running() || !actor?.life || !socket.connected) {
    wantsBomb = wantsAction = false;
    return;
  }
  const dir = direction();
  const bomb = wantsBomb;
  const command = dir + (bomb ? 8 : 0) + (wantsAction ? 16 : 0);
  wantsBomb = wantsAction = false;
  if (command) {
    seq += 1;
    pending.push({ seq, dir });
    outbox.push(command);
    if (dir) {
      myFace = wayOf(dir, actor.curse);
      const { x, y } = walk(pos, dir, seq);
      pos = { x, y };
    }
    if (bomb) lay(actor);
  }
  // In pairs while walking, and at once if something changes
  if (outbox.length > 1 || (outbox.length && command !== lastCommand)) {
    socket.emit("go", seq, outbox);
    outbox = [];
  }
  lastCommand = command;
}
/** Shows your bomb before the server knows of it. */
function lay(actor) {
  if (state.phase !== "play" || actor.life !== 1) return;
  const [x, y] = [tileOf(pos.x), tileOf(pos.y)];
  const mine = [...world.bombs.values()].filter((bomb) => bomb.by === me).length + laid.length;
  if (actor.curse === NO_BOMBS || mine >= actor.gear[0] || !freeAt(seq + 1)(x, y)) return;
  laid.push({ seq, x: x * TILE, y: y * TILE, goesOff: performance.now() + 2500, remote: actor.gear[3] & 4 });
  play("knock");
}

// --- What the server says ---
const bombFrom = ([id, by, x, y, fuse, remote]) => ({ id, by, x, y, shownX: x, shownY: y, remote, goesOff: performance.now() + fuse * TICK });
const blastFrom = (age, [x, y, ...reach]) => ({ x, y, reach, at: performance.now() - age * TICK });
let notes = [];
let newsTimer;
function news(text) {
  setText($("news"), text);
  clearTimeout(newsTimer);
  newsTimer = setTimeout(() => setText($("news"), ""), 5000);
}
const note = (who, text) => {
  const actor = world.actors[who];
  if (actor) notes.push({ x: actor.x, y: actor.y, text, at: performance.now(), who });
};

const changes = {
  bomb(...bomb) {
    if (!laid.length && bomb[1] === me) play("knock");
    world.bombs.set(bomb[0], bombFrom(bomb));
  },
  roll(id, x, y) {
    const bomb = world.bombs.get(id);
    if (bomb) Object.assign(bomb, { x, y });
  },
  fly(id, x, y, toX, toY, ticks) {
    const bomb = world.bombs.get(id);
    if (!bomb) return;
    Object.assign(bomb, { x: toX, y: toY, shownX: toX, shownY: toY, flight: { x, y, at: performance.now(), lasts: ticks * TICK } });
    bomb.goesOff += ticks * TICK;
    play("putt");
  },
  blast(id, x, y, up, right, down, left, crates) {
    world.bombs.delete(id);
    world.blasts.push(blastFrom(0, [x, y, up, right, down, left]));
    for (const cell of crates) world.cells[cell] = BURNING;
    boom();
  },
  gone: (id) => world.bombs.delete(id),
  floor(cell, item) {
    world.cells[cell] = FLOOR;
    world.items[cell] = item;
    painter.changed();
  },
  take(cell, who) {
    const item = world.items[cell];
    world.items[cell] = 0;
    if (who === me && item) play(item === SKULL ? "wrong" : "pass");
  },
  gear(who, ...gear) {
    world.actors[who].gear = gear;
    if (who === me) renderMine();
  },
  curse(who, curse) {
    const actor = world.actors[who];
    if (curse && actor.curse !== curse) note(who, CURSES[curse]);
    actor.curse = curse;
    if (who === me) renderMine();
  },
  out(who, by, life) {
    const actor = world.actors[who];
    const was = actor.life;
    if (was === 1) {
      // The figure stays behind for a moment, also if its player goes on at the edge
      world.fallen.push({ who, x: who === me ? pos.x : actor.x, y: who === me ? pos.y : actor.y, outAt: performance.now() });
      const name = nameOf(who);
      news(by === -1 ? `A wall fell on ${name}` : by === who ? `${name} blew up` : `${nameOf(by)} got ${name}`);
      play(who === me ? "out" : "leave");
    }
    Object.assign(actor, { life, curse: 0, trail: [] });
    if (who === me) {
      pending = [];
      laid = [];
      slip = { x: 0, y: 0 };
      pos = before = { ...base };
      renderMine();
    }
  },
  wall(closed) {
    for (let i = world.walls.closed; i < closed; i++) {
      const cell = world.order[i];
      world.cells[cell] = WALL;
      world.items[cell] = 0;
    }
    world.walls.closed = Math.max(closed, world.walls.closed);
    painter.changed();
    if (closed % 2) play("knock");
  },
};

socket.on("tick", ([tick, acked, moves, list]) => {
  if (!world || tick < world.tick) return;
  listen(tick);
  for (let i = 0; i < moves.length; i += 4) {
    const [who, x, y, face] = moves.slice(i, i + 4);
    const actor = world.actors[who];
    if (who === me) base = { x, y };
    // It stood still until the message before this one
    const last = actor.trail.at(-1);
    if (last && last.tick < tick - 2) actor.trail.push({ ...last, tick: tick - 2 });
    actor.trail.push({ tick, x, y });
    if (actor.trail.length > 20) actor.trail.shift();
    Object.assign(actor, { x, y, face });
  }
  world.tick = tick;
  for (const [name, ...values] of list) changes[name]?.(...values);
  correct(acked);
});

let fresh = true;
let shownRound;
socket.on("state", (next) => {
  const old = state;
  const last = world;
  state = next;
  const { arena, round, phase } = state;
  const same = last && arena && shownRound === round;
  world = arena && {
    ...arena,
    cells: Uint8Array.from(arena.cells),
    items: Uint8Array.from(arena.items),
    bombs: new Map(arena.bombs.map((bomb) => [bomb[0], bombFrom(bomb)])),
    blasts: arena.blasts.map(([age, ...blast]) => blastFrom(age, blast)),
    actors: arena.actors.map((actor, i) => ({ ...actor, trail: same ? last.actors[i].trail : [] })),
    fallen: same ? last.fallen : [],
    order: spiral(arena.w, arena.h),
  };
  me = world ? world.actors.findIndex((actor) => actor.id === state.you) : -1;
  shownRound = round;
  if (phase === "play" && (old?.phase !== "play" || fresh)) offset = undefined;
  if (world && running()) listen(world.tick);
  if (!same || fresh) {
    pending = [];
    laid = [];
    outbox = [];
    notes = [];
    slip = { x: 0, y: 0 };
    seq = Math.max(seq, state.seq);
    if (self()) {
      base = { x: self().x, y: self().y };
      pos = before = { ...base };
      myFace = self().face;
    }
    fresh = false;
  }
  if (world && (!last || last.w !== world.w || last.h !== world.h)) fit();
  painter.changed();
  renderPeople();
  renderMine();
  renderPhase(old);
});

// --- Drawing ---
function fit() {
  if (!world) return;
  const { width, height } = $("field").getBoundingClientRect();
  painter.fit(width, height, world.w, world.h, state.revenge ? 1 : 0.5);
}
new ResizeObserver(fit).observe($("field"));

/** Where someone else was at this moment. */
function placeOf(actor, tick) {
  const { trail } = actor;
  const i = trail.findLastIndex((point) => point.tick <= tick);
  if (i < 0) return { ...(trail[0] ?? actor), moving: false };
  const [a, b] = [trail[i], trail[i + 1]];
  if (!b) return { x: a.x, y: a.y, moving: false };
  const part = (tick - a.tick) / (b.tick - a.tick);
  return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part, moving: a.x !== b.x || a.y !== b.y };
}

let lastFrame = performance.now();
let rest = 0;
let lastCount;
function frame(now) {
  requestAnimationFrame(frame);
  const passed = Math.min(150, Math.max(0, now - lastFrame));
  lastFrame = now;
  if (!world) return;
  for (rest += passed; rest >= TICK; rest -= TICK) act();
  const fade = Math.exp(-passed / 70);
  slip = { x: slip.x * fade, y: slip.y * fade };

  const tick = running() ? serverTime(now) / TICK : world.tick;
  const actors = [];
  world.actors.forEach((actor, i) => {
    const person = personOf(actor.id);
    if (!person || !actor.life) return;
    const looks = { avatar: person.avatar, name: person.name, color: colorOf(person), you: i === me, life: actor.life, curse: actor.curse };
    if (i !== me) return actors.push({ ...looks, face: actor.face, ...placeOf(actor, tick - delay() / TICK) });
    const part = rest / TICK;
    actors.push({
      ...looks, face: myFace, moving: pos.x !== before.x || pos.y !== before.y,
      x: before.x + (pos.x - before.x) * part + slip.x, y: before.y + (pos.y - before.y) * part + slip.y,
    });
  });
  world.fallen = world.fallen.filter(({ outAt }) => now - outAt < 700);
  for (const { who, x, y, outAt } of world.fallen) {
    const person = personOf(world.actors[who].id);
    if (person) actors.push({ avatar: person.avatar, name: person.name, color: colorOf(person), face: 3, x, y, outAt });
  }
  world.blasts = world.blasts.filter(({ at }) => now - at < FLAME * TICK);
  notes = notes.filter(({ at }) => now - at < 1100);
  const pull = 1 - Math.exp(-passed / 45);
  const bombs = [...world.bombs.values()].map((bomb) => {
    bomb.shownX += (bomb.x - bomb.shownX) * pull;
    bomb.shownY += (bomb.y - bomb.shownY) * pull;
    return { ...bomb, x: bomb.shownX, y: bomb.shownY, flight: inAir(bomb) && bomb.flight, color: colorOf(personOf(world.actors[bomb.by]?.id)) };
  });
  for (const bomb of laid) bombs.push({ ...bomb, color: colorOf(personOf(state.you)) });

  const { from, pace, closed } = world.walls;
  const falling = [];
  for (let i = closed; i < world.order.length && state.phase === "play"; i++) {
    const soon = 1 - (from + i * pace - tick) / 40;
    if (soon <= 0) break;
    falling.push({ cell: world.order[i], soon: Math.min(1, soon) });
  }
  painter.draw({ ...world, actors, bombs, falling, notes, names: state.phase === "ready" || (state.phase === "play" && tick < 80) }, now);
  renderClock(now, tick);
}
requestAnimationFrame(frame);

// --- Everything around it ---
let endsAt = 0;
function renderClock(now, tick) {
  if (state.phase === "over") return; // The clock stays where it was
  const left = state.phase === "play" ? Math.max(0, Math.ceil((world.walls.from - tick) / 40)) : Math.round(world.walls.from / 40);
  setText($("clock"), left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Hurry!");
  $("clock").classList.toggle("late", state.phase === "play" && left <= 10);
  if (state.phase !== "ready") return;
  const count = Math.max(1, Math.ceil((endsAt - now) / 1000));
  if (count === lastCount) return;
  lastCount = count;
  const number = $("banner").querySelector(".count");
  if (number && count <= 3) {
    setText(number, count);
    play("tick");
  }
}

const rows = new Map();
function renderPeople() {
  for (const [id, row] of rows) {
    if (personOf(id)) continue;
    row.item.remove();
    rows.delete(id);
  }
  $("people").className = state.people.length > 12 ? "crowded" : state.people.length > 6 ? "many" : "";
  const inside = new Set(world?.actors.map((actor) => actor.id));
  const sorted = state.teams ? state.people.toSorted((a, b) => a.team - b.team) : state.people;
  sorted.forEach((person, i) => {
    let row = rows.get(person.id);
    if (!row) {
      row = { face: el("span", "face"), name: el("b", "name"), score: el("span", "score") };
      row.item = el("li", "", row.face, row.name, row.score);
      rows.set(person.id, row);
    }
    if (row.avatar !== String(person.avatar)) {
      row.avatar = String(person.avatar);
      row.face.replaceChildren(bust(person.avatar));
    }
    setText(row.name, person.name);
    row.item.title = person.name;
    setText(row.score, person.score);
    row.score.setAttribute("aria-label", `${person.score} of ${state.goal} rounds won`);
    row.item.style.setProperty("--color", colorOf(person));
    row.item.classList.toggle("you", person.id === state.you);
    row.item.classList.toggle("away", !person.online);
    row.item.classList.toggle("waits", running() && !inside.has(person.id));
    if ($("people").children[i] !== row.item) $("people").insertBefore(row.item, $("people").children[i] ?? null);
  });
  renderAlive();
}
/** Dims whoever is out of this round. */
function renderAlive() {
  if (!world) return;
  for (const { id, life } of world.actors) rows.get(id)?.item.classList.toggle("out", life !== 1);
}
socket.on("tick", ([, , , list]) => world && list.some(([name]) => name === "out") && renderAlive());

function renderMine() {
  const actor = self();
  const plays = actor?.life === 1;
  $("gear").hidden = !plays;
  $("action").disabled = !plays || !(actor.gear[3] & 7);
  if (plays) {
    const [bombs, range, boots, powers] = actor.gear;
    const own = (item, label, count) => {
      const entry = el("li", "", itemPicture(item), el("b", "", count ?? ""), el("span", "", label));
      entry.title = label;
      return entry;
    };
    $("gear").replaceChildren(
      own(BOMB, "Bombs", bombs), own(FLAMES, "Flames", range), own(BOOTS, "Speed", boots + 1),
      ...(powers & 1 ? [own(KICK, "Walk into a bomb to kick it")] : []),
      ...(powers & 2 ? [own(GLOVE, "Throw the bomb you stand on")] : []),
      ...(powers & 4 ? [own(REMOTE, "Set off your bombs")] : []),
      ...(actor.curse ? [own(SKULL, CURSES[actor.curse])] : []));
  }
  setText($("note"), !world || state.phase === "end" ? ""
    : me < 0 ? "You play in the next round."
      : actor.life === 2 ? "You are out. Walk along the edge and throw bombs at the others."
        : actor.life === 0 ? "You are out until the next round."
          : actor.curse ? `Cursed: ${CURSES[actor.curse]}. Touch someone to pass it on.` : "");
}

const winnerName = () => {
  const { winner, teams } = state;
  return winner === null ? null : teams ? `Team ${TEAM_NAMES[winner]}` : personOf(winner)?.name ?? "Somebody";
};
const winners = () => state.people.filter((person) => (state.teams ? person.team : person.id) === state.winner);
function renderPhase(old) {
  const { phase, round, left, goal } = state;
  endsAt = performance.now() + left;
  if (old?.phase === phase && old.round === round) return;
  lastCount = undefined;
  const banner = $("banner");
  banner.hidden = phase === "end" || (phase === "play" && !old);
  banner.className = phase;
  if (phase === "wait") banner.replaceChildren(el("h1", "", "Waiting for players"), el("p", "", "The next round starts when someone comes back."));
  if (phase === "ready") {
    banner.replaceChildren(el("h1", "", `Round ${round}`), el("p", "", `First to ${goal} ${goal === 1 ? "round" : "rounds"}`),
      ...(round === 1 && !touch ? [el("p", "keys", el("kbd", "", "Arrows"), " or ", el("kbd", "", "WASD"), " walk, ", el("kbd", "", "Space"), " bomb, ", el("kbd", "", "E"), " action")] : []),
      el("div", "count"));
  }
  if (phase === "play") {
    banner.replaceChildren(el("h1", "", "Go!"));
    if (old) play("start");
    setTimeout(() => state.phase === "play" && (banner.hidden = true), 800);
  }
  if (phase === "over") {
    const name = winnerName();
    banner.replaceChildren(...(name ? [el("div", "portraits", ...winners().slice(0, 6).map((person) => bust(person.avatar)))] : []),
      el("h1", "", name ? `${name} wins the round` : "Draw"), ...(name ? [] : [el("p", "", "Nobody gets a point.")]));
    if (old) play(name ? "good" : "over");
  }
  $("overlay").hidden = phase !== "end";
  if (phase === "end") {
    const name = winnerName();
    const best = state.people.toSorted((a, b) => b.score - a.score || b.hits - a.hits);
    $("overlay").replaceChildren(
      ...(name ? [el("div", "portraits", ...winners().slice(0, 6).map((person) => bust(person.avatar)))] : []),
      el("h1", "", name ? `${name} ${state.teams ? "win" : "wins"}!` : "Nobody wins"),
      el("table", "", el("thead", "", el("tr", "", el("th", "", "Player"), el("th", "", "Rounds"), el("th", "", "Knockouts"))),
        el("tbody", "", ...best.map((person) => {
          const line = el("tr", person.id === state.you ? "you" : "", el("td", "", el("span", "face", bust(person.avatar)), person.name), el("td", "", String(person.score)), el("td", "", String(person.hits)));
          line.style.setProperty("--color", colorOf(person));
          return line;
        }))));
    if (old) play("win");
  }
}

// --- Keys ---
const KEYS = { ArrowUp: 1, KeyW: 1, ArrowRight: 2, KeyD: 2, ArrowDown: 3, KeyS: 3, ArrowLeft: 4, KeyA: 4 };
const down = new Set();
const release = (dir) => held.includes(dir) && held.splice(held.indexOf(dir), 1);
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const dir = KEYS[event.code];
  if (dir) {
    event.preventDefault();
    if (down.has(event.code)) return;
    down.add(event.code);
    release(dir);
    held.push(dir);
  } else if (event.code === "Space") {
    if (document.activeElement.localName === "button") return;
    event.preventDefault();
    if (!event.repeat) wantsBomb = true;
  } else if (event.code === "KeyE" && !event.repeat) wantsAction = true;
});
document.addEventListener("keyup", (event) => {
  down.delete(event.code);
  const dir = KEYS[event.code];
  if (dir && !Object.keys(KEYS).some((key) => KEYS[key] === dir && down.has(key))) release(dir);
});
addEventListener("blur", () => {
  down.clear();
  held.length = 0;
});

// --- Touch ---
document.body.classList.toggle("touch", touch);
$("bomb").append(itemPicture(BOMB));
$("action").append(icon('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>'));
const press = (id, action) => $(id).addEventListener("pointerdown", (event) => {
  event.preventDefault();
  action();
});
press("bomb", () => (wantsBomb = true));
press("action", () => (wantsAction = true));
let thumb;
function steer(event) {
  if (event.pointerId !== thumb) return;
  const { left, top, width } = $("pad").getBoundingClientRect();
  const [x, y] = [event.clientX - left - width / 2, event.clientY - top - width / 2];
  const far = Math.hypot(x, y);
  const most = Math.min(1, (width * 0.3) / (far || 1));
  $("knob").style.transform = `translate(${x * most}px, ${y * most}px)`;
  held.length = 0;
  if (far < width * 0.1) return;
  const [main, other] = Math.abs(x) > Math.abs(y) ? [x > 0 ? 2 : 4, y > 0 ? 3 : 1] : [y > 0 ? 3 : 1, x > 0 ? 2 : 4];
  // Near a diagonal the second direction helps around corners
  if (Math.min(Math.abs(x), Math.abs(y)) > Math.max(Math.abs(x), Math.abs(y)) * 0.45) held.push(other);
  held.push(main);
}
$("pad").addEventListener("pointerdown", (event) => {
  event.preventDefault();
  thumb = event.pointerId;
  $("pad").setPointerCapture(thumb);
  steer(event);
});
$("pad").addEventListener("pointermove", steer);
for (const name of ["pointerup", "pointercancel"]) {
  $("pad").addEventListener(name, (event) => {
    if (event.pointerId !== thumb) return;
    thumb = undefined;
    held.length = 0;
    $("knob").style.transform = "";
  });
}
document.addEventListener("contextmenu", (event) => touch && event.preventDefault());

function renderSound() {
  $("sound").replaceChildren(icon(soundOn() ? LOUD : MUTE));
  $("sound").title = soundOn() ? "Turn sound off" : "Turn sound on";
  $("sound").setAttribute("aria-label", $("sound").title);
}
$("sound").addEventListener("click", () => {
  toggleSound();
  renderSound();
  $("sound").blur(); // Space is for bombs
});
renderSound();

// --- Connection ---
let offline;
let failures = 0;
socket.on("connect", () => {
  failures = 0;
  fresh = true;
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
