import { sfx } from '../audio/sfx.js';
// Abertura estilo cinema: cenas em pixel art (128x72) ocupando a tela, tarjas pretas,
// legenda digitada na tarja de baixo, pequenas animações (telefone tremendo, sol, fumaça, chave).
// ---- planos de câmera (perspectiva, altura dos olhos) ----
const H = (v, n) => { const h = v.headOf(n); return { x: h.x, z: h.z, y: h.top - 4 }; };
// por cima do ombro de quem ouve, olhando o rosto de quem fala
function ots(v, fala, ouve, t, lado = 1) {
  const A = H(v, fala), B = H(v, ouve), dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  const px = B.x + ux * 34 - uz * 16 * lado, pz = B.z + uz * 34 + ux * 16 * lado, dr = Math.min(t, 6) * 1.5;
  v.cineShot([px - ux * dr, Math.max(A.y, B.y) + 6, pz - uz * dr], [A.x, A.y - 2, A.z], 30);
}
// os dois de lado, plano médio
function two(v, t, dist = 120, alt = 26) {
  const A = H(v, 'avo'), B = H(v, 'osmazin'), mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1;
  const nx = dz / d, nz = -dx / d, k = dist - Math.min(t, 8) * 4;
  v.cineShot([mx + nx * k, alt + 8, mz + nz * k], [mx, (A.y + B.y) / 2 - 8, mz], 30);
}
const OZ = [508, 574];
const LUZ = 0.2; // a intro toda numa luz só: começo da manhã   // Osmazin de frente pro Vô
const CENAS = [
  { tag: 'Amanhecendo · 6h50', phone: true, cam: (v, t, fi) => {
      window.__cineP = LUZ; v.cineLamp(false); v.setNight(false, t < 0.1); v.placeOsmazin(125, 160); v.faceOsmazin(0.35);
      const h = H(v, 'osmazin'), k = fi === 0 ? 150 - Math.min(t, 6) * 10 : 70 - Math.min(t, 6) * 2;
      v.cineShot([h.x + k * 0.42, h.y + 4 + (fi === 0 ? 30 : 0), h.z + k * 0.9], [h.x, h.y - (fi === 0 ? 14 : 2), h.z], 30); },
    falas: [['', '(trim trim... trim trim...)'], ['Osmazin', 'Alô...? Vô? São sete da manhã, rapaz.'], ['Vô Dimas', 'Bom dia, Osmazin! Desce aqui no lava-jato que eu tenho um negócio pra te falar.']] },
  { tag: 'Dimas LavaTudo · 7h30', cam: (v, t, fi) => {
      window.__cineP = LUZ; v.cineLamp(false); v.setNight(false, t < 0.1); v.placeOsmazin(OZ[0], OZ[1]);
      if (fi === 0) two(v, t, 170, 40); else if (fi === 1) ots(v, 'avo', 'osmazin', t); else ots(v, 'osmazin', 'avo', t, -1); },
    falas: [['Vô Dimas', 'Quarenta anos lavando carro nessa esquina. As costas não aguentam mais.'], ['Vô Dimas', 'Esse bairro inteiro passou por aquela rampa. Agora quero ver você tocando.'], ['Osmazin', 'Eu, vô? Sério mesmo?']] },
  { tag: '', key: true, cam: (v, t, fi) => {
      window.__cineP = LUZ; v.placeOsmazin(OZ[0], OZ[1]);
      if (fi === 0) ots(v, 'avo', 'osmazin', t); else if (fi === 1) ots(v, 'osmazin', 'avo', t, -1); else ots(v, 'avo', 'osmazin', t); },
    falas: [['Vô Dimas', 'A chave é a mesma de 1987. O Dimas LavaTudo agora é teu.'], ['Osmazin', 'Pode deixar, vô. Vou fazer o senhor ter orgulho.'], ['Vô Dimas', 'Orgulho eu tenho. Quero ver é o carro brilhando. Abre o portão!']] },
];

