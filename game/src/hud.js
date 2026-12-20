// Instruments and HUD: compass ribbon, speed and altitude tapes,
// artificial horizon, fuel/hull/throttle bars, mission card, minimap
// and the objective direction arrow. Everything is lit glass-panel
// style so it reads as flown instruments, not debug text.

import { COLOURS } from './config.js';
import { RINGS, PHOTO_TARGET, FUEL_CANS, clamp, wrapAngle } from './world.js';
import { objective } from './flight.js';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = 'rgba(10,26,38,0.62)';
  ctx.strokeStyle = 'rgba(160,215,235,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}

function label(ctx, text, x, y, size, colour = '#cfe3ee', align = 'center', weight = 600) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

export function headingDeg(s) {
  return ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
}

function drawCompass(ctx, w, s) {
  const cw = Math.min(360, w * 0.30), x = w / 2 - cw / 2, y = 14;
  panel(ctx, x, y, cw, 44);
  const deg = headingDeg(s);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, cw - 8, 36, 9); ctx.clip();
  const pxPerDeg = cw / 90;
  for (let d = -60; d <= 60; d += 5) {
    const hd = Math.round((deg + d) / 5) * 5;
    const off = wrapDeg(hd - deg);
    const tx = w / 2 + off * pxPerDeg;
    const major = ((hd % 30) + 360) % 30 === 0;
    ctx.strokeStyle = major ? '#ffe9a8' : 'rgba(207,227,238,0.6)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(tx, y + 30); ctx.lineTo(tx, y + (major ? 18 : 24));
    ctx.stroke();
    if (major) {
      const names = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      label(ctx, names[((hd % 360) + 360) % 360] || '', tx, y + 15, 13, '#ffe9a8', 'center', 700);
    }
  }
  // Objective bug on the ribbon.
  const obj = objective(s);
  const bearing = Math.atan2(obj.x - s.x, -(obj.z - s.z));
  const rel = wrapAngle(bearing - s.heading) * 180 / Math.PI;
  if (Math.abs(rel) < 44) {
    const bx = w / 2 + rel * pxPerDeg;
    ctx.fillStyle = COLOURS.gold;
    ctx.beginPath();
    ctx.moveTo(bx - 7, y + 36); ctx.lineTo(bx + 7, y + 36); ctx.lineTo(bx, y + 27);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = COLOURS.coral;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y + 2); ctx.lineTo(w / 2 + 8, y + 2); ctx.lineTo(w / 2, y + 12);
  ctx.closePath(); ctx.fill();
  label(ctx, `${String(Math.round(deg)).padStart(3, '0')}°`, w / 2, y + 62, 15, '#ffffff', 'center', 800);
}

function wrapDeg(d) { return ((d + 540) % 360) - 180; }

function drawTape(ctx, x, y, h, value, step, unit, title, colour) {
  const w = 86;
  panel(ctx, x, y, w, h);
  label(ctx, title, x + w / 2, y + 20, 12, '#9fc6d8');
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 26, w - 8, h - 58, 8); ctx.clip();
  const pxPerUnit = (h - 70) / (step * 6);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const ty = y + h / 2 - (v - value) * pxPerUnit;
    ctx.strokeStyle = 'rgba(207,227,238,0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 10, ty); ctx.lineTo(x + 26, ty); ctx.stroke();
    label(ctx, String(v), x + w - 12, ty + 5, 14, '#e8f4fa', 'right', 700);
  }
  ctx.restore();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x + 8, y + h / 2 - 17, w - 16, 34, 8);
  ctx.fill();
  label(ctx, `${Math.round(value)}`, x + w / 2, y + h / 2 + 7, 21, '#10222e', 'center', 800);
  label(ctx, unit, x + w / 2, y + h - 10, 12, '#9fc6d8');
}

function drawHorizon(ctx, cx, cy, r, s) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-s.roll);
  const pitchPx = s.pitch * r * 1.5;
  ctx.fillStyle = '#3d8fc4';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6b45';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  for (const a of [-20, -10, 10, 20]) {
    const yy = pitchPx - a * r * 0.045;
    const half = a % 20 === 0 ? r * 0.34 : r * 0.2;
    ctx.beginPath(); ctx.moveTo(-half, yy); ctx.lineTo(half, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,215,235,0.7)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = COLOURS.gold;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = COLOURS.gold;
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, 7); ctx.fill();
}

