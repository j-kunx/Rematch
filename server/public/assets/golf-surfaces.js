// What everything in Mini Golf is made of: textures drawn by code, how they catch light and age, haze, dust and outlines.
import * as THREE from "./three.module.js";

/** Every texture is this many pixels wide and covers this many units, so that all surfaces are equally sharp. */
const SIZE = 512;
export const SPAN = 4;
/** The ground around every hole. */
export const GROUND = -0.6;
/** Towards the sun. It stands low at the side and a little ahead, for long shadows and glints on wet things. */
export const SUN = new THREE.Vector3(0.7, 0.62, -0.28).normalize();
const sunText = `vec3(${SUN.toArray().map((n) => n.toFixed(5)).join(", ")})`;

/** Values that all materials share. pixel: how large one pixel is, one unit away from the camera. sway: how much the wind moves. */
export const shared = { time: { value: 0 }, pixel: { value: 0.001 }, sway: { value: 1 } };

// --- Textures ---
const smooth = (k) => k * k * (3 - 2 * k);
const clamp = (k) => Math.min(1, Math.max(0, k));
let seed = 7;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
/** Soft random hills from 0 to 1 that repeat at the edges, with `across` by `down` cells. */
function noise(across, down = across) {
  const cells = Float32Array.from({ length: across * down }, random);
  const out = new Float32Array(SIZE * SIZE);
  const columns = Array.from({ length: SIZE }, (_, x) => {
    const at = (x / SIZE) * across;
    const i = Math.floor(at);
    return [i, (i + 1) % across, smooth(at - i)];
  });
  for (let y = 0; y < SIZE; y++) {
    const at = (y / SIZE) * down;
    const j = Math.floor(at);
    const [top, bottom, v] = [j * across, ((j + 1) % down) * across, smooth(at - j)];
    for (let x = 0; x < SIZE; x++) {
      const [i, n, u] = columns[x];
      const a = cells[top + i] + (cells[top + n] - cells[top + i]) * u;
      const b = cells[bottom + i] + (cells[bottom + n] - cells[bottom + i]) * u;
      out[y * SIZE + x] = a + (b - a) * v;
    }
  }
  return out;
}
/** Draws many small strokes or dabs. Later ones lie on top. Returns their heights from 0 to 1. */
function dabs(count, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  c.fillStyle = "#000";
  c.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < count; i++) {
    const [x, y, turn, tone] = [random() * SIZE, random() * SIZE, random() * Math.PI * 2, Math.round(70 + random() * 185)];
    // Drawn again on the other side when it crosses an edge
    for (const dx of x < 40 ? [0, SIZE] : x > SIZE - 40 ? [0, -SIZE] : [0]) for (const dy of y < 40 ? [0, SIZE] : y > SIZE - 40 ? [0, -SIZE] : [0]) {
      c.setTransform(Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), x + dx, y + dy);
      draw(c, tone);
    }
  }
  const { data } = c.getImageData(0, 0, SIZE, SIZE);
  return Float32Array.from({ length: SIZE * SIZE }, (_, i) => data[i * 4] / 255);
}
const grey = (n) => `rgb(${n} ${n} ${n})`;

/**
 * Each surface gives a recipe: for a pixel, its height, its brightness and its roughness, all from 0 to 1.
 * bump: how deep the relief looks.
 */
