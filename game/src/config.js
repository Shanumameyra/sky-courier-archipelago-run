// Sky Courier — Archipelago Run: tuning constants in one place.
// World units are metres. Heading 0 faces north (-z), x grows east,
// altitude y grows up from sea level.

export const PLANE = {
  minSpeed: 16,        // m/s, below this the wing stalls
  cruiseSpeed: 46,
  maxSpeed: 82,
  startSpeed: 44,
  startAlt: 190,
  turnRate: 0.62,      // rad/s at full bank, scaled by speed
  pitchRate: 0.55,
  maxPitch: 0.62,
  maxRoll: 1.05,
  fuelBurnIdle: 0.16,  // %/s
  fuelBurnFull: 0.85,
  boostBurn: 1.7,
};

export const COURSE = {
  ringRadius: 34,
  photoRadius: 150,
  photoMaxAlt: 260,
  runway: { x: 0, z: 0, heading: 0, length: 620, width: 46 },
  landing: { maxSpeed: 34, maxSink: 4.2, maxBank: 0.22, maxHeadingErr: 0.30 },
};

export const SCORE = {
  ring: 1000,
  ringCenterBonus: 500,
  photo: 1500,
  fuelPickup: 250,
  landingBase: 2000,
  fuelBonusPerPct: 12,
  hullBonusPerPct: 8,
  timeParSeconds: 300,
};

export const COLOURS = {
  ink: '#10222e',
  paper: '#fff7e6',
  gold: '#ffb703',
  cyan: '#37e0d8',
  coral: '#ff6b57',
  green: '#52d273',
};
