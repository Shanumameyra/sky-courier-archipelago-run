// Renderer: a painter's-algorithm pseudo-3D view. The camera rides
// behind (or inside) the courier plane; terrain is a projected
// heightfield grid, props and rings are projected billboards, and the
// aircraft is drawn as layered vector shapes with moving controls.

import { COURSE } from './config.js';
import { RINGS, FUEL_CANS, PROPS, CLOUDS, terrainHeight, clamp, lerp } from './world.js';
import { objective } from './flight.js';

let W = 0, H = 0, CX = 0, CY = 0, FOCAL = 0;
let cam = { x: 0, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0, pitch: 0, roll: 0 };
const exhaust = [];

function setupCamera(s) {
  const fx = Math.sin(s.heading), fz = -Math.cos(s.heading);
  const rx = Math.cos(s.heading), rz = Math.sin(s.heading);
  if (s.camera === 'cockpit' && s.phase !== 'menu') {
    cam = { x: s.x + fx * 2, y: s.y + 2.2, z: s.z + fz * 2, fx, fz, rx, rz, pitch: s.pitch * 0.92, roll: s.roll * 0.85 };
  } else {
    const back = 34, up = 11;
    cam = {
      x: s.x - fx * back, y: s.y + up, z: s.z - fz * back,
      fx, fz, rx, rz, pitch: s.pitch * 0.5 - 0.055, roll: s.roll * 0.5,
    };
  }
}

// Project a world point; returns [sx, sy, depth, scale] or null behind.
function project(x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const fwd = dx * cam.fx + dz * cam.fz;
  const right = dx * cam.rx + dz * cam.rz;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const depth = fwd * cp + dy * sp;
  if (depth < 4) return null;
  const vert = dy * cp - fwd * sp;
  let sx = CX + (right / depth) * FOCAL;
  let sy = CY - (vert / depth) * FOCAL;
  if (cam.roll) {
    const cos = Math.cos(-cam.roll), sin = Math.sin(-cam.roll);
    const ox = sx - CX, oy = sy - CY;
    sx = CX + ox * cos - oy * sin;
    sy = CY + ox * sin + oy * cos;
  }
  return [sx, sy, depth, FOCAL / depth];
}

function hash2(a, b) {
  let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function mix(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}
function css(c, a = 1) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }

const HAZE = [196, 222, 235];

function terrainColour(h, slope, gx, gz) {
  let c;
  if (h < 0.5) c = mix([18, 96, 140], [38, 150, 180], clamp((h + 14) / 15, 0, 1));
  else if (h < 5) c = [238, 214, 160];                       // sand
  else if (h < 55) c = mix([86, 168, 92], [66, 146, 82], hash2(gx, gz) * 0.35);
  else if (h < 130) c = mix([52, 122, 74], [76, 132, 80], hash2(gz, gx) * 0.5);
  else if (h < 190) c = mix([110, 104, 92], [140, 128, 108], hash2(gx, gz));
  else c = mix([168, 164, 158], [245, 248, 250], clamp((h - 190) / 60, 0, 1));
  const shade = clamp(1 - slope * 0.012, 0.62, 1.08);
  return [c[0] * shade, c[1] * shade, c[2] * shade];
}

function drawSky(ctx, s, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a6db0');
  g.addColorStop(0.42, '#7db8dd');
  g.addColorStop(0.62, '#cfe7ef');
  g.addColorStop(0.72, '#ffe3b3');
  g.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Sun low in the east-north-east; it slides across the canopy as you turn.
  const sunBearing = 0.85;
  const rel = Math.atan2(Math.sin(sunBearing - s.heading), Math.cos(sunBearing - s.heading));
  if (Math.abs(rel) < 1.5) {
    const sx = CX + Math.tan(rel) * FOCAL;
    const sy = CY - (0.30 - cam.pitch) * FOCAL;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.42);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.12, 'rgba(255,214,140,0.55)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath(); ctx.arc(sx, sy, H * 0.035, 0, 7); ctx.fill();
  }

  // Clouds: soft puff clusters, wrapped around the course.
  for (const c of CLOUDS) {
    let cx = c.x + ((time * 6) % 5600);
    if (cx > 2800) cx -= 5600;
    const p = project(cx, c.y, c.z);
    if (!p || p[2] > 4200) continue;
    const r = c.s * p[3];
    if (r < 3) continue;
    ctx.fillStyle = `rgba(255,252,246,${clamp(0.55 - p[2] / 9000, 0.15, 0.55)})`;
    for (let i = 0; i < c.puffs; i++) {
      const ox = (hash2(c.seed, i) - 0.5) * r * 2.4;
      const oy = (hash2(i, c.seed) - 0.5) * r * 0.55;
      ctx.beginPath();
      ctx.ellipse(p[0] + ox, p[1] + oy, r * (0.55 + hash2(i, 3) * 0.5), r * 0.34, 0, 0, 7);
      ctx.fill();
    }
  }
}

