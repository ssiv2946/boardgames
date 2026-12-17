export function stone(g, x, y, r, black, alpha = 1) {
  g.save();
  g.globalAlpha = alpha;
  g.shadowColor = 'rgba(30,15,0,.45)';
  g.shadowBlur = r * 0.25;
  g.shadowOffsetY = r * 0.14;
  const grad = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  if (black) { grad.addColorStop(0, '#6a6a70'); grad.addColorStop(0.45, '#232327'); grad.addColorStop(1, '#08080a'); }
  else { grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.7, '#eeeae0'); grad.addColorStop(1, '#c4beb0'); }
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function wood(g, w, h) {
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#e8bd74');
  grad.addColorStop(0.5, '#dfae62');
  grad.addColorStop(1, '#d29c50');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // 나뭇결
  g.strokeStyle = 'rgba(120,70,20,.09)';
  for (let i = 0; i < 46; i++) {
    g.lineWidth = 1 + ((i * 7) % 4);
    const x = ((i * 137) % 100) / 100 * w;
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + ((i % 5) - 2) * 14, h * 0.33, x - ((i % 3) - 1) * 18, h * 0.66, x + ((i % 7) - 3) * 8, h);
    g.stroke();
  }
}

export function line(g, x1, y1, x2, y2, width = 2) {
  g.strokeStyle = 'rgba(50,28,8,.85)';
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

export function dot(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

export function ring(g, x, y, r, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
}
