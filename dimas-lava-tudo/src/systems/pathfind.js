// Planejador de rota dos carros automáticos: grade + A* + suavização por linha de visão.
// Bloqueia tudo o que estiver a menos de `clear` (meia largura de carro + folga) de um obstáculo:
// paredes, pneus, tambores, escritório, rampas, carros parados, baldes. Resultado: lista de pontos [x, y].

function distRect(x, y, r) {
  const dx = Math.max(r.x - x, 0, x - (r.x + r.w)), dy = Math.max(r.y - y, 0, y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

export function planPath(from, to, blockers, { W = 960, H = 700, cell = 12, clear = 27 } = {}) {
  const nx = Math.ceil(W / cell), ny = Math.ceil(H / cell);
  const blocked = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * cell, y = (j + 0.5) * cell;
    for (const r of blockers) if (distRect(x, y, r) < clear) { blocked[j * nx + i] = 1; break; }
  }
  const idx = (x, y) => Math.max(0, Math.min(ny - 1, Math.floor(y / cell))) * nx + Math.max(0, Math.min(nx - 1, Math.floor(x / cell)));
  const s = idx(from[0], from[1]), g = idx(to[0], to[1]);
  // a própria posição do carro e o destino sempre livres (com um pouco de folga em volta)
  for (const c of [s, g]) { const ci = c % nx, cj = Math.floor(c / nx); for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj; if (i >= 0 && j >= 0 && i < nx && j < ny) blocked[j * nx + i] = 0; } }

  // A* (8 direções, sem cortar quina)
  const gS = new Float32Array(nx * ny).fill(Infinity), came = new Int32Array(nx * ny).fill(-1), closed = new Uint8Array(nx * ny);
  const open = [s]; gS[s] = 0;
  const hx = g % nx, hy = Math.floor(g / nx);
  const h = (c) => { const dx = Math.abs((c % nx) - hx), dy = Math.abs(Math.floor(c / nx) - hy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const fS = new Float32Array(nx * ny).fill(Infinity); fS[s] = h(s);
  let found = false, guard = 0;
  while (open.length && guard++ < 20000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (fS[open[k]] < fS[open[bi]]) bi = k;
    const c = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (c === g) { found = true; break; }
    if (closed[c]) continue; closed[c] = 1;
    const ci = c % nx, cj = Math.floor(c / nx);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
      const n = j * nx + i; if (blocked[n] || closed[n]) continue;
      if (di && dj && (blocked[cj * nx + i] || blocked[j * nx + ci])) continue;
      const t = gS[c] + (di && dj ? 1.414 : 1);
      if (t < gS[n]) { gS[n] = t; fS[n] = t + h(n); came[n] = c; open.push(n); }
    }
  }
  if (!found) return null;
  const cells = []; for (let c = g; c !== -1; c = came[c]) cells.push(c);
  cells.reverse();
  const pts = cells.map((c) => [((c % nx) + 0.5) * cell, (Math.floor(c / nx) + 0.5) * cell]);
  pts[0] = [from[0], from[1]]; pts[pts.length - 1] = [to[0], to[1]];

  // suavização: pula pontos enquanto houver linha de visão livre
  const free = (a, b) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / (cell * 0.5));
    for (let k = 1; k < n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; if (blocked[idx(x, y)]) return false; }
    return true;
  };
  const out = [pts[0]]; let i = 0;
  while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !free(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
  return out.slice(1);
}
