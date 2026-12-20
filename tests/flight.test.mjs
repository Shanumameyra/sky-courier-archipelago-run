// Headless checks of the flight model and sortie rules: run with
// `node --test tests/flight.test.mjs` — no browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSortie, stepFlight, objective } from '../game/src/flight.js';
import { terrainHeight, RINGS } from '../game/src/world.js';

const idle = { pitch: 0, roll: 0, throttleUp: false, throttleDown: false, brake: false, boost: false };

function fly(s, input, seconds) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) stepFlight(s, input, 1 / 60);
}

test('terrain: runway plateau is flat, peaks rise, sea is low', () => {
  assert.ok(Math.abs(terrainHeight(0, 0) - 6) < 1.5);
  assert.ok(terrainHeight(120, -3950) > 150);
  assert.ok(terrainHeight(2400, -2000) < 2);
});

test('straight flight burns fuel and covers ground', () => {
  const s = newSortie();
  s.phase = 'fly';
  const z0 = s.z;
  fly(s, idle, 10);
  assert.ok(s.z < z0 - 300, `moved to ${s.z}`);
  assert.ok(s.fuel < 100 && s.fuel > 85);
  assert.equal(s.phase, 'fly');
});

test('banking turns the nose', () => {
  const s = newSortie();
  s.phase = 'fly';
  fly(s, { ...idle, roll: 1 }, 4);
  assert.ok(Math.abs(s.heading) > 0.5, `heading ${s.heading}`);
});

test('flying through ring 1 scores and advances the objective', () => {
  const s = newSortie();
  s.phase = 'fly';
  const r = RINGS[0];
  Object.assign(s, { x: r.x, y: r.y, z: r.z + 120, heading: 0, speed: 46 });
  fly(s, idle, 5);
  assert.equal(s.ringsHit, 1);
  assert.ok(s.score >= 1000);
  assert.equal(objective(s).kind, 'ring');
});

test('gentle runway arrival completes the sortie', () => {
  const s = newSortie();
  s.phase = 'fly';
  s.ringIndex = 7;
  s.photoDone = true;
  Object.assign(s, { x: 0, y: 26, z: 420, heading: 0, speed: 27, pitch: -0.06, throttle: 0.18 });
  // A pilot feathering the stick to hold about -1.6 m/s of descent.
  for (let i = 0; i < 14 * 60 && s.phase === 'fly'; i++) {
    const stick = Math.max(-1, Math.min(1, (-1.6 - s.vy) * 0.8));
    const rudder = Math.max(-1, Math.min(1, -s.x * 0.03 - s.heading * 2.2));
    stepFlight(s, { ...idle, pitch: stick, roll: rudder }, 1 / 60);
  }
  assert.equal(s.phase, 'debrief');
  assert.ok(s.score > 2000);
});

test('flying into an island crashes', () => {
  const s = newSortie();
  s.phase = 'fly';
  Object.assign(s, { x: 120, y: terrainHeight(120, -3950) + 30, z: -3800, heading: 0, pitch: -0.4, speed: 50 });
  fly(s, { ...idle, pitch: -1 }, 6);
  assert.equal(s.phase, 'crashed');
});

test('slow nose-up flight stalls and drops the nose', () => {
  const s = newSortie();
  s.phase = 'fly';
  Object.assign(s, { speed: 15, pitch: 0.4, throttle: 0.1, y: 500 });
  fly(s, { ...idle, pitch: 1 }, 2);
  assert.ok(s.pitch < 0.4, `pitch ${s.pitch}`);
});
