// Sinuca de 3 bolas jogada na própria mesa do Naldo's Bar (Three.js, mesma luz e filtro pixel).
// Quem derrubar a ÚLTIMA bola ganha. Derrubou, joga de novo. Branca na caçapa passa a vez.
// Controles sem pressa: arrasta no feltro pra mirar, puxa o taco (barra lateral) e solta pra tacar,
// toca na bolinha branca do canto pra escolher o efeito. Linha de mira liga/desliga.
// Física própria em 2D (u ao longo da mesa, v atravessado), passo fixo: mesma tacada, mesmo resultado.
import * as THREE from 'three';
import { sfx } from '../audio/sfx.js';

const L = 78, S = 39, R = 2.0;                       // meia-mesa e raio da bola
// boca das caçapas: canto ≈ 2,2 bolas de largura, meio ≈ 2 bolas (medidas de mesa de verdade)
const POCKETS = [[-L, -S, 4.6], [0, -S - 1.2, 4.1], [L, -S, 4.6], [-L, S, 4.6], [0, S + 1.2, 4.1], [L, S, 4.6]];
const DT = 1 / 240, FRICTION = 55, VMAX = 280;
const FOLLOW_K = 0.7, SIDE_K = 0.4;

// estilos de adversário: erro de mira por rodada da escada, quando prefere jogar na segurança
// Nego Zé: seguro e preciso, joga na defesa quando não tem bola. Marreco: arrisca tudo, forte e torto.
// Tião: fraco e lento, mas não desiste.
export const OPPONENTS = {
  negoze: { name: 'Nego Zé', err: [0.05, 0.035, 0.022, 0.014], safeBelow: 0.55, think: 1.3, power: 0 },
  marreco: { name: 'Marreco', err: [0.075, 0.06, 0.05, 0.04], safeBelow: -9, think: 0.7, power: 0.3 },
  tiao: { name: 'Tião', err: [0.11, 0.09, 0.08, 0.07], safeBelow: 0.3, think: 1.8, power: -0.05 },
};