const RECIPES = {
  turf() {
    const [blades, fine, soft] = [dabs(16000, (c, tone) => ((c.fillStyle = grey(tone)), c.fillRect(-0.8, -5, 1.6, 10))), noise(256), noise(6)];
    return { bump: 1.5, at: (i) => [blades[i] * 0.8 + fine[i] * 0.2, 0.74 + blades[i] * 0.2 + soft[i] * 0.06, 0.95 - blades[i] * 0.2] };
  },
  meadow() {
    const [blades, fine, soft] = [dabs(5200, (c, tone) => ((c.fillStyle = grey(tone)), c.beginPath(), c.ellipse(0, 0, 2, 12, 0, 0, 7), c.fill())), noise(200), noise(5)];
    return { bump: 2.6, at: (i) => [blades[i] * 0.8 + fine[i] * 0.2, 0.56 + blades[i] * 0.34 + soft[i] * 0.1, 0.95 - blades[i] * 0.15] };
  },
  leaf() {
    const leaves = dabs(2600, (c, tone) => {
      const shade = c.createLinearGradient(-9, 0, 9, 0);
      shade.addColorStop(0, grey(Math.round(tone * 0.55)));
      shade.addColorStop(1, grey(tone));
      c.fillStyle = shade;
      c.beginPath();
      c.ellipse(0, 0, 9, 13, 0, 0, 7);
      c.fill();
    });
    return { bump: 5, at: (i) => [leaves[i], 0.5 + leaves[i] * 0.5, 0.92 - leaves[i] * 0.3] };
  },
  planks() {
    const [grain, fine, soft] = [noise(5, 128), noise(24, 256), noise(4, 8)];
    const tones = Array.from({ length: 8 }, random);
    return { bump: 3.2, at: (i) => {
      const [x, y] = [i % SIZE, Math.floor(i / SIZE)];
      const row = Math.floor(y / 64);
      // How near the end or the side of a board is, in pixels
      const side = Math.min(y % 64, 63 - (y % 64));
      const end = Math.abs(((x + row * 197) % SIZE) - 256);
      const gap = clamp(Math.min(side / 3.5, end / 3));
      const worn = clamp(Math.min(side / 11, end / 14));
      const nail = Math.hypot(Math.abs(end - 14), Math.abs((y % 64) - 32) - 15) < 2.6;
      const line = grain[i] * 0.65 + fine[i] * 0.35;
      if (nail) return [0.35, 0.3, 0.45];
      return [smooth(gap) * 0.75 + line * 0.25, (0.74 + 0.18 * tones[row] + 0.22 * line) * (0.35 + 0.35 * gap + 0.3 * worn), 0.62 + 0.3 * line + soft[i] * 0.08];
    } };
  },
  bark() {
    const [ridges, fine] = [noise(48, 9), noise(160, 80)];
    return { bump: 4, at: (i) => {
      const k = 1 - Math.abs(ridges[i] * 2 - 1);
      return [k * 0.8 + fine[i] * 0.2, 0.58 + k * 0.3 + fine[i] * 0.12, 0.9];
    } };
  },
  paint() {
    const [brush, fine, blots, marks] = [noise(12, 200), noise(220), noise(9), noise(70)];
    return { bump: 0.35, at: (i) => {
      const chip = clamp((marks[i] * 0.6 + blots[i] * 0.6 - 0.98) * 12);
      return [0.5 + brush[i] * 0.25 + fine[i] * 0.25 - chip * 0.4, 0.93 + blots[i] * 0.05 + brush[i] * 0.02 - chip * 0.14, 0.7 + blots[i] * 0.25 + chip * 0.2];
    } };
  },
  stones() {
    const [rough, fine, soft] = [noise(40), noise(180), noise(8)];
    const tones = Array.from({ length: 16 }, random);
    return { bump: 5, at: (i) => {
      const [px, py] = [i % SIZE, Math.floor(i / SIZE)];
      const [wx, wy] = [px + (rough[i] - 0.5) * 9, py + (rough[(i + 9999) % (SIZE * SIZE)] - 0.5) * 9];
      const row = Math.floor((wy + SIZE) / 128) % 4;
      const across = (wx + row * 64 + SIZE) % SIZE;
      const [x, y] = [Math.abs((across % 128) - 64), Math.abs(((wy + SIZE) % 128) - 64)];
      // Distance to the edge of a rounded stone
      const edge = 60 - (Math.hypot(Math.max(0, x - 40), Math.max(0, y - 40)) + 40);
      const k = smooth(clamp(edge / 14));
      return [k * 0.7 + (rough[i] * 0.18 + fine[i] * 0.12) * (0.3 + 0.7 * k), (0.5 + 0.34 * k) * (0.82 + 0.3 * tones[row * 4 + Math.floor(across / 128)]) + fine[i] * 0.1 + soft[i] * 0.06, 0.82 + fine[i] * 0.14];
    } };
  },
  rock() {
    const [big, mid, small, fine] = [noise(7), noise(19), noise(60), noise(190)];
    return { bump: 4, at: (i) => {
      const crack = clamp(Math.abs(mid[i] - 0.5) * 14);
      const h = big[i] * 0.3 + small[i] * 0.3 + fine[i] * 0.15 + crack * 0.25;
      return [h, 0.52 + h * 0.5, 0.78 + fine[i] * 0.2];
    } };
  },
  sand() {
    const [bend, fine, mid] = [noise(5), noise(256), noise(90)];
    return { bump: 1.8, at: (i) => {
      const wave = 0.5 + 0.5 * Math.sin((Math.floor(i / SIZE) / SIZE) * Math.PI * 2 * 14 + bend[i] * 9);
      return [wave * 0.6 + fine[i] * 0.25 + mid[i] * 0.15, 0.8 + wave * 0.09 + fine[i] * 0.11, 0.88 + fine[i] * 0.12];
    } };
  },
  snow() {
    const [big, mid, fine] = [noise(6), noise(28), noise(256)];
    // Single grains shine.
    return { bump: 1.5, at: (i) => [big[i] * 0.5 + mid[i] * 0.3 + fine[i] * 0.2, 0.93 + mid[i] * 0.07, fine[i] > 0.9 ? 0.25 : 0.82] };
  },
  ice() {
    const [a, b, fine] = [noise(7), noise(17), noise(120)];
    return { bump: 0.9, at: (i) => {
      const crack = Math.min(clamp(Math.abs(a[i] - 0.5) * 34), 0.4 + clamp(Math.abs(b[i] - 0.5) * 22) * 0.6);
      return [crack, 1 - (1 - crack) * 0.2, 0.1 + (1 - crack) * 0.4 + fine[i] * 0.12 + b[i] * 0.12];
    } };
  },
  water() {
    const [a, b, c] = [noise(9, 12), noise(23, 27), noise(60)];
    return { bump: 6, at: (i) => {
      const h = (1 - Math.abs(a[i] * 2 - 1)) * 0.55 + b[i] * 0.33 + c[i] * 0.12;
      return [h, 0.9 + h * 0.1, 0.5];
    } };
  },
  metal() {
    const [lines, blots, marks] = [noise(8, 256), noise(10), noise(80)];
    return { bump: 0.8, at: (i) => {
      const stain = clamp((blots[i] * 0.7 + marks[i] * 0.4 - 0.62) * 5);
      return [0.5 + lines[i] * 0.3 - stain * 0.2, 0.95 - stain * 0.16, 0.42 + lines[i] * 0.2 + stain * 0.35];
    } };
  },
};

