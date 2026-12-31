// What things in Crosswired are made of. All surfaces are drawn here, so there are no picture files.
import { TONES } from "./scene-parts.js";
import * as THREE from "./three.module.js";

const { PI, random, max, sin, cos, abs } = Math;

export const paint = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...more });
export function canvasTexture(width, height, draw) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  const brush = canvas.getContext("2d");
  draw?.(brush);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, brush, canvas };
}
const once = (make) => {
  let made;
  return () => (made ??= make());
};
/** A repeating surface. `data` ones hold heights or roughness instead of colours. */
function surface(size, repeat, draw, data = true) {
  const { texture } = canvasTexture(size, size, draw);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  if (data) texture.colorSpace = THREE.NoColorSpace;
  return texture;
}
const grey = (n, alpha = 1) => `rgb(${n} ${n} ${n} / ${alpha})`;
const fill = (c, color) => {
  c.fillStyle = color;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
};
/** Thin lines along the metal, as from a brush. */
const brushed = (c, count, alpha) => {
  const size = c.canvas.width;
  for (let i = 0; i < count; i++) {
    c.fillStyle = grey(random() < 0.5 ? 255 : 0, random() * alpha);
    const [x, w] = [random() * size, size * (0.2 + random() * 0.8)];
    const y = random() * size;
    c.fillRect(x, y, w, 1);
    c.fillRect(x - size, y, w, 1);
  }
};
/** The same scratches for the colour, the roughness and the height, so that they belong together. */
const SCRATCHES = Array.from({ length: 46 }, () => {
  const [a, l] = [(random() - 0.5) * 1.6 + (random() < 0.25 ? PI / 2 : 0), 12 + random() ** 3 * 170];
  return [random() * 512, random() * 512, cos(a) * l, sin(a) * l, 0.5 + random() * 1.3];
});
const scratched = (c, color, alpha) => {
  c.lineCap = "round";
  for (const [x, y, dx, dy, width] of SCRATCHES) {
    c.strokeStyle = color;
    c.globalAlpha = alpha * (0.4 + width / 2.6);
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + dx * 0.5 + 3, y + dy * 0.5 - 3, x + dx, y + dy);
    c.stroke();
  }
  c.globalAlpha = 1;
};
const smudges = (c, count, n, alpha) => {
  for (let i = 0; i < count; i++) {
    const [x, y, r] = [random() * 512, random() * 512, 30 + random() * 90];
    const spot = c.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, grey(n, alpha * random()));
    spot.addColorStop(1, grey(n, 0));
    c.fillStyle = spot;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
};

const metalMaps = once(() => ({
  map: surface(512, [1.7, 1.7], (c) => {
    fill(c, grey(215));
    brushed(c, 2600, 0.035);
    smudges(c, 14, 50, 0.16);
    scratched(c, "#ffffff", 0.75);
  }, false),
  roughnessMap: surface(512, [1.7, 1.7], (c) => {
    fill(c, grey(112));
    brushed(c, 2600, 0.1);
    smudges(c, 14, 225, 0.3);
    scratched(c, grey(50), 0.9);
  }),
  bumpMap: surface(512, [1.7, 1.7], (c) => {
    fill(c, grey(150));
    brushed(c, 1500, 0.1);
    scratched(c, "#000", 0.8);
  }),
}));
/** Brushed metal with scratches. Its geometry has to go through `worn`. */
export const metal = (color, more) => new THREE.MeshStandardMaterial({ color, ...metalMaps(), roughness: 0.95, metalness: 0.5, bumpScale: 0.4, vertexColors: true, ...more });

