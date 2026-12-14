// Direção automática por pontos (carro entrando e indo embora).
export function startPath(car, points, speed = 120) {
  car.path = points.map(([x, y, r]) => ({ x, y, rev: r === 'r' }));
  car.pathI = 0;
  car.autoSpeed = speed;
}

// Avança no caminho. Retorna true quando chegou ao fim.
export function followPath(car, dt, turnRate = 3.2) {
  const pts = car.path;
  if (!pts || car.pathI >= pts.length) return true;
  const t = pts[car.pathI];
  const dx = t.x - car.x, dy = t.y - car.y, d = Math.hypot(dx, dy);
  const last = car.pathI === pts.length - 1;

  if (d < (last ? 3 : 18)) {
    car.pathI++;
    if (car.pathI >= pts.length) { car.speed = 0; car.steer = 0; return true; }
    return false;
  }

  const dir = t.rev ? -1 : 1;
  let diff = Math.atan2(dy, dx) + (t.rev ? Math.PI : 0) - car.angle;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  // evita ficar rodando em volta de um ponto que não dá pra alcançar
  if (!t.rev && d < 40 && Math.abs(diff) > 1.3) {
    if (!last) { car.pathI++; return false; }
    car.x = t.x; car.y = t.y; car.pathI++; car.speed = 0; return true;
  }
  const turn = Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
  car.angle += turn;
  car.steer = Math.max(-0.6, Math.min(0.6, diff));

  let remain = d;
  for (let i = car.pathI + 1; i < pts.length; i++) remain += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  car.speed = Math.min(t.rev ? 60 : car.autoSpeed, 25 + remain * 1.6) * dir;
  const step = Math.min(Math.abs(car.speed) * dt, d) * dir;
  car.x += Math.cos(car.angle) * step;
  car.y += Math.sin(car.angle) * step;
  return false;
}