function drawBar(ctx, x, y, w, frac, colour, title, warn) {
  label(ctx, title, x, y + 4, 12, '#9fc6d8', 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x + 52, y - 8, w, 13, 6); ctx.fill();
  ctx.fillStyle = warn ? COLOURS.coral : colour;
  if (frac > 0.01) {
    ctx.beginPath(); ctx.roundRect(x + 52, y - 8, w * clamp(frac, 0, 1), 13, 6); ctx.fill();
  }
  label(ctx, `${Math.round(frac * 100)}%`, x + 58 + w, y + 4, 12, warn ? COLOURS.coral : '#e8f4fa', 'left', 700);
}

function drawMinimap(ctx, x, y, size, s) {
  panel(ctx, x, y, size, size, 14);
  const scale = size / 5600;
  const mx = (wx) => x + size / 2 + wx * scale;
  const mz = (wz) => y + size * 0.82 + wz * scale;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 12); ctx.clip();
  ctx.fillStyle = 'rgba(24,84,120,0.85)';
  ctx.fillRect(x, y, size, size);
  // Island blobs (coarse circles stand in for the heightfield).
  ctx.fillStyle = 'rgba(92,168,104,0.9)';
  for (const [ix, iz, r] of [[0, 260, 700], [-620, -900, 480], [520, -1500, 540], [-260, -2350, 580], [880, -3000, 500], [-980, -3300, 540], [120, -3950, 640]]) {
    ctx.beginPath(); ctx.arc(mx(ix), mz(iz), r * scale, 0, 7); ctx.fill();
  }
  // Runway.
  ctx.strokeStyle = '#f4f1e4';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(mx(0), mz(-310)); ctx.lineTo(mx(0), mz(310)); ctx.stroke();
  // Course line and rings.
  ctx.strokeStyle = 'rgba(255,183,3,0.55)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(mx(0), mz(760));
  for (const r of RINGS) ctx.lineTo(mx(r.x), mz(r.z));
  ctx.lineTo(mx(PHOTO_TARGET.x), mz(PHOTO_TARGET.z));
  ctx.lineTo(mx(0), mz(300));
  ctx.stroke();
  ctx.setLineDash([]);
  RINGS.forEach((r, i) => {
    ctx.fillStyle = i < s.ringIndex ? COLOURS.green : i === s.ringIndex ? COLOURS.gold : COLOURS.cyan;
    ctx.beginPath(); ctx.arc(mx(r.x), mz(r.z), i === s.ringIndex ? 5 : 3.6, 0, 7); ctx.fill();
  });
  for (const can of FUEL_CANS) {
    if (can.taken) continue;
    ctx.fillStyle = COLOURS.coral;
    ctx.fillRect(mx(can.x) - 3, mz(can.z) - 3, 6, 6);
  }
  if (!s.photoDone) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(mx(PHOTO_TARGET.x), mz(PHOTO_TARGET.z), 4, 0, 7); ctx.fill();
  }
  // Plane arrow.
  ctx.save();
  ctx.translate(mx(s.x), mz(s.z));
  ctx.rotate(s.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#10222e';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  label(ctx, 'N', x + size - 14, y + 18, 13, '#ffe9a8', 'center', 800);
  ctx.restore();
}

