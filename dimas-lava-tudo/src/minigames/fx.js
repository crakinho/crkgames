// Efeitos 2D por cima do minigame: jato d'água saindo de baixo da tela até o dedo, respingo,
// barro escorrendo, bolhas de espuma, brilho do pneu. É o "prazer" de lavar: tudo responde ao toque.
export function createFx(root) {
  const cv = document.createElement('canvas');
  cv.className = 'mg-fx';
  root.append(cv);
  const g = cv.getContext('2d');
  let W = 0, H = 0;
  const fit = () => { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); };
  fit(); addEventListener('resize', fit);
  const parts = [];
  let stream = null; // { x, y, kind }

  const R = (a, b) => a + Math.random() * (b - a);
  function spawn(x, y, kind, n = 1) {
    for (let i = 0; i < n; i++) {
      if (kind === 'splash') parts.push({ x, y, vx: R(-160, 160), vy: R(-220, -40), g: 700, r: R(1.5, 3.5), life: R(0.25, 0.5), c: '#d8f0ff' });
      if (kind === 'mud') parts.push({ x: x + R(-14, 14), y: y + R(-8, 8), vx: R(-40, 40), vy: R(20, 80), g: 500, r: R(2, 4.5), life: R(0.4, 0.8), c: Math.random() < 0.5 ? '#6b4a2a' : '#8a6238' });
      if (kind === 'foam') parts.push({ x: x + R(-10, 10), y: y + R(-10, 10), vx: R(-60, 60), vy: R(-90, -10), g: 80, r: R(3, 8), life: R(0.5, 0.9), c: '#ffffff', ring: true });
      if (kind === 'drop') parts.push({ x: x + R(-16, 16), y: y + R(-10, 10), vx: R(-20, 20), vy: R(-30, 20), g: 400, r: R(1.5, 3), life: R(0.3, 0.6), c: '#bfe2ff' });
      if (kind === 'shine') parts.push({ x: x + R(-20, 20), y: y + R(-20, 20), vx: 0, vy: 0, g: 0, r: R(2, 4), life: R(0.3, 0.6), c: '#fff6c8', star: true });
    }
    if (parts.length > 500) parts.splice(0, parts.length - 500);
  }
  function setStream(s) { stream = s; }

  function update(dt, t) {
    g.clearRect(0, 0, W, H);
    // jato/espuma: um arco saindo do canto de baixo (onde o Osmazin segura a mangueira) até o ponto
    if (stream) {
      const sx = W * 0.5 + (stream.x - W * 0.5) * 0.25, sy = H + 10;
      const mx = (sx + stream.x) / 2, my = Math.min(sy, stream.y) - 60;
      const foam = stream.kind === 'foam';
      g.lineCap = 'round';
      for (const [w, c] of foam ? [[16, '#ffffff55'], [8, '#ffffffcc']] : [[10, '#9fd4ff55'], [4, '#e6f6ffdd']]) {
        const pw = stream.power ?? 1; g.strokeStyle = c; g.lineWidth = (w + Math.sin(t * 40) * 1.5) * (0.35 + 0.65 * pw);
        g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(mx, my, stream.x, stream.y); g.stroke();
      }
      // névoa no ponto de impacto
      g.fillStyle = foam ? '#ffffff44' : '#d8f0ff44';
      g.beginPath(); g.arc(stream.x, stream.y, (18 + Math.sin(t * 30) * 3) * (0.5 + 0.5 * (stream.power ?? 1)), 0, 7); g.fill();
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = Math.min(1, p.life * 3);
      if (p.ring) { g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.fillStyle = '#ffffffaa'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); g.stroke(); }
      else if (p.star) { g.fillStyle = p.c; const s = p.r * (1 + Math.sin(p.life * 20)); g.fillRect(p.x - s, p.y - 0.8, s * 2, 1.6); g.fillRect(p.x - 0.8, p.y - s, 1.6, s * 2); }
      else { g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
  }
  return { spawn, setStream, update, dispose() { removeEventListener('resize', fit); cv.remove(); } };
}