const baked = new Map();
/** Two textures. map: brightness. relief: slope in red and green, roughness in blue, height in alpha. */
function bake(kind) {
  if (baked.has(kind)) return baked.get(kind);
  const { at, bump } = RECIPES[kind]();
  const count = SIZE * SIZE;
  const height = new Float32Array(count);
  const [map, relief] = [new Uint8Array(count * 4), new Uint8Array(count * 4)];
  for (let i = 0; i < count; i++) {
    const [h, tone, rough] = at(i);
    height[i] = h;
    map[i * 4] = map[i * 4 + 1] = map[i * 4 + 2] = clamp(tone) * 255;
    map[i * 4 + 3] = 255;
    relief[i * 4 + 2] = clamp(rough) * 255;
    relief[i * 4 + 3] = clamp(h) * 255;
  }
  for (let y = 0; y < SIZE; y++) {
    const [up, here, down] = [((y + SIZE - 1) % SIZE) * SIZE, y * SIZE, ((y + 1) % SIZE) * SIZE];
    for (let x = 0; x < SIZE; x++) {
      const dx = (height[here + ((x + SIZE - 1) % SIZE)] - height[here + ((x + 1) % SIZE)]) * bump;
      const dy = (height[up + x] - height[down + x]) * bump;
      const long = Math.hypot(dx, dy, 1);
      relief[(here + x) * 4] = (dx / long) * 127 + 128;
      relief[(here + x) * 4 + 1] = (dy / long) * 127 + 128;
    }
  }
  const pair = [map, relief].map((data, n) => {
    const texture = new THREE.DataTexture(data, SIZE, SIZE);
    if (!n) texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    texture.userData.kept = true; // Used again on the next hole
    return texture;
  });
  baked.set(kind, pair);
  return pair;
}

