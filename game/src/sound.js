// GROOVEWRIGHT sound — every noise is generated in code with the
// Web Audio API. No audio files, no network: filtered noise for the
// stone on ice and the brooms, a short granite thock for collisions,
// and a crowd swell (or a falling groan) for the result. The context
// is created on the first user gesture, as browsers require, and a
// mute toggle silences the master gain instantly.

let ctx = null;
let master = null;
let slideGain = null;
let slideFilter = null;
let sweepGain = null;
let muted = false;
try {
  muted = localStorage.getItem('groovewright-muted') === '1';
} catch { muted = false; }

function noiseBuffer(seconds) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    // Pinkish noise: white noise through a one-pole lowpass reads as
    // ice hiss instead of television static.
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28;
    data[i] = last * 2.4;
  }
  return buf;
}

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  // Looping ice-slide hiss; gain follows the stone's real speed.
  const slideSrc = ctx.createBufferSource();
  slideSrc.buffer = noiseBuffer(2);
  slideSrc.loop = true;
  slideFilter = ctx.createBiquadFilter();
  slideFilter.type = 'bandpass';
  slideFilter.frequency.value = 900;
  slideFilter.Q.value = 0.6;
  slideGain = ctx.createGain();
  slideGain.gain.value = 0;
  slideSrc.connect(slideFilter).connect(slideGain).connect(master);
  slideSrc.start();
  // Looping broom scrub, brighter and rougher than the slide.
  const sweepSrc = ctx.createBufferSource();
  sweepSrc.buffer = noiseBuffer(1.5);
  sweepSrc.loop = true;
  const sweepFilter = ctx.createBiquadFilter();
  sweepFilter.type = 'highpass';
  sweepFilter.frequency.value = 2400;
  sweepGain = ctx.createGain();
  sweepGain.gain.value = 0;
  sweepSrc.connect(sweepFilter).connect(sweepGain).connect(master);
  sweepSrc.start();
  return true;
}

export function soundUnlock() {
  ensure();
}

export function soundMuted() {
  return muted;
}

export function soundToggleMute() {
  muted = !muted;
  try {
    localStorage.setItem('groovewright-muted', muted ? '1' : '0');
  } catch { /* file:// storage may be unavailable; mute still works */ }
  if (ctx && master) {
    master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02);
  }
  return muted;
}

// Called every frame with the hero stone's real speed (px/s) and
// whether the brooms are down. Silent when nothing moves.
export function soundSlide(speedPx, sweeping) {
  if (!ctx || !slideGain) return;
  const t = ctx.currentTime;
  const level = Math.min(0.32, Math.max(0, speedPx) / 1400);
  slideGain.gain.setTargetAtTime(level, t, 0.08);
  slideFilter.frequency.setTargetAtTime(
    500 + Math.min(1600, speedPx * 2.2), t, 0.1);
  // Broom scrub pulses with the sweeping stroke.
  const scrub = sweeping && speedPx > 12
    ? 0.10 + 0.07 * Math.abs(Math.sin(t * 9)) : 0;
  sweepGain.gain.setTargetAtTime(scrub, t, 0.05);
}

export function soundCollision(strength = 1) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const gain = ctx.createGain();
  const peak = Math.min(0.8, 0.25 + strength * 0.5);
  gain.gain.setValueAtTime(peak, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  gain.connect(master);
  // Granite knock: a low body thump plus a short bright click.
  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(210, t);
  body.frequency.exponentialRampToValueAtTime(95, t + 0.18);
  body.connect(gain);
  body.start(t);
  body.stop(t + 0.24);
  const click = ctx.createBufferSource();
  click.buffer = noiseBuffer(0.08);
  const clickFilter = ctx.createBiquadFilter();
  clickFilter.type = 'bandpass';
  clickFilter.frequency.value = 3200;
  clickFilter.Q.value = 1.4;
  click.connect(clickFilter).connect(gain);
  click.start(t);
}

export function soundCrowd(good) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(2.2);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.45;
  filter.frequency.setValueAtTime(good ? 700 : 520, t);
  filter.frequency.linearRampToValueAtTime(good ? 1250 : 300, t + 1.4);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(good ? 0.34 : 0.20, t + 0.35);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
  if (good) {
    // A few scattered claps over the swell.
    for (let i = 0; i < 7; i++) {
      const at = t + 0.15 + i * 0.16 + Math.random() * 0.05;
      const clap = ctx.createBufferSource();
      clap.buffer = noiseBuffer(0.05);
      const clapFilter = ctx.createBiquadFilter();
      clapFilter.type = 'bandpass';
      clapFilter.frequency.value = 1800;
      const clapGain = ctx.createGain();
      clapGain.gain.setValueAtTime(0.16, at);
      clapGain.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
      clap.connect(clapFilter).connect(clapGain).connect(master);
      clap.start(at);
    }
  }
}

export function soundRelease() {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(330, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.12);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.10, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.18);
}
