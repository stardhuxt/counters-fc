// Small synthesized sound effects (no audio files needed).
let ctx = null;
let volume = 0.8;
let crowdOn = true;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setVolume(v) { volume = v; }
export function setCrowd(on) { crowdOn = on; }
export function unlock() { ac(); }

function noise(duration, filterFreq, gain, type = 'bandpass') {
  const a = ac(); if (!a || volume <= 0) return;
  const len = Math.floor(a.sampleRate * duration);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq; f.Q.value = 1.2;
  const g = a.createGain(); g.gain.value = gain * volume;
  src.connect(f); f.connect(g); g.connect(a.destination);
  src.start();
}

function tone(freq, duration, gain, type = 'sine', slide = 0) {
  const a = ac(); if (!a || volume <= 0) return;
  const o = a.createOscillator(); o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, a.currentTime + duration);
  const g = a.createGain();
  g.gain.setValueAtTime(gain * volume, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + duration);
  o.connect(g); g.connect(a.destination);
  o.start(); o.stop(a.currentTime + duration + 0.02);
}

export const sfx = {
  click(strength = 1) { noise(0.05, 2600, Math.min(0.5, 0.12 + strength / 300)); },
  press() { tone(180, 0.12, 0.25, 'triangle', -60); noise(0.06, 1800, 0.25); },
  wall() { noise(0.06, 700, 0.25); },
  post() { tone(880, 0.25, 0.18, 'triangle'); },
  whistle(long = false) {
    tone(2600, long ? 0.6 : 0.3, 0.12, 'sine', 80);
    tone(2750, long ? 0.6 : 0.3, 0.08, 'sine', 60);
  },
  goal() {
    if (crowdOn) { noise(2.2, 900, 0.35, 'lowpass'); setTimeout(() => noise(1.6, 1300, 0.25), 300); }
    tone(523, 0.18, 0.15, 'square'); setTimeout(() => tone(659, 0.18, 0.15, 'square'), 160); setTimeout(() => tone(784, 0.35, 0.15, 'square'), 320);
  },
  ooh() { if (crowdOn) noise(1.2, 500, 0.25, 'lowpass'); },
  // celebration drums and a chant swell after a goal
  drums() {
    if (!crowdOn) return;
    const beat = [0, 180, 360, 450, 540, 720, 900, 990, 1080, 1260, 1440, 1530, 1620];
    beat.forEach((t, i) => setTimeout(() => { tone(i % 3 === 2 ? 150 : 95, 0.22, 0.32, 'triangle', -45); noise(0.05, 300, 0.18, 'lowpass'); }, t));
    setTimeout(() => noise(1.4, 650, 0.22, 'bandpass'), 400);
  },
  tick() { tone(1200, 0.04, 0.08, 'square'); },
  card() { tone(400, 0.2, 0.15, 'sawtooth', -150); }
};