const ROWS = [26, 48, 76, 112, 158, 216, 288, 376, 482, 612, 772, 966, 1206, 1500, 1860, 2300];
const COLS = 27;

function drawTerrain(ctx) {
  const grid = [];
  for (let r = 0; r < ROWS.length; r++) {
    const d = ROWS[r];
    const row = [];
    for (let c = 0; c < COLS; c++) {
      const t = (c / (COLS - 1)) * 2 - 1;
      const lat = t * d * 1.35;
      const x = cam.x + cam.fx * d + cam.rx * lat;
      const z = cam.z + cam.fz * d + cam.rz * lat;
      const h = Math.max(terrainHeight(x, z), -2);
      row.push({ x, z, h, p: project(x, h, z) });
    }
    grid.push(row);
  }
  for (let r = ROWS.length - 2; r >= 0; r--) {
    for (let c = 0; c < COLS - 1; c++) {
      const a = grid[r][c], b = grid[r][c + 1], d2 = grid[r + 1][c + 1], e = grid[r + 1][c];
      if (!a.p || !b.p || !d2.p || !e.p) continue;
      const h = (a.h + b.h + d2.h + e.h) / 4;
      const slope = Math.abs(a.h - d2.h) + Math.abs(b.h - e.h);
      let col = terrainColour(h, slope, Math.round(a.x / 90), Math.round(a.z / 90));
      const hazeT = clamp((ROWS[r] - 500) / 1900, 0, 0.82);
      col = mix(col, HAZE, hazeT);
      ctx.fillStyle = css(col);
      ctx.beginPath();
      ctx.moveTo(a.p[0], a.p[1]); ctx.lineTo(b.p[0], b.p[1]);
      ctx.lineTo(d2.p[0], d2.p[1]); ctx.lineTo(e.p[0], e.p[1]);
      ctx.closePath(); ctx.fill();
      // Sun glints on the water.
      if (h < 0.5 && hash2(Math.round(a.x / 60), Math.round(a.z / 60)) > 0.86) {
        ctx.fillStyle = 'rgba(255,240,200,0.35)';
        ctx.fillRect((a.p[0] + d2.p[0]) / 2, (a.p[1] + d2.p[1]) / 2, Math.max(1, a.p[3] * 6), 1.4);
      }
    }
  }
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fill();
}

