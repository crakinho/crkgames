// PROTÓTIPO do expediente a pé (modo #turno): Osmazin anda entre os carros, pega uma ferramenta por vez
// e segura em cima do carro pra fazer cada passo. A pressão vem de priorizar: 2 rampas, paciência correndo,
// mãos ocupadas, shampoo que acaba. O avô Dimas assiste da cadeira de praia e palpita.
// Não desenha: monta o estado que a cena 3D (view.update) já sabe mostrar e cuida da UI própria do turno.
import * as THREE from 'three';
import { createCar } from '../entities/car.js';
import { startPath, followPath } from '../systems/autodrive.js';
import { buildCharacter } from '../render/characters.js';
import { bustImg } from '../ui/busts.js';

const STEPS = [
  { id: 'molhar', tool: 'mangueira', t: 1.4, label: 'Molhar' },
  { id: 'ensaboar', tool: 'shampoo', t: 1.8, label: 'Ensaboar' },
  { id: 'enxaguar', tool: 'mangueira', t: 1.4, label: 'Enxaguar' },
  { id: 'secar', tool: 'flanela', t: 1.8, label: 'Secar' },
];
// estações de ferramenta (coordenadas do mapa do lava-jato)
const STATIONS = {
  mangueira: { x: 900, y: 335, color: '#2f6aa3', label: 'a mangueira' },
  shampoo: { x: 560, y: 52, color: '#e2b63a', label: 'o shampoo' },
  flanela: { x: 900, y: 600, color: '#c23a2e', label: 'a flanela' },
};
const ICON = {
  mangueira: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="9" width="8" height="3" fill="#2f6aa3"/><rect x="9" y="6" width="3" height="6" fill="#2f6aa3"/><rect x="12" y="5" width="2" height="2" fill="#8ad0f0"/><rect x="14" y="3" width="1" height="2" fill="#8ad0f0"/></svg>',
  shampoo: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="5" y="5" width="7" height="9" fill="#e2b63a"/><rect x="7" y="2" width="3" height="3" fill="#c9a26b"/><rect x="6" y="8" width="5" height="3" fill="#f6f1e4"/></svg>',
  flanela: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="3" y="4" width="10" height="9" fill="#c23a2e"/><rect x="3" y="6" width="10" height="1" fill="#f6f1e4"/><rect x="3" y="10" width="10" height="1" fill="#f6f1e4"/></svg>',
};
const AVO = {
  chega: ['Abre o olho, Osmazin! Freguês chegando!', 'Lá vem um. Bora, rapaz!'],
  ferramentaErrada: ['Com isso aí? Pega {t}, menino!', 'Tá lavando com o quê, Osmazin? Cadê {t}?'],
  semShampoo: ['Acabou o shampoo! Água pura não lava, não!'],
  bravo: ['Perdeu o freguês. No meu tempo isso não acontecia...', 'Foi embora bufando. Anota aí.'],
  cinco: ['Isso! Isso aí é Dimas LavaTudo!', 'Ó, saiu brilhando. Tá aprendendo.'],
  parado: ['Vai ficar parado aí? Tem carro esperando!'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function createShift({ view, level, carDefs, sfx, onEnd }) {
  const DAY = 150; // segundos de expediente no protótipo
  const bays = level.bays.slice(0, 2).map((b) => ({ ...b, open: true, car: null }));
  const cars = [];
  let uid = 1, t = 0, nextSpawn = 2, cash = 0, shampoo = 8, served = 0, stars = [], lost = 0, done = false;

  // ---------- Osmazin, avô e estações no mundo ----------
  // câmera acompanha o Osmazin, puxada de leve pro centro das rampas (ele nunca some atrás de nada)
  const cam = { x: 760, y: 235 }, RAMPAS = innerWidth < 600 ? { x: 790, y: 250 } : { x: 730, y: 320 };
  view.zoomTo(cam, innerWidth < 600 ? 0.62 : 0.55);
  const me = view.player; // o boneco que já existe na cena vira o Osmazin
  const P = { x: 610, y: 235, carry: null, working: false, holding: false, idle: 0, face: 0 };
  const carry = new THREE.Group(); me.add(carry); carry.position.set(10, 34, 6);
  const toolMesh = {};
  for (const [id, s] of Object.entries(STATIONS)) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(16, 18, 4, 16), new THREE.MeshStandardMaterial({ color: '#3a2f24' }));
    const item = new THREE.Mesh(id === 'mangueira' ? new THREE.TorusGeometry(9, 3, 6, 14) : id === 'shampoo' ? new THREE.CylinderGeometry(6, 7, 18, 10) : new THREE.BoxGeometry(18, 3, 14), new THREE.MeshStandardMaterial({ color: s.color }));
    item.position.y = id === 'mangueira' ? 14 : 13; if (id === 'mangueira') item.rotation.x = Math.PI / 2;
    g.add(base, item); g.position.set(s.x, 0, s.y); view.addToScene(g);
    const held = item.clone(); held.scale.setScalar(0.55); held.position.set(0, 0, 0); held.visible = false; carry.add(held); toolMesh[id] = held;
  }
  const guide = new THREE.Mesh(new THREE.ConeGeometry(7, 14, 4), new THREE.MeshBasicMaterial({ color: '#f6d77a' }));
  guide.rotation.x = Math.PI; view.addToScene(guide);

  // ---------- UI do turno (mínima, papel e madeira) ----------
  const ui = document.createElement('div'); ui.className = 'shift';
  ui.innerHTML = `<div class="sh-top"><span class="sh-clock"></span><span class="sh-cash"></span><span class="sh-stock"></span></div><div class="sh-layer"></div>`;
  document.body.append(ui);
  const layer = ui.querySelector('.sh-layer');
  const tags = new Map();
  const say = (line, dur = 2.6) => {
    const b = document.createElement('div'); b.className = 'sh-avo'; b.innerHTML = `<span class="cs-av">${bustImg('avo', 'serio')}</span><span>${line}</span>`;
    ui.append(b); setTimeout(() => b.classList.add('out'), dur * 1000); setTimeout(() => b.remove(), dur * 1000 + 400);
    ui.querySelectorAll('.sh-avo').forEach((o, i, all) => { if (i < all.length - 1) o.remove(); });
  };
  const playerIcon = document.createElement('div'); playerIcon.className = 'sh-hand'; layer.append(playerIcon);
  const stationTags = Object.entries(STATIONS).map(([id, s]) => { const e = document.createElement('div'); e.className = 'sh-station'; e.innerHTML = ICON[id]; layer.append(e); return [id, s, e]; });

  // ---------- carros ----------
  function spawn() {
    const free = bays.find((b) => !b.car && !cars.some((c) => c.bay === b));
    if (!free) return;
    const def = pick(carDefs.filter((d) => d.tier === undefined || d.tier <= 2));
    const [sx, sy] = level.paths.arrive[0];
    const c = createCar(def, { x: sx, y: sy, angle: 0 }, uid++);
    c.bay = free; c.step = 0; c.prog = 0; c.patience = 1; c.state = 'arriving'; c.dirtView = 1; c.foamLevel = 0; c.inSession = true;
    const by = free.y + free.h / 2;
    startPath(c, [...level.paths.arrive.slice(1), [470, by + 40], [free.x + free.w / 2, by]], 150);
    cars.push(c);
    const tag = document.createElement('div'); tag.className = 'sh-card'; layer.append(tag); tags.set(c.uid, tag);
    say(pick(AVO.chega), 2);
  }
  function leave(c, happy) {
    c.state = 'leaving'; c.isClean = happy; c.bay = null; c.foamLevel = 0;
    startPath(c, [[590, c.y, 'r'], [470, c.y + 70], [360, 340], [325, 480], ...level.paths.leave], 160);
    tags.get(c.uid)?.remove(); tags.delete(c.uid);
  }
  function finish(c) {
    const s = Math.max(1, Math.min(5, Math.round(1 + c.patience * 4.4)));
    const tip = s >= 4 ? (s - 3) * 4 : 0;
    const price = 25 + ((c.tier || 1) - 1) * 10; // protótipo: lavagem completa, carro melhor paga mais
    cash += price + tip; served++; stars.push(s);
    floatAt(c, `${'★'.repeat(s)}${tip ? ` +R$${tip}` : ''}`, s >= 4 ? 'good' : '');
    if (s === 5 && Math.random() < 0.7) say(pick(AVO.cinco));
    sfx.cash?.();
    leave(c, true);
  }
  function floatAt(c, text, cls = '') {
    const p = view.toScreen(c.x, c.y, 40); const e = document.createElement('div'); e.className = `sh-float ${cls}`; e.textContent = text;
    e.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`; layer.append(e); setTimeout(() => e.remove(), 1400);
  }

  // ---------- controle direto: joystick (celular) / WASD-setas (computador) + um botão de ação ----------
  // direções na tela viram direções no chão da câmera isométrica
  const UP = [-Math.SQRT1_2, -Math.SQRT1_2], RIGHT = [Math.SQRT1_2, -Math.SQRT1_2];
  const keys = new Set();
  const kd = (e) => { const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) { keys.add(k); e.preventDefault(); } };
  const ku = (e) => keys.delete(e.key.toLowerCase());
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  const pad = document.createElement('div'); pad.className = 'sh-pad';
  pad.innerHTML = '<div class="sh-stick"><i></i></div><button class="sh-act" aria-label="Ação"><span></span></button>';
  ui.append(pad);
  const stickEl = pad.querySelector('.sh-stick'), knob = pad.querySelector('.sh-stick i'), actBtn = pad.querySelector('.sh-act'), actIcon = actBtn.querySelector('span');
  const stick = { x: 0, y: 0, id: null, cx: 0, cy: 0 };
  stickEl.addEventListener('pointerdown', (e) => { const r = stickEl.getBoundingClientRect(); stick.id = e.pointerId; stick.cx = r.left + r.width / 2; stick.cy = r.top + r.height / 2; stickEl.setPointerCapture(e.pointerId); moveStick(e); });
  const moveStick = (e) => { if (e.pointerId !== stick.id) return; let x = (e.clientX - stick.cx) / 44, y = (e.clientY - stick.cy) / 44; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x * 30}px,${y * 30}px)`; };
  stickEl.addEventListener('pointermove', moveStick);
  const endStick = () => { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  stickEl.addEventListener('pointerup', endStick); stickEl.addEventListener('pointercancel', endStick);
  let actDown = false, actTap = false;
  actBtn.addEventListener('pointerdown', (e) => { actDown = true; actTap = true; actBtn.setPointerCapture(e.pointerId); });
  actBtn.addEventListener('pointerup', () => { actDown = false; }); actBtn.addEventListener('pointercancel', () => { actDown = false; });
  let spaceWas = false;

  // colisão: círculo do Osmazin contra paredes, pneus/tambor, escritório, rampas e carros
  const R0 = 11;
  const solids = () => [
    ...level.walls, ...level.pillars, { x: level.office.x, y: level.office.y, w: level.office.w, h: level.office.d },
    ...level.bays.map((b) => ({ x: b.x + 10, y: b.y + 24, w: b.w - 20, h: b.h - 48 })), // rampa (dá pra ficar do lado)
    ...cars.filter((c) => c.state !== 'gone').map((c) => ({ x: c.x - c.length / 2, y: c.y - c.width / 2, w: c.length, h: c.width })),
    { x: 476, y: 598, w: 30, h: 30 }, // cadeira do avô
    ...Object.values(STATIONS).map((st) => ({ x: st.x - 14, y: st.y - 14, w: 28, h: 28 })),
  ];
  function collide() {
    for (const r of solids()) {
      const nx = Math.max(r.x, Math.min(P.x, r.x + r.w)), ny = Math.max(r.y, Math.min(P.y, r.y + r.h));
      const dx = P.x - nx, dy = P.y - ny, d = Math.hypot(dx, dy);
      if (d < R0) {
        if (d > 0.001) { P.x = nx + dx / d * R0; P.y = ny + dy / d * R0; }
        else { // dentro do retângulo: empurra pela borda mais perto
          const l = P.x - r.x, rr = r.x + r.w - P.x, u = P.y - r.y, dd = r.y + r.h - P.y, m = Math.min(l, rr, u, dd);
          if (m === l) P.x = r.x - R0; else if (m === rr) P.x = r.x + r.w + R0; else if (m === u) P.y = r.y - R0; else P.y = r.y + r.h + R0;
        }
      }
    }
    P.x = Math.max(30, Math.min(930, P.x)); P.y = Math.max(30, Math.min(650, P.y));
  }
  // o que está ao alcance: estação ou carro (pela borda do carro)
  function nearby() {
    for (const [id, st] of Object.entries(STATIONS)) if (Math.hypot(P.x - st.x, P.y - st.y) < 44) return { station: id };
    let best = null, bd = 34;
    for (const c of cars) {
      if (c.state !== 'washing') continue;
      const nx = Math.max(c.x - c.length / 2, Math.min(P.x, c.x + c.length / 2)), ny = Math.max(c.y - c.width / 2, Math.min(P.y, c.y + c.width / 2));
      const d = Math.hypot(P.x - nx, P.y - ny); if (d < bd) { bd = d; best = c; }
    }
    return best ? { car: best } : null;
  }
  // próximo alvo útil (pra seta): o carro mais apertado de paciência; se a mão não tem a ferramenta, a estação dela
  function nextGoal() {
    const c = cars.filter((k) => k.state === 'washing').sort((a, b) => a.patience - b.patience)[0];
    if (!c) return null;
    const tool = STEPS[c.step].tool;
    return P.carry === tool ? { car: c } : { station: tool };
  }
  // primeiro carro: o avô ensina um passo de cada vez
  const tut = { on: true, said: {} };
  const teach = (k, line) => { if (tut.on && !tut.said[k]) { tut.said[k] = true; say(line, 4); } };

  // ---------- passo do jogo ----------
  function update(dt) {
    if (done) return;
    t += dt;
    if (t >= nextSpawn && t < DAY - 20 && (!tut.on || cars.length === 0)) { spawn(); nextSpawn = t + 16 + Math.random() * 10; }
    // anda com joystick/teclado (direção relativa à tela)
    let ix = stick.x, iy = stick.y;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1;
    if (keys.has('w') || keys.has('arrowup')) iy -= 1; if (keys.has('s') || keys.has('arrowdown')) iy += 1;
    const im = Math.hypot(ix, iy); if (im > 1) { ix /= im; iy /= im; }
    const space = keys.has(' ');
    const actPressed = (space && !spaceWas) || actTap; spaceWas = space; actTap = false;
    const holding = actDown || space;
    let moving = false;
    if (im > 0.15 && !P.working) {
      const wx = RIGHT[0] * ix - UP[0] * iy, wy = RIGHT[1] * ix - UP[1] * iy, sp = 210;
      P.x += wx * sp * dt; P.y += wy * sp * dt; P.face = Math.atan2(wx, wy); moving = true; P.idle = 0;
      collide();
    }
    me.rotation.y = P.face;
    cam.x = P.x * 0.6 + RAMPAS.x * 0.4; cam.y = P.y * 0.6 + RAMPAS.y * 0.4;
    me.position.set(P.x, moving ? Math.abs(Math.sin(t * 14)) * 2.5 : 0, P.y);
    // ação contextual
    const near = nearby();
    let workingCar = null; P.working = false;
    if (near?.station && actPressed) { P.carry = P.carry === near.station ? null : near.station; sfx.click?.(); }
    if (near?.car) {
      const c = near.car, step = STEPS[c.step];
      if (P.carry !== step.tool) { if (actPressed) say(pick(AVO.ferramentaErrada).replace('{t}', STATIONS[step.tool].label)); }
      else if (step.id === 'ensaboar' && c.prog === 0 && shampoo <= 0) { if (actPressed) say(pick(AVO.semShampoo)); }
      else if (holding) {
        if (step.id === 'ensaboar' && c.prog === 0) shampoo--;
        workingCar = c; P.working = true;
        P.face = Math.atan2(c.x - P.x, c.y - P.y);
        c.prog += dt / step.t;
        if (step.id === 'ensaboar') c.foamLevel = Math.min(1, c.prog);
        if (step.id === 'enxaguar') c.foamLevel = Math.max(0, 1 - c.prog);
        c.dirtView = 1 - (c.step + Math.min(1, c.prog)) / STEPS.length;
        if (c.prog >= 1) { c.prog = 0; c.step++; sfx.click?.(); if (c.step >= STEPS.length) { finish(c); tut.on = false; } }
      }
    }
    // botão mostra o que vai acontecer
    const goal = nextGoal();
    let icon = '', state = 'idle';
    if (near?.station) { icon = ICON[near.station]; state = P.carry === near.station ? 'drop' : 'pick'; }
    else if (near?.car && STEPS[near.car.step]) { const tool = STEPS[near.car.step].tool; icon = ICON[tool]; state = P.carry === tool ? 'work' : 'wrong'; }
    actIcon.innerHTML = icon; actBtn.dataset.state = state;
    // seta-guia só pro próximo alvo útil
    const gp = goal?.car ? { x: goal.car.x, y: goal.car.y, h: 58 } : goal?.station ? { ...STATIONS[goal.station], h: 40 } : null;
    guide.visible = !!gp && !P.working;
    if (gp) guide.position.set(gp.x, gp.h + Math.abs(Math.sin(t * 4)) * 6, gp.y);
    // aulinha do avô no primeiro carro
    if (goal) {
      if (goal.station === 'mangueira' && !P.carry) teach('m', 'Pega a mangueira ali, Osmazin. Chega perto e aperta o botão.');
      else if (goal.car && STEPS[goal.car.step].id === 'molhar') teach('w', 'Agora encosta no carro e SEGURA o botão pra molhar.');
      else if (goal.station === 'shampoo') teach('s', 'Molhou? Larga a mangueira e pega o shampoo lá no fundo.');
      else if (goal.car && STEPS[goal.car.step].id === 'enxaguar') teach('e', 'Ensaboou, enxágua. Mangueira de novo!');
      else if (goal.station === 'flanela') teach('f', 'Agora a flanela, perto do portão. Seca tudo, sem deixar mancha.');
    }
    if (!P.working && !moving && cars.some((c) => c.state === 'washing')) { P.idle += dt; if (P.idle > 9) { say(pick(AVO.parado)); P.idle = -6; } }
    // carros: chegam, esperam lavando, perdem paciência
    for (const c of cars) {
      if (c.state === 'arriving' || c.state === 'leaving') {
        if (followPath(c, dt)) { if (c.state === 'arriving') { c.state = 'washing'; c.angle = 0; } else c.gone = true; }
      }
      if (c.state === 'washing' && c !== workingCar) {
        c.patience -= dt / (55 + (c.tier || 1) * 5);
        if (c.patience <= 0) { lost++; stars.push(1); floatAt(c, 'Foi embora!', 'bad'); say(pick(AVO.bravo)); leave(c, false); }
      }
    }
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].gone) cars.splice(i, 1);
    for (const [id, m] of Object.entries(toolMesh)) m.visible = P.carry === id;
    pad.classList.toggle('kb', keys.size > 0);
    if (t >= DAY && !cars.some((c) => c.state === 'washing' || c.state === 'arriving')) end();
    paint();
  }

  function paint() {
    const left = Math.max(0, DAY - t), m = Math.floor(left / 60), s = Math.floor(left % 60);
    ui.querySelector('.sh-clock').textContent = left > 0 ? `${m}:${String(s).padStart(2, '0')}` : 'fechando';
    ui.querySelector('.sh-cash').textContent = `R$ ${cash}`;
    ui.querySelector('.sh-stock').innerHTML = `${ICON.shampoo}<b>${shampoo}</b>`;
    for (const c of cars) {
      const tag = tags.get(c.uid); if (!tag) continue;
      if (c.state !== 'washing') { tag.style.display = 'none'; continue; }
      tag.style.display = '';
      const p = view.toScreen(c.x, c.y, 60);
      tag.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`;
      const step = STEPS[c.step];
      tag.innerHTML = `<div class="sh-steps">${STEPS.map((st, i) => `<i class="${i < c.step ? 'ok' : i === c.step ? 'now' : ''}">${ICON[st.tool]}</i>`).join('')}</div>
        <div class="sh-pat"><b style="width:${Math.max(0, c.patience) * 100}%;background:${c.patience > 0.5 ? '#4f9a55' : c.patience > 0.25 ? '#e2b63a' : '#c8462e'}"></b></div>
        ${c.prog > 0 ? `<div class="sh-prog"><b style="width:${c.prog * 100}%"></b></div>` : ''}`;
      tag.classList.toggle('need', P.carry !== step.tool);
      void step;
    }
    const hp = view.toScreen(P.x, P.y, 70);
    playerIcon.style.transform = `translate(${hp.x}px,${hp.y}px) translate(-50%,-100%)`;
    playerIcon.innerHTML = P.carry ? ICON[P.carry] : '';
    playerIcon.style.display = P.carry ? '' : 'none';
    for (const [id, s, e] of stationTags) { const q = view.toScreen(s.x, s.y, 34); e.style.transform = `translate(${q.x}px,${q.y}px) translate(-50%,-100%)`; e.classList.toggle('on', P.carry === id); e.classList.toggle('empty', id === 'shampoo' && shampoo <= 0); }
  }

  function end() {
    done = true;
    const avg = stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : 0;
    const box = document.createElement('div'); box.className = 'sh-end';
    box.innerHTML = `<div class="receipt"><h3>FIM DO EXPEDIENTE</h3><p>Carros lavados <b>${served}</b></p><p>Foram embora <b>${lost}</b></p><p>Nota média <b>${'★'.repeat(Math.round(avg)) || '-'}</b></p><p class="tot">Caixa <b>R$ ${cash}</b></p><button class="btn">De novo</button></div>`;
    ui.append(box);
    say(avg >= 4 ? 'Hoje eu fiquei orgulhoso, Osmazin.' : avg >= 2.5 ? 'Dá pra melhorar. Amanhã tem mais.' : 'Rapaz... o lava-jato tem 40 anos. Respeita.', 5);
    box.querySelector('button').onclick = () => onEnd?.();
  }

  return {
    update,
    // só pra testes automáticos: posiciona o Osmazin (a ação continua pelo botão/tecla reais)
    debugPlace(x, y) { P.x = x; P.y = y; collide(); },
    viewState: (time, dt) => ({ manualPlayer: true, dayP: Math.min(1, t / DAY), cars, defs: carDefs, props: [], slots: 0, selected: null, bays, highlight: { bays: new Set(), exit: false }, time, dt }),
    get stats() { return { t, cash, served, lost, shampoo, carry: P.carry, cars: cars.map((c) => ({ state: c.state, step: c.step, prog: c.prog, x: c.x, y: c.y, patience: c.patience })), player: { x: P.x, y: P.y }, near: (() => { const n = nearby(); return n ? (n.station || 'car') : null; })() }; },
  };
}
