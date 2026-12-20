// Flight model and sortie rules. Arcade-honest physics: throttle sets
// thrust, pitch trades speed for altitude, bank turns the nose, low
// speed stalls, fuel burns, terrain and hard arrivals cost hull.

import { PLANE, COURSE, SCORE } from './config.js';
import { RINGS, PHOTO_TARGET, FUEL_CANS, terrainHeight, clamp, wrapAngle } from './world.js';

export function newSortie() {
  return {
    phase: 'menu',           // menu | fly | paused | crashed | debrief
    camera: 'chase',         // chase | cockpit
    x: 0, y: PLANE.startAlt, z: 760,
    heading: 0, pitch: 0, roll: 0,
    speed: PLANE.startSpeed, vy: 0,
    throttle: 0.62, fuel: 100, hull: 100,
    ringIndex: 0, ringsHit: 0, centerHits: 0,
    photoDone: false, fuelPickups: 0,
    score: 0, time: 0, message: '', messageT: 0,
    stall: false, wind: 0, gustPhase: 0,
    landingGrade: '', shake: 0, propAngle: 0,
    prevRingDist: Infinity, warnedFuel: false,
    events: [],
  };
}

export function objective(s) {
  if (s.ringIndex < RINGS.length) {
    const r = RINGS[s.ringIndex];
    return { kind: 'ring', x: r.x, y: r.y, z: r.z, label: `Ring ${s.ringIndex + 1}/${RINGS.length} — ${r.label}` };
  }
  if (!s.photoDone) {
    return { kind: 'photo', x: PHOTO_TARGET.x, y: PHOTO_TARGET.y + 60, z: PHOTO_TARGET.z, label: `Photograph: ${PHOTO_TARGET.label}` };
  }
  const rw = COURSE.runway;
  return { kind: 'land', x: rw.x, y: 20, z: rw.z + 180, label: 'Land on Runway 36 — slow, level, gentle' };
}

function say(s, text) { s.message = text; s.messageT = 3.4; }

export function stepFlight(s, input, dt) {
  s.events.length = 0;
  if (s.phase !== 'fly') return;
  s.time += dt;
  s.messageT = Math.max(0, s.messageT - dt);
  s.shake = Math.max(0, s.shake - dt * 2.2);

  // Throttle and boost.
  if (input.throttleUp) s.throttle = clamp(s.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) s.throttle = clamp(s.throttle - dt * 0.65, 0, 1);
  const boosting = input.boost && s.fuel > 0;
  const thrust = s.fuel > 0 ? s.throttle : 0;

  // Stick: roll banks, pitch climbs/dives. Authority fades when slow.
  const authority = clamp(s.speed / 38, 0.35, 1.15);
  const targetRoll = input.roll * PLANE.maxRoll;
  s.roll += (targetRoll - s.roll) * Math.min(1, dt * 4.2);
  s.pitch = clamp(s.pitch + input.pitch * PLANE.pitchRate * authority * dt, -PLANE.maxPitch, PLANE.maxPitch);
  if (input.pitch === 0) s.pitch += (0 - s.pitch) * Math.min(1, dt * 0.28);

  // Stall: too slow with the nose up drops the nose and the wing.
  s.stall = s.speed < PLANE.minSpeed + 3 && s.pitch > 0.08;
  if (s.stall) {
    s.pitch -= dt * 0.85;
    s.roll += Math.sin(s.time * 7) * dt * 0.5;
    s.shake = Math.max(s.shake, 0.35);
    if (Math.floor(s.time * 2) !== Math.floor((s.time - dt) * 2)) s.events.push('warn');
  }

  // Energy: thrust accelerates, drag and climb bleed speed, dive gains.
  const drag = 0.0032 * s.speed * s.speed + (input.brake ? 7 : 0);
  const accel = thrust * 15 + (boosting ? 9 : 0) - drag - Math.sin(s.pitch) * 9.8;
  s.speed = clamp(s.speed + accel * dt, 6, PLANE.maxSpeed + (boosting ? 14 : 0));

  // Heading follows bank; aileron discipline is the whole game.
  s.heading = wrapAngle(s.heading + Math.sin(s.roll) * PLANE.turnRate * authority * dt * (46 / Math.max(24, s.speed)) ** 0.35);

  // Trade-wind gusts push the plane sideways, stronger near the peaks.
  s.gustPhase += dt;
  s.wind = Math.sin(s.gustPhase * 0.23) * 2.1 + Math.sin(s.gustPhase * 0.071) * 1.5;

  const fx = Math.sin(s.heading), fz = -Math.cos(s.heading);
  const rx = Math.cos(s.heading), rz = Math.sin(s.heading);
  const horiz = Math.cos(s.pitch) * s.speed;
  s.x += (fx * horiz + rx * s.wind) * dt;
  s.z += (fz * horiz + rz * s.wind) * dt;
  // Lift fades at approach speed, so a slow plane settles onto the
  // runway instead of floating the whole length of it.
  const liftSink = Math.max(0, 34 - s.speed) * 0.18;
  s.vy = Math.sin(s.pitch) * s.speed - liftSink - (s.stall ? 7 : 0) + (s.speed < PLANE.minSpeed ? -4 : 0);
  s.y += s.vy * dt;
  s.y = Math.min(s.y, 900);
  s.propAngle += dt * (6 + thrust * 46);

  // Fuel: full throttle and boost are decisions, not defaults.
  const burn = PLANE.fuelBurnIdle + thrust * (PLANE.fuelBurnFull - PLANE.fuelBurnIdle)
             + (boosting ? PLANE.boostBurn : 0);
  s.fuel = clamp(s.fuel - burn * dt, 0, 100);
  if (s.fuel < 25 && !s.warnedFuel) {
    s.warnedFuel = true;
    say(s, 'Fuel low — a canister detour may save the sortie');
    s.events.push('warn');
  }
  if (s.fuel <= 0 && s.throttle > 0) { s.throttle = 0; say(s, 'Engine starved — glide her home'); }

  checkObjectives(s);
  checkGround(s, dt);
}