function drawRunway(ctx, s, time) {
  const rw = COURSE.runway;
  const y = terrainHeight(rw.x, rw.z) + 0.4;
  const hw = rw.width / 2, hl = rw.length / 2;
  poly(ctx, [
    project(rw.x - hw - 14, y - 0.2, rw.z - hl - 14), project(rw.x + hw + 14, y - 0.2, rw.z - hl - 14),
    project(rw.x + hw + 14, y - 0.2, rw.z + hl + 14), project(rw.x - hw - 14, y - 0.2, rw.z + hl + 14),
  ], '#7d8a72');
  poly(ctx, [
    project(rw.x - hw, y, rw.z - hl), project(rw.x + hw, y, rw.z - hl),
    project(rw.x + hw, y, rw.z + hl), project(rw.x - hw, y, rw.z + hl),
  ], '#3c434c');
  // Centreline dashes and threshold piano keys.
  ctx.fillStyle = '#f4f1e4';
  for (let z = -hl + 40; z < hl - 30; z += 62) {
    poly(ctx, [
      project(rw.x - 1.1, y + 0.15, rw.z + z), project(rw.x + 1.1, y + 0.15, rw.z + z),
      project(rw.x + 1.1, y + 0.15, rw.z + z + 30), project(rw.x - 1.1, y + 0.15, rw.z + z + 30),
    ], '#f4f1e4');
  }
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const x = rw.x + i * 5.6;
      poly(ctx, [
        project(x - 1.5, y + 0.15, rw.z + end * (hl - 8)), project(x + 1.5, y + 0.15, rw.z + end * (hl - 8)),
        project(x + 1.5, y + 0.15, rw.z + end * (hl - 52)), project(x - 1.5, y + 0.15, rw.z + end * (hl - 52)),
      ], '#f4f1e4');
    }
  }
  // Edge lights and PAPI glidepath lights.
  const blink = Math.sin(time * 4) > 0;
  for (let z = -hl; z <= hl; z += 52) {
    for (const side of [-1, 1]) {
      const p = project(rw.x + side * (hw + 3), y + 1, rw.z + z);
      if (!p) continue;
      ctx.fillStyle = blink ? '#ffe9a8' : '#c9a94e';
      ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1, p[3] * 1.1), 0, 7); ctx.fill();
    }
  }
  const glide = s.y - y - Math.max(0, (s.z - (rw.z + hl)) * 0.052);
  for (let i = 0; i < 4; i++) {
    const p = project(rw.x - hw - 12 - i * 5, y + 1.4, rw.z + hl - 130);
    if (!p) continue;
    ctx.fillStyle = glide > (i - 1.5) * 7 ? '#ffffff' : '#ff4b3e';
    ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1.4, p[3] * 1.6), 0, 7); ctx.fill();
  }
  const num = project(rw.x, y + 0.2, rw.z + hl - 95);
  if (num && num[3] > 0.12) {
    ctx.fillStyle = 'rgba(244,241,228,0.92)';
    ctx.font = `700 ${Math.min(46, num[3] * 24)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('36', num[0], num[1]);
  }
}

function drawProps(ctx, time) {
  const near = [];
  for (const p of PROPS) {
    const dx = p.x - cam.x, dz = p.z - cam.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1750 * 1750) near.push([d2, p]);
  }
  near.sort((a, b) => b[0] - a[0]);
  for (const [, p] of near) {
    const base = project(p.x, p.y, p.z);
    if (!base) continue;
    const u = base[3]; // pixels per metre
    if (u < 0.02) continue;
    const [bx, by] = base;
    if (p.kind === 'tree') {
      const th = 13 * p.s * u;
      ctx.strokeStyle = '#5a4030';
      ctx.lineWidth = Math.max(1, u * 0.9);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + th * 0.08, by - th * 0.42); ctx.stroke();
      ctx.fillStyle = p.lean > 0.5 ? '#2e7d4f' : '#3f9e5f';
      for (let i = 0; i < 3; i++) {
        const wHalf = th * (0.34 - i * 0.08), ty = by - th * (0.34 + i * 0.24);
        ctx.beginPath();
        ctx.moveTo(bx - wHalf, ty); ctx.lineTo(bx + wHalf, ty); ctx.lineTo(bx, ty - th * 0.4);
        ctx.closePath(); ctx.fill();
      }
    } else if (p.kind === 'house') {
      const wHalf = 8 * p.s * u, hh = 6 * p.s * u;
      ctx.fillStyle = ['#f2e3c6', '#e8b4a0', '#bcd6e8', '#f6f0dc'][Math.floor(p.hue * 4) % 4];
      ctx.fillRect(bx - wHalf, by - hh, wHalf * 2, hh);
      ctx.fillStyle = '#b5502f';
      ctx.beginPath();
      ctx.moveTo(bx - wHalf * 1.15, by - hh); ctx.lineTo(bx + wHalf * 1.15, by - hh);
      ctx.lineTo(bx, by - hh * 1.75); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,214,120,0.9)';
      ctx.fillRect(bx - wHalf * 0.45, by - hh * 0.62, Math.max(1, u * 1.6), Math.max(1, u * 1.6));
    } else if (p.kind === 'boat') {
      const wHalf = 9 * p.s * u;
      ctx.fillStyle = '#8a4b32';
      ctx.beginPath();
      ctx.moveTo(bx - wHalf, by); ctx.lineTo(bx + wHalf, by);
      ctx.lineTo(bx + wHalf * 0.6, by + u * 2.4); ctx.lineTo(bx - wHalf * 0.6, by + u * 2.4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff8ea';
      ctx.beginPath();
      ctx.moveTo(bx, by - u * 15 * p.s); ctx.lineTo(bx, by - u * 1);
      ctx.lineTo(bx + wHalf * 0.85, by - u * 1); ctx.closePath(); ctx.fill();
    } else if (p.kind === 'lighthouse') {
      const hh = 58 * u, wHalf = 6.5 * u;
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#f4f1e4' : '#d8402e';
        const y0 = by - (hh * i) / 5, y1 = by - (hh * (i + 1)) / 5;
        const taper = 1 - i * 0.09;
        ctx.fillRect(bx - wHalf * taper, y1, wHalf * 2 * taper, y0 - y1 + 1);
      }
      ctx.fillStyle = '#24313c';
      ctx.fillRect(bx - wHalf * 0.7, by - hh - u * 6, wHalf * 1.4, u * 6);
      const beamA = time * 0.7;
      const tip = project(p.x + Math.sin(beamA) * 320, p.y + 56, p.z + Math.cos(beamA) * 320);
      if (tip) {
        ctx.strokeStyle = 'rgba(255,240,180,0.35)';
        ctx.lineWidth = Math.max(1, u * 3);
        ctx.beginPath(); ctx.moveTo(bx, by - hh - u * 3); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
      }
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(bx, by - hh - u * 3, Math.max(1.5, u * 2.6), 0, 7); ctx.fill();
    } else if (p.kind === 'tower') {
      const hh = 34 * u;
      ctx.fillStyle = '#d9dee2';
      ctx.fillRect(bx - u * 4, by - hh, u * 8, hh);
      ctx.fillStyle = '#274b63';
      ctx.fillRect(bx - u * 6.5, by - hh - u * 7, u * 13, u * 7);
      ctx.fillStyle = '#9fd8e8';
      ctx.fillRect(bx - u * 5.5, by - hh - u * 6, u * 11, u * 4);
    }
  }
}

function ringNormal(i) {
  const prev = i === 0 ? { x: 0, z: 760 } : RINGS[i - 1];
  const r = RINGS[i];
  const dx = r.x - prev.x, dz = r.z - prev.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, z: dz / len };
}

function drawRings(ctx, s, time) {
  for (let i = RINGS.length - 1; i >= 0; i--) {
    const r = RINGS[i];
    const n = ringNormal(i);
    const ux = -n.z, uz = n.x; // horizontal axis of the ring plane
    const active = i === s.ringIndex && s.phase !== 'menu';
    const done = i < s.ringIndex;
    const pulse = active ? 1 + Math.sin(time * 5) * 0.045 : 1;
    const pts = [];
    for (let k = 0; k <= 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      const px = r.x + ux * Math.cos(a) * COURSE.ringRadius * pulse;
      const pz = r.z + uz * Math.cos(a) * COURSE.ringRadius * pulse;
      const py = r.y + Math.sin(a) * COURSE.ringRadius * pulse;
      pts.push(project(px, py, pz));
    }
    if (pts.some((p) => !p)) continue;
    const depth = pts[0][2];
    const width = clamp(FOCAL / depth * 2.6, 1.2, 15);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = done ? 'rgba(82,210,115,0.4)' : active ? 'rgba(255,183,3,0.35)' : 'rgba(55,224,216,0.28)';
    ctx.lineWidth = width * 2.6;
    ctx.beginPath();
    pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
    ctx.strokeStyle = done ? '#52d273' : active ? '#ffb703' : '#37e0d8';
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
    // Flags on the rim so the ring reads as a built gate, not a halo.
    for (let k = 0; k < 8; k++) {
      const p = pts[Math.floor(k * 28 / 8)];
      ctx.fillStyle = k % 2 ? '#ff6b57' : '#fff7e6';
      const fs = clamp(FOCAL / depth * 5, 2, 22);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + fs, p[1] + fs * 0.32); ctx.lineTo(p[0], p[1] + fs * 0.64);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawFuelCans(ctx, time) {
  for (const can of FUEL_CANS) {
    if (can.taken) continue;
    const bob = Math.sin(time * 2.2 + can.x) * 4;
    const p = project(can.x, can.y + bob, can.z);
    if (!p) continue;
    const u = p[3];
    const wHalf = clamp(u * 7, 3, 60), hh = clamp(u * 10, 4, 86);
    ctx.strokeStyle = 'rgba(255,107,87,0.55)';
    ctx.lineWidth = Math.max(1, u * 1.4);
    ctx.beginPath(); ctx.arc(p[0], p[1], wHalf * 1.9, 0, 7); ctx.stroke();
    ctx.fillStyle = '#d8402e';
    ctx.fillRect(p[0] - wHalf, p[1] - hh, wHalf * 2, hh * 2);
    ctx.strokeStyle = '#fff7e6';
    ctx.lineWidth = Math.max(1, u * 1.6);
    ctx.beginPath();
    ctx.moveTo(p[0] - wHalf * 0.7, p[1] - hh * 0.7); ctx.lineTo(p[0] + wHalf * 0.7, p[1] + hh * 0.7);
    ctx.moveTo(p[0] + wHalf * 0.7, p[1] - hh * 0.7); ctx.lineTo(p[0] - wHalf * 0.7, p[1] + hh * 0.7);
    ctx.stroke();
    ctx.fillStyle = '#fff7e6';
    ctx.font = `700 ${clamp(u * 8, 8, 30)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('FUEL', p[0], p[1] - hh - 6);
  }
}

