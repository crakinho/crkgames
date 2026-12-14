// Sequência de minigames de um serviço (ex.: completa = espuma → jato → secar).
// Cada etapa: cartão de entrada (o que fazer) → jogo com barra de META → "Pronto!" → próxima.
// Não precisa deixar perfeito: bateu a meta, acabou.
import { createJato } from './jato.js';
import { createEspuma } from './espuma.js';
import { createSecar } from './secar.js';
import { createPretinho } from './pretinho.js';
import { createSpots } from './spots.js';
import { sfx } from '../audio/sfx.js';
import { createFx } from './fx.js';

const GAMES = { jato: createSpots('jato'), espuma: createSpots('espuma'), secar: createSpots('secar'), pretinho: createPretinho, cera: createSpots('cera'), interna: createSpots('interna') };
void createJato; void createEspuma; void createSecar;
// nome, verbo curto e o gesto que o cartão mostra animado (um dedinho fazendo o movimento)
const INFO = {
  espuma: ['Espuma', 'Segura em cada círculo', 'hold'],
  jato: ['Jato', 'Segura e solta', 'pulse'],
  secar: ['Secar', 'Arrasta o pano', 'drag'],
  pretinho: ['Pretinho', 'Gira em volta do pneu', 'circle'],
  cera: ['Cera', 'Esfrega em círculo', 'circle'],
  interna: ['Interna', 'Segura em cada ponto', 'hold'],
};
const GRADE = [[0.9, 'Caprichado!'], [0.6, 'Ficou bom'], [0.3, 'Meia-boca'], [0, 'Porco...']];

export function createSession(root, car, steps, ctx0) {
  const ctx = { ...ctx0, flash: (txt) => { const f = document.createElement('div'); f.className = 'mg-flash'; f.textContent = txt; root.append(f); setTimeout(() => f.remove(), 1400); } };
  let i = 0, current = null, done = false, phase = 'intro', t = 0, clock = 0;
  const scores = [];
  car.inSession = true;
  root.hidden = false;
  root.innerHTML = '<div class="mg-card" hidden></div><div class="mg-meta" hidden><span></span><div><i></i><u></u><em>★</em></div></div><div class="mg-hints"></div>';
  const fx = createFx(root); ctx.fx = fx;
  const hintsEl = root.querySelector('.mg-hints'); let scanT = 0;
  const card = root.querySelector('.mg-card'), meta = root.querySelector('.mg-meta'), metaFill = meta.querySelector('i'), metaName = meta.querySelector('span');

  function intro() {
    phase = 'intro'; t = 0;
    const [name, how, g] = INFO[steps[i]] || [steps[i], '', 'hold'];
    card.innerHTML = `<small>${i + 1} de ${steps.length}</small><b>${name}</b><div class="gesto g-${g}"><i></i></div><span>${how}</span>`;
    card.className = 'mg-card show'; card.hidden = false; meta.hidden = true;
  }
  intro();

  function update(dt) {
    if (done) return;
    t += dt; clock += dt;
    fx.update(dt, clock);
    if (phase === 'intro') {
      if (t > 2) { card.className = 'mg-card'; card.hidden = true; current = GAMES[steps[i]](root, car, ctx); metaName.textContent = INFO[steps[i]]?.[0] || ''; meta.hidden = false; phase = 'play'; t = 0; }
      return;
    }
    if (phase === 'play') {
      current.update(dt);
      metaFill.style.width = `${Math.min(1, current.progress ?? 0) * 100}%`;
      metaName.textContent = `${INFO[steps[i]]?.[0] || ''}${current.label ? ' · ' + current.label : ''}`;
      const pg = current.progress ?? 0, mt = current.meta ?? 1;
      meta.querySelector('u').style.left = `${mt * 100}%`;
      meta.classList.toggle('ok', pg >= mt); meta.classList.toggle('gold', pg >= 0.97);
      // passou da meta: pisca onde ainda falta, pra quem quer caprichar
      if ((scanT -= dt) <= 0) { scanT = 0.45; hints(pg >= mt * 0.85 && pg < 0.97 && current.needAt ? current.needAt : null); }
      if (!current.done) return;
      scores.push(current.score);
      current.dispose(); fx.setStream(null); hints(null);
      const s = current.score;
      card.innerHTML = `<b>${s >= 0.95 ? 'Pronto!' : s >= 0.6 ? 'Tá bom!' : 'Tempo!'}</b>`;
      card.className = 'mg-card done show'; card.hidden = false; meta.hidden = true;
      s >= 0.6 ? sfx.coin() : sfx.bad?.();
      phase = 'done'; t = 0;
      return;
    }
    if (phase === 'done' && t > 0.9) {
      i++;
      if (i < steps.length) { intro(); return; }
      const q = quality();
      card.innerHTML = `<small>serviço</small><b>${GRADE.find(([min]) => q >= min)[1]}</b>`;
      card.className = 'mg-card show'; phase = 'end'; t = 0;
      return;
    }
    if (phase === 'end' && t > 1.1) { fx.dispose(); done = true; root.hidden = true; root.innerHTML = ''; }
  }

  function hints(need) {
    if (!need) { hintsEl.innerHTML = ''; return; }
    const W = innerWidth, H = innerHeight, cells = new Map();
    for (let gy = 0; gy < 30; gy++) for (let gx = 0; gx < 44; gx++) {
      const x = W * (0.08 + 0.84 * gx / 43), y = H * (0.12 + 0.74 * gy / 29);
      const h = ctx.view.hitCar(car, x, y);
      if (h && need(h.u, h.v)) { const k = `${Math.floor(x / 55)},${Math.floor(y / 55)}`; const c = cells.get(k) || { x: 0, y: 0, n: 0 }; c.x += x; c.y += y; c.n++; cells.set(k, c); }
    }
    const pts = [...cells.values()].sort((a, b) => b.n - a.n).slice(0, 8);
    hintsEl.innerHTML = pts.map((c) => `<i style="left:${c.x / c.n}px;top:${c.y / c.n}px"></i>`).join('');
  }
  const quality = () => scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
  return {
    car, update,
    get done() { return done; },
    get quality() { return quality(); },
    cancel() { current?.dispose(); fx.dispose(); root.hidden = true; root.innerHTML = ''; done = true; },
  };
}
