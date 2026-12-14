// Personagens caricatos do Dimas LavaTudo: volumes orgânicos (cápsulas, esferas deformadas, torno),
// silhueta própria por personagem, mãos e sapatos com forma, pelos e acessórios integrados.
// Poses: 'stand', 'sit', 'lean' (apoiado no balcão), 'cue' (segurando o taco), 'drink', 'watch'.
// Cada boneco tem update(t) com respiração, olhar e gesto do contexto (variação procedural por semente).
import * as THREE from 'three';

const geoCache = new Map();
const G = (key, make) => { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); };
const matCache = new Map();
const M = (color, o = {}) => {
  const key = color + JSON.stringify(o);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o }));
  return matCache.get(key);
};
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };
const capsule = (r, len) => G(`cap${r}_${len}`, () => new THREE.CapsuleGeometry(r, len, 4, 10));
const sphere = (r) => G(`sph${r}`, () => new THREE.SphereGeometry(r, 16, 12));

// tronco por torno: ombros, peito, barriga, quadril
function torsoGeo(sh, belly, h) {
  return G(`torso${sh}_${belly}_${h}`, () => {
    const p = [[0, 0], [9, 0], [10 + belly * 2, h * 0.25], [10.5 + belly * 3.2, h * 0.45], [sh * 0.9, h * 0.78], [sh, h * 0.9], [sh * 0.7, h], [4, h + 1.5], [0, h + 1.5]];
    const g = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 14);
    g.scale(1, 1, 0.72);
    return g;
  });
}
const shoeGeo = () => G('shoe', () => { const g = new THREE.CapsuleGeometry(3.2, 5, 3, 8); g.rotateX(Math.PI / 2); g.scale(1.05, 0.6, 1); return g; });

// membro de dois segmentos (ombro→cotovelo→mão) com articulação
function limb(r, l1, l2, mat, handMat, hand = 3.4, lowerMat = mat, sx = 1) {
  const root = new THREE.Group();
  const upper = mesh(capsule(r, l1), mat, 0, -l1 / 2, 0);
  const elbow = new THREE.Group(); elbow.position.y = -l1;
  const lower = mesh(capsule(r * (lowerMat === mat ? 0.9 : 0.78), l2), lowerMat, 0, -l2 / 2, 0);
  // mão em luva: palma achatada + polegar (antes era uma bola)
  const h = new THREE.Group(); h.position.set(0, -l2 - 1.5, 0);
  if (hand > 1) {
    const palm = mesh(sphere(hand), handMat); palm.scale.set(0.95, 1.2, 0.62); h.add(palm);
    const th = mesh(capsule(hand * 0.3, hand * 0.55), handMat, -sx * hand * 0.62, hand * 0.25, hand * 0.35); th.rotation.z = sx * 0.6; th.rotation.x = -0.4; h.add(th);
  }
  elbow.add(lower, h); root.add(upper, elbow);
  if (lowerMat !== mat) { const cuff = mesh(G(`cuff${r}`, () => new THREE.CylinderGeometry(r * 1.12, r * 1.12, 2.2, 10)), mat, 0, -l1 + 1.2, 0); root.add(cuff); }
  root.userData = { elbow, hand: h };
  return root;
}