/** Draws the textures that are not needed yet, one at a time while nothing else happens, so that later holes start at once. */
export function warmUp() {
  const kind = Object.keys(RECIPES).find((name) => !baked.has(name));
  if (kind) (window.requestIdleCallback ?? ((run) => setTimeout(run, 200)))(() => {
    bake(kind);
    warmUp();
  });
}

// --- Materials ---
const VERTEX = `
attribute vec2 age;
varying vec2 vAge;
varying vec3 vPlace;
uniform float time;
uniform float sway;
`;
const FRAGMENT = `
varying vec2 vAge;
varying vec3 vPlace;
uniform float time;
#if defined(MOSS) || defined(MASK)
uniform vec3 moss;
#endif
#if defined(MASK) || defined(FOAM)
uniform sampler2D mask;
uniform vec4 maskBox;
#endif
#ifdef MASK
uniform vec3 pool;
#endif
float wet = 0.0, puddle = 0.0, chalk = 0.0;
`;
/** Colours. `relief.a` is the height of the surface at this pixel, and `patches` changes slowly over many units. */
const AGE = `
vec4 relief = texture2D(normalMap, vNormalMapUv);
float patches = texture2D(normalMap, vPlace.xz * 0.021 + vPlace.y * 0.013).a * 0.55 + texture2D(normalMap, vPlace.zx * 0.057 + 0.37).a * 0.45;
vec3 upward = inverseTransformDirection(normalize(vNormal), viewMatrix);
diffuseColor.rgb *= 0.86 + 0.28 * patches;
#ifdef STRIPES
{
  // Mown in turns: the blades lean away or towards, which catches the light differently.
  float lane = fract(vPlace.z * 0.25);
  float edge = 0.012 + fwidth(vPlace.z) * 0.25;
  float stripe = smoothstep(0.0, edge, lane) - smoothstep(0.5 - edge * 0.5, 0.5 + edge * 0.5, lane);
  diffuseColor.rgb *= mix(vec3(0.76, 0.84, 0.78), vec3(1.1, 1.06, 0.98), stripe);
  // Dew
  wet = smoothstep(0.5, 0.72, patches) * 0.35 * smoothstep(0.45, 0.8, relief.a);
}
#endif
#ifdef GROUNDED
{
  float up = vPlace.y - (${GROUND.toFixed(2)});
  diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(-0.1, 1.1, up + (relief.a - 0.5) * 0.3));
  #ifdef TIDE
    wet = smoothstep(0.95, 0.5, up + (patches - 0.5) * 1.1 + (relief.a - 0.5) * 0.3);
  #endif
}
#endif
// Edges are rubbed down to something darker, more so where the surface is uneven.
float worn = smoothstep(0.25, 0.75, vAge.x * (0.75 + patches * 0.6) + (0.5 - relief.a) * 0.5 * step(0.01, vAge.x));
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.42, 0.36), worn * 0.75);
diffuseColor.rgb *= 1.0 - 0.6 * vAge.y;
#ifdef MOSS
{
  float up = vPlace.y - (${GROUND.toFixed(2)});
  // It climbs higher in some places than in others.
  float along = vPlace.x + vPlace.z;
  up += 0.3 * sin(along * 1.3) + 0.2 * sin(along * 3.7 + 1.0) + 0.12 * sin(along * 9.1 + vPlace.y * 3.0);
  float grown = smoothstep(0.35, 0.95, upward.y) * 0.42 + smoothstep(1.4, 0.0, up) * 0.4 + (1.0 - relief.a) * 0.28;
  chalk = smoothstep(0.62, 0.95, grown + (patches - 0.5) * 1.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, moss * (0.55 + 0.75 * relief.a), chalk * 0.9);
}
#endif
#ifdef MASK
{
  vec4 spots = texture2D(mask, (vPlace.xz - maskBox.xy) / maskBox.zw);
  float broken = texture2D(normalMap, vPlace.xz * 0.11).a * 0.6 + relief.a * 0.4 - 0.5;
  // Moss and bare ground
  float grown = smoothstep(0.4, 0.55, spots.g + broken * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, moss * (0.6 + 0.6 * relief.a), grown * 0.8);
  // Puddles in a ring of mud
  float depth = spots.r + broken * 0.42;
  wet = smoothstep(0.14, 0.4, depth);
  puddle = smoothstep(0.46, 0.5, depth);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.13, 0.075) * (0.6 + 0.6 * relief.a), smoothstep(0.1, 0.26, depth) * 0.9);
  // Seen from above, water shows little of the sky, so some of it is painted in.
  diffuseColor.rgb = mix(diffuseColor.rgb, pool, puddle * mix(0.6, 0.94, smoothstep(0.5, 0.8, depth)));
  // Things that stand here keep the light away.
  diffuseColor.rgb *= 1.0 - 0.55 * spots.b;
}
#endif
diffuseColor.rgb *= mix(1.0, 0.62, wet * (1.0 - puddle));
#ifdef WATER
{
  vec2 at = vPlace.xz;
  vec4 a = texture2D(normalMap, at * 0.09 + vec2(0.012, 0.02) * time);
  vec4 b = texture2D(normalMap, at.yx * 0.23 + vec2(-0.028, 0.017) * time);
  vec4 c = texture2D(normalMap, at * 0.021 - vec2(0.004, 0.003) * time);
  relief = vec4((a.xy + b.xy) * 0.5, a.z, a.a * b.a);
  // Calm and ruffled patches break up the shine.
  chalk = smoothstep(0.35, 0.65, c.a);
  diffuseColor.rgb *= 0.72 + 0.5 * a.a * b.a + 0.22 * c.a;
  float foam = smoothstep(0.58, 0.68, a.a * b.a + 0.06 * chalk) * 0.4;
  #ifdef CALM
    foam = 0.0;
  #endif
  #ifdef FOAM
    vec2 where = (at - maskBox.xy) / maskBox.zw;
    float near = texture2D(mask, where).a;
    float lap = near + sin(time * 0.9 + near * 9.0 + c.a * 8.0) * 0.035;
    foam = max(foam, smoothstep(0.8, 0.9, lap + (a.a * b.a - 0.3) * 0.35));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.72, 0.68), smoothstep(0.25, 1.0, near) * 0.45);
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.98, 0.97), foam);
  diffuseColor.a = mix(diffuseColor.a, 1.0, foam);
  puddle = foam;
}
#endif
#ifdef FRINGE
diffuseColor.a = smoothstep(0.42, 0.62, vAge.y * 0.95 + (relief.a - 0.5) * 0.7 + (patches - 0.5) * 0.4) * 0.92;
#endif
`;
const ROUGH = `
float roughnessFactor = roughness * relief.b;
roughnessFactor = mix(roughnessFactor, 1.0, worn * 0.5);
#ifdef MOSS
roughnessFactor = mix(roughnessFactor, 1.0, chalk);
#endif
roughnessFactor = mix(roughnessFactor, 0.16 + 0.5 * relief.a * patches, wet * 0.85);
#ifdef MASK
roughnessFactor = mix(roughnessFactor, 0.03 + 0.12 * patches, puddle);
#endif
#ifdef WATER
roughnessFactor = mix(roughness * (0.6 + 1.6 * chalk), 0.9, puddle);
#endif
`;
const NORMAL = `
vec2 lean = (relief.xy * 2.0 - 1.0) * normalScale;
#ifdef MASK
{
  // Water lies flat, with a faint ripple.
  vec2 ripple = texture2D(normalMap, vPlace.xz * 0.05 + time * 0.006).xy * 2.0 - 1.0;
  lean = mix(lean, ripple * 0.05, puddle);
  normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, puddle));
}
#endif
#ifdef WATER
  #ifdef CALM
    lean *= 0.3;
  #endif
  lean *= mix(0.55, 1.0, chalk) / (1.0 + 0.012 * length(vViewPosition));
#endif
normal = normalize(tbn * vec3(lean, sqrt(saturate(1.0 - dot(lean, lean)))));
`;
function age(shader) {
  Object.assign(shader.uniforms, shared, this.userData.uniforms);
  shader.vertexShader = VERTEX + shader.vertexShader
    .replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef SWAY
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
        #else
          vec3 root = position;
        #endif
        transformed.xz += vec2(0.8, 0.6) * sin(time * 1.7 + root.x * 0.35 + root.z * 0.28) * 0.12 * sway * position.y;
      #endif`)
    .replace("#include <project_vertex>", `#include <project_vertex>
      vec4 place = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        place = instanceMatrix * place;
      #endif
      vPlace = (modelMatrix * place).xyz;
      vAge = age;`);
  shader.fragmentShader = FRAGMENT + shader.fragmentShader
    .replace("#include <color_fragment>", `#include <color_fragment>\n${AGE}`)
    .replace("#include <roughnessmap_fragment>", ROUGH)
    .replace("#include <normal_fragment_maps>", NORMAL);
}
/**
 * A physically based material. kind: one of the surfaces above. depth: how strong its relief is.
 * is: what else happens to it, such as STRIPES, GROUNDED, TIDE, MOSS, MASK, WATER, CALM, FOAM, FRINGE or SWAY.
 */