function dist3(s, p) {
  return Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z);
}

function checkObjectives(s) {
  const obj = objective(s);
  if (obj.kind === 'ring') {
    const d = dist3(s, obj);
    if (d < COURSE.ringRadius) {
      const centred = d < COURSE.ringRadius * 0.42;
      s.ringsHit++;
      if (centred) s.centerHits++;
      s.score += SCORE.ring + (centred ? SCORE.ringCenterBonus : 0);
      say(s, centred ? `Dead centre! +${SCORE.ring + SCORE.ringCenterBonus}` : `Ring ${s.ringIndex + 1} threaded +${SCORE.ring}`);
      s.events.push(centred ? 'center' : 'ring');
      s.ringIndex++;
      s.prevRingDist = Infinity;
    }
  } else if (obj.kind === 'photo') {
    const flat = Math.hypot(s.x - PHOTO_TARGET.x, s.z - PHOTO_TARGET.z);
    if (flat < COURSE.photoRadius && s.y < COURSE.photoMaxAlt && s.y > PHOTO_TARGET.y) {
      s.photoDone = true;
      s.score += SCORE.photo;
      say(s, `Lighthouse photographed +${SCORE.photo} — now bring her home`);
      s.events.push('photo');
    }
  }
  for (const can of FUEL_CANS) {
    if (!can.taken && dist3(s, can) < 42) {
      can.taken = true;
      s.fuelPickups++;
      s.fuel = clamp(s.fuel + 38, 0, 100);
      s.score += SCORE.fuelPickup;
      say(s, `Fuel canister snagged +38% fuel`);
      s.events.push('fuel');
    }
  }
}

function onRunway(s) {
  const rw = COURSE.runway;
  return Math.abs(s.x - rw.x) < rw.width / 2 + 6
      && Math.abs(s.z - rw.z) < rw.length / 2;
}

function checkGround(s, dt) {
  const ground = Math.max(terrainHeight(s.x, s.z), 0);
  const agl = s.y - ground;
  if (agl > 3) return;

  const landing = objective(s).kind === 'land' || onRunway(s);
  const headingErr = Math.abs(wrapAngle(s.heading - COURSE.runway.heading));
  const gentle = s.vy > -COURSE.landing.maxSink;
  const slow = s.speed < COURSE.landing.maxSpeed;
  const level = Math.abs(s.roll) < COURSE.landing.maxBank;

  if (onRunway(s) && gentle && level && headingErr < COURSE.landing.maxHeadingErr) {
    // Touchdown: grade it, roll out, finish the sortie.
    const quality = clamp(1 - Math.abs(s.vy) / COURSE.landing.maxSink, 0, 1);
    s.landingGrade = !slow ? 'Fast but down' : quality > 0.75 ? 'Greased it' : quality > 0.45 ? 'Firm arrival' : 'Bounced her in';
    finishSortie(s, true);
    s.events.push('fanfare');
    return;
  }
  if (landing && onRunway(s) && s.vy > -9 && s.hull > 30) {
    s.hull -= 28;
    s.y = ground + 14;
    s.vy = 3;
    s.pitch = Math.max(s.pitch, 0.12);
    s.shake = 1;
    say(s, 'Hard bounce! Hull damaged — go around and try again');
    s.events.push('thud');
    return;
  }
  // Terrain, sea or a runway arrival outside the envelope.
  s.hull = 0;
  s.phase = 'crashed';
  s.shake = 1.6;
  s.landingGrade = ground <= 0 ? 'Ditched in the lagoon' : 'Flew into the island';
  s.events.push('crash');
}

function finishSortie(s, landed) {
  const timeBonus = Math.max(0, Math.round((SCORE.timeParSeconds - s.time) * 4));
  s.score += SCORE.landingBase + timeBonus
           + Math.round(s.fuel * SCORE.fuelBonusPerPct)
           + Math.round(s.hull * SCORE.hullBonusPerPct);
  s.phase = 'debrief';
  s.y = Math.max(s.y, terrainHeight(s.x, s.z) + 3);
}

export function gradeFor(s) {
  if (s.phase === 'crashed') return '—';
  if (s.score >= 12500) return 'S';
  if (s.score >= 10500) return 'A';
  if (s.score >= 8200) return 'B';
  if (s.score >= 5500) return 'C';
  return 'D';
}
