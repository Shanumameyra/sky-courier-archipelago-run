// Procedural sound: engine hum tied to throttle, wind tied to speed,
// and short chimes for rings, warnings and the landing roll. No files,
// everything is oscillators and filtered noise through WebAudio.

let ctx = null;
let engineOsc = null, engineGain = null;
let windSrc = null, windGain = null, windFilter = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();

  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();

  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  windSrc = ctx.createBufferSource();
  windSrc.buffer = buffer;
  windSrc.loop = true;
  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 700;
  windFilter.Q.value = 0.6;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  windSrc.connect(windFilter).connect(windGain).connect(ctx.destination);
  windSrc.start();
}

export function updateAudio(throttle, speed, flying) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = flying ? 55 + throttle * 95 : 0;
  engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
  engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.1);
  windFilter.frequency.setTargetAtTime(350 + speed * 14, t, 0.1);
  windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed / 900) : 0, t, 0.15);
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export const sfx = {
  ring() { tone(880, 0.22, 'sine', 0.14); tone(1318, 0.34, 'sine', 0.12, 0.09); },
  center() { tone(1046, 0.2, 'triangle', 0.14); tone(1568, 0.3, 'triangle', 0.12, 0.08); tone(2093, 0.4, 'sine', 0.1, 0.16); },
  photo() { tone(1568, 0.08, 'square', 0.05); tone(2093, 0.12, 'square', 0.04, 0.07); },
  fuel() { tone(523, 0.18, 'triangle', 0.12); tone(784, 0.26, 'triangle', 0.12, 0.1); },
  warn() { tone(392, 0.16, 'square', 0.06); tone(392, 0.16, 'square', 0.06, 0.2); },
  thud() { tone(90, 0.35, 'sine', 0.3, 0, 38); },
  crash() { tone(140, 0.7, 'sawtooth', 0.22, 0, 30); tone(60, 0.9, 'sine', 0.3, 0.05, 26); },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, 'triangle', 0.13, i * 0.13)); },
  click() { tone(660, 0.07, 'triangle', 0.08); },
};