export function playCinema(done, view) {
  document.body.classList.add('at-title', 'in-cinema');
  const el = document.createElement('div'); el.className = 'cinema live';
  el.innerHTML = '<div class="cin-bar top"><span class="cin-tag"></span></div><div class="cin-key" hidden></div><div class="cin-bub" hidden></div><div class="cin-phone" hidden>☎</div><div class="cin-bar bot"><b class="cin-who"></b><p class="cin-line"></p><small>toque</small></div><button class="cin-skip">pular</button>';
  document.body.append(el);
  const phone = el.querySelector('.cin-phone'), key = el.querySelector('.cin-key'), bub = el.querySelector('.cin-bub');
  let ci = 0, fi = 0, t0 = performance.now(), typed = 0, raf;
  const who = el.querySelector('.cin-who'), line = el.querySelector('.cin-line'), tag = el.querySelector('.cin-tag');
  function setFala() { const [w, l] = CENAS[ci].falas[fi]; who.textContent = w; line.dataset.full = l; typed = 0; line.textContent = ''; }
  function setCena() { if (CENAS[ci].phone) { sfx.ring(); setTimeout(() => fi === 0 && ci === 0 && sfx.ring(), 1300); } tag.textContent = CENAS[ci].tag; fi = 0; t0 = performance.now(); key.hidden = !CENAS[ci].key;  el.classList.remove('cut'); void el.offsetWidth; el.classList.add('cut'); setFala(); }
  function frame(now) {
    const t = (now - t0) / 1000;
    CENAS[ci].cam(view, t, fi);
    { const fl = line.dataset.full || '', sp = who.textContent, talk = typed < fl.length; view.setTalking('avo', talk && sp === 'Vô Dimas' && !CENAS[ci].phone); view.setTalking('osmazin', talk && sp === 'Osmazin'); }
    const full = line.dataset.full || ''; if (typed < full.length) { typed = Math.min(full.length, typed + 0.9); line.textContent = full.slice(0, typed | 0); }
    // balão saindo de quem fala (cena 1 é ao telefone: sem balão)
    const w = who.textContent;
    phone.hidden = !CENAS[ci].phone || fi > 0; if (!phone.hidden) { const hq = view.headOf('osmazin'), q = view.toScreen(hq.x + 8, hq.z, hq.top - 6); phone.style.left = q.x + 'px'; phone.style.top = q.y + 'px'; phone.classList.toggle('mute', !!who.textContent); }
    if ((ci > 0 || fi > 0) && w && !(CENAS[ci].phone && w === 'Vô Dimas')) { const hh = view.headOf(w === 'Vô Dimas' ? 'avo' : 'osmazin'), p = view.toScreen(hh.x, hh.z, hh.top + 6); bub.hidden = false; bub.textContent = line.textContent; bub.style.left = p.x + 'px'; bub.style.top = Math.max(p.y, innerHeight*0.12 + 70) + 'px'; bub.style.left = Math.min(Math.max(p.x, 140), innerWidth-140) + 'px'; } else bub.hidden = true;
    if (!key.hidden && fi > 0) key.hidden = true;
    if (!key.hidden) { const a = { x: innerWidth * 0.42, y: innerHeight * 0.86 }, b = { x: innerWidth * 0.56, y: innerHeight * 0.74 }, k = Math.min(1, Math.max(0, (t - 0.6) / 1.6)), e = k * k * (3 - 2 * k);
      key.style.left = (a.x + (b.x - a.x) * e) + 'px'; key.style.top = (a.y + (b.y - a.y) * e - Math.sin(e * Math.PI) * 50) + 'px'; key.classList.toggle('got', k >= 1); }
    raf = requestAnimationFrame(frame);
  }
  const end = () => { view.setTalking('avo', false); view.setTalking('osmazin', false); delete window.__cineP; view.clearCine(); document.body.classList.remove('cine-warm'); cancelAnimationFrame(raf); el.classList.add('out'); setTimeout(() => { el.remove(); document.body.classList.remove('at-title', 'in-cinema'); done(); }, 400); };
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.cin-skip')) return end();
    const full = line.dataset.full || ''; if (typed < full.length) { typed = full.length; line.textContent = full; return; }
    fi++; if (fi < CENAS[ci].falas.length) return setFala();
    ci++; if (ci < CENAS.length) return setCena();
    end();
  });
  setCena(); raf = requestAnimationFrame(frame);
}