export function buildCharacter(o) {
  const {
    skin, shirt, pants = '#2e3342', shoes = '#1d1a18', height = 1, width = 1, belly = 0, shoulders = 13,
    headR = 11, headShape = [1, 1, 1], hair = null, bald = false, bun = false, sideHair = null,
    shortSleeve = true, shorts = false, sandals = false, logo = null,
    cap = null, flatCap = null, straw = false, stache = null, bigStache = false, beard = null, goatee = null,
    glasses = null, hoops = false, chain = false, toothpick = false, towel = false, apron = null, stripes = null,
    pose = 'stand', seed = 1,
  } = o;
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const sk = M(skin), sh = M(shirt, { roughness: 0.9 }), pa = M(pants, { roughness: 0.95 });
  const legLen = 17, torsoH = 24;
  const hip = pose === 'sit' ? 21 : legLen + 4;

  // pernas com joelho (sentado dobra 90°) e sapatos
  const legs = [];
  for (const sx of [-1, 1]) {
    const leg = limb(3.6, 10, 9, pa, M(shoes), 0.1, shorts ? sk : pa);
    leg.position.set(sx * 4.6, hip, 0);
    const shoe = mesh(shoeGeo(), M(sandals ? '#2f6aa3' : shoes, { roughness: 0.5 }), 0, -9.5, 2); if (sandals) shoe.scale.set(1.05, 0.35, 1.05); leg.userData.elbow.add(shoe);
    if (sandals) { const ft = mesh(shoeGeo(), sk, 0, -8.8, 2); ft.scale.set(0.85, 0.55, 0.9); leg.userData.elbow.add(ft); }
    if (pose === 'sit') { leg.rotation.x = -Math.PI / 2; leg.userData.elbow.rotation.x = Math.PI / 2; shoe.rotation.x = -Math.PI / 2 * 0; }
    body.add(leg); legs.push(leg);
  }
  // tronco
  const torso = new THREE.Group(); torso.position.y = hip - 2; body.add(torso);
  const t = mesh(torsoGeo(shoulders, belly, torsoH), sh); torso.add(t);
  if (stripes) t.material = stripeMat(shirt, stripes);
  // gola em V da camisa (mesma cor, um tom abaixo) e o bordado do LavaTudo no peito
  { const col = mesh(G(`gola${shoulders}`, () => new THREE.TorusGeometry(4.6, 0.9, 5, 14, Math.PI)), M(new THREE.Color(shirt).multiplyScalar(0.82).getStyle(), { roughness: 0.9 }), 0, torsoH + 0.6, 1.2); col.rotation.x = Math.PI / 2 + 0.25; col.rotation.z = Math.PI; torso.add(col); }
  if (logo) { // em cima da superfície do peito (o tronco é uma elipse achatada em z)
    const r = shoulders * 0.86 + belly * 0.6, lx = -r * 0.42, lz = 0.72 * r * Math.sqrt(1 - (lx / r) ** 2);
    const lg = mesh(G('logo', () => new THREE.BoxGeometry(3.6, 2.6, 0.5)), M(logo, { roughness: 0.7 }), lx, torsoH * 0.72, lz - 0.1); lg.rotation.y = Math.atan2(lx / r, 0.72) * -0.6; torso.add(lg); }
  if (apron) { // avental: casca curva só na frente da barriga, com peitilho e alça
    const rb = 11.6 + belly * 3.4, rt = 9.6 + belly * 2.2;
    const ap = mesh(G(`apron${belly}`, () => { const g2 = new THREE.CylinderGeometry(rt, rb, 15, 14, 1, true, -0.62, 1.24); g2.scale(1, 1, 0.8); return g2; }), M(apron, { roughness: 0.95, side: THREE.DoubleSide }), 0, 9.5, 0);
    const bib = mesh(G('bib', () => new THREE.BoxGeometry(9, 7, 0.8)), M(apron, { roughness: 0.95 }), 0, 19.5, 8.2 + belly * 0.6); bib.rotation.x = -0.18;
    torso.add(ap, bib);
  }
  if (towel) { const tw = mesh(G('towel', () => new THREE.BoxGeometry(7, 2.2, 14)), M('#f4efe4'), -shoulders * 0.6, torsoH + 0.5, 0); const tw2 = mesh(G('towel2', () => new THREE.BoxGeometry(7, 12, 1.6)), M('#f4efe4'), -shoulders * 0.6, torsoH - 6, 6.5); const st = mesh(G('towelS', () => new THREE.BoxGeometry(7.2, 1.2, 1.8)), M('#c23a2e'), -shoulders * 0.6, torsoH - 4, 6.5); torso.add(tw, tw2, st); }
  if (chain) { const c = mesh(G('chain', () => new THREE.TorusGeometry(5.5, 0.6, 5, 16, Math.PI)), M('#e2b63a', { metalness: 0.85, roughness: 0.3 }), 0, torsoH - 2, 6.2); c.rotation.z = Math.PI; c.rotation.x = -0.3; torso.add(c); }
  // braços
  const arms = [];
  for (const sx of [-1, 1]) {
    const a = limb(3.1, 10, 9, sh, sk, 3.3, shortSleeve ? sk : sh, sx);
    a.position.set(sx * (shoulders - 1.5), torsoH - 2.5, 0);
    a.rotation.z = sx * 0.12;
    torso.add(a); arms.push(a);
  }
  // cabeça: forma própria, nariz, orelhas, olhos com brilho
  const neck = new THREE.Group(); neck.position.y = torsoH + 1; torso.add(neck);
  neck.add(mesh(capsule(3.4, 2), sk, 0, 1.5, 0));
  const head = new THREE.Group(); head.position.y = headR * headShape[1] + 3; neck.add(head);
  const hm = mesh(sphere(headR), sk); hm.scale.set(...headShape); head.add(hm);
  const jaw = mesh(sphere(headR * 0.78), sk, 0, -headR * 0.35 * headShape[1], headR * 0.12); jaw.scale.set(headShape[0] * 1.02, 0.8, headShape[2] * 0.95); head.add(jaw);
  const nose = mesh(sphere(headR * 0.2), M(skin, { roughness: 0.6 }), 0, -headR * 0.05, headR * headShape[2] * 0.98); nose.scale.set(1, 1.1, 1.2); head.add(nose);
  for (const sx of [-1, 1]) head.add(mesh(sphere(headR * 0.2), sk, sx * headR * headShape[0] * 0.98, -headR * 0.05, 0));
  const lids = [];
  const eyeW = M('#f6f1e4', { roughness: 0.3 }), eyeD = M('#151010', { roughness: 0.2 });
  for (const sx of [-1, 1]) {
    const e = mesh(sphere(headR * 0.13), eyeW, sx * headR * 0.36, headR * 0.18, headR * headShape[2] * 0.9); e.scale.set(1, 1.15, 0.5); head.add(e);
    head.add(mesh(sphere(headR * 0.08), eyeD, sx * headR * 0.36, headR * 0.16, headR * headShape[2] * 0.95));
    // pálpebra de cima (meia esfera da cor da pele): dá olhar e expressão no close
    const lid = mesh(G('lid' + headR, () => new THREE.SphereGeometry(headR * 0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42)), sk, sx * headR * 0.36, headR * 0.19, headR * headShape[2] * 0.88);
    lid.scale.set(1.08, 1, 0.62); lid.rotation.x = 0.15; head.add(lid); lids.push(lid);
    head.add(mesh(sphere(headR * 0.025), M('#ffffff', { roughness: 0.1 }), sx * headR * 0.36 - headR * 0.03, headR * 0.2, headR * headShape[2] * 1.02));
    // sobrancelha
    const b = mesh(G('brow' + headR, () => new THREE.BoxGeometry(headR * 0.36, headR * 0.08, headR * 0.1)), M(beard || stache || hair || '#2a1d14'), sx * headR * 0.36, headR * 0.36, headR * headShape[2] * 0.9); b.rotation.z = -sx * 0.12; head.add(b);
  }
  const top = headR * headShape[1];
  if (hair && !bald) { const h = mesh(G(`hair${headR}`, () => new THREE.SphereGeometry(headR * 1.05, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45)), M(hair, { roughness: 0.95 }), 0, 0, -0.5); h.scale.set(...headShape); head.add(h); }
  if (sideHair) for (const sx of [-1, 1]) { const s = mesh(sphere(headR * 0.4), M(sideHair, { roughness: 0.95 }), sx * headR * headShape[0] * 0.85, headR * 0.15, -headR * 0.3); s.scale.set(0.5, 0.8, 1.2); head.add(s); }
  if (bun) head.add(mesh(sphere(headR * 0.45), M(hair, { roughness: 0.95 }), 0, top + headR * 0.15, -headR * 0.45));
  if (cap) {
    head.add(mesh(G(`capd${headR}`, () => new THREE.SphereGeometry(headR * 1.06, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42)), M(cap, { roughness: 0.8 }), 0, headR * 0.12 * headShape[1], 0));
    const brim = mesh(G(`brim${headR}`, () => { const b = new THREE.CylinderGeometry(headR * 0.7, headR * 0.7, 1.2, 14, 1, false, -Math.PI / 2, Math.PI); return b; }), M(cap), 0, headR * 0.45, headR * 0.8); brim.rotation.y = 0.6; head.add(brim);
  }
  if (flatCap) {
    head.add(mesh(G(`capd${headR}`, () => new THREE.SphereGeometry(headR * 1.06, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42)), M(flatCap, { roughness: 0.8 }), 0, headR * 0.15 * headShape[1], 0));
    head.add(mesh(G(`flatb${headR}`, () => new THREE.BoxGeometry(headR * 1.5, 0.9, headR * 1.05)), M(flatCap), 0, headR * 0.5, headR * 1.25));
    head.add(mesh(G('flatlogo', () => new THREE.BoxGeometry(4, 2.6, 0.6)), M('#e2b63a', { metalness: 0.6, roughness: 0.4 }), 0, headR * 0.82, headR * 0.98));
  }
  if (straw) {
    head.add(mesh(G(`straw${headR}`, () => new THREE.CylinderGeometry(headR * 1.75, headR * 1.85, 1.4, 20)), M('#e6c46b', { roughness: 0.9 }), 0, top * 0.55, 0));
    head.add(mesh(G(`strawc${headR}`, () => new THREE.CylinderGeometry(headR * 0.92, headR * 1.02, headR * 0.75, 16)), M('#e6c46b', { roughness: 0.9 }), 0, top * 0.92, 0));
    head.add(mesh(G(`strawb${headR}`, () => new THREE.CylinderGeometry(headR * 1.03, headR * 1.03, 2, 16)), M('#8a3a2a'), 0, top * 0.7, 0));
  }
  const mouthY = -headR * 0.45, fz = headR * headShape[2];
  let hole = null;
  if (beard) { const b = mesh(G(`beard${headR}`, () => new THREE.SphereGeometry(headR * 0.85, 14, 10, 0, Math.PI * 2, Math.PI * 0.58, Math.PI * 0.42)), M(beard, { roughness: 1 }), 0, -headR * 0.12, headR * 0.2); b.scale.set(headShape[0] * 1.05, 1.1, headShape[2]); head.add(b); }
  if (stache) { const s0 = mesh(G(`st${headR}${bigStache}`, () => new THREE.CapsuleGeometry(headR * (bigStache ? 0.14 : 0.09), headR * (bigStache ? 0.75 : 0.45), 3, 8)), M(stache, { roughness: 1 }), 0, mouthY + headR * 0.17, fz * 0.92); s0.rotation.z = Math.PI / 2; s0.scale.set(1, 1, 0.7); head.add(s0); }
  if (goatee) { const gt = mesh(G('goat' + headR, () => new THREE.ConeGeometry(headR * 0.13, headR * 0.3, 8)), M(goatee, { roughness: 1 }), 0, mouthY - headR * 0.26, fz * 0.8); gt.rotation.x = Math.PI - 0.5; head.add(gt); }
  { const mo = mesh(G('mouth' + headR, () => new THREE.TorusGeometry(headR * 0.24, headR * 0.035, 4, 12, Math.PI * 0.7)), M('#4a1e18'), 0, mouthY + headR * 0.2, fz * 0.84); mo.rotation.z = Math.PI + Math.PI * 0.15; mo.rotation.x = -0.25; head.add(mo);
    hole = mesh(sphere(headR * 0.15), M('#2a0e0a', { roughness: 0.9 }), 0, mouthY + headR * 0.01, fz * 0.84); hole.scale.set(1.25, 0.001, 0.35); head.add(hole); }
  if (glasses) { for (const sx of [-1, 1]) { const r = mesh(G('lens' + headR, () => new THREE.TorusGeometry(headR * 0.2, 0.45, 5, 14)), M(glasses, { metalness: 0.5, roughness: 0.4 }), sx * headR * 0.36, headR * 0.17, fz * 0.97); head.add(r); } head.add(mesh(G('bridge', () => new THREE.BoxGeometry(2.4, 0.6, 0.6)), M(glasses), 0, headR * 0.2, fz * 1.0)); }
  if (hoops) for (const sx of [-1, 1]) { const h = mesh(G('hoop', () => new THREE.TorusGeometry(1.8, 0.45, 5, 12)), M('#e2b63a', { metalness: 0.85, roughness: 0.3 }), sx * headR * headShape[0] * 1.02, -headR * 0.35, 0); h.rotation.y = Math.PI / 2; head.add(h); }
  if (toothpick) { const tp = mesh(G('tp', () => new THREE.CylinderGeometry(0.35, 0.35, 6, 4)), M('#e8d8a8'), headR * 0.3, mouthY, fz * 0.95); tp.rotation.z = Math.PI / 2 - 0.3; head.add(tp); }

  // detalhes do rosto não projetam sombra: no close o mapa de sombra virava mancha no nariz e na boca
  head.traverse((m) => { if (m.isMesh) { m.receiveShadow = false; m.userData.noRecv = true; if (m !== hm) { m.castShadow = false; m.userData.noShadow = true; } } });
  // sombra de contato (disco suave sob o personagem)
  const blob = new THREE.Mesh(G('blob', () => new THREE.CircleGeometry(13, 20)), BLOB);
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.6; blob.renderOrder = -1; g.add(blob);

  // pose base
  const [aL, aR] = arms;
  if (pose === 'lean') { torso.rotation.x = 0.18; aL.rotation.x = -1.1; aR.rotation.x = -1.1; aL.userData.elbow.rotation.x = -0.9; aR.userData.elbow.rotation.x = -0.9; }
  if (pose === 'cue') { torso.rotation.x = 0.12; aR.rotation.x = -0.9; aR.userData.elbow.rotation.x = -1.1; aL.rotation.x = -0.4; aL.userData.elbow.rotation.x = -1.5;
    const cueM = mesh(G('heldcue', () => new THREE.CylinderGeometry(0.6, 1.2, 100, 6)), M('#c9a26b')); cueM.position.set(shoulders - 3, hip + 6, 4); cueM.rotation.x = 0.08; cueM.rotation.z = -0.06; g.add(cueM); }
  if (pose === 'drink' || pose === 'sit') { aR.rotation.x = -0.7; aR.userData.elbow.rotation.x = -1.6;
    const cup = mesh(G('cupheld', () => new THREE.CylinderGeometry(2, 1.7, 6, 10)), M('#e8c070', { transparent: true, opacity: 0.85, roughness: 0.1 }), 0, -9 - 3, 2); aR.userData.elbow.add(cup); }
  if (pose === 'watch') { aL.rotation.z = -0.35; aR.rotation.z = 0.35; aL.userData.elbow.rotation.x = -1.2; aR.userData.elbow.rotation.x = -1.2; aL.rotation.x = -0.4; aR.rotation.x = -0.4; }
  g.scale.set(width, height, width);

  // animação procedural: respira, olha em volta, gesto do contexto (bebe, ajeita o taco), sem repetir igual
  const ph = seed * 1.7;
  const base = { tx: torso.rotation.x, ax: aR.rotation.x, ex: aR.userData.elbow.rotation.x };
  let mood = null, moodT = 0;
  g.userData.talking = false;
  const blinkP = 3.1 + (seed % 4) * 0.6;
  g.userData.update = (time, dt = 1 / 60) => {
    // piscada: fecha e abre em ~0,15 s, em ritmo próprio de cada um
    const bt = (time + ph * 3) % blinkP, close = bt < 0.15 ? Math.sin((bt / 0.15) * Math.PI) : 0;
    for (const l of lids) l.rotation.x = 0.15 + close * 1.35;
    // boca falando: abre e fecha em sílabas irregulares enquanto o balão escreve
    if (hole) { const open = g.userData.talking ? Math.max(0, Math.abs(Math.sin(time * 13 + ph)) * (0.6 + 0.4 * Math.sin(time * 5.3 + ph * 2))) : 0; hole.scale.y = 0.001 + open * 0.75; }
    const br = Math.sin(time * 1.6 + ph);
    torso.scale.set(1 + br * 0.012, 1 + br * 0.008, 1 + br * 0.012);
    head.rotation.y = Math.sin(time * 0.37 + ph) * 0.35 + Math.sin(time * 0.11 + ph * 2) * 0.2;
    head.rotation.x = Math.sin(time * 0.29 + ph) * 0.06;
    if (pose === 'drink' || pose === 'sit') {
      const k = Math.max(0, Math.sin(time * 0.45 + ph) - 0.86) / 0.14; // de vez em quando leva o copo à boca
      aR.rotation.x = base.ax - k * 1.0; aR.userData.elbow.rotation.x = base.ex - k * 0.4; head.rotation.x -= k * 0.25;
    }
    if (pose === 'cue') aR.rotation.x = base.ax + Math.sin(time * 0.8 + ph) * 0.05;
    if (mood) {
      moodT += dt;
      const k = Math.max(0, 1 - moodT / 1.6);
      if (mood === 'celebra') { aL.rotation.x = -2.6 * k + (pose === 'cue' ? -0.4 : 0) * (1 - k); aR.rotation.x = -2.6 * k + base.ax * (1 - k); body.position.y = Math.abs(Math.sin(moodT * 9)) * 4 * k; }
      if (mood === 'frustra') { torso.rotation.x = base.tx + 0.35 * k; head.rotation.x += 0.4 * k; aL.rotation.x = -1.4 * k; aL.userData.elbow.rotation.x = -2 * k; }
      if (moodT > 1.6) { mood = null; body.position.y = 0; torso.rotation.x = base.tx; }
    }
  };
  g.userData.react = (m) => { mood = m; moodT = 0; };
  // andar: chamado por quem move o boneco (k = 0 parado .. 1 andando), t = tempo
  g.userData.walk = (k, time) => {
    if (pose === 'sit') return;
    const a = Math.sin(time * 9 + ph) * 0.55 * k;
    legs[0].rotation.x = a; legs[1].rotation.x = -a;
    legs[0].userData.elbow.rotation.x = Math.max(0, -a) * 0.8; legs[1].userData.elbow.rotation.x = Math.max(0, a) * 0.8;
    if (pose === 'stand') { aL.rotation.x = -a * 0.7; aR.rotation.x = a * 0.7; }
    body.position.y = Math.abs(Math.cos(time * 9 + ph)) * 1.6 * k;
  };
  return g;
}