/** Rubs the paint off the edges of a rounded box: patches of its bevels get lighter. */
export function worn(geometry, strength = 1) {
  const { position, normal } = geometry.attributes;
  const colors = new Float32Array(position.count * 3).fill(1);
  for (let i = 0; i < position.count; i++) {
    if (max(abs(normal.getX(i)), abs(normal.getY(i)), abs(normal.getZ(i))) > 0.985) continue;
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const patch = 0.5 + 0.5 * sin(x * 31 + sin(y * 47) * 2 + z * 23) * sin(x * 13 - z * 37 + y * 19);
    colors.fill(1 + strength * (0.35 + 1.5 * patch), i * 3, i * 3 + 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

const fuzz = once(() => surface(256, [9, 7], (c) => {
  fill(c, grey(128));
  for (let i = 0; i < 5200; i++) {
    c.strokeStyle = grey(random() < 0.5 ? 255 : 0, 0.1 + random() * 0.22);
    const [x, y, a] = [random() * 256, random() * 256, random() * PI];
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + cos(a) * 5, y + sin(a) * 5);
    c.stroke();
  }
}));
/** Fibres at the edge catch the light of the sea. */
const SEA = new THREE.Color("#7ff2f5");
export const fringe = ({ color, sheenColor }) => sheenColor.copy(color).lerp(SEA, 0.42).multiplyScalar(0.62);
/** Soft felt: no shine, but a light fringe where it turns away. */
export function felt(color, more) {
  const material = new THREE.MeshPhysicalMaterial({ color, roughness: 1, sheen: 1, sheenRoughness: 0.42, bumpMap: fuzz(), bumpScale: 1.1, ...more });
  fringe(material);
  return material;
}

const uneven = once(() => surface(256, [2, 1], (c) => {
  fill(c, grey(128));
  for (let i = 0; i < 60; i++) {
    const [x, y, r] = [random() * 256, random() * 256, 12 + random() * 34];
    const spot = c.createRadialGradient(x, y, 0, x, y, r);
    const n = random() < 0.5 ? 255 : 0;
    spot.addColorStop(0, grey(n, 0.09));
    spot.addColorStop(1, grey(n, 0));
    c.fillStyle = spot;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
}));
/** Glazed pottery: matt clay under a clear, slightly wavy coat. */
export const ceramic = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.09, bumpMap: uneven(), bumpScale: 1.6, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.1 });

/** Old paper to print on: fibres, stains and dark edges. */
export const paper = once(() => {
  const [w, h] = [640, 860];
  return canvasTexture(w, h, (c) => {
    fill(c, "#f7ecd2");
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = random() < 0.55 ? `rgb(120 84 40 / ${random() * 0.1})` : `rgb(255 255 255 / ${random() * 0.2})`;
      c.fillRect(random() * w, random() * h, 1 + random() * 5, 1);
    }
    for (let i = 0; i < 9; i++) {
      const [x, y, r] = [random() * w, random() * h, 60 + random() * 150];
      const spot = c.createRadialGradient(x, y, r * 0.2, x, y, r);
      spot.addColorStop(0, `rgb(170 118 55 / ${0.03 + random() * 0.07})`);
      spot.addColorStop(1, "rgb(170 118 55 / 0)");
      c.fillStyle = spot;
      c.fillRect(0, 0, w, h);
    }
    // Someone put a mug on it
    c.strokeStyle = "rgb(132 80 30 / 0.16)";
    c.lineWidth = 9;
    c.beginPath();
    c.arc(w * 0.86, h * 0.93, 88, 0.3, 5.6);
    c.stroke();
    for (const [x0, y0, x1, y1] of [[0, 0, 70, 0], [w, 0, w - 70, 0], [0, 0, 0, 70], [0, h, 0, h - 70]]) {
      const edge = c.createLinearGradient(x0, y0, x1, y1);
      edge.addColorStop(0, "rgb(120 76 30 / 0.34)");
      edge.addColorStop(1, "rgb(120 76 30 / 0)");
      c.fillStyle = edge;
      c.fillRect(0, 0, w, h);
    }
  }).canvas;
});

/** Painted hull plates with seams, rivets and rust. */
export const plates = once(() => surface(512, [6, 4], (c) => {
  fill(c, grey(214));
  smudges(c, 26, 20, 0.22);
  for (let i = 0; i < 14; i++) {
    const x = random() * 512;
    const run = c.createLinearGradient(0, 8, 0, 100 + random() * 260);
    run.addColorStop(0, "rgb(120 66 30 / 0.4)");
    run.addColorStop(1, "rgb(120 66 30 / 0)");
    c.fillStyle = run;
    c.fillRect(x, 8, 2 + random() * 7, 400);
  }
  c.fillStyle = "#00000090";
  c.fillRect(0, 0, 512, 5);
  c.fillRect(0, 0, 5, 512);
  c.fillStyle = "#ffffff60";
  c.fillRect(0, 5, 512, 3);
  c.fillRect(5, 0, 3, 512);
  for (let i = 0; i < 8; i++) for (const [x, y] of [[32 + i * 64, 24], [24, 32 + i * 64]]) {
    c.fillStyle = "#00000070";
    c.beginPath();
    c.arc(x + 1, y + 3, 7, 0, PI * 2);
    c.fill();
    c.fillStyle = "#ffffffb0";
    c.beginPath();
    c.arc(x, y, 5, 0, PI * 2);
    c.fill();
  }
}, false));