// série (melhor de 3, campeonato): entre uma partida e outra a câmera e o modo partida ficam; só sai no fim ou no "Sair"
export function endSeries(pool, gfx) { document.body.classList.remove('pool-mode'); gfx?.focus(null); for (const d of pool.decor) d.visible = true; pool.focus(false); }
export function seriesPrompt(text, next, quit) {
  const b = document.createElement('div'); b.className = 'sn3-between';
  b.innerHTML = `<p>${text}</p><div><button class="go">Próxima</button><button class="quit">Sair (perde)</button></div>`;
  document.body.append(b);
  b.querySelector('.go').onclick = () => { b.remove(); next(); };
  b.querySelector('.quit').onclick = () => { b.remove(); quit(); };
}
export function createSinuca3D(root, { pool, gfx, onEnd, onEvent = () => {}, level = 0, pot = 0, opp = 'negoze', label = '', tally = null, keep = false }) {
  const O = OPPONENTS[opp];
  const ERR = O.err[Math.min(O.err.length - 1, level)];
  const Y = pool.y + R;
  const W = (u, v, y = Y) => new THREE.Vector3(pool.x + u, y, pool.z + v);

  // ---------- bolas e taco ----------
  const group = new THREE.Group();
  pool.scene.add(group);
  for (const d of pool.decor) d.visible = false;
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.18 });
  const geo = new THREE.SphereGeometry(R, 14, 10);
  const mk = (u, v, color, n) => {
    const m = new THREE.Mesh(geo, mat(color)); m.castShadow = true; group.add(m);
    return { u, v, vu: 0, vv: 0, in: false, n, m, sink: 0 };
  };
  const CUE0 = [-L / 2, 0];
  const cue = mk(...CUE0, '#f4f1ea', 0);
  const objs = [mk(L / 2, 0, '#e2b63a', 1), mk(L / 2 + R * 1.75, -R * 1.02, '#2f6aa3', 2), mk(L / 2 + R * 1.75, R * 1.02, '#b8352b', 3)];
  const balls = [cue, ...objs];

  // bola na mão: anel amarelo pulsando em volta da branca (diz "me arrasta")
  const handRing = new THREE.Mesh(new THREE.RingGeometry(R * 1.8, R * 2.6, 28), new THREE.MeshBasicMaterial({ color: '#e8c04a', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  handRing.rotation.x = -Math.PI / 2; handRing.visible = false; group.add(handRing);
  const stick = new THREE.Group();
  // taco de verdade: ponta fina (sola azul de giz + virola branca), vai engrossando até o cabo escuro
  // (girado em z: o lado +y do cilindro vira -x, ou seja, o lado do cabo)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.62, 104, 10), new THREE.MeshStandardMaterial({ color: '#d8b27a', roughness: 0.45 }));
  shaft.rotation.z = Math.PI / 2; shaft.position.x = -54.5; stick.add(shaft);
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.3, 36, 10), new THREE.MeshStandardMaterial({ color: '#3a1f12', roughness: 0.4 }));
  butt.rotation.z = Math.PI / 2; butt.position.x = -124; stick.add(butt);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.3, 1.6, 10), new THREE.MeshStandardMaterial({ color: '#e2b63a', metalness: 0.7, roughness: 0.3 }));
  ring.rotation.z = Math.PI / 2; ring.position.x = -106.5; stick.add(ring);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.62, 2.4, 10), new THREE.MeshStandardMaterial({ color: '#f6f3ea', roughness: 0.3 }));
  ferrule.rotation.z = Math.PI / 2; ferrule.position.x = -1.6; stick.add(ferrule);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.62, 0.9, 10), new THREE.MeshBasicMaterial({ color: '#2f6aa3' }));
  tip.rotation.z = Math.PI / 2; tip.position.x = -0.3; stick.add(tip);
  group.add(stick);
  // placar de giz: um risco por partida ganha, na tabela de cada lado (melhor de 3)
  if (tally) {
    const giz = new THREE.MeshBasicMaterial({ color: '#f4f2ea' });
    const mark = (n, side) => { for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 5), giz); m.position.copy(W(-56 + k * 3, side * 45.5, pool.y + 4.4)); m.rotation.y = 0.15; group.add(m); } };
    mark(tally.me, 1); mark(tally.opp, -1);
  }
  pool.stylize?.(group);

  // linha de mira: até a bola-fantasma, e as duas saídas depois do choque
  // mira em tracinhos com espessura de verdade: linha de 1 px sumia no filtro pixel em alguns ângulos
  const DASH_N = 90;
  const aimLine = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.35, 0.85), new THREE.MeshBasicMaterial({ color: '#f6f1e4', transparent: true, opacity: 0.85 }), DASH_N);
  aimLine.frustumCulled = false; group.add(aimLine);
  const dm = new THREE.Matrix4(), dq = new THREE.Quaternion(), dv = new THREE.Vector3(), ds = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  let dashI = 0;
  const dashes = (u0, v0, u1, v1, gap = 4.2) => {
    const len = Math.hypot(u1 - u0, v1 - v0); if (len < 0.5) return;
    dq.setFromAxisAngle(up, -Math.atan2(v1 - v0, u1 - u0));
    for (let d = 3; d < len && dashI < DASH_N; d += gap) {
      const k = d / len; dv.set(pool.x + u0 + (u1 - u0) * k, Y, pool.z + v0 + (v1 - v0) * k);
      dm.compose(dv, dq, ds); aimLine.setMatrixAt(dashI++, dm);
    }
  };
  const ghost = new THREE.Mesh(new THREE.RingGeometry(R - 0.5, R, 18), new THREE.MeshBasicMaterial({ color: '#f6f1e4', transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
  ghost.rotation.x = -Math.PI / 2; group.add(ghost);

  // ---------- UI discreta (madeira/papel) ----------
  let showAim = localStorage.getItem('sn-mira') !== '0';
  const el = document.createElement('div');
  el.className = 'sn3';
  el.innerHTML = `
    <div class="sn3-touch"></div>
    <div class="sn3-top"><span class="sn3-turn"></span>
      <button class="sn3-btn sn3-aim" aria-label="Linha de mira" title="Linha de mira"></button>
      <button class="sn3-btn sn3-quit" aria-label="Desistir" title="Desistir">✕</button></div>
    <div class="sn3-spin" aria-label="Efeito"><i></i></div>
    <button class="sn3-ready" hidden>Pronto</button>

    <div class="sn3-power" aria-label="Força"><div class="sn3-cue"></div><div class="sn3-fill"></div></div>`;
  root.append(el);
  const $ = (q) => el.querySelector(q);
  const turnEl = $('.sn3-turn'), aimBtn = $('.sn3-aim'), spinEl = $('.sn3-spin'), spinDot = $('.sn3-spin i'), powerEl = $('.sn3-power'), cueEl = $('.sn3-cue'), fillEl = $('.sn3-fill');
  const paintAimBtn = () => { aimBtn.classList.toggle('off', !showAim); aimBtn.innerHTML = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="7" width="12" height="2" fill="currentColor"/><rect x="7" y="2" width="2" height="12" fill="currentColor"/><rect x="6" y="6" width="4" height="4" fill="none" stroke="currentColor"/></svg>'; };
  paintAimBtn();
  aimBtn.onclick = () => { showAim = !showAim; localStorage.setItem('sn-mira', showAim ? '1' : '0'); paintAimBtn(); };

  pool.focus(true);
  // modo partida: some a prateleira do topo e os ícones do bar; o salão escurece fora da mesa
  document.body.classList.add('pool-mode');
  const setFocus = () => {
    const cs = [[-L - 12, -S - 12], [L + 12, -S - 12], [-L - 12, S + 12], [L + 12, S + 12]].map(([u, v]) => pool.toScreen(pool.x + u, pool.y, pool.z + v));
    const xs = cs.map((c) => c.x / innerWidth), ys = cs.map((c) => c.y / innerHeight);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    gfx?.focus({ x: (x0 + x1) / 2, y: 1 - (y0 + y1) / 2, w: (x1 - x0) / 2 * 0.82, h: (y1 - y0) / 2 * 0.82 });
  };
  setFocus(); addEventListener('resize', setFocus);

  // ---------- estado ----------
  let hand = null; // falta (branca na caçapa ou não encostou em nada): quem joga põe a branca onde quiser
  let turn = 'voce', moving = false, done = false, potted = 0, scratched = false, lastPotter = null, shots = 0;
  let ang = 0, pull = 0, spin = { side: 0, follow: 0 }, firstHit = null, shotDir = [1, 0], shotSpeed = 0, sideLeft = 0;

  // mira inicial: na bola mais próxima
  const nearest = () => objs.filter((b) => !b.in).sort((a, b) => Math.hypot(a.u - cue.u, a.v - cue.v) - Math.hypot(b.u - cue.u, b.v - cue.v))[0];
  // começa mirando pro lado da bola mais perto, mas torto de propósito: a jogada é você que acha
  const aimAt = (b) => { if (b) ang = Math.atan2(b.v - cue.v, b.u - cue.u) + (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.5); };
  aimAt(nearest());

  // mirar: deslizar o dedo pra esquerda/direita gira o taco. Devagar = ajuste fino; rápido = giro grande.
  const touch = $('.sn3-touch');
  let sl = null;
  // bola na mão: tela -> mesa (a câmera do bar é quase paralela, então uma conta afim basta)
  const toTable = (x, y) => {
    const o = pool.toScreen(pool.x, pool.y, pool.z), a = pool.toScreen(pool.x + 10, pool.y, pool.z), b = pool.toScreen(pool.x, pool.y, pool.z + 10);
    const ax = (a.x - o.x) / 10, ay = (a.y - o.y) / 10, bx = (b.x - o.x) / 10, by = (b.y - o.y) / 10, det = ax * by - ay * bx;
    const dx = x - o.x, dy = y - o.y; return [(dx * by - dy * bx) / det, (ax * dy - ay * dx) / det];
  };
  const freeAt = (u, v) => Math.abs(u) < L - R - 1 && Math.abs(v) < S - R - 1 && !objs.some((b) => !b.in && Math.hypot(b.u - u, b.v - v) < R * 2.3);
  const placeCue = (e) => { const [u, v] = toTable(e.clientX, e.clientY); const cu = Math.max(-L + R + 1.5, Math.min(L - R - 1.5, u)), cv = Math.max(-S + R + 1.5, Math.min(S - R - 1.5, v)); if (freeAt(cu, cv)) { cue.u = cu; cue.v = cv; return; }
    // em cima de outra bola: vai pro lugar livre mais perto (a branca nunca "trava" no dedo)
    for (let r = R; r < R * 6; r += R * 0.5) for (let k = 0; k < 16; k++) { const u = cu + Math.cos(k / 16 * 6.283) * r, v = cv + Math.sin(k / 16 * 6.283) * r; if (freeAt(u, v)) { cue.u = u; cue.v = v; return; } } };
  let dragHand = false;
  const readyBtn = $('.sn3-ready');
  readyBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); hand = null; readyBtn.hidden = true; el.classList.remove('hand'); aimAt(nearest()); });
  touch.addEventListener('pointerdown', (e) => {
    if (hand === 'voce' && !moving && !done) { dragHand = true; placeCue(e); try { touch.setPointerCapture(e.pointerId); } catch { /* sem captura */ } return; }
    if (!myTurn()) return;
    sl = { x: e.clientX, t: e.timeStamp };
    try { touch.setPointerCapture(e.pointerId); } catch { /* sem captura */ }
  });
  touch.addEventListener('pointermove', (e) => {
    if (dragHand) { placeCue(e); return; }
    if (!sl) return;
    const dx = e.clientX - sl.x, dt = Math.max(0.008, (e.timeStamp - sl.t) / 1000);
    const v = Math.abs(dx) / dt; // px/s
    ang += dx * (0.002 + 0.007 * Math.min(1, v / 500));
    sl = { x: e.clientX, t: e.timeStamp };
  });
  const endG = () => { sl = null; dragHand = false; };
  touch.addEventListener('pointerup', endG); touch.addEventListener('pointercancel', endG);
  
  // teclado (desktop): setas ajustam fino, espaço não faz nada sozinho (sem pressa)
  const onKey = (e) => { if (!myTurn()) return; if (e.key === 'ArrowLeft') ang -= 0.006; if (e.key === 'ArrowRight') ang += 0.006; };
  addEventListener('keydown', onKey);

  // força: puxa o taco pra baixo na barra e solta
  let powering = false, pStart = 0;
  powerEl.addEventListener('pointerdown', (e) => { if (!myTurn()) return; powering = true; pStart = e.clientY; powerEl.setPointerCapture(e.pointerId); });
  powerEl.addEventListener('pointermove', (e) => { if (powering) pull = Math.max(0, Math.min(1, (e.clientY - pStart) / (powerEl.clientHeight * 0.8))); });
  powerEl.addEventListener('pointerup', () => { if (!powering) return; powering = false; if (pull > 0.04) shoot(ang, pull, spin); pull = 0; });

  // efeito: toca na branca do canto onde quer bater
  let spinning = false;
  const setSpin = (e) => {
    const r = spinEl.getBoundingClientRect();
    let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
    const d = Math.hypot(x, y); if (d > 0.8) { x *= 0.8 / d; y *= 0.8 / d; }
    if (Math.hypot(x, y) < 0.12) x = y = 0;
    spin = { side: x / 0.8, follow: -y / 0.8 };
    spinDot.style.transform = `translate(${x * 50}%,${y * 50}%)`;
  };
  spinEl.addEventListener('pointerdown', (e) => { if (!myTurn()) return; spinning = true; spinEl.setPointerCapture(e.pointerId); setSpin(e); });
  spinEl.addEventListener('pointermove', (e) => { if (spinning) setSpin(e); });
  spinEl.addEventListener('pointerup', () => { spinning = false; });
  const resetSpin = () => { spin = { side: 0, follow: 0 }; spinDot.style.transform = ''; };

  $('.sn3-quit').onclick = () => !done && finish(false);

  const myTurn = () => turn === 'voce' && !moving && !done && hand !== 'voce';

  // ---------- tacada ----------
  function shoot(a, power, sp) {
    shotSpeed = 40 + power * (VMAX - 40);
    shotDir = [Math.cos(a), Math.sin(a)];
    cue.vu = shotDir[0] * shotSpeed; cue.vv = shotDir[1] * shotSpeed;
    spinNow = { ...sp }; sideLeft = sp.side;
    firstHit = null; potted = 0; scratched = false; moving = true; shots++;
    sfx.ball(0.3 + power * 0.8);
    stickOut = 1;
  }
  let spinNow = { side: 0, follow: 0 }, stickOut = 0;

  // ---------- física ----------
  function step() {
    for (const b of balls) {
      if (b.in) continue;
      const sp = Math.hypot(b.vu, b.vv);
      if (sp > 0) {
        const ns = Math.max(0, sp - FRICTION * DT - sp * 0.15 * DT);
        b.vu *= ns / sp; b.vv *= ns / sp;
        if (ns < 1.2) b.vu = b.vv = 0;
      }
      b.u += b.vu * DT; b.v += b.vv * DT;
      // caçapa
      for (const [pu, pv, pr] of POCKETS) if (Math.hypot(b.u - pu, b.v - pv) < pr) {
        b.in = true; b.sink = 1; b.vu = b.vv = 0; b.u = pu; b.v = pv; sfx.pocket();
        if (b === cue) scratched = true; else { potted++; lastPotter = turn; }
        break;
      }
      if (b.in) continue;
      // tabelas (com efeito lateral na branca)
      const rail = (axis) => {
        sfx.ball(Math.hypot(b.vu, b.vv) / 400);
        if (b === cue && sideLeft) {
          const tan = Math.hypot(b.vu, b.vv) * sideLeft * SIDE_K;
          if (axis === 'u') b.vv += tan * Math.sign(b.vu || 1) * -1; else b.vu += tan * Math.sign(b.vv || 1);
          sideLeft *= 0.4;
        }
      };
      // tabelas com a boca das caçapas ABERTA (como na mesa de verdade): perto de uma caçapa não tem tabela,
      // a bola entra; o limite duro só existe pra ela não sair voando da mesa
      const mouthCorner = Math.abs(b.u) > L - 7 && Math.abs(b.v) > S - 7;
      const mouthMid = Math.abs(b.u) < 5.4;
      if (!mouthCorner) {
        if (b.u < -L + R) { b.u = -L + R; b.vu = -b.vu * 0.78; rail('u'); }
        if (b.u > L - R) { b.u = L - R; b.vu = -b.vu * 0.78; rail('u'); }
        if (!mouthMid) {
          if (b.v < -S + R) { b.v = -S + R; b.vv = -b.vv * 0.78; rail('v'); }
          if (b.v > S - R) { b.v = S - R; b.vv = -b.vv * 0.78; rail('v'); }
        }
      }
      if (Math.abs(b.u) > L + 3) { b.u = Math.sign(b.u) * (L + 3); b.vu *= -0.3; }
      if (Math.abs(b.v) > S + 3) { b.v = Math.sign(b.v) * (S + 3); b.vv *= -0.3; }
    }
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j];
      if (a.in || b.in) continue;
      const du = b.u - a.u, dv = b.v - a.v, d = Math.hypot(du, dv);
      if (d >= R * 2 || d === 0) continue;
      const nu = du / d, nv = dv / d;
      const p = ((a.vu - b.vu) * nu + (a.vv - b.vv) * nv) * 0.96;
      if (p > 0) {
        sfx.ball(p / 220);
        a.vu -= p * nu; a.vv -= p * nv; b.vu += p * nu; b.vv += p * nv;
        // primeiro choque da branca: efeito de seguir/puxar
        if (a === cue && firstHit === null) {
          firstHit = b;
          const k = spinNow.follow * FOLLOW_K * p;
          cue.vu += shotDir[0] * k; cue.vv += shotDir[1] * k;
        }
      }
      const push = (R * 2 - d) / 2;
      a.u -= nu * push; a.v -= nv * push; b.u += nu * push; b.v += nv * push;
    }
  }

  // ---------- mira: raio da branca até a primeira bola ou tabela ----------
  function cast(a) {
    const du = Math.cos(a), dv = Math.sin(a);
    let best = Infinity, hitB = null;
    for (const b of objs) {
      if (b.in) continue;
      const ou = b.u - cue.u, ov = b.v - cue.v, t = ou * du + ov * dv;
      if (t <= 0) continue;
      const perp2 = ou * ou + ov * ov - t * t, rr = 4 * R * R;
      if (perp2 > rr) continue;
      const th = t - Math.sqrt(rr - perp2);
      if (th < best) { best = th; hitB = b; }
    }
    const tr = Math.min(du > 0 ? (L - R - cue.u) / du : du < 0 ? (-L + R - cue.u) / du : Infinity, dv > 0 ? (S - R - cue.v) / dv : dv < 0 ? (-S + R - cue.v) / dv : Infinity);
    if (tr < best) return { t: tr, ball: null };
    return { t: best, ball: hitB };
  }

  // ---------- adversário ----------
  let ai = null;
  function plan() {
    let best = null;
    for (const b of objs) {
      if (b.in) continue;
      for (const [pu, pv] of POCKETS) {
        const du = pu - b.u, dv = pv - b.v, d = Math.hypot(du, dv);
        const gu = b.u - du / d * R * 2, gv = b.v - dv / d * R * 2;
        const su = gu - cue.u, sv = gv - cue.v, sd = Math.hypot(su, sv);
        const cut = (su * du + sv * dv) / (sd * d);
        if (cut < 0.2) continue;
        const a = Math.atan2(sv, su), c = cast(a);
        if (c.ball !== b) continue; // caminho bloqueado
        const score = cut - d / 500 - sd / 800;
        if (!best || score > best.score) best = { score, ang: a, dist: sd + d, cut };
      }
    }
    // Nego Zé: se não tem bola boa, joga na segurança (encosta fraco na mais perto)
    if (!best || (O.safeBelow > -1 && (best.score < O.safeBelow - 0.6 || best.cut < O.safeBelow))) {
      if (!best && O.safeBelow <= -1) { const n = nearest(); return { ang: Math.atan2(n.v - cue.v, n.u - cue.u), power: 0.7, spin: { side: 0, follow: 0.3 } }; }
      const n = nearest();
      return { ang: Math.atan2(n.v - cue.v, n.u - cue.u), power: 0.16, spin: { side: 0, follow: -0.3 }, safe: true };
    }
    return { ang: best.ang + (Math.random() - 0.5) * 2 * ERR, power: Math.max(0.15, Math.min(0.98, 0.22 + best.dist / 330 + O.power)), spin: { side: 0, follow: best.dist > 120 ? 0.2 : -0.2 } };
  }
  if (location.hash.includes('debug') || window.__snTest) window.__sn = { get ang() { return ang; }, get hand() { return hand; }, get cue() { return [cue.u, cue.v]; }, giveHand() { hand = 'voce'; readyBtn.hidden = false; el.classList.add('hand'); }, win() { finish(true); }, lose() { finish(false); } };
  function aiPlace() {
    let best = null;
    for (const b of objs) if (!b.in) for (const [pu, pv] of POCKETS) {
      const d = Math.hypot(pu - b.u, pv - b.v), u = b.u - (pu - b.u) / d * 40, v = b.v - (pv - b.v) / d * 40;
      if (freeAt(u, v) && (!best || d < best.d)) best = { u, v, d };
    }
    if (best) { cue.u = best.u; cue.v = best.v; }
    hand = null;
  }
  function startAI() {
    ai = { ...plan(), t: 0, from: ang };
  }

  // ---------- fim de tacada e de partida ----------
  function endOfShot() {
    moving = false;
    const left = objs.filter((b) => !b.in).length;
    const who = turn === 'voce' ? 'voce' : 'opp';
    if (left > 0) onEvent(scratched ? (who === 'voce' ? 'branca' : 'oppErro') : potted >= 2 && who === 'voce' ? 'dupla' : potted ? (who === 'voce' ? 'voce' : 'opp') : (who === 'voce' ? 'erro' : 'oppErro'));
    if (left === 0) return finish(scratched ? lastPotter !== 'voce' : lastPotter === 'voce');
    const foul = scratched || firstHit === null;
    if (scratched) {
      cue.in = false; cue.sink = 0; [cue.u, cue.v] = CUE0;
      while (objs.some((b) => !b.in && Math.hypot(b.u - cue.u, b.v - cue.v) < R * 2.2)) cue.v += R * 2.2;
    }
    if (!scratched && firstHit === null && left > 0) onEvent(who === 'voce' ? 'falta' : 'oppFalta');
    if (shots > 40) return finish(false);
    if (!potted || foul) turn = turn === 'voce' ? 'opp' : 'voce';
    resetSpin(); pull = 0; stickOut = 0;
    hand = foul ? turn : null;
    if (hand === 'voce') { readyBtn.hidden = false; el.classList.add('hand'); }
    if (turn === 'opp') { if (hand === 'opp') aiPlace(); startAI(); } else aimAt(nearest());
  }

  function finish(win) {
    done = true;
    turnEl.innerHTML = win ? '<b>Derrubou a última!</b>' : `<b>${O.name} levou essa.</b>`;
    onEvent(win ? 'ganhou' : 'perdeu');
    setTimeout(() => {
      removeEventListener('keydown', onKey); removeEventListener('resize', setFocus);
      el.remove(); pool.scene.remove(group);
      if (!keep) endSeries(pool, gfx);
      onEnd(win);
    }, 1600);
  }

  // ---------- quadro ----------
  let last = performance.now(), acc = 0;
  function frame(now) {
    if (done && !el.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (moving) {
      acc += dt;
      while (acc >= DT) { step(); acc -= DT; }
      if (balls.every((b) => b.in || (b.vu === 0 && b.vv === 0))) endOfShot();
    } else acc = 0;

    // adversário mira devagar, puxa o taco e taca
    if (ai && !moving && !done) {
      ai.t += dt;
      const k = Math.min(1, ai.t / O.think);
      ang = ai.from + (ai.ang - ai.from) * (1 - (1 - k) ** 3);
      if (ai.t > O.think) pull = Math.min(ai.power, (ai.t - O.think) * 1.2);
      if (ai.t > O.think + ai.power / 1.2 + 0.25) { const a = ai; ai = null; shoot(a.ang, a.power, a.spin); }
    }

    // bolas (as encaçapadas afundam e somem)
    for (const b of balls) {
      if (b.in) { b.sink = Math.max(0, b.sink - dt * 4); b.m.visible = b.sink > 0; b.m.position.copy(W(b.u, b.v, Y - (1 - b.sink) * 6)); continue; }
      b.m.visible = true; b.m.position.copy(W(b.u, b.v));
      const sp = Math.hypot(b.vu, b.vv);
      if (sp) b.m.rotateOnWorldAxis(new THREE.Vector3(-b.vv / sp, 0, b.vu / sp).normalize(), sp * dt / R);
    }

    handRing.visible = hand === 'voce' && !moving && !done;
    if (handRing.visible) { const k = (performance.now() / 600) % 1; handRing.position.copy(W(cue.u, cue.v, Y - R + 0.4)); handRing.scale.setScalar(1 + k * 0.9); handRing.material.opacity = 0.95 * (1 - k); cue.m.visible = (performance.now() / 350) % 2 < 1.4; }
    // taco: atrás da branca, recua com a força, avança na tacada
    const showStick = !moving && !done && !cue.in;
    stick.visible = (showStick && hand !== 'voce') || stickOut > 0;
    if (stickOut > 0) stickOut = Math.max(0, stickOut - dt * 5);
    if (stick.visible) {
      const back = showStick ? 3 + pull * 26 : 3 + stickOut * 6;
      const du = Math.cos(ang), dv = Math.sin(ang);
      stick.position.copy(W(cue.u - du * back, cue.v - dv * back, Y + 1.2 + pull * 2));
      stick.rotation.set(0, -ang, -0.07);
    }

    // linha de mira
    const aimOn = showAim && turn === 'voce' && !moving && !done && hand !== 'voce';
    aimLine.visible = ghost.visible = aimOn;
    if (aimOn) {
      const c = cast(ang), du = Math.cos(ang), dv = Math.sin(ang);
      const gu = cue.u + du * c.t, gv = cue.v + dv * c.t;
      dashI = 0;
      dashes(cue.u, cue.v, gu, gv);
      if (c.ball) {
        const nu = (c.ball.u - gu) / (2 * R), nv = (c.ball.v - gv) / (2 * R);
        dashes(c.ball.u, c.ball.v, c.ball.u + nu * 24, c.ball.v + nv * 24, 3.2);
        const dot = du * nu + dv * nv, tu = du - dot * nu, tv = dv - dot * nv;
        dashes(gu, gv, gu + tu * 16, gv + tv * 16, 3.2);
      }
      aimLine.count = dashI; aimLine.instanceMatrix.needsUpdate = true;
      ghost.position.set(pool.x + gu, pool.y + 0.4, pool.z + gv);
    }

    // barra de força e texto da vez
    cueEl.style.transform = `translateY(${pull * 80}%)`;
    fillEl.style.height = `${pull * 100}%`;
    if (!done) {
      const left = objs.filter((b) => !b.in).length;
      turnEl.innerHTML = `${hand === 'voce' ? '<b>Falta!</b> Arrasta a branca pra onde quiser e toca Pronto' : turn === 'voce' ? '<b>Sua vez</b>' : `${O.name}…`} · ${left} bola${left > 1 ? 's' : ''}${label ? ` · ${label}` : pot ? ` · R$ ${pot * 2}` : ''}`;
    }
    el.classList.toggle('wait', turn !== 'voce' || moving);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
