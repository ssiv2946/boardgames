let ctx = null, noise = null, out = null;
export const sound = { on: localStorage.getItem('bg-sound') !== 'off' };

export function toggleSound() {
  sound.on = !sound.on;
  localStorage.setItem('bg-sound', sound.on ? 'on' : 'off');
  return sound.on;
}

function setup() {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  if (out) return;
  out = ctx.createDynamicsCompressor();
  out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

function envelope(t, gain, dur) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  g.connect(out);
  return g;
}

/** 음높이가 있는 울림 */
function tone(at, freq, dur, gain, { type = 'sine', to = freq * 0.85 } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  o.connect(envelope(at, gain, dur));
  o.start(at);
  o.stop(at + dur);
}

/** 부딪치는 ‘탁’ 소리: 걸러낸 잡음 */
function tap(at, freq, dur, gain, { type = 'bandpass', q = 1.4, to = freq } = {}) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  src.buffer = noise;
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, at);
  f.frequency.exponentialRampToValueAtTime(to, at + dur);
  src.connect(f).connect(envelope(at, gain, dur));
  src.start(at, Math.random() * 0.4);
  src.stop(at + dur);
}

const jitter = () => 0.94 + Math.random() * 0.12;

const SOUNDS = {
  // 바둑돌이 판에 닿는 소리
  place(t) { const j = jitter(); tap(t, 3200 * j, 0.035, 0.5); tone(t, 920 * j, 0.06, 0.2); tone(t, 240 * j, 0.11, 0.22); },
  // 나무 말을 내려놓는 소리
  move(t) { const j = jitter(); tap(t, 1500 * j, 0.05, 0.6, { q: 0.9 }); tone(t, 430 * j, 0.07, 0.22, { type: 'triangle' }); tone(t, 165 * j, 0.13, 0.3); },
  capture(t) { SOUNDS.move(t); tap(t + 0.055, 2300, 0.06, 0.5); tone(t + 0.055, 110, 0.2, 0.35, { to: 70 }); },
  hit(t, power) {
    const loud = Math.min(1, 0.12 + power / 1500), j = jitter();
    tap(t, 3600 * j, 0.03, 0.6 * loud, { q: 2 });
    tone(t, 1450 * j, 0.05, 0.25 * loud);
    tone(t, 330 * j, 0.08, 0.22 * loud);
  },
  fall(t) { tone(t, 520, 0.28, 0.14, { to: 150 }); tap(t + 0.22, 420, 0.12, 0.45, { type: 'lowpass', q: 0.7 }); tone(t + 0.22, 95, 0.18, 0.3, { to: 60 }); },
  select(t) { tap(t, 2600, 0.02, 0.18); tone(t, 700, 0.035, 0.07); },
  spin(t) {
    tap(t, 380, 0.42, 0.2, { q: 3, to: 1300 });
    for (let i = 0; i < 4; i++) tap(t + 0.06 + i * 0.09, 2400, 0.018, 0.14);
    tone(t + 0.42, 300, 0.08, 0.16);
  },
  check(t) { for (const d of [0, 0.15]) { tone(t + d, 988, 0.22, 0.16, { type: 'triangle', to: 988 }); tone(t + d, 1480, 0.18, 0.07, { to: 1480 }); } },
  end(t) {
    [523, 659, 784, 1047].forEach((f, i) => {
      tone(t + i * 0.11, f, 0.55, 0.15, { type: 'triangle', to: f });
      tone(t + i * 0.11, f * 2.01, 0.35, 0.04, { to: f * 2 });
    });
    tap(t + 0.44, 7000, 0.5, 0.07, { type: 'highpass', q: 0.5 });
  },
};

export function play(kind, power = 1, delay = 0) {
  if (!sound.on) return;
  try {
    setup();
    SOUNDS[kind]?.(ctx.currentTime + delay, power);
  } catch { /* 소리를 낼 수 없는 환경 */ }
}
