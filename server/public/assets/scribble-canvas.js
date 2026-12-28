// Draws without smooth edges and without the browser's own drawing tools,
// so that a drawing, and above all a fill, looks exactly the same for everyone.
export const WIDTH = 800;
export const HEIGHT = 600;
export const COLORS = [
  "#ffffff", "#c1c1c1", "#ef130b", "#ff7100", "#ffe400", "#00cc00", "#00ff91", "#00b2ff", "#231fd3", "#a300ba", "#df69a7", "#ffac8e", "#a0522d",
  "#000000", "#505050", "#740b07", "#c23800", "#e8a200", "#004619", "#00785d", "#00569e", "#0e0865", "#550069", "#873554", "#cc774d", "#63300d",
];
const BEGIN = 0, LINE = 1, FILL = 2, CLEAR = 3;

export function createCanvas(canvas) {
  const context = canvas.getContext("2d");
  const image = context.createImageData(WIDTH, HEIGHT);
  const pixels = new Uint32Array(image.data.buffer);
  const paint = COLORS.map((hex) => {
    const n = parseInt(hex.slice(1), 16);
    return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  });
  const WHITE = paint[0];
  let ops = [];
  let waiting = false;

  function refresh() {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      context.putImageData(image, 0, 0);
    });
  }

  /** For each row of a round brush: how far it reaches to both sides. */
  const brushes = new Map();
  function brush(size) {
    let rows = brushes.get(size);
    if (!rows) {
      const r = size / 2;
      rows = [];
      for (let dy = -Math.floor(r); dy <= r; dy++) rows.push([dy, Math.floor(Math.sqrt(r * r - dy * dy))]);
      brushes.set(size, rows);
    }
    return rows;
  }
  function stamp(x, y, rows, color) {
    for (const [dy, reach] of rows) {
      const row = y + dy;
      if (row < 0 || row >= HEIGHT) continue;
      const from = Math.max(0, x - reach);
      const to = Math.min(WIDTH - 1, x + reach);
      if (from <= to) pixels.fill(color, row * WIDTH + from, row * WIDTH + to + 1);
    }
  }
  function line(color, size, x0, y0, x1, y1) {
    const rows = brush(size);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      stamp(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), rows, color);
    }
  }
  function fill(color, x, y) {
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return;
    const old = pixels[y * WIDTH + x];
    if (old === color) return;
    const stack = [y * WIDTH + x];
    while (stack.length) {
      const at = stack.pop();
      if (pixels[at] !== old) continue;
      const start = at - (at % WIDTH);
      let left = at;
      let right = at;
      while (left > start && pixels[left - 1] === old) left--;
      while (right < start + WIDTH - 1 && pixels[right + 1] === old) right++;
      pixels.fill(color, left, right + 1);
      for (const next of [-WIDTH, WIDTH]) {
        const from = left + next;
        if (from < 0 || from >= pixels.length) continue;
        for (let i = from; i <= right + next; i++) {
          if (pixels[i] === old && (i === from || pixels[i - 1] !== old)) stack.push(i);
        }
      }
    }
  }
  function run(op) {
    if (op[0] === LINE) line(paint[op[1]], op[2], op[3], op[4], op[5], op[6]);
    else if (op[0] === FILL) fill(paint[op[1]], op[2], op[3]);
    else if (op[0] === CLEAR) pixels.fill(WHITE);
  }

  const self = {
    /** Adds steps to the drawing. */
    add(more) {
      for (const op of more) {
        ops.push(op);
        run(op);
      }
      refresh();
    },
    /** Shows a whole drawing. */
    set(all) {
      ops = [];
      pixels.fill(WHITE);
      self.add(all);
    },
    undo() {
      const last = ops.findLastIndex((op) => op[0] === BEGIN);
      if (last >= 0) self.set(ops.slice(0, last));
    },
    get empty() {
      return ops.length === 0;
    },
  };
  self.set([]);
  return self;
}
