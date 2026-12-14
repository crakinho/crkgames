// Objetos do Naldo's Bar com forma própria e custo baixo: garrafas e copos no torno (geometria compartilhada),
// cadeira e mesa de plástico reconhecíveis, TV de tubo com futebol fictício animado, ventilador girando,
// espelho com reflexo aproximado e asfalto molhado com poças.
import * as THREE from 'three';

const cache = new Map();
const C = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const V = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));
const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

// garrafa: corpo, ombro, gargalo e tampa (long neck de cerveja, cachaça "litrão", licor baixinho)
export const bottleGeo = (kind = 'cachaca') => C('bottle' + kind, () => {
  const P = {
    cachaca: [[0, 0], [3.4, 0], [3.6, 0.6], [3.6, 11], [3.1, 13], [1.4, 15], [1.2, 19], [1.4, 19.3], [1.4, 20.5], [0, 20.5]],
    cerveja: [[0, 0], [3, 0], [3.2, 0.5], [3.2, 9], [2.4, 11.5], [1.1, 13.5], [1, 17], [1.2, 17.3], [1.2, 18], [0, 18]],
    licor: [[0, 0], [3.8, 0], [4, 0.6], [4, 7], [3, 9], [1.2, 10.5], [1.1, 13], [1.4, 13.3], [1.4, 14.5], [0, 14.5]],
  }[kind];
  return new THREE.LatheGeometry(V(P), 10);
});
export const capGeo = C('cap', () => new THREE.CylinderGeometry(1.45, 1.45, 1.3, 8));
export function bottle(kind, color, opacity = 0.82) {
  const g = new THREE.Group();
  g.add(shadowed(new THREE.Mesh(bottleGeo(kind), glassMat(color, opacity))));
  return g;
}
const gm = new Map();
export function glassMat(color, opacity = 0.82) {
  const k = color + opacity;
  if (!gm.has(k)) gm.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.1, transparent: true, opacity, emissive: color, emissiveIntensity: 0.06 }));
  return gm.get(k);
}

// copo americano: facetado, com espessura e cerveja até a borda com espuma
export function copo(fill = 0.8) {
  const g = new THREE.Group();
  const outer = C('copoO', () => new THREE.LatheGeometry(V([[2.2, 0], [2.5, 0.3], [2.8, 4], [3.1, 7.5], [2.8, 7.5], [2.5, 4], [2.1, 0.8], [0, 0.8]]), 12));
  g.add(new THREE.Mesh(outer, C('copoM', () => new THREE.MeshStandardMaterial({ color: '#e9f2f0', roughness: 0.05, transparent: true, opacity: 0.35, flatShading: true }))));
  const h = 6.4 * fill;
  const beer = new THREE.Mesh(C('beer' + fill, () => new THREE.CylinderGeometry(2.25 + 0.6 * fill, 2.05, h, 12)), C('beerM', () => new THREE.MeshStandardMaterial({ color: '#e0a23a', roughness: 0.2, emissive: '#7a4a10', emissiveIntensity: 0.25 })));
  beer.position.y = 0.8 + h / 2; g.add(beer);
  const foam = new THREE.Mesh(C('foam' + fill, () => new THREE.CylinderGeometry(2.3 + 0.62 * fill, 2.25 + 0.6 * fill, 1, 12)), C('foamM', () => new THREE.MeshStandardMaterial({ color: '#f6f1e4', roughness: 0.9 })));
  foam.position.y = 0.8 + h + 0.4; g.add(foam);
  return g;
}

// cadeira de plástico de boteco: assento, encosto com recortes, pernas abertas
export function plasticChair(color = '#c23a2e') {
  const m = C('chair' + color, () => new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  const g = new THREE.Group();
  const seat = shadowed(new THREE.Mesh(C('seat', () => { const s = new THREE.BoxGeometry(20, 1.6, 19); return s; }), m)); seat.position.y = 19; g.add(seat);
  for (const [x, z] of [[-8.5, -8], [8.5, -8], [-8.5, 8], [8.5, 8]]) {
    const l = shadowed(new THREE.Mesh(C('cleg', () => new THREE.CylinderGeometry(1.1, 1.4, 19.5, 6)), m));
    l.position.set(x * 1.06, 9.5, z * 1.06); l.rotation.z = -Math.sign(x) * 0.08; l.rotation.x = Math.sign(z) * 0.08; g.add(l);
  }
  // encosto curvo com três ripas
  const back = shadowed(new THREE.Mesh(C('cback', () => new THREE.CylinderGeometry(14, 14, 13, 12, 1, true, Math.PI - 0.75, 1.5)), m));
  back.position.set(0, 28, 5); back.material = C('chairB' + color, () => new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide })); g.add(back);
  for (const x of [-9, 9]) { const p = shadowed(new THREE.Mesh(C('cpost', () => new THREE.BoxGeometry(1.8, 14, 1.8)), m)); p.position.set(x, 26, -8); p.rotation.x = -0.12; g.add(p); }
  back.position.set(0, 28.5, 6); back.rotation.x = 0.12;
  return g;
}