// tecido listrado (camisa do Nego Zé) e avental só na frente (alfa por textura)
const stripeCache = new Map();
function stripeMat(a, b) {
  const k = a + b; if (stripeCache.has(k)) return stripeCache.get(k);
  const c = document.createElement('canvas'); c.width = 8; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = a; x.fillRect(0, 0, 8, 64); x.fillStyle = b; for (let y = 6; y < 52; y += 11) x.fillRect(0, y, 8, 4);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); stripeCache.set(k, m); return m;
}
const apronCache = new Map();
function APRON(color) {
  if (apronCache.has(color)) return apronCache.get(color);
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
  // só a faixa da frente, da cintura até o peito
  x.fillStyle = '#fff'; x.fillRect(0, 4, 11, 48); x.fillRect(53, 4, 11, 48); // frente = u perto de 0/1
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.MeshStandardMaterial({ color, alphaMap: t, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide }); apronCache.set(color, m); return m;
}

const BLOB = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
})();

// elenco: silhuetas distintas (largura, altura, barriga, ombro, forma de cabeça)
export const CAST = {
  avo: { skin: '#a06a42', shirt: '#f2efe8', pants: '#3b5b8a', bald: true, sideHair: '#d8d4cc', stache: '#e8e4dc', bigStache: true, glasses: '#3a2f24', belly: 1.4, shoulders: 13, headR: 11, headShape: [1.02, 1, 1] },
  dimas: { skin: '#a06a42', shirt: '#f2efe8', pants: '#3b5b8a', shorts: true, sandals: true, logo: '#c23a2e', cap: '#c23a2e', stache: '#1b1410', goatee: '#1b1410', belly: 0.6, shoulders: 13, headR: 11, headShape: [1, 1, 1] },
  naldo: { skin: '#c98d5c', shirt: '#f2efe8', pants: '#3a3430', bald: true, sideHair: '#3a2c22', stache: '#3a2c22', bigStache: true, towel: true, apron: '#3f7a44', belly: 1.6, shoulders: 14, headR: 11.5, headShape: [1.05, 0.95, 1], width: 1.05 },
  lucia: { skin: '#8a5a3a', shirt: '#7a3a8a', pants: '#3a2a44', hair: '#d8d4cc', bun: true, glasses: '#c9a26b', hoops: true, belly: 0.5, shoulders: 11, headR: 10.5, headShape: [0.95, 1.05, 0.95], height: 0.94 },
  negoze: { skin: '#4a2e1a', shirt: '#3f8a44', stripes: '#f2efe8', bald: true, beard: '#1b1410', chain: true, toothpick: true, belly: 1.8, shoulders: 16, headR: 11.5, headShape: [1.1, 0.95, 1.05], width: 1.15 },
  marreco: { skin: '#e4b083', shirt: '#c2a23a', shortSleeve: false, pants: '#2e3342', flatCap: '#1f3f7a', stache: '#6b4a2a', belly: 0.2, shoulders: 11, headR: 10.5, headShape: [0.9, 1.15, 1], height: 1.12, width: 0.9 },
  tiao: { skin: '#b07850', shirt: '#2f6aa3', pants: '#5a4a3a', sandals: true, hair: '#8c8c86', straw: true, glasses: '#3a2f24', belly: 0.9, shoulders: 12, headR: 11, headShape: [1, 1, 1] },
};