function drawMission(ctx, w, s) {
  const obj = objective(s);
  const dist = Math.round(Math.hypot(obj.x - s.x, obj.z - s.z));
  const pw = Math.min(372, w * 0.32);
  panel(ctx, 16, 14, pw, 86);
  label(ctx, 'SORTIE — ARCHIPELAGO RUN', 30, 38, 12, '#9fc6d8', 'left', 800);
  label(ctx, obj.label, 30, 62, 17, '#ffffff', 'left', 800);
  const altNote = obj.kind === 'ring' ? ` · gate at ${obj.y} m` : obj.kind === 'photo' ? ' · below 260 m' : ' · heading 360°';
  label(ctx, `${dist} m away${altNote}`, 30, 86, 14, COLOURS.gold, 'left', 700);

  // Score / clock card, top right.
  const sw = 196;
  panel(ctx, w - sw - 16, 14, sw, 86);
  label(ctx, 'SCORE', w - sw + 2, 38, 12, '#9fc6d8', 'left', 800);
  label(ctx, s.score.toLocaleString('en-US'), w - 30, 66, 27, '#ffffff', 'right', 800);
  const mm = Math.floor(s.time / 60), ss = Math.floor(s.time % 60);
  label(ctx, `${mm}:${String(ss).padStart(2, '0')}  ·  rings ${s.ringsHit}/7`, w - 30, 88, 13, '#cfe3ee', 'right', 600);
}

export function drawHud(ctx, w, h, s, time) {
  if (s.phase === 'menu') return;
  drawCompass(ctx, w, s);
  drawMission(ctx, w, s);

  const tapeH = Math.min(272, h * 0.40);
  const tapeY = h * 0.5 - tapeH / 2;
  drawTape(ctx, 18, tapeY, tapeH, s.speed * 1.944, 20, 'knots', 'SPEED', s.stall ? COLOURS.coral : COLOURS.gold);
  drawTape(ctx, w - 104, tapeY, tapeH, Math.max(0, s.y * 3.281), 200, 'feet', 'ALTITUDE', COLOURS.cyan);
  // Vertical speed readout under the altimeter tape.
  const vs = Math.round(s.vy * 196.85 / 50) * 50;
  panel(ctx, w - 104, tapeY + tapeH + 8, 86, 34);
  label(ctx, `${vs > 0 ? '+' : ''}${vs} fpm`, w - 61, tapeY + tapeH + 30, 13.5, vs < -700 ? COLOURS.coral : '#ffffff', 'center', 800);

  drawHorizon(ctx, 118, h - 118, 62, s);

  // Systems bars bottom centre-left.
  const bx = 206, by = h - 148;
  panel(ctx, bx - 14, by - 26, 330, 132);
  drawBar(ctx, bx, by, 170, s.fuel / 100, COLOURS.gold, 'FUEL', s.fuel < 25);
  drawBar(ctx, bx, by + 34, 170, s.hull / 100, COLOURS.green, 'HULL', s.hull < 40);
  drawBar(ctx, bx, by + 68, 170, s.throttle, COLOURS.cyan, 'THR', false);
  label(ctx, `wind ${s.wind >= 0 ? '→' : '←'} ${Math.abs(Math.round(s.wind * 1.944))} kt`, bx + 52, by + 92, 12, '#9fc6d8', 'left', 600);

  drawMinimap(ctx, w - 182, h - 182, 166, s);

  // Objective arrow at screen centre-top of the view.
  const obj = objective(s);
  const bearing = Math.atan2(obj.x - s.x, -(obj.z - s.z));
  const rel = wrapAngle(bearing - s.heading);
  const ax = w / 2 + Math.sin(rel) * w * 0.30;
  const ay = h * 0.245 - Math.cos(rel) * 6;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(rel);
  ctx.fillStyle = 'rgba(255,183,3,0.92)';
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(11, 12); ctx.lineTo(0, 5); ctx.lineTo(-11, 12);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  if (s.messageT > 0 && s.message) {
    const a = clamp(s.messageT / 0.6, 0, 1);
    ctx.globalAlpha = a;
    const tw = ctx.measureText(s.message).width;
    panel(ctx, w / 2 - Math.max(190, tw / 2 + 40), h * 0.145, Math.max(380, tw + 80), 46, 23);
    label(ctx, s.message, w / 2, h * 0.145 + 30, 19, '#ffffff', 'center', 800);
    ctx.globalAlpha = 1;
  }

  if (s.stall && Math.sin(time * 9) > -0.2) {
    label(ctx, '⚠ STALL — nose down, add power', w / 2, h * 0.30, 26, COLOURS.coral, 'center', 900);
  } else if (s.fuel <= 0) {
    label(ctx, 'ENGINE OUT — glide to the runway', w / 2, h * 0.30, 24, COLOURS.coral, 'center', 900);
  }
}