function drawBeacon(ctx, s, time) {
  if (s.phase !== 'fly') return;
  const obj = objective(s);
  const base = project(obj.x, Math.max(terrainHeight(obj.x, obj.z), 0), obj.z);
  const top = project(obj.x, obj.y + 130, obj.z);
  if (base && top) {
    const g = ctx.createLinearGradient(0, top[1], 0, base[1]);
    g.addColorStop(0, 'rgba(255,183,3,0)');
    g.addColorStop(1, 'rgba(255,183,3,0.30)');
    ctx.fillStyle = g;
    const wHalf = clamp(base[3] * 10, 2, 60);
    ctx.fillRect(base[0] - wHalf, top[1], wHalf * 2, base[1] - top[1]);
  }
  const p = project(obj.x, obj.y + COURSE.ringRadius + 26 + Math.sin(time * 3) * 5, obj.z);
  if (p) {
    const fs = clamp(p[3] * 14, 8, 44);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(p[0] - fs, p[1] - fs * 0.7); ctx.lineTo(p[0] + fs, p[1] - fs * 0.7); ctx.lineTo(p[0], p[1] + fs * 0.5);
    ctx.closePath(); ctx.fill();
  }
}

function drawShadow(ctx, s) {
  const g = Math.max(terrainHeight(s.x, s.z), 0);
  const p = project(s.x, g + 0.6, s.z);
  if (!p) return;
  const agl = s.y - g;
  const r = clamp(p[3] * 15 * (1 + agl / 300), 4, 190);
  ctx.fillStyle = `rgba(10,30,40,${clamp(0.34 - agl / 900, 0.05, 0.34)})`;
  ctx.beginPath();
  ctx.ellipse(p[0], p[1], r, r * 0.3, 0, 0, 7);
  ctx.fill();
}

