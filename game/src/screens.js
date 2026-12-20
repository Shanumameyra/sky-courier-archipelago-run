// Menu, pause, crash and debrief screens drawn over the live scene,
// so the archipelago is always behind the paperwork.

import { COLOURS } from './config.js';
import { gradeFor } from './flight.js';

function shade(ctx, w, h, a = 0.34) {
  ctx.fillStyle = `rgba(8,24,38,${a})`;
  ctx.fillRect(0, 0, w, h);
}

function card(ctx, w, h, cw, ch, dy = 0) {
  const x = w / 2 - cw / 2, y = h / 2 - ch / 2 + dy;
  ctx.fillStyle = 'rgba(10,28,42,0.88)';
  ctx.strokeStyle = 'rgba(255,183,3,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, cw, ch, 22);
  ctx.fill(); ctx.stroke();
  return { x, y, cw, ch };
}

function text(ctx, str, x, y, size, colour = '#ffffff', align = 'center', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

export function drawMenu(ctx, w, h, time) {
  shade(ctx, w, h, 0.22);
  const titleY = h * 0.16;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  text(ctx, 'SKY COURIER', w / 2, titleY, Math.min(92, w * 0.082), '#fff7e6', 'center', 900);
  text(ctx, '— ARCHIPELAGO RUN —', w / 2, titleY + Math.min(52, w * 0.045), Math.min(34, w * 0.03), COLOURS.gold, 'center', 800);
  ctx.restore();
  text(ctx, 'Thread seven gates over the islands, photograph the lighthouse,', w / 2, titleY + 96, 19, '#e8f4fa', 'center', 600);
  text(ctx, 'mind your fuel — then grease the landing on Runway 36.', w / 2, titleY + 122, 19, '#e8f4fa', 'center', 600);

  const { x, y, cw } = card(ctx, w, h, Math.min(760, w * 0.86), 248, h * 0.055);
  const cy = y + 14;
  const rows = [
    ['W / S', 'throttle up / down        Shift = boost (thirsty)'],
    ['← →  or  A D', 'bank and turn — hold the bank to keep turning'],
    ['↓ / ↑', 'pull up / push down, like a real stick'],
    ['Mouse', 'hold and drag to steer        Wheel = throttle'],
    ['Space', 'air brake        C = cockpit / chase        P = pause'],
  ];
  rows.forEach(([key, what], i) => {
    const ry = cy + 34 + i * 38;
    ctx.fillStyle = 'rgba(255,183,3,0.16)';
    ctx.beginPath(); ctx.roundRect(x + 36, ry - 24, 168, 32, 8); ctx.fill();
    text(ctx, key, x + 120, ry, 16, COLOURS.gold, 'center', 800);
    text(ctx, what, x + 226, ry, 16.5, '#e8f4fa', 'left', 600);
  });
  void cw;
  const pulse = 0.72 + Math.sin(time * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER or click to take off', w / 2, h * 0.90, 26, '#ffffff', 'center', 900);
  ctx.globalAlpha = 1;
}

export function drawPaused(ctx, w, h) {
  shade(ctx, w, h, 0.45);
  text(ctx, 'PAUSED', w / 2, h * 0.44, 54, '#fff7e6', 'center', 900);
  text(ctx, 'P to resume · R to restart the sortie', w / 2, h * 0.44 + 46, 19, '#cfe3ee', 'center', 600);
}

function statRows(s) {
  const mm = Math.floor(s.time / 60), ss = Math.floor(s.time % 60);
  return [
    ['Gates threaded', `${s.ringsHit} / 7  (${s.centerHits} dead centre)`],
    ['Lighthouse photo', s.photoDone ? 'in the bag' : 'missed'],
    ['Fuel remaining', `${Math.round(s.fuel)}%`],
    ['Hull', `${Math.round(s.hull)}%`],
    ['Sortie time', `${mm}:${String(ss).padStart(2, '0')}`],
    ['Arrival', s.landingGrade || '—'],
  ];
}

export function drawDebrief(ctx, w, h, s, time) {
  shade(ctx, w, h, 0.30);
  const { x, y, cw, ch } = card(ctx, w, h, Math.min(640, w * 0.88), 470);
  text(ctx, 'SORTIE COMPLETE', w / 2, y + 62, 40, '#fff7e6', 'center', 900);
  text(ctx, 'The mail is delivered. The kettle is on.', w / 2, y + 94, 17, '#cfe3ee', 'center', 600);

  // Grade stamp.
  ctx.save();
  ctx.translate(x + cw - 84, y + 82);
  ctx.rotate(-0.16);
  ctx.strokeStyle = COLOURS.gold;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 40, 0, 7); ctx.stroke();
  text(ctx, gradeFor(s), 0, 19, 48, COLOURS.gold, 'center', 900);
  ctx.restore();

  statRows(s).forEach(([k, v], i) => {
    const ry = y + 148 + i * 40;
    text(ctx, k, x + 52, ry, 17, '#9fc6d8', 'left', 700);
    text(ctx, v, x + cw - 52, ry, 17, '#ffffff', 'right', 800);
  });
  ctx.strokeStyle = 'rgba(160,215,235,0.35)';
  ctx.beginPath(); ctx.moveTo(x + 52, y + ch - 104); ctx.lineTo(x + cw - 52, y + ch - 104); ctx.stroke();
  text(ctx, 'FINAL SCORE', x + 52, y + ch - 62, 15, '#9fc6d8', 'left', 800);
  text(ctx, s.score.toLocaleString('en-US'), x + cw - 52, y + ch - 56, 36, COLOURS.gold, 'right', 900);
  const pulse = 0.72 + Math.sin(time * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER to fly it again', w / 2, y + ch + 44, 21, '#ffffff', 'center', 800);
  ctx.globalAlpha = 1;
}

export function drawCrashed(ctx, w, h, s, time) {
  shade(ctx, w, h, 0.42);
  const { x, y, cw } = card(ctx, w, h, Math.min(620, w * 0.88), 380);
  text(ctx, 'SORTIE LOST', w / 2, y + 64, 42, COLOURS.coral, 'center', 900);
  text(ctx, s.landingGrade || 'The archipelago wins this one.', w / 2, y + 100, 18, '#e8f4fa', 'center', 600);
  statRows(s).slice(0, 4).forEach(([k, v], i) => {
    const ry = y + 152 + i * 38;
    text(ctx, k, x + 52, ry, 16.5, '#9fc6d8', 'left', 700);
    text(ctx, v, x + cw - 52, ry, 16.5, '#ffffff', 'right', 800);
  });
  text(ctx, `Score banked: ${s.score.toLocaleString('en-US')}`, w / 2, y + 322, 19, COLOURS.gold, 'center', 800);
  const pulse = 0.72 + Math.sin(time * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER to try again — slower on final this time', w / 2, y + 424, 20, '#ffffff', 'center', 800);
  ctx.globalAlpha = 1;
}
