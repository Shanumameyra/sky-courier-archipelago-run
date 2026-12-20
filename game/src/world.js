// The archipelago: island heightfield, course rings, photo target,
// fuel canisters, runway and scattered props. Everything is a pure
// function of position or a fixed table, so every sortie is identical.

import { COURSE } from './config.js';

// Island peaks: [x, z, radius, height]. The runway sits on the flat
// home island around the origin; the course loops north over the rest.
const ISLANDS = [
  [0, 260, 600, 20],        // home island (flattened near runway below)
  [-620, -900, 620, 120],
  [520, -1500, 700, 165],
  [-260, -2350, 760, 210],
  [880, -3000, 640, 140],
  [-980, -3300, 700, 185],
  [120, -3950, 820, 235],
  [1500, -1200, 560, 95],
  [-1600, -1900, 600, 110],
  [1750, -3600, 680, 150],
  [-1750, -4300, 720, 175],
  [300, 1250, 640, 80],
];

function ripple(x, z) {
  return Math.sin(x * 0.011 + z * 0.007) * 6
       + Math.sin(x * 0.004 - z * 0.013) * 9
       + Math.sin((x + z) * 0.021) * 3;
}

export function terrainHeight(x, z) {
  let h = -14;
  for (const [ix, iz, r, peak] of ISLANDS) {
    const dx = x - ix, dz = z - iz;
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 < 4) h = Math.max(h, peak * Math.exp(-d2 * 1.9) - 12);
  }
  if (h > 2) h += ripple(x, z) * Math.min(1, h / 60);
  // Flatten the airfield plateau so the runway and apron sit level.
  const rw = COURSE.runway;
  const dx = Math.abs(x - rw.x), dz = Math.abs(z - rw.z);
  const flat = smoothBox(dx, dz, 150, 520, 260);
  return h * (1 - flat) + 6 * flat;
}

function smoothBox(dx, dz, hx, hz, feather) {
  const fx = clamp01((hx + feather - dx) / feather);
  const fz = clamp01((hz + feather - dz) / feather);
  const s = Math.min(fx, fz);
  return s * s * (3 - 2 * s);
}

export function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Course: seven rings of rising difficulty, then the lighthouse photo,
// then home to land. Ring altitude is absolute (sea level = 0).
export const RINGS = [
  { x: -180, y: 150, z: -780,  label: 'Harbour Gate' },
  { x: -640, y: 190, z: -1280, label: 'Palm Slalom' },
  { x: 60,   y: 260, z: -1850, label: 'The Climb' },
  { x: 620,  y: 300, z: -2450, label: 'Volcano Shoulder' },
  { x: 120,  y: 210, z: -3150, label: 'Low over the Lagoon' },
  { x: -720, y: 330, z: -3650, label: 'Trade-Wind Turn' },
  { x: -60,  y: 250, z: -4350, label: 'Far Beacon' },
];

export const PHOTO_TARGET = { x: 940, y: 96, z: -2980, label: 'Lighthouse of the Crooked Reef' };

export const FUEL_CANS = [
  { x: 420, y: 170, z: -2050, taken: false },
  { x: -420, y: 240, z: -3950, taken: false },
];

// Deterministic scatter: trees on green slopes, houses near the field,
// boats on the water. A tiny LCG keeps the layout identical per load.
function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export const PROPS = buildProps();

function buildProps() {
  const rnd = lcg(20261219);
  const props = [];
  for (let i = 0; i < 2600 && props.length < 900; i++) {
    const x = (rnd() - 0.5) * 5200;
    const z = 900 - rnd() * 6000;
    const h = terrainHeight(x, z);
    if (h > 14 && h < 150) props.push({ kind: 'tree', x, z, y: h, s: 0.8 + rnd() * 0.9, lean: rnd() });
  }
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (120 + rnd() * 130);
    const z = -420 + rnd() * 840;
    props.push({ kind: 'house', x, z, y: terrainHeight(x, z), s: 0.8 + rnd() * 0.7, hue: rnd() });
  }
  for (let i = 0; i < 22; i++) {
    const x = (rnd() - 0.5) * 4200;
    const z = 500 - rnd() * 5200;
    if (terrainHeight(x, z) < -4) props.push({ kind: 'boat', x, z, y: 0, s: 0.8 + rnd(), hue: rnd() });
  }
  props.push({ kind: 'lighthouse', x: PHOTO_TARGET.x, z: PHOTO_TARGET.z, y: terrainHeight(PHOTO_TARGET.x, PHOTO_TARGET.z), s: 1, hue: 0 });
  props.push({ kind: 'tower', x: 105, z: 190, y: terrainHeight(105, 190), s: 1, hue: 0 });
  return props;
}

// Clouds drift slowly east; positions wrap around the course.
export const CLOUDS = (() => {
  const rnd = lcg(777);
  const list = [];
  for (let i = 0; i < 46; i++) {
    list.push({
      x: (rnd() - 0.5) * 5600,
      y: 380 + rnd() * 260,
      z: 1000 - rnd() * 6400,
      s: 60 + rnd() * 130,
      puffs: 3 + Math.floor(rnd() * 4),
      seed: rnd() * 10,
    });
  }
  return list;
})();

export function resetWorld() {
  for (const can of FUEL_CANS) can.taken = false;
}
