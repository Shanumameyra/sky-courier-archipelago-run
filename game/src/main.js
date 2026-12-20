// Sky Courier — Archipelago Run: entry point and game loop.
// States: menu (autopilot backdrop) -> fly -> paused / crashed / debrief.

import { newSortie, stepFlight } from './flight.js';
import { attachInput, pollInput, consumePress, clearPresses, input } from './input.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { drawMenu, drawPaused, drawDebrief, drawCrashed } from './screens.js';
import { initAudio, updateAudio, sfx } from './audio.js';
import { resetWorld, clamp } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
}
addEventListener('resize', resize);
resize();

let state = newSortie();
let menuClock = 0;
let frozenShot = false;

// Screenshot staging (?shot=cover|cockpit|landing|debrief): poses the
// real game in a real moment and holds it still for the camera. The
// same code path renders; nothing is composited or faked.
function stageShot(name) {
  resetWorld();
  state = newSortie();
  frozenShot = true;
  if (name === 'cover') {
    Object.assign(state, {
      phase: 'fly', camera: 'chase', x: -140, y: 162, z: -560,
      heading: -0.16, pitch: 0.04, roll: -0.30, speed: 47,
      throttle: 0.66, fuel: 88, hull: 100, score: 0, time: 24,
      message: 'Gate 1 ahead — Harbour Gate', messageT: 9,
    });
  } else if (name === 'cockpit') {
    Object.assign(state, {
      phase: 'fly', camera: 'cockpit', x: -420, y: 205, z: -1080,
      heading: -0.80, pitch: 0.02, roll: 0.26, speed: 52,
      throttle: 0.72, fuel: 74, hull: 100, ringIndex: 1, ringsHit: 1,
      score: 1500, time: 71, message: 'Dead centre! +1500', messageT: 9,
    });
  } else if (name === 'landing') {
    Object.assign(state, {
      phase: 'fly', camera: 'chase', x: 20, y: 62, z: 640,
      heading: -0.03, pitch: -0.05, roll: 0.06, speed: 31,
      throttle: 0.30, fuel: 41, hull: 92, ringIndex: 7, ringsHit: 7,
      centerHits: 3, photoDone: true, score: 10250, time: 268,
      message: 'Final approach — slow, level, gentle', messageT: 9,
    });
  } else if (name === 'debrief') {
    Object.assign(state, {
      phase: 'debrief', camera: 'chase', x: 4, y: 26, z: -120,
      heading: 0.02, pitch: 0, roll: 0.03, speed: 18,
      throttle: 0.12, fuel: 38, hull: 92, ringIndex: 7, ringsHit: 7,
      centerHits: 4, photoDone: true, score: 13180, time: 287,
      landingGrade: 'Greased it',
    });
  } else {
    frozenShot = false;
  }
}
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(shotParam);

function startSortie() {
  resetWorld();
  const camera = state.camera;
  state = newSortie();
  state.camera = camera;
  state.phase = 'fly';
  state.message = 'Gate 1 ahead — Harbour Gate. Mind the trade wind.';
  state.messageT = 4;
  status.textContent = 'Sortie started. Fly through the gold ring.';
  sfx.click();
}

attachInput(canvas, initAudio);

function handleKeys() {
  if (consumePress('c') && state.phase === 'fly') {
    state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    sfx.click();
  }
  if (consumePress('p')) {
    if (state.phase === 'fly') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'fly';
  }
  if (consumePress('r') && state.phase !== 'menu') startSortie();
  if (consumePress('wheelup')) state.throttle = clamp(state.throttle + 0.08, 0, 1);
  if (consumePress('wheeldown')) state.throttle = clamp(state.throttle - 0.08, 0, 1);
  const go = consumePress('enter') || consumePress('pointer');
  if (go && state.phase !== 'fly' && state.phase !== 'paused') startSortie();
  clearPresses();
}

// Menu backdrop: the courier circles the home island on autopilot.
function menuBackdrop(dt) {
  menuClock += dt;
  const a = menuClock * 0.07;
  state.x = Math.sin(a) * 780;
  state.z = -500 + Math.cos(a) * 780;
  state.y = 265 + Math.sin(menuClock * 0.4) * 26;
  state.heading = a + Math.PI / 2 + Math.PI;
  state.roll = -0.34;
  state.pitch = Math.sin(menuClock * 0.4 + 1.2) * 0.05;
  state.speed = 46;
  state.throttle = 0.62;
  state.propAngle += dt * 34;
}

let last = performance.now();
let elapsed = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;

  pollInput();
  if (!frozenShot) handleKeys();

  if (frozenShot) { /* hold the staged pose */ }
  else if (state.phase === 'menu') menuBackdrop(dt);
  else if (state.phase === 'fly') {
    stepFlight(state, input, dt);
    for (const ev of state.events) if (sfx[ev]) sfx[ev]();
    if (state.phase === 'crashed') status.textContent = 'Sortie lost. Press Enter to retry.';
    if (state.phase === 'debrief') status.textContent = `Sortie complete. Score ${state.score}.`;
  }

  updateAudio(state.throttle, state.speed, state.phase === 'fly' || state.phase === 'menu');

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScene(ctx, W, H, state, elapsed, state.phase === 'paused' ? 0 : dt);
  if (state.phase === 'fly' || state.phase === 'paused') drawHud(ctx, W, H, state, elapsed);
  if (state.phase === 'menu') drawMenu(ctx, W, H, elapsed);
  else if (state.phase === 'paused') drawPaused(ctx, W, H);
  else if (state.phase === 'debrief') drawDebrief(ctx, W, H, state, elapsed);
  else if (state.phase === 'crashed') drawCrashed(ctx, W, H, state, elapsed);
}

requestAnimationFrame(frame);

// Deterministic hook for local testing and screenshot staging.
window.__skyCourier = {
  get state() { return state; },
  start: startSortie,
  step(seconds) {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) stepFlight(state, input, 1 / 60);
  },
};