export function made(kind, { is = [], uniforms = {}, depth = 1, moss, pool, ...look } = {}) {
  const [map, normalMap] = bake(kind);
  const material = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 1, normalScale: new THREE.Vector2(depth, depth), ...look });
  for (const name of is) material.defines[name] = "";
  if (moss) uniforms = { ...uniforms, moss: { value: new THREE.Color(moss) } };
  if (pool) uniforms = { ...uniforms, pool: { value: new THREE.Color(pool) } };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = age;
  return material;
}

/**
 * Prepares a shape for these materials. Each triangle gets its picture from the side it faces, at the same scale everywhere.
 * scale: how much larger the shape will be drawn. worn: rounded edges look used.
 */
export function dress(geometry, { scale = 1, worn = geometry.userData.worn } = {}) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const { position: at, normal } = flat.attributes;
  const uv = new Float32Array(at.count * 2);
  const ages = flat.attributes.age?.array ?? new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i += 3) {
    const side = [0, 0, 0];
    for (let n = i; n < i + 3; n++) {
      side[0] += normal.getX(n);
      side[1] += normal.getY(n);
      side[2] += normal.getZ(n);
    }
    const [x, y, z] = side.map(Math.abs);
    for (let n = i; n < i + 3; n++) {
      const point = y >= x && y >= z ? [at.getX(n), at.getZ(n)] : x >= z ? [at.getZ(n), at.getY(n)] : [at.getX(n), at.getY(n)];
      uv.set([(point[0] * scale) / SPAN, (point[1] * scale) / SPAN], n * 2);
      if (worn) ages[n * 2] = Math.min(1, (1 - Math.max(...[normal.getX(n), normal.getY(n), normal.getZ(n)].map(Math.abs))) * 3.4);
    }
  }
  flat.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  flat.setAttribute("age", new THREE.BufferAttribute(ages, 2));
  return flat;
}

