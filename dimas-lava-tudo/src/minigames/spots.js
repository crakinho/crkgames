import * as THREE from 'three';
// Minigame por manchas: no lado do carro que aparece, 6 manchas grandes (barro, área sem espuma, água).
// Segura o dedo em cima de uma: ela vai encolhendo até sumir. Sumiu todas = caprichado.
// Vale para espuma, jato e secar; muda só a cor, o efeito e o que acontece na lataria.
import { sfx } from '../audio/sfx.js';

const KIND = {
  espuma: { cls: 'sp-espuma', brush: 'foam', stream: 'foam', fx: 'foam', hold: 0.55 },
  jato: { cls: 'sp-jato', brush: 'wash', stream: 'water', fx: 'mud', hold: 0.7, pressure: true },
  secar: { cls: 'sp-secar', brush: 'dry', stream: null, fx: 'drop', hold: 0.6, wipe: 520 },
  cera: { cls: 'sp-cera', brush: 'dry', stream: null, fx: 'shine', hold: 0.8, circle: true },
  interna: { cls: 'sp-interna', brush: 'dry', stream: null, fx: 'drop', hold: 0.5, inside: true },
};
const segDist = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, l = vx * vx + vy * vy; let t = l ? ((px - ax) * vx + (py - ay) * vy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - ax - vx * t, py - ay - vy * t); };
export const META = 4 / 6; // 4 de 6 = serviço bom; 6 de 6 = caprichado

