// Minigame do pretinho: a câmera vai em cada roda, bem de perto. Gira o dedo em volta do pneu
// (como quem passa a esponja) até ele sair do cinza fosco pro preto brilhando. Dois de um lado,
// a câmera vira, dois do outro.
import * as THREE from 'three';
import { sfx } from '../audio/sfx.js';

const DULL = new THREE.Color('#3a3835'), SHINE = new THREE.Color('#060606');

export function createPretinho(root, car, ctx) {
  const { view } = ctx;
  const TIME = 22, TURNS = 1.2;
  const o = view.carView(car);
  const el = document.createElement('div');
  el.className = 'mg mg-pretinho';
  el.innerHTML = '<div class="mg-timer"><i></i></div><div class="mg-hint">gira o dedo em volta do pneu</div><div class="pr-ring"></div><div class="esponja" hidden></div>';
  root.append(el);
  const bar = el.querySelector('.mg-timer i'), sponge = el.querySelector('.esponja'), ring = el.querySelector('.pr-ring'), hint = el.querySelector('.mg-hint');

  const side = view.viewSide(car);
  const all = (o?.tires || []).map((w) => ({ ...w, p: 0 }));
  const side0 = side;
  // perto primeiro (frente → trás), depois o outro lado
  const near = all.filter((w) => Math.sign(w.z) === side).sort((a, b) => b.x - a.x);
  const far = all.filter((w) => Math.sign(w.z) !== side).sort((a, b) => a.x - b.x);
  const queue = [...near, ...far];
  for (const w of queue) { w.mat.color.copy(DULL); w.mat.roughness = 0.95; }
  let k = 0, t = 0, holding = false, started = false, done = !queue.length, rx = 0, ry = 0, lastA = null, acc = 0, pause = 0;

  const aim = () => { const w = queue[k]; if (w) view.zoomTo(view.localToWorld(car, w.x, w.y, w.z), 0.13); };
  aim();
  const move = (e) => { rx = e.clientX; ry = e.clientY; };
  const down = (e) => { holding = true; started = true; sponge.hidden = false; move(e); lastA = null; };
  const up = () => { holding = false; sponge.hidden = true; lastA = null; };
  addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);

  function update(dt) {
    if (done) return;
    if (started) t += dt;
    bar.style.width = `${Math.max(0, 1 - t / TIME) * 100}%`;
    sponge.style.transform = `translate(${rx}px,${ry}px)`;
    const w = queue[k];
    // centro e raio do pneu na tela
    const c = view.localToScreen(car, w.x, w.y, w.z), e = view.localToScreen(car, w.x, w.y + w.r, w.z);
    const rs = Math.max(20, Math.hypot(e.x - c.x, e.y - c.y));
    ring.style.transform = `translate(${c.x}px,${c.y}px) translate(-50%,-50%)`;
    ring.style.width = ring.style.height = `${rs * 2.6}px`;
    ring.style.setProperty('--p', `${Math.round(w.p * 360)}deg`);
    if (pause > 0) { pause -= dt; if (pause <= 0) next(); }
    else if (holding && view.yawDone()) {
      const d = Math.hypot(rx - c.x, ry - c.y);
      if (d > rs * 0.35 && d < rs * 2.4) {
        const a = Math.atan2(ry - c.y, rx - c.x);
        if (lastA !== null) { let da = a - lastA; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2; acc += da; }
        lastA = a;
        w.p = Math.min(1, Math.abs(acc) / (Math.PI * 2 * TURNS));
        if (Math.random() < dt * 8) sfx.click?.();
        if (Math.random() < dt * 14) ctx.fx?.spawn(rx, ry, 'shine', 1);
      } else lastA = null;
    }
    w.mat.color.copy(DULL).lerp(SHINE, w.p);
    w.mat.roughness = 0.95 - 0.75 * w.p; w.mat.metalness = 0.15 * w.p;
    if (w.p >= 1 && !w.ok) { w.ok = true; pause = 0.5; sfx.coin?.(); ctx.fx?.spawn(c.x, c.y, 'shine', 10); }
    if (t >= TIME) done = true;
  }
  function next() {
    k++; acc = 0; lastA = null;
    if (k >= queue.length) { done = true; return; }
    if (k === near.length) { view.flipYaw(); ctx.flash?.('Agora o outro lado'); }
    aim();
  }
  return {
    update, get done() { return done; },
    meta: 1,
    get label() { return `pneu ${Math.min(k + 1, queue.length)} de ${queue.length}`; },
    get progress() { return queue.length ? queue.reduce((a, w) => a + w.p, 0) / queue.length : 1; },
    get score() { return queue.length ? queue.reduce((a, w) => a + w.p, 0) / queue.length : 1; },
    dispose() { removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); el.remove(); view.zoomTo(car, 0.2); },
  };
}
