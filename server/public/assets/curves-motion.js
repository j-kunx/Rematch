// How lines move. The server does the same in src/curves/field.ts, so both have to stay alike.
// It only sends what changes, and everything in between is worked out here.

export const FLAG = { gap: 1, fly: 2, wrap: 4, reverse: 8, sharp: 16 };
const mod = (n, by) => ((n % by) + by) % by;

/** Starts to turn another way. */
export function steer(line, turn) {
  if (line.flags & FLAG.sharp && turn && turn !== line.turn) line.angle += (turn * (line.flags & FLAG.reverse ? -1 : 1) * Math.PI) / 2;
  line.turn = turn;
}
/** Moves a line by one tick. Returns true if it went over the edge and came back on the other side. */
export function move(line, { bend, width, height }) {
  if (!(line.flags & FLAG.sharp)) line.angle += line.turn * (line.flags & FLAG.reverse ? -1 : 1) * bend;
  line.x += Math.cos(line.angle) * line.speed;
  line.y += Math.sin(line.angle) * line.speed;
  if (!(line.flags & FLAG.wrap)) return false;
  const { x, y } = line;
  line.x = mod(x, width);
  line.y = mod(y, height);
  return Math.abs(line.x - x) > 1 || Math.abs(line.y - y) > 1;
}

/** The field up to the newest time that the server has confirmed. */
export class Track {
  /** `pen` draws: segment(i, from, to, radius), crash(i, x, y) and clear(). `onEvent` hears about new events. */
  constructor(round, pen, onEvent = () => {}) {
    this.field = round;
    this.onEvent = onEvent;
    this.events = [];
    this.restart(pen);
    this.receive(round.tick, round.events);
  }

  /** Goes back to the start of the round. */
  restart(pen) {
    this.pen = pen;
    this.tick = Math.min(0, this.field.tick);
    this.next = 0;
    this.lines = this.field.line.map(() => ({ alive: false, effects: [] }));
    this.items = new Map();
  }
  /** Draws everything again, for example in another size. */
  replay(pen) {
    const { tick, onEvent } = this;
    this.onEvent = () => {};
    this.restart(pen);
    this.advance(tick);
    this.onEvent = onEvent;
  }

  receive(tick, events) {
    for (const event of events) this.events.push(event);
    this.advance(tick);
  }

  advance(to) {
    this.#apply();
    while (this.tick < to) {
      if (this.tick >= 0) {
        this.lines.forEach((line, i) => {
          if (!line.alive) return;
          const from = { x: line.x, y: line.y };
          const jumped = move(line, this.field);
          if (!(line.flags & (FLAG.gap | FLAG.fly))) this.pen.segment(i, jumped ? line : from, line, line.radius);
        });
      }
      this.tick += 1;
      this.#apply();
    }
  }

  /** Everything that has happened by now. */
  #apply() {
    for (let event; (event = this.events[this.next]) && event[1] <= Math.max(0, this.tick); this.next++) {
      const [type, tick, ...rest] = event;
      if (type === "line") {
        const [i, x, y, angle, turn, speed, radius, flags, steer] = rest;
        Object.assign(this.lines[i], { alive: true, x, y, angle, turn, speed, radius, flags, steer });
      } else if (type === "crash") {
        const [i, x, y] = rest;
        const line = this.lines[i];
        if (line.alive && !(line.flags & (FLAG.gap | FLAG.fly)) && Math.hypot(line.x - x, line.y - y) < 20) this.pen.segment(i, line, { x, y }, line.radius);
        Object.assign(line, { x, y, alive: false });
        this.pen.crash(i, x, y);
      } else if (type === "item") {
        const [id, kind, x, y] = rest;
        this.items.set(id, { kind, x, y });
      } else if (type === "pick") {
        const [id, , kind] = rest;
        this.items.delete(id);
        if (kind === "clearAll") this.pen.clear();
      } else if (type === "effect") {
        const [i, kind, until] = rest;
        this.lines[i].effects.push({ kind, from: tick, until });
      }
      this.onEvent(event);
    }
  }

  /**
   * Where a line will be at a later time, if nothing else happens. `pending` is steering the server has not confirmed yet.
   * Returns the way there and the line at its end.
   */
  ahead(i, time, pending = []) {
    const line = { ...this.lines[i] };
    let path = [{ x: line.x, y: line.y }];
    let waiting = pending;
    for (let { tick } = this; tick < time; tick++) {
      while (waiting[0]?.tick <= tick) {
        steer(line, waiting[0].turn);
        waiting = waiting.slice(1);
      }
      if (tick < 0) continue;
      const from = { x: line.x, y: line.y };
      const jumped = move(line, this.field);
      const part = time - tick;
      if (part < 1 && !jumped) {
        line.x = from.x + (line.x - from.x) * part;
        line.y = from.y + (line.y - from.y) * part;
      }
      if (jumped) path = [];
      else if (!(line.flags & FLAG.wrap)) {
        // It cannot be further than the wall.
        line.x = Math.min(this.field.width, Math.max(0, line.x));
        line.y = Math.min(this.field.height, Math.max(0, line.y));
      }
      path.push({ x: line.x, y: line.y });
    }
    return { line, path };
  }
}

/** Guesses the server's time from the messages that arrive, in ticks. */
export class Clock {
  static TICK = 1000 / 60;
  #samples = [];
  #base = 0;

  reset(now, tick) {
    this.#samples = [];
    this.#base = now - tick * Clock.TICK;
  }
  /** The quickest messages of the last two seconds tell the time best. */
  hear(now, tick) {
    this.#samples.push(now - tick * Clock.TICK);
    if (this.#samples.length > 40) this.#samples.shift();
    this.#base += (Math.min(...this.#samples) - this.#base) * 0.15;
  }
  at = (now) => (now - this.#base) / Clock.TICK;
}
