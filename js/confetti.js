// 이겼을 때 화면 위로 흩날리는 색종이
let running = null;

export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  stopConfetti();
  const c = document.createElement('canvas');
  c.id = 'confetti';
  c.setAttribute('aria-hidden', 'true');
  const w = (c.width = innerWidth), h = (c.height = innerHeight);
  document.body.append(c);
  const g = c.getContext('2d');
  const colors = ['#e6b566', '#e4572e', '#6fd3c7', '#f2ead8', '#7aa2ff', '#4cc38a'];
  const bits = Array.from({ length: 140 }, (_, i) => {
    const left = i % 2 === 0;
    return {
      x: left ? -10 : w + 10, y: h * 0.72,
      vx: (left ? 1 : -1) * (w * 0.15 + Math.random() * w * 0.75),
      vy: -(h * 0.35 + Math.random() * h * 0.85),
      s: 6 + Math.random() * 8, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, color: colors[i % colors.length],
    };
  });
  const start = performance.now();
  let last = start;
  const frame = (now) => {
    if (running !== c) return;
    const dt = Math.min(0.05, (now - last) / 1000), age = (now - start) / 1000;
    last = now;
    g.clearRect(0, 0, w, h);
    for (const p of bits) {
      p.vx *= 1 - 1.3 * dt;
      p.vy = p.vy * (1 - 1.3 * dt) + h * 0.9 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += p.va * dt;
      g.save();
      g.globalAlpha = Math.max(0, Math.min(1, (2.8 - age) / 0.6));
      g.translate(p.x, p.y);
      g.rotate(p.a);
      g.fillStyle = p.color;
      g.fillRect(-p.s / 2, -p.s / 4, p.s, (p.s / 2) * Math.abs(Math.cos(p.a * 1.7)) + 1);
      g.restore();
    }
    if (age < 2.8) return requestAnimationFrame(frame);
    stopConfetti();
  };
  running = c;
  requestAnimationFrame(frame);
}

export function stopConfetti() {
  running?.remove();
  running = null;
}
