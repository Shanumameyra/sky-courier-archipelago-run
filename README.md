# Sky Courier — Archipelago Run

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Shanumameyra/sky-courier-archipelago-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Shanumameyra/sky-courier-archipelago-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A complete flight game in plain canvas JavaScript — no build step, no
network, no library. You are the archipelago's mail pilot: thread seven
gates over the islands, photograph the Lighthouse of the Crooked Reef
from below 260 m, mind your fuel (or detour for a canister), then land
on Runway 36 — slow, level and gentle — for a graded debrief.

![Cover](screenshots/1-cover.jpg)

## The sortie

1. **Seven gates** of rising difficulty — low over the harbour, a climb
   over the volcano shoulder, a trade-wind turn. Dead-centre passes pay
   a bonus.
2. **The photo run** — cross the lighthouse low enough for the camera.
3. **The landing** — PAPI lights, windsock crosswind and a hull that
   remembers a hard bounce. Grease it for the S stamp.

Fuel burns with throttle; boost is thirsty. Low speed with the nose up
stalls. Terrain, sea and a fast arrival all end the sortie.

## Controls

| Input | Action |
| --- | --- |
| W / S | throttle up / down |
| Shift | boost (burns fuel fast) |
| ← → or A / D | bank and turn — hold the bank to keep turning |
| ↓ / ↑ | pull up / push down, like a real stick |
| Mouse hold + drag | steer · wheel = throttle |
| Space | air brake |
| C | cockpit / chase camera |
| P | pause · R restart · Enter start |

## Instruments

Compass ribbon with objective bug, speed and altitude tapes, vertical
speed, artificial horizon, fuel/hull/throttle bars, wind readout,
mission card and a course minimap — in chase view and from the cockpit
with a moving yoke and throttle lever.

## Run it

```sh
node serve.ts          # http://localhost:8080
node --test tests/flight.test.mjs
MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in: game/, screenshots/, dossier.json
```

## Structure

- `game/src/world.js` — island heightfield, course, props, clouds
- `game/src/flight.js` — flight model and sortie rules
- `game/src/render.js` — pseudo-3D terrain, rings, runway, aircraft, cockpit
- `game/src/hud.js` — instruments and minimap
- `game/src/screens.js` — menu, pause, crash and debrief
- `game/src/input.js` / `audio.js` — keyboard/mouse/touch, procedural sound
- `game/src/main.js` — loop and states (`?shot=cover|cockpit|landing|debrief`
  stages the screenshot poses)

MIT licensed. Original art, names and sound; the only vendored file is
make.fun's own dossier library in `vendor/`.