// --- Outlines ---
/**
 * The same shape with one vertex where many meet, so that it can grow without tearing at its edges.
 * Returns nothing for shapes with holes in them: grown, those would show their dark inside as a loose shell.
 */
function weld(geometry) {
  const { position: at } = geometry.attributes;
  const index = geometry.index?.array;
  const ids = new Map();
  const points = [];
  const corner = (n) => {
    const i = index ? index[n] : n;
    const p = [at.getX(i), at.getY(i), at.getZ(i)];
    const key = p.map((v) => Math.round(v * 2000)).join();
    if (!ids.has(key)) {
      ids.set(key, points.length / 3);
      points.push(...p);
    }
    return ids.get(key);
  };
  const faces = [];
  const edges = new Map();
  for (let n = 0; n < (index?.length ?? at.count); n += 3) {
    const face = [corner(n), corner(n + 1), corner(n + 2)];
    if (new Set(face).size < 3) continue;
    faces.push(...face);
    face.forEach((a, i) => {
      const b = face[(i + 1) % 3];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      // Neighbours pass a shared edge in opposite directions.
      const [count, way] = edges.get(key) ?? [0, 0];
      edges.set(key, [count + 1, way + (a < b ? 1 : -1)]);
    });
  }
  if ([...edges.values()].some(([count, way]) => count % 2 || way)) return;
  const normals = new Float32Array(points.length);
  const [a, b, c, u, v, w] = Array.from({ length: 6 }, () => new THREE.Vector3());
  for (let n = 0; n < faces.length; n += 3) {
    [a, b, c].forEach((p, i) => p.fromArray(points, faces[n + i] * 3));
    w.crossVectors(u.subVectors(b, a), v.subVectors(c, a)).normalize();
    // Weighted by the angle, or else the way a side is cut into triangles would bend the normals.
    [[a, b, c], [b, c, a], [c, a, b]].forEach(([p, q, r], i) => {
      const angle = u.subVectors(q, p).angleTo(v.subVectors(r, p));
      for (let k = 0; k < 3; k++) normals[faces[n + i] * 3 + k] += w.getComponent(k) * angle;
    });
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  hull.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  hull.setIndex(faces);
  hull.normalizeNormals();
  return hull;
}
/** Grows the shape by a few pixels, but never by more than `most`, so that far and thin things do not turn into dark lumps. */
function growOutline(shader) {
  shader.uniforms.pixel = shared.pixel;
  shader.uniforms.most = { value: this.userData.most };
  shader.uniforms.wide = { value: this.userData.wide };
  shader.vertexShader = `uniform float pixel;\nuniform float most;\nuniform float wide;\n${shader.vertexShader}`.replace("#include <project_vertex>", `
    vec4 mvPosition = vec4(transformed, 1.0);
    vec3 away = normal;
    #ifdef USE_INSTANCING
      mvPosition = instanceMatrix * mvPosition;
      away = mat3(instanceMatrix) * away;
    #endif
    mvPosition = modelViewMatrix * mvPosition;
    mvPosition.xyz += normalize(normalMatrix * away) * min(most, wide * pixel * -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;`);
}
/** A dark line around a mesh. It is part of the mesh and moves with it. wide: in pixels. */
export function outline(mesh, color = mesh.material.color, { wide = 2, ...more } = {}) {
  const hull = mesh.geometry.userData.hull ?? weld(mesh.geometry);
  if (!hull) return;
  if (mesh.geometry.userData.kept) {
    mesh.geometry.userData.hull = hull;
    hull.userData.kept = true;
  }
  hull.computeBoundingBox();
  const size = hull.boundingBox.getSize(new THREE.Vector3());
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#101a2c"), 0.6).multiplyScalar(0.3), side: THREE.BackSide, ...more });
  material.userData.most = Math.min(0.055, Math.min(size.x, size.y, size.z) * 0.16);
  material.userData.wide = wide;
  material.onBeforeCompile = growOutline;
  let line;
  if (mesh.isInstancedMesh) {
    line = new THREE.InstancedMesh(hull, material, mesh.count);
    line.instanceMatrix = mesh.instanceMatrix;
  } else line = new THREE.Mesh(hull, material);
  mesh.add(line);
  return line;
}

// --- Air ---
/** The colour of haze in a direction. Towards the sun it is warmer. Colours here are what the screen shows. */
const HAZE = `
vec3 hazeTowards(vec3 way, vec3 haze) {
  float near = max(0.0, dot(way, ${sunText}));
  return mix(haze, vec3(1.0, 0.93, 0.78), 0.55 * pow(near, 5.0));
}`;
/** Changes how three.js draws haze and soft shadows. Only for pages that show the golf course. */
export function setAir() {
  const chunk = THREE.ShaderChunk;
  if (chunk.golf) return;
  chunk.golf = "";
  chunk.fog_pars_vertex = "#ifdef USE_FOG\nvarying vec3 vFogWay;\n#endif";
  // From the camera to this point, along the axes of the world
  chunk.fog_vertex = "#ifdef USE_FOG\nvFogWay = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif";
  chunk.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor;\nuniform float fogNear;\nuniform float fogFar;\nvarying vec3 vFogWay;\n${HAZE}\n#endif`;
  chunk.fog_fragment = `#ifdef USE_FOG
    float away = length(vFogWay);
    float through = max(0.0, away - fogNear) / (fogFar - fogNear);
    // It lies in the valleys and gets thinner higher up.
    float thin = exp(-0.012 * max(0.0, cameraPosition.y + vFogWay.y));
    float fogFactor = (1.0 - exp(-2.6 * through * (0.35 + through))) * mix(thin, 1.0, clamp(through - 0.6, 0.0, 1.0));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeTowards(vFogWay / away, fogColor), clamp(fogFactor, 0.0, 1.0));
  #endif`;
  // More samples than usual for a wide, soft edge, and no hard border where the shadow map ends
  const from = chunk.shadowmap_pars_fragment.indexOf("shadow = (");
  const end = ") * 0.2;";
  const to = chunk.shadowmap_pars_fragment.indexOf(end, from) + end.length;
  if (from < 0 || to < from) return;
  chunk.shadowmap_pars_fragment = `${chunk.shadowmap_pars_fragment.slice(0, from)}
    shadow = 0.0;
    for (int i = 0; i < 12; i++) shadow += texture(shadowMap, vec3(shadowCoord.xy + vogelDiskSample(i, 12, phi) * radius, shadowCoord.z));
    vec2 rim = smoothstep(0.0, 0.08, shadowCoord.xy) * smoothstep(1.0, 0.92, shadowCoord.xy);
    shadow = mix(1.0, shadow / 12.0, rim.x * rim.y);
  ${chunk.shadowmap_pars_fragment.slice(to)}`;
}

/** The sky. Its lower edge has the colour of the haze, so that the land fades into it. */
export function skyDome([high, low], { sun = true } = {}) {
  const screen = (color) => ({ value: new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace) });
  return new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 24), new THREE.ShaderMaterial({
    uniforms: { high: screen(high), low: screen(low) },
    defines: sun ? { DISC: "" } : {},
    vertexShader: `varying vec3 way;
      void main() {
        way = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec3 way;
      uniform vec3 high;
      uniform vec3 low;
      ${HAZE}
      void main() {
        vec3 to = normalize(way);
        vec3 color = mix(hazeTowards(to, low), high, 1.0 - exp(-3.6 * max(0.0, to.y - 0.02)));
        #ifdef DISC
          float near = max(0.0, dot(to, ${sunText}));
          color += vec3(1.0, 0.9, 0.7) * (0.25 * pow(near, 60.0) + smoothstep(0.9992, 0.9996, near));
          gl_FragColor = vec4(color, 1.0);
        #else
          // This one lights the scene. Below the horizon it is darker, like the ground.
          gl_FragColor = vec4(pow(color, vec3(2.2)) * mix(0.35, 1.0, smoothstep(-0.25, 0.05, to.y)), 1.0);
        #endif
      }`,
    side: THREE.BackSide, depthWrite: false,
  }));
}