// mesa de plástico quadrada com saia e desgaste (mancha de copo)
export function plasticTable(color = '#c23a2e', size = 40) {
  const m = C('table' + color, () => new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
  const g = new THREE.Group();
  const top = shadowed(new THREE.Mesh(C('ttop' + size, () => new THREE.BoxGeometry(size, 2, size)), m)); top.position.y = 31; g.add(top);
  const skirt = shadowed(new THREE.Mesh(C('tsk' + size, () => new THREE.BoxGeometry(size - 2, 4, size - 2)), m)); skirt.position.y = 28.5; g.add(skirt);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = shadowed(new THREE.Mesh(C('tleg', () => new THREE.CylinderGeometry(1.3, 1.7, 28, 6)), m)); l.position.set(sx * (size / 2 - 4), 14, sz * (size / 2 - 4)); g.add(l); }
  const stain = new THREE.Mesh(C('stain', () => new THREE.RingGeometry(2.4, 3.3, 14)), C('stainM', () => new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18, depthWrite: false })));
  stain.rotation.x = -Math.PI / 2; stain.position.set(size * 0.2, 32.1, -size * 0.15); g.add(stain);
  return g;
}

// TV de tubo: futebol fictício (times genéricos, placar, bola andando), atualizada em baixa frequência
export function tvFootball() {
  const c = document.createElement('canvas'); c.width = 96; c.height = 72;
  const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
  const pl = Array.from({ length: 10 }, (_, i) => ({ x: 20 + (i % 5) * 14, y: 22 + Math.floor(i / 5) * 24 + (i % 2) * 6, t: i < 5 ? 0 : 1, p: i * 1.3 }));
  let ball = { x: 48, y: 36, vx: 9, vy: 4 }, score = [1, 0], acc = 0;
  function draw(t) {
    x.fillStyle = '#2f7a3a'; x.fillRect(0, 0, 96, 72);
    x.fillStyle = '#3a8a44'; for (let i = 0; i < 96; i += 16) x.fillRect(i, 10, 8, 62);
    x.strokeStyle = '#d8f0d8'; x.lineWidth = 1; x.strokeRect(4, 12, 88, 56); x.beginPath(); x.moveTo(48, 12); x.lineTo(48, 68); x.stroke();
    x.beginPath(); x.arc(48, 40, 8, 0, 7); x.stroke();
    for (const p of pl) { const px2 = p.x + Math.sin(t * 1.3 + p.p) * 6 + (ball.x - 48) * 0.25, py = p.y + Math.cos(t * 1.1 + p.p) * 4 + (ball.y - 40) * 0.2; x.fillStyle = p.t ? '#f2efe8' : '#e2b63a'; x.fillRect(px2 | 0, py | 0, 3, 4); }
    x.fillStyle = '#fff'; x.fillRect(ball.x | 0, ball.y | 0, 2, 2);
    x.fillStyle = '#111a'; x.fillRect(0, 0, 96, 10); x.fillStyle = '#fff'; x.font = 'bold 8px monospace';
    x.fillText(`AMA ${score[0]} x ${score[1]} BRA`, 6, 8); x.fillStyle = '#c23a2e'; x.fillRect(84, 2, 6, 6);
    // linhas de varredura do tubo
    x.fillStyle = '#0002'; for (let i = 0; i < 72; i += 2) x.fillRect(0, i, 96, 1);
    tex.needsUpdate = true;
  }
  draw(0);
  return {
    tex,
    update(t, dt) {
      acc += dt; if (acc < 1 / 12) return; // 12 quadros por segundo: barato e com cara de TV
      ball.x += ball.vx * acc; ball.y += ball.vy * acc; acc = 0;
      if (ball.x < 6 || ball.x > 90) { ball.vx *= -1; if (Math.random() < 0.15) score[ball.x < 48 ? 1 : 0]++; }
      if (ball.y < 14 || ball.y > 66) ball.vy *= -1;
      draw(t);
    },
  };
}