// cadeira de praia de alumínio com lona listrada, no espaço do personagem sentado (pose 'sit': quadril em y=21,
// coxas pra frente em +z, costas em z≈-10). Adicionar como filho do personagem: herda posição, escala e giro.
export function buildBeachChair(back = -11, colors = ['#2a8fd0', '#fffaf0']) {
  const g = new THREE.Group();
  const alu = M('#c9ccd0', { metalness: 0.6, roughness: 0.35 });
  const lona = colors.map((c) => M(c, { roughness: 0.9 }));
  const tube = (a, b, r = 0.55) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), m = mesh(G(`tb${r}`, () => new THREE.CylinderGeometry(r, r, 1, 6)), alu); m.scale.y = d.length(); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(m); };
  const W = 9.5, seatY = 16.5, back0 = back;
  // assento: faixas ao longo da profundidade
  for (let i = 0; i < 4; i++) { const f = mesh(G('seatS', () => new THREE.BoxGeometry(W * 2, 0.8, 4.2)), lona[i % 2], 0, seatY - Math.sin((i + 0.5) / 4 * Math.PI) * 0.8, back0 + 2.6 + i * 4.2); g.add(f); }
  // encosto inclinado pra trás, faixas na horizontal
  const bk = new THREE.Group(); bk.position.set(0, seatY, back0 + 0.5); bk.rotation.x = -0.22; g.add(bk);
  for (let i = 0; i < 5; i++) { const f = mesh(G('backS', () => new THREE.BoxGeometry(W * 2, 5, 0.8)), lona[i % 2], 0, 2.5 + i * 5, 0); bk.add(f); }
  for (const sx of [-1, 1]) {
    const x = sx * (W + 0.3);
    tube([x, seatY, back0 + 0.5], [x, seatY + 25 * Math.cos(0.22), back0 + 0.5 - 25 * Math.sin(0.22)]); // montante do encosto
    tube([x, seatY, back0 + 1], [x, seatY, back0 + 18]);           // trilho do assento
    tube([x, 0.5, back0 + 18], [x, seatY, back0 + 13]);             // perna da frente
    tube([x, 0.5, back0 - 3], [x, seatY, back0 + 4]);               // perna de trás (o X da cadeira)
    tube([x, 0.5, back0 + 13], [x, seatY - 2, back0 - 1]);
    tube([x, seatY + 8, back0 - 0.8], [x, seatY + 8, back0 + 15]);  // braço
    tube([x, seatY + 8, back0 + 15], [x, seatY, back0 + 15]);
  }
  tube([-W, 0.5, back0 + 18], [W, 0.5, back0 + 18]); tube([-W, 0.5, back0 - 3], [W, 0.5, back0 - 3]);
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}
