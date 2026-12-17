let ctx = null;
export const sound = { on: localStorage.getItem('bg-sound') !== 'off' };

export function toggleSound() {
  sound.on = !sound.on;
  localStorage.setItem('bg-sound', sound.on ? 'on' : 'off');
  return sound.on;
}

function tone(freq, dur, gain, type = 'sine', delay = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

export function play(kind, power = 1) {
  if (!sound.on) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    if (kind === 'place') { tone(620, 0.07, 0.22, 'triangle'); tone(210, 0.09, 0.2); }
    else if (kind === 'capture') { tone(420, 0.09, 0.25, 'square'); tone(260, 0.12, 0.2, 'triangle', 0.06); }
    else if (kind === 'hit') tone(900 + Math.random() * 300, 0.05, Math.min(0.35, 0.05 + power / 4000), 'triangle');
    else if (kind === 'fall') tone(300, 0.3, 0.2);
    else if (kind === 'check') { tone(880, 0.12, 0.18, 'square'); tone(880, 0.12, 0.18, 'square', 0.16); }
    else if (kind === 'end') [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 0.18, 'triangle', i * 0.11));
  } catch { /* 소리를 낼 수 없는 환경 */ }
}