/** Dust, pollen or snow that floats around the camera and shines towards the sun. */
export function motes({ color, size, count, fall }) {
  const box = new THREE.Vector3(44, 16, 44);
  const points = new Float32Array(count * 3).map(() => Math.random());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(points, 3));
  const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { ...shared, color: { value: new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace) }, size: { value: size }, box: { value: box }, fall: { value: fall }, scale: { value: 1 } },
    vertexShader: `uniform float time, sway, pixel, size, fall, scale;
      uniform vec3 box;
      varying float bright;
      void main() {
        float own = position.x * 40.0 + position.z * 17.0;
        float t = time * sway;
        vec3 at = position * box + vec3(t * 0.5 + sin(t * 0.6 + own) * 0.7, sin(t * 0.45 + own * 2.0) * 0.5 - t * fall, t * 0.25 + cos(t * 0.5 + own) * 0.7);
        // The same few motes surround the camera wherever it goes.
        vec3 way = mod(at - cameraPosition, box) - box * 0.5;
        vec4 seen = viewMatrix * vec4(cameraPosition + way, 1.0);
        float away = -seen.z;
        gl_Position = projectionMatrix * seen;
        gl_PointSize = clamp(size * (0.6 + 0.8 * position.y) / (pixel * max(0.1, away)), 1.2, 9.0) * scale;
        float toSun = max(0.0, dot(normalize(way), ${sunText}));
        bright = (0.6 + 0.4 * pow(toSun, 3.0)) * (0.65 + 0.35 * sin(t * 1.3 + own * 3.0)) * smoothstep(1.5, 4.0, away) * smoothstep(22.0, 13.0, length(way));
      }`,
    fragmentShader: `uniform vec3 color;
      varying float bright;
      void main() {
        float round = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(color, round * bright);
      }`,
    transparent: true, depthWrite: false,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