export function createSpots(kindName) {
  return (root, car, ctx) => {
    const K = KIND[kindName], { view } = ctx;
    let TIME = 12; try { TIME = +localStorage.getItem('mgTime') || 12; } catch { /* sem storage */ }
    const o = view.carView(car), sh = o?.shell;
    const el = document.createElement('div');
    el.className = `mg mg-spots ${K.cls}`;
    root.append(el);
    if (kindName === 'secar' && sh && sh.stats().wet < 0.02) sh.wetAll(0.8); // só se não passou jato nenhum

    // medidas do carro (local) pra espalhar as manchas no lado visível
    o.group.updateMatrixWorld();
    const g = o.shell.mesh.geometry; g.computeBoundingBox();
    const bb = g.boundingBox, L = bb.max.x - bb.min.x, Hh = bb.max.y - bb.min.y, side = view.viewSide(car);
    const zs = side > 0 ? bb.max.z : bb.min.z;
    const spots = [];
    for (const [fx, fy] of [[-0.32, 0.3], [0, 0.25], [0.32, 0.3], [-0.2, 0.62], [0.18, 0.6], [0.0, 0.92]]) {
      const top = fy > 0.85;
      const yy = K.inside ? bb.min.y + Hh * (0.7 + 0.25 * (fy > 0.5 ? 1 : 0)) : bb.min.y + Hh * (top ? 0.98 : fy);
      spots.push({ x: bb.min.x + L * (0.5 + fx), y: yy, z: top || K.inside ? zs * (K.inside ? 0.6 : 0) : zs, p: 0, el: null });
    }
    // cada alvo cuida de um pedaço da lataria (u = comprimento, v = volta): 3 embaixo, 2 em cima, 1 no teto + lado de lá.
    // Os 6 juntos cobrem o carro inteiro; alvo que ficou pra trás deixa o pedaço dele como estava.
    const REG = [[0, 0.36, 0, 0.52], [0.33, 0.67, 0, 0.52], [0.64, 1, 0, 0.52], [0, 0.52, 0.5, 0.67], [0.48, 1, 0.5, 0.67], [0, 1, 0.65, 1]];
    spots.forEach((s, i) => { s.reg = REG[i]; const uv = sh?.uvOf?.(new THREE.Vector3(s.x, s.y, s.z)); s.cu = uv ? uv.u : (s.reg[0] + s.reg[1]) / 2; s.cv = uv ? Math.min(s.reg[3], Math.max(s.reg[2], uv.v)) : (s.reg[2] + s.reg[3]) / 2; });
    const paintRegion = (s, amt) => { if (!sh?.brushRegion || K.inside) return; const [u0, u1, v0, v1] = s.reg; const R = Math.hypot(u1 - u0, (v1 - v0) * 96 / 128) * 1.05; sh.brushRegion(u0, u1, v0, v1, s.cu, s.cv, Math.max(0.05, R * s.p), K.brush, amt); };
    for (const s of spots) {
      s.el = document.createElement('i'); s.el.className = K.wipe ? 'spot gone' : 'spot';
      el.append(s.el);
    }
    // ferramenta que segue o dedo (mangueira, pano, cera...) e, no jato, o medidor de pressão em volta
    const tool = document.createElement('b'); tool.className = `mg-tool t-${kindName}`; tool.innerHTML = K.pressure ? '<span class="pbar"><i></i></span><em class="pmsg"></em>' : K.wipe ? '<span class="pbar wet"><i></i></span><em class="pmsg"></em>' : ''; el.append(tool);
    const bar = tool.querySelector('.pbar i'), msg = tool.querySelector('.pmsg');
    // pano: cada pedaço tem gotas d'água em 3 faixas ao longo do carro; a seta mostra a próxima faixa
    // (de uma ponta à outra). Onde o pano passa, a gota some. Secou as 3 faixas = pedaço seco.
    const W2 = bb.max.z - bb.min.z;
    let guide = null;
    if (K.wipe) {
      guide = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); guide.setAttribute('class', 'mg-guia');
      guide.innerHTML = '<line class="g-l"/><circle class="g-end" r="9"/><rect class="g-pano" width="30" height="20" x="-15" y="-10" rx="3"/>';
      el.append(guide);
      spots.forEach((sp, i) => {
        const top = i === 5, fx = [-0.32, 0, 0.32, -0.2, 0.18, 0][i], half = top ? 0.3 : i < 3 ? 0.16 : 0.2;
        sp.lanes = [0, 1, 2].map((j) => {
          const drops = [];
          for (let k = 0; k < 5; k++) {
            const a = (k + 0.5) / 5 + (Math.random() - 0.5) * 0.06;
            const x = bb.min.x + L * (0.5 + fx - half + 2 * half * a);
            const y = top ? sp.y : sp.y + Hh * 0.12 * (j - 1) + (Math.random() - 0.5) * Hh * 0.02;
            const z = top ? W2 * 0.26 * (j - 1) : sp.z;
            const d = document.createElement('i'); d.className = 'gota'; d.style.setProperty('--r', `${12 + Math.random() * 6}px`); el.append(d);
            drops.push({ x, y, z, el: d, alive: true });
          }
          return drops;
        });
        sp.drops = sp.lanes.flat();
      });
    }
    // pano encharcado: botão grande pra torcer (no celular o toque duplo não era achado)
    const torcer = document.createElement('button'); torcer.className = 'mg-torcer'; torcer.hidden = true; torcer.innerHTML = '<b>Torcer o pano</b>'; el.append(torcer);
    const wring = () => { wet = 0; taps = []; torcer.hidden = true; sfx.torcer?.(); tool.classList.add('twist'); setTimeout(() => tool.classList.remove('twist'), 220); for (let i = 0; i < 6; i++) ctx.fx?.spawn(rx, ry + 10, 'drop', 2); };
    torcer.addEventListener('pointerdown', (e) => { e.stopPropagation(); wring(); });
    let pressure = 1, choke = 0;           // jato
    let wet = 0, taps = [], lastWipe = 0;  // pano

    const s0 = {};
    let t = 0, holding = false, started = false, done = false, rx = 0, ry = 0;
    const move = (e) => { rx = e.clientX; ry = e.clientY; };
    const down = (e) => {
      holding = true; started = true; move(e);
      s0.px = s0.qx = rx; s0.py = s0.qy = ry; // o pano começa onde o dedo encostou (sem varrer do último ponto até aqui)
      if (K.wipe && wet >= 1) { // pano encharcado: dois toques rápidos torcem
        const now = performance.now(); taps = taps.filter((x) => now - x < 600); taps.push(now);
        tool.classList.add('twist'); setTimeout(() => tool.classList.remove('twist'), 180);
        if (taps.length >= 2) wring();
      }
    };
    const up = () => { holding = false; };
    addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);
    const cleared = () => spots.filter((s) => s.p >= 1).length;

    function update(dt) {
      if (done) return;
      t += dt; // conta desde o começo: quem não encosta não trava o jogo
      let over = null;
      const cur = spots.find((x) => x.p < 1); // uma mancha por vez
      for (const s of spots) {
        const c = view.localToScreen(car, s.x, s.y, s.z), r = 46;
        s.sx = c.x; s.sy = c.y;
        if (K.wipe) for (const d of s.drops) { const q = view.localToScreen(car, d.x, d.y, d.z); d.sx = q.x; d.sy = q.y; d.el.style.transform = `translate(${q.x}px,${q.y}px) scale(${s.dropK || 1})`; d.el.classList.toggle('on', s === cur && d.alive); }
        if (K.wipe && s.lanes) { const a = s.lanes[0][2], b = s.lanes[1][2]; s.dropK = Math.max(0.8, Math.min(1.2, Math.hypot(a.sx - b.sx, a.sy - b.sy) / 22)); }
        if (s.p >= 1 || s !== cur) { s.el.style.opacity = 0; continue; }
        s.el.style.opacity = 1;
        const k = 1 - s.p;
        if (K.wipe) { s.el.style.opacity = 0; if (holding) over = s; continue; }
        s.el.style.transform = `translate(${c.x}px,${c.y}px) scale(${0.35 + 0.65 * k})`;
        if (holding && Math.hypot(rx - c.x, ry - c.y) < r) over = s;
      }
      const mv = Math.hypot(rx - (s0.x ?? rx), ry - (s0.y ?? ry)) / Math.max(dt, 1e-3); s0.x = rx; s0.y = ry;
      // jato: segurar gasta pressão; zerou, a mangueira engasga e para um segundo
      let power = 1;
      if (K.pressure) {
        if (choke > 0) { choke -= dt; power = 0; if (Math.random() < 0.3) ctx.fx?.spawn(rx, ry, 'drop', 1); }
        else if (holding) { pressure -= dt * 0.38; if (pressure <= 0) { pressure = 0; choke = 1.1; sfx.engasgo?.();  } }
        else pressure = Math.min(1, pressure + dt * 0.9);
        if (choke <= 0) power = 0.35 + 0.65 * pressure;
        bar.style.transform = `scaleX(${choke > 0 ? 0 : pressure})`;
        tool.classList.toggle('low', pressure < 0.3 && choke <= 0); tool.classList.toggle('choke', choke > 0);
        msg.textContent = choke > 0 ? 'Engasgou!' : holding && pressure < 0.3 ? 'Solta!' : '';
      }
      // pano: só seca arrastando (a distância conta), e vai encharcando até precisar torcer
      const dist = Math.hypot(rx - (s0.px ?? rx), ry - (s0.py ?? ry)); s0.qx = s0.px ?? rx; s0.qy = s0.py ?? ry; s0.px = rx; s0.py = ry;
      if (K.wipe) {
        tool.classList.toggle('soaked', wet >= 1);
        bar.style.transform = `scaleX(${wet})`; msg.textContent = wet >= 1 ? 'Encharcou!' : ''; torcer.hidden = wet < 1;
        if (holding && dist > 1 && wet < 1) { wet = Math.min(1, wet + dist / 9000); if (performance.now() - lastWipe > 260 && dist > 6) { lastWipe = performance.now(); sfx.pano?.(); } }
      }
      if (K.wipe && cur) {
        // seta na próxima faixa com gota: do começo ao fim, com um pano fantasma indo e voltando
        const lane = cur.lanes.find((ln) => ln.some((d) => d.alive)) || cur.lanes[2];
        const A = lane[0], B = lane[lane.length - 1], kk = (performance.now() / 1300) % 1;
        const [l, e, pg] = guide.children;
        l.setAttribute('x1', A.sx - (B.sx - A.sx) * 0.08); l.setAttribute('y1', A.sy - (B.sy - A.sy) * 0.08); l.setAttribute('x2', B.sx); l.setAttribute('y2', B.sy);
        e.setAttribute('cx', B.sx); e.setAttribute('cy', B.sy);
        pg.setAttribute('transform', `translate(${A.sx + (B.sx - A.sx) * kk},${A.sy + (B.sy - A.sy) * kk})`);
        guide.classList.toggle('dim', holding);
      }
      if (K.wipe && over && wet < 1 && dist > 0.5) {
        // gota some onde o pano passa 
        const ax = s0.qx, ay = s0.qy, bx = rx, by = ry;
        let got = 0;
        const ln = over.lanes, gap = Math.hypot(ln[1][2].sx - ln[0][2].sx, ln[1][2].sy - ln[0][2].sy), hitR = Math.max(10, Math.min(30, gap * 0.55));
        for (const d of over.drops) if (d.alive && segDist(d.sx, d.sy, ax, ay, bx, by) < hitR) { d.alive = false; d.el.classList.add('seca'); got++; }
        if (got) {
          wet = Math.min(1, wet + got / 22);
          const left = over.drops.filter((d) => d.alive).length;
          over.p = left <= 1 ? 1 : 1 - left / over.drops.length;
          paintRegion(over, Math.min(1, got / 6));
          if (over.p >= 1) { for (const d of over.drops) { d.alive = false; d.el.classList.add('seca'); } paintRegion(over, 1); sfx.coin?.(); ctx.fx?.spawn(over.sx, over.sy, 'shine', 8); }
        }
      }
      else if (!K.wipe && over && power > 0 && (!K.circle || mv > 120)) {
        over.p = Math.min(1, over.p + dt * power / K.hold);
        over.el.classList.add('hot'); paintRegion(over, Math.min(1, dt * 5));
        if (over.p >= 1) { paintRegion(over, 1); sfx.coin?.(); ctx.fx?.spawn(over.sx, over.sy, 'shine', 8); }
      }
      for (const s of spots) if (s !== over) s.el.classList.remove('hot');
      // a lataria responde onde o dedo passa (visual)
      if (holding && sh && !(K.pressure && choke > 0) && !(K.wipe && (wet >= 1 || dist < 1))) { const h = view.hitCar(car, rx, ry); if (h) sh.brush(h.u, h.v, K.wipe ? 0.07 : 0.1, K.brush, Math.min(1, dt * 6)); }
      if (holding && !(K.pressure && choke > 0) && Math.random() < 0.5) ctx.fx?.spawn(rx, ry, K.fx === 'mud' ? 'splash' : K.fx, 1);
      if (over && K.fx === 'mud' && Math.random() < 0.5) ctx.fx?.spawn(rx, ry + 8, 'mud', 2);
      tool.style.transform = `translate(${Math.max(56, Math.min(innerWidth - 56, rx))}px,${Math.max(150, ry)}px)`; tool.classList.toggle('on', started); // perto da borda, o medidor não sai da tela
      const streaming = holding && K.stream && !(K.pressure && choke > 0);
      ctx.fx?.setStream(streaming ? { x: rx, y: ry, kind: K.stream, power: K.pressure ? 0.4 + 0.6 * pressure : 1 } : null);
      sfx.spray(!!streaming);
      if (cleared() === spots.length || t >= TIME) done = true;
    }
    return {
      update,
      get done() { return done; },
      get progress() { return cleared() / spots.length; },
      meta: META,
      get label() { return `${cleared()} de ${spots.length}`; },
      get score() { const c = cleared() / spots.length; return c >= 1 ? 1 : c >= META ? 0.7 : c * 0.9; },
      dispose() {
        sfx.spray(false); ctx.fx?.setStream(null);
        removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up);
        el.remove();
        // sem "pintar o carro todo" no fim: cada alvo já cuidou do seu pedaço
      },
    };
  };
}