// ventilador de coluna: base, haste, motor e hélice que gira (grade em aro)
export function standFan() {
  const g = new THREE.Group();
  const grey = C('fanM', () => new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 0.5 }));
  const blue = C('fanB', () => new THREE.MeshStandardMaterial({ color: '#2f6aa3', roughness: 0.4, transparent: true, opacity: 0.9 }));
  g.add(shadowed(new THREE.Mesh(C('fbase', () => new THREE.CylinderGeometry(10, 11, 3, 16)), grey)));
  const pole = shadowed(new THREE.Mesh(C('fpole', () => new THREE.CylinderGeometry(1.2, 1.2, 62, 8)), grey)); pole.position.y = 32; g.add(pole);
  const head = new THREE.Group(); head.position.y = 66; g.add(head);
  const motor = shadowed(new THREE.Mesh(C('fmot', () => new THREE.CapsuleGeometry(4, 5, 4, 10)), grey)); motor.rotation.x = Math.PI / 2; motor.position.z = -4; head.add(motor);
  const ring = new THREE.Mesh(C('fring', () => new THREE.TorusGeometry(13, 0.6, 5, 24)), grey); ring.position.z = 2; head.add(ring);
  const blades = new THREE.Group(); blades.position.z = 2; head.add(blades);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(C('fblade', () => { const s = new THREE.CircleGeometry(10, 10, -0.35, 0.7); s.translate(0, 0, 0); return s; }), blue); b.rotation.z = i * (Math.PI * 2 / 3); blades.add(b); }
  blades.children.forEach((b) => { b.material = C('fbladeM', () => new THREE.MeshStandardMaterial({ color: '#2f6aa3', roughness: 0.4, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })); });
  let sway = 0;
  g.userData.update = (t, dt) => { blades.rotation.z -= dt * 22; sway = Math.sin(t * 0.4) * 0.6; head.rotation.y = sway; };
  return g;
}

// espelho envelhecido: reflexo aproximado (manchas quentes desfocadas do salão), bordas oxidadas
export function mirrorMaterial() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 48; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 48); gr.addColorStop(0, '#3b3a36'); gr.addColorStop(1, '#5a4636'); x.fillStyle = gr; x.fillRect(0, 0, 128, 48);
  for (const [px, py, r, col] of [[20, 30, 14, '#ffcf8a55'], [70, 26, 10, '#ffb35a44'], [100, 32, 16, '#2f7a4433'], [50, 40, 12, '#c23a2e33']]) { const g2 = x.createRadialGradient(px, py, 0, px, py, r); g2.addColorStop(0, col); g2.addColorStop(1, '#0000'); x.fillStyle = g2; x.fillRect(0, 0, 128, 48); }
  x.fillStyle = '#ffffff18'; x.beginPath(); x.moveTo(30, 0); x.lineTo(46, 0); x.lineTo(20, 48); x.lineTo(4, 48); x.fill();
  x.fillStyle = '#1a140f88'; for (let i = 0; i < 30; i++) x.fillRect(Math.random() < 0.5 ? Math.random() * 10 : 118 + Math.random() * 10, Math.random() * 48, 2, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.12, metalness: 0.55, emissive: '#2a2520', emissiveMap: t, emissiveIntensity: 0.6 });
}

// asfalto molhado: rugosidade variável (poças lisas, resto fosco) — reflete a luz só onde tem água
export function wetAsphalt(baseMap) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) { const px = Math.random() * 256, py = Math.random() * 256, r = 12 + Math.random() * 34; const g2 = x.createRadialGradient(px, py, r * 0.3, px, py, r); g2.addColorStop(0, '#141414'); g2.addColorStop(1, '#c8c8c800'); x.fillStyle = g2; x.beginPath(); x.ellipse(px, py, r * 1.6, r, Math.random() * 3, 0, 7); x.fill(); }
  const rough = new THREE.CanvasTexture(c); rough.wrapS = rough.wrapT = THREE.RepeatWrapping; rough.repeat.set(3, 3);
  return new THREE.MeshStandardMaterial({ map: baseMap, color: '#a4a6b0', roughness: 1, roughnessMap: rough, metalness: 0 });
}