// --- Shadows that things leave where they touch something ---
/** Shadows are dark blue like the game, not grey. */
const DEEP = TONES.crosswired[2];
const shade = (alpha) => DEEP + Math.round(alpha * 255).toString(16).padStart(2, "0");
const blots = {
  round: once(() => canvasTexture(128, 128, (c) => {
    const spot = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of [[0, 1], [0.45, 0.86], [0.68, 0.42], [0.86, 0.1], [1, 0]]) spot.addColorStop(at, shade(alpha));
    c.fillStyle = spot;
    c.fillRect(0, 0, 128, 128);
  }).texture),
  box: once(() => canvasTexture(256, 256, (c) => {
    // Only the soft shadow of a square that is itself outside of the picture
    c.shadowColor = DEEP;
    c.shadowBlur = 44;
    c.shadowOffsetX = 400;
    for (let i = 0; i < 2; i++) c.fillRect(36 - 400, 36, 184, 184);
  }).texture),
  /** Dark along the inside of a box */
  hollow: once(() => canvasTexture(256, 256, (c) => {
    for (const [x0, y0, x1, y1] of [[0, 0, 60, 0], [256, 0, 196, 0], [0, 0, 0, 60], [0, 256, 0, 196]]) {
      const edge = c.createLinearGradient(x0, y0, x1, y1);
      edge.addColorStop(0, shade(0.85));
      edge.addColorStop(0.35, shade(0.35));
      edge.addColorStop(1, shade(0));
      c.fillStyle = edge;
      c.fillRect(0, 0, 256, 256);
    }
  }).texture),
};
/** Marks what is only light or shade. It cannot be touched, and Blind does not know it. */
const airy = (mesh) => {
  mesh.userData = { plain: true, airy: true };
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.raycast = () => {};
  mesh.layers.set(1);
  return mesh;
};
/** Lays a soft shadow on a flat place. `w` and `d` are the size of the thing that stands there. */
export function contact(parent, w, d, x, y, z, { kind = "round", dark = 0.7, turn = 0 } = {}) {
  const spread = { round: 1.55, box: 1.39, hollow: 1 }[kind];
  const mesh = airy(new THREE.Mesh(
    new THREE.PlaneGeometry(w * spread, d * spread).rotateX(-PI / 2),
    new THREE.MeshBasicMaterial({ map: blots[kind](), transparent: true, opacity: dark, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  ));
  mesh.position.set(x, y + 0.0015, z);
  mesh.rotation.y = turn;
  parent.add(mesh);
  return mesh;
}

/** Light that can be seen in the dusty air, as a cone from `top` to `bottom` that fades along the way. */
export function beam(top, bottom, height, color, strength) {
  return airy(new THREE.Mesh(
    new THREE.CylinderGeometry(top, bottom, height, 40, 1, true).translate(0, -height / 2, 0),
    new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength } },
      vertexShader: "varying vec3 n; varying vec3 v; varying float a; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; v = -p.xyz; a = uv.y; gl_Position = projectionMatrix * p; }",
      fragmentShader: "uniform vec3 color; uniform float strength; varying vec3 n; varying vec3 v; varying float a; void main() { float side = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(color, strength * side * side * a * a); }",
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }),
  ));
}

/** What shiny things reflect: a dark cabin with a warm lamp above and teal portholes. */
export function reflections(renderer) {
  const cabin = new THREE.Scene();
  const glow = (color, strength, w, h, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    cabin.add(mesh);
  };
  cabin.add(new THREE.Mesh(new THREE.SphereGeometry(8, 24, 12), new THREE.MeshBasicMaterial({ color: "#24375c", side: THREE.BackSide })));
  glow("#ffd9a0", 14, 1.7, 1.7, 0.2, 4, 0);
  glow("#8a5a34", 1, 9, 9, 0, -4, 0);
  for (const z of [-5, 5]) for (const x of [-3.6, 0, 3.6]) glow("#7fdfe6", 2.6, 1.3, 1.3, x, 1.6, z);
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(cabin, 0.02);
  maker.dispose();
  return texture;
}