// The courier plane from behind-above: layered wings with ailerons that
// deflect with roll, striped tail, glass canopy, spinning prop blur,
// blinking nav lights and exhaust puffs.
function drawPlane(ctx, s, time, dt) {
  const scale = Math.min(W, H) / 900;
  const bobY = Math.sin(time * 2.1) * 3 * scale;
  const px = CX + s.roll * -W * 0.012;
  const py = H * 0.70 + bobY + s.pitch * H * 0.045;
  const shakeX = s.shake ? (Math.random() - 0.5) * s.shake * 9 : 0;
  const shakeY = s.shake ? (Math.random() - 0.5) * s.shake * 9 : 0;

  ctx.save();
  ctx.translate(px + shakeX, py + shakeY);
  ctx.rotate(s.roll * 0.82);
  ctx.scale(scale, scale);

  const aileron = clamp(s.roll, -1, 1) * 13;
  // Main wing (behind fuselage), coral tips, cream centre.
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath();
  ctx.moveTo(-252, 26); ctx.lineTo(-58, -6); ctx.lineTo(58, -6); ctx.lineTo(252, 26);
  ctx.lineTo(244, 52); ctx.lineTo(60, 30); ctx.lineTo(-60, 30); ctx.lineTo(-244, 52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-252, 26); ctx.lineTo(-196, 16); ctx.lineTo(-192, 42); ctx.lineTo(-244, 52);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(252, 26); ctx.lineTo(196, 16); ctx.lineTo(192, 42); ctx.lineTo(244, 52);
  ctx.closePath(); ctx.fill();
  // Ailerons.
  ctx.fillStyle = '#d9c9a3';
  ctx.save(); ctx.translate(-150, 40); ctx.rotate(aileron * 0.012);
  ctx.fillRect(-86, -5, 92, 11); ctx.restore();
  ctx.save(); ctx.translate(150, 40); ctx.rotate(-aileron * 0.012);
  ctx.fillRect(-6, -5, 92, 11); ctx.restore();
  // Roundels.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1d6f8e';
    ctx.beginPath(); ctx.ellipse(side * 150, 22, 21, 10, side * 0.1, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.ellipse(side * 150, 22, 10, 5, side * 0.1, 0, 7); ctx.fill();
  }

  // Tailplane and fin with stripes.
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath();
  ctx.moveTo(-96, 118); ctx.lineTo(-24, 100); ctx.lineTo(24, 100); ctx.lineTo(96, 118);
  ctx.lineTo(88, 134); ctx.lineTo(-88, 134); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-7, 128); ctx.lineTo(-5, 58); ctx.lineTo(4, 44); ctx.lineTo(10, 128);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffb703';
  ctx.fillRect(-6, 82, 15, 9);
  ctx.fillStyle = '#1d6f8e';
  ctx.fillRect(-6, 98, 15, 9);

  // Fuselage tapering to the tail.
  ctx.fillStyle = '#f7efdb';
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(30, -108, 38, -58, 34, -6);
  ctx.bezierCurveTo(30, 52, 18, 104, 7, 132);
  ctx.lineTo(-7, 132);
  ctx.bezierCurveTo(-18, 104, -30, 52, -34, -6);
  ctx.bezierCurveTo(-38, -58, -30, -108, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-34, -16); ctx.lineTo(34, -16); ctx.lineTo(31, 8); ctx.lineTo(-31, 8);
  ctx.closePath(); ctx.fill();
  // Canopy glass with a sky reflection and the pilot's helmet.
  const glass = ctx.createLinearGradient(0, -96, 0, -30);
  glass.addColorStop(0, '#bfe6f2');
  glass.addColorStop(0.55, '#4d90b8');
  glass.addColorStop(1, '#274b63');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -62, 21, 37, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.ellipse(0, -52, 10, 12, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-8, -80, 6, 16, 0.35, 0, 7); ctx.fill();
  // Cargo pod under the belly.
  ctx.fillStyle = '#1d6f8e';
  ctx.beginPath(); ctx.ellipse(0, 44, 17, 30, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffb703';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✉', 0, 50);

  // Propeller blur disc and spinner at the nose.
  ctx.fillStyle = 'rgba(30,40,50,0.20)';
  ctx.beginPath(); ctx.ellipse(0, -118, 74, 15, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,50,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = s.propAngle + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -70, -118 + Math.sin(a) * 13);
    ctx.lineTo(Math.cos(a) * 70, -118 - Math.sin(a) * 13);
    ctx.stroke();
  }
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.ellipse(0, -118, 11, 8, 0, 0, 7); ctx.fill();

  // Nav lights: red left, green right, white tail strobe.
  const strobe = (time % 1.1) < 0.09;
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath(); ctx.arc(-250, 38, 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#34e07a';
  ctx.beginPath(); ctx.arc(250, 38, 5, 0, 7); ctx.fill();
  if (strobe) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 136, 6, 0, 7); ctx.fill();
  }
  ctx.restore();

  // Exhaust puffs trail behind the cowling.
  if (dt > 0 && s.throttle > 0.05 && s.phase === 'fly') {
    exhaust.push({ x: px + (Math.random() - 0.5) * 14, y: py + 30 * scale, r: 3, a: 0.32 });
  }
  for (let i = exhaust.length - 1; i >= 0; i--) {
    const p = exhaust[i];
    p.y += dt * 130; p.r += dt * 26; p.a -= dt * 0.55;
    if (p.a <= 0) { exhaust.splice(i, 1); continue; }
    ctx.fillStyle = `rgba(240,244,246,${p.a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
}

// Cockpit frame: pillars, glareshield and a lit panel the HUD gauges
// sit on. Drawn after the world, before the HUD.
function drawCockpit(ctx, s, time) {
  const panelY = H * 0.70;
  ctx.fillStyle = '#1c2b36';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, panelY + H * 0.06);
  ctx.quadraticCurveTo(W * 0.5, panelY - H * 0.045, W, panelY + H * 0.06);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#26394a';
  ctx.fillRect(0, panelY + H * 0.075, W, 3);
  // Windshield pillars and centre post.
  ctx.fillStyle = '#16222c';
  for (const side of [0, 1]) {
    ctx.beginPath();
    const x = side ? W : 0;
    ctx.moveTo(x, 0); ctx.lineTo(x + (side ? -W * 0.055 : W * 0.055), 0);
    ctx.lineTo(x + (side ? -W * 0.16 : W * 0.16), panelY + H * 0.05);
    ctx.lineTo(x, panelY + H * 0.05);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillRect(W / 2 - 4, 0, 8, H * 0.16);
  // Yoke that turns with roll and pushes with pitch.
  const yokeX = W / 2, yokeY = H * 0.90 + s.pitch * H * 0.03;
  ctx.save();
  ctx.translate(yokeX, yokeY);
  ctx.rotate(s.roll * 0.8);
  ctx.strokeStyle = '#0e161e';
  ctx.lineWidth = Math.max(6, H * 0.012);
  ctx.beginPath(); ctx.arc(0, 0, H * 0.085, Math.PI * 0.15, Math.PI * 0.85, true); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, H * 0.02); ctx.lineTo(0, H * 0.11); ctx.stroke();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.arc(0, H * 0.035, H * 0.016, 0, 7); ctx.fill();
  ctx.restore();
  // Throttle quadrant with a moving lever.
  const qx = W * 0.80, qy = H * 0.97;
  ctx.fillStyle = '#101c26';
  ctx.fillRect(qx - W * 0.035, qy - H * 0.16, W * 0.07, H * 0.16);
  ctx.strokeStyle = '#ffb703';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(qx, qy);
  ctx.lineTo(qx, qy - H * 0.035 - s.throttle * H * 0.11);
  ctx.stroke();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.arc(qx, qy - H * 0.035 - s.throttle * H * 0.11, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#cfe3ee';
  ctx.font = `600 ${Math.max(10, H * 0.016)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('THR', qx, qy + 4);
}

export function drawScene(ctx, w, h, s, time, dt) {
  W = w; H = h; CX = w / 2; CY = h * 0.46; FOCAL = h * 1.02;
  setupCamera(s);
  const shakeX = s.shake ? (Math.random() - 0.5) * s.shake * 7 : 0;
  const shakeY = s.shake ? (Math.random() - 0.5) * s.shake * 7 : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawSky(ctx, s, time);
  drawTerrain(ctx);
  drawRunway(ctx, s, time);
  drawProps(ctx, time);
  drawFuelCans(ctx, time);
  drawRings(ctx, s, time);
  drawBeacon(ctx, s, time);
  drawShadow(ctx, s);
  ctx.restore();
  if (s.camera === 'cockpit' && s.phase !== 'menu') drawCockpit(ctx, s, time);
  else drawPlane(ctx, s, time, dt);
}
