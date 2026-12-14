// Naldo's Bar (isométrico). Boteco de esquina aberto pra calçada: a mesa de sinuca é o centro,
// sob luz esverdeada; o resto do salão em luz quente de lâmpada. Azulejo antigo, parede descascando,
// mobiliário popular, objetos com personalidade e espaços reservados para dominó e truco.
import * as THREE from 'three';
import { procedural, normalTex } from './textures.js';
import { buildDog } from './models.js';
import { buildCharacter, CAST } from './characters.js';
import { bottle, copo, plasticChair, plasticTable, tvFootball, standFan, mirrorMaterial, wetAsphalt } from './barProps.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const basic = (color) => new THREE.MeshBasicMaterial({ color });
function box(w, h, d, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, mat, x, y, z, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
const rep = (tex, rx, ry) => { const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t; };

// placas do bar em pixel art (desenhadas em baixa resolução, ampliadas sem suavizar)
const FONT = { A: '01110 10001 11111 10001 10001', B: '11110 10001 11110 10001 11110', C: '01111 10000 10000 10000 01111', D: '11110 10001 10001 10001 11110', E: '11111 10000 11110 10000 11111', F: '11111 10000 11110 10000 10000', G: '01111 10000 10011 10001 01111', I: '111 010 010 010 111', L: '10000 10000 10000 10000 11111', N: '10001 11001 10101 10011 10001', O: '01110 10001 10001 10001 01110', P: '11110 10001 11110 10000 10000', R: '11110 10001 11110 10010 10001', S: '01111 10000 01110 00001 11110', U: '10001 10001 10001 10001 01110', V: '10001 10001 10001 01010 00100', J: '00111 00010 00010 10010 01100', '$': '01110 10100 01110 00101 01110', "'": '1 1 0 0 0', ' ': '000 000 000 000 000', '1': '010 110 010 010 111', '8': '01110 10001 01110 10001 01110', '9': '01110 10001 01111 00001 01110', '7': '11111 00010 00100 01000 01000', '3': '11110 00001 00110 00001 11110', '·': '0 0 1 0 0' };
function pxText(g, txt, x, y, col, s = 1) {
  g.fillStyle = col;
  for (const ch of txt) { const rows = (FONT[ch] || FONT[' ']).split(' '); rows.forEach((r, j) => [...r].forEach((b, i) => { if (b === '1') g.fillRect(x + i * s, y + j * s, s, s); })); x += (rows[0].length + 1) * s; }
  return x;
}
function pixelSign(kind) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  if (kind === 'naldo') {
    c.width = 75; c.height = 20;
    g.fillStyle = '#1d2230'; g.fillRect(0, 0, 75, 20); g.fillStyle = '#c23a2e'; g.fillRect(1, 1, 73, 18); g.fillStyle = '#e8584a'; g.fillRect(1, 1, 73, 1);
    g.fillStyle = '#8a2420'; g.fillRect(1, 18, 73, 1);
    for (let x = 3; x < 73; x += 6) { g.fillStyle = '#ffcf7a'; g.fillRect(x, 2, 1, 1); g.fillRect(x, 17, 1, 1); } // lampadinhas
    pxText(g, "NALDO'S BAR", 6, 4, '#2a0a08', 1); pxText(g, "NALDO'S BAR", 5, 3, '#fffaf0', 1);
    pxText(g, 'DESDE 1987', 9, 11, '#ffcf7a', 1);
  } else {
    c.width = 50; c.height = 31;
    g.fillStyle = '#7a4a2a'; g.fillRect(0, 0, 50, 31); g.fillStyle = '#20302a'; g.fillRect(2, 2, 46, 27);
    for (let i = 0; i < 30; i++) { g.fillStyle = '#2a3c34'; g.fillRect(2 + (i * 7) % 46, 2 + (i * 5) % 27, 1, 1); }
    pxText(g, 'PF', 4, 4, '#fffaf0'); pxText(g, 'R$18', 18, 4, '#fffaf0');
    pxText(g, 'PINGA', 4, 13, '#f6c24a'); pxText(g, '3', 40, 13, '#f6c24a');
    pxText(g, 'CERVEJA', 4, 21, '#9fe0ff'); 
  }
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildBarInterior(scene, o) {
  const g = new THREE.Group();
  const RW = 520, RD = 390; // sala: x 0..RW, z 0..RD (fundos em x=0 e z=0)

  // piso de lajota gasta
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), new THREE.MeshStandardMaterial({ map: rep(procedural('ladrilho'), RW / 170, RD / 170), normalMap: rep(normalTex('ladrilho'), RW / 170, RD / 170), color: '#d8ccbc', roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(RW / 2, 0.5, RD / 2); floor.receiveShadow = true; g.add(floor);

  // paredes: azulejo antigo até 70, pintura verde descascando em cima, rodapé encardido
  const azul = new THREE.MeshStandardMaterial({ map: rep(procedural('azulejoAntigo'), RW / 70, 1), normalMap: rep(normalTex('azulejo'), RW / 70, 1), roughness: 0.35 });
  const azulL = new THREE.MeshStandardMaterial({ map: rep(procedural('azulejoAntigo'), RD / 70, 1), normalMap: rep(normalTex('azulejo'), RD / 70, 1), roughness: 0.35 });
  const paint = new THREE.MeshStandardMaterial({ map: rep(procedural('plaster'), RW / 200, 0.5), color: '#a8c4a8', roughness: 0.95 });
  const paintL = new THREE.MeshStandardMaterial({ map: rep(procedural('plaster'), RD / 200, 0.5), color: '#a8c4a8', roughness: 0.95 });
  g.add(box(RW, 70, 8, azul, RW / 2, 35, -4), box(RW, 90, 8, paint, RW / 2, 115, -4));
  g.add(box(8, 70, RD, azulL, -4, 35, RD / 2), box(8, 90, RD, paintL, -4, 115, RD / 2));
  g.add(box(RW, 3, 9, std('#3a2f24'), RW / 2, 71, -4), box(9, 3, RD, std('#3a2f24'), -4, 71, RD / 2));

  // ESQUINA ABERTA: calçada portuguesa, guia, rua molhada refletindo a luz, pilar e porta de aço enrolada
  const SW = 70;
  const calc = new THREE.MeshStandardMaterial({ map: rep(procedural('calcada'), 6, 1), roughness: 0.6 });
  const calcL = new THREE.MeshStandardMaterial({ map: rep(procedural('calcada'), 1, 6), roughness: 0.6 });
  g.add(box(RW + SW, 4, SW, calc, (RW + SW) / 2, 2, RD + SW / 2), box(SW, 4, RD, calcL, RW + SW / 2, 2, RD / 2));
  g.add(box(RW + SW + 8, 6, 8, std('#9a958c'), (RW + SW) / 2, 3, RD + SW + 4), box(8, 6, RD + SW, std('#9a958c'), RW + SW + 4, 3, (RD + SW) / 2));
  const wet = wetAsphalt(rep(procedural('asphalt'), 4, 4));
  const road = new THREE.Mesh(new THREE.PlaneGeometry(2200, 2200), wet); road.rotation.x = -Math.PI / 2; road.position.set(RW / 2 + 200, -1, RD / 2 + 200); road.receiveShadow = true; g.add(road);
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(150, 40), new THREE.MeshBasicMaterial({ map: pixelSign('naldo') }));
  mural.position.set(330, 178, 1); g.add(mural);

  // balcão com frente de azulejo, tampo de granito, estufa de salgados iluminada
  const wood = std('#6b4024', { roughness: 0.6 });
  g.add(box(220, 46, 36, azul, 140, 23, 52), box(228, 5, 42, std('#3b3634', { roughness: 0.3 }), 140, 48, 52));
  g.add(box(60, 26, 30, new THREE.MeshStandardMaterial({ color: '#cfe8e8', transparent: true, opacity: 0.35, roughness: 0.1 }), 80, 64, 52));
  const fried = std('#c9822f', { roughness: 0.7 });
  for (let i = 0; i < 6; i++) g.add(new THREE.Mesh(new THREE.SphereGeometry(4, 8, 6), fried).translateX(62 + (i % 3) * 14).translateY(57 + Math.floor(i / 3) * 7).translateZ(52));
  const estufaL = new THREE.PointLight('#ffb760', 0.8, 70, 1.5); estufaL.position.set(80, 74, 52); g.add(estufaL);
  for (const x of [90, 140, 190, 240]) {
    g.add(cyl(2, 2, 30, std('#9aa0a4', { metalness: 0.6 }), x, 15, 86));
    g.add(cyl(10, 10, 4, std('#c23a2e', { roughness: 0.4 }), x, 32, 86));
  }
  // prateleira de garrafas atrás do balcão (cachaça, conhaque, licor), espelho velho
  g.add(box(230, 4, 16, wood, 140, 96, 8), box(230, 4, 16, wood, 140, 126, 8));
  g.add(box(124, 44, 2, std('#4a2c18'), 140, 150, 0.4), box(120, 40, 2, mirrorMaterial(), 140, 150, 1));
  const bottleC = [['cachaca', '#d9cfbf', 0.55], ['cachaca', '#b8862a', 0.8], ['licor', '#5b2a1e', 0.9], ['cachaca', '#3f7a44', 0.85], ['licor', '#2f6aa3', 0.85], ['cerveja', '#5a3a1a', 0.9], ['licor', '#b8352b', 0.85]];
  for (let i = 0; i < 22; i++) {
    const [kind, col, op] = bottleC[(i * 3) % 7];
    const b2 = bottle(kind, col, op); b2.position.set(35 + i * 10 + (i % 3), i % 2 ? 128 : 98, 8 + (i % 3) - 1); b2.rotation.y = i; g.add(b2);
  }
  // lousa de preços e relógio
  g.add(box(70, 46, 2, std('#1f2b24'), 300, 120, 1));
  const lousa = new THREE.Mesh(new THREE.PlaneGeometry(64, 40), new THREE.MeshBasicMaterial({ map: pixelSign('lousa') }));
  lousa.position.set(300, 120, 2.2); g.add(lousa);
  g.add(cyl(11, 11, 3, std('#f2efe8'), 365, 135, 2).rotateX(Math.PI / 2));

  // parede esquerda: TV de tubo no suporte, bandeirinhas, flâmula, freezer horizontal
  g.add(box(30, 4, 30, std('#2a2a2a'), 18, 140, 120));
  g.add(box(34, 30, 38, std('#2b2b2b', { roughness: 0.5 }), 20, 158, 120));
  const tv = tvFootball();
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), new THREE.MeshBasicMaterial({ map: tv.tex }));
  tvScreen.position.set(37.6, 158, 120); tvScreen.rotation.y = Math.PI / 2; g.add(tvScreen);
  const tvL = new THREE.PointLight('#9fd8ff', 0.6, 120, 1.5); tvL.position.set(60, 150, 120); g.add(tvL);
  const flag = ['#e2b63a', '#3f8a44', '#2f6aa3', '#c23a2e', '#f2efe8'];
  for (let i = 0; i < 14; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(5, 10, 3), basic(flag[i % 5]));
    t.rotation.x = Math.PI; t.position.set(30 + i * 26, 168 - Math.sin((i / 13) * Math.PI) * 14, 30 + i * 12); g.add(t);
  }
  const pts = []; for (let i = 0; i <= 13; i++) pts.push(new THREE.Vector3(30 + i * 26, 173 - Math.sin((i / 13) * Math.PI) * 14, 30 + i * 12));
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#1a1410' })));
  const fl = new THREE.Mesh(new THREE.ConeGeometry(14, 40, 3), basic('#c23a2e')); fl.rotation.z = Math.PI / 2; fl.rotation.y = Math.PI / 2; fl.position.set(2, 110, 220); g.add(fl);
  g.add(box(46, 40, 80, std('#f2efe8', { roughness: 0.4 }), 28, 20, 265), box(48, 4, 82, std('#d7d0c0'), 28, 42, 265));

  // MESA DE SINUCA: o centro, sob a luminária verde
  const felt = std('#2f7a44', { roughness: 0.95 });
  const sx = 255, sz = 215;
  // mesa de boteco brasileira, caprichada: tabela vinho, borracha verde cortada nas caçapas, caçapa funda com
  // aro branco (aparece de verdade), caixa de fórmica, pés de madeira em trapézio com travessa, sombra no chão.
  // O feltro mantém 156 x 78 (a física usa essas medidas: L = 78, S = 39).
  const vinho = std('#7a1f1c', { roughness: 0.42 }), formica = std('#ece4d0', { roughness: 0.35 }), branco = std('#f6f3ea', { roughness: 0.3 });
  const madeiraPe = std('#a8703e', { roughness: 0.7 }), borracha = std('#246a3c', { roughness: 0.9 }), negro = basic('#030303');
  // caçapa = recorte: a borracha para antes da boca (cantos chanfrados), a boca escura entra por baixo da moldura
  // e a cantoneira branca fica EM VOLTA, na moldura — como na mesa de boteco de verdade
  g.add(box(156, 2, 78, felt, sx, 60, sz));
  const cush = (x0, x1, z, rot) => { // borracha com pontas chanfradas (trapézio)
    const t = new THREE.Shape(), d = 2.2; t.moveTo(x0, 0); t.lineTo(x1, 0); t.lineTo(x1 - d, d); t.lineTo(x0 + d, d); t.closePath();
    const geo = new THREE.ExtrudeGeometry(t, { depth: 2.6, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, borracha); m.position.set(sx, 61, sz + z); m.rotation.y = rot; m.castShadow = true; g.add(m);
  };
  // longas (fundo e frente): -78..-4.6 e 4.6..78 menos a boca do canto; curtas (cabeceiras)
  for (const [x0, x1] of [[-73, -5.4], [5.4, 73]]) { cush(x0, x1, 39, 0); cush(-x1, -x0, -39, Math.PI); }
  { const t = (z, rot, x) => { const sh = new THREE.Shape(), d = 2.2; sh.moveTo(-34, 0); sh.lineTo(34, 0); sh.lineTo(34 - d, d); sh.lineTo(-34 + d, d); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 2.6, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, borracha); m.position.set(sx + x, 61, sz); m.rotation.y = rot; g.add(m); };
    t(0, -Math.PI / 2, 78); t(0, Math.PI / 2, -78); }
  // moldura vinho
  g.add(box(176, 4, 9, vinho, sx, 62.2, sz - 46), box(176, 4, 9, vinho, sx, 62.2, sz + 46), box(9, 4, 101, vinho, sx - 86, 62.2, sz), box(9, 4, 101, vinho, sx + 86, 62.2, sz));
  // cantoneiras brancas nos 4 cantos e no meio das laterais (na moldura, em volta da caçapa)
  for (const [dx, dz] of [[-85, -45], [85, -45], [-85, 45], [85, 45]]) g.add(box(13, 4.5, 13, branco, sx + dx, 62.3, sz + dz));
  for (const dz of [-46, 46]) g.add(box(13, 4.5, 9, branco, sx, 62.3, sz + dz));
  // bocas: escuras, no limite do feltro, metade entrando por baixo da moldura
  const negroBoca = basic('#050403');
  for (const [dx, dz, r] of [[-78.5, -39.5, 4.6], [78.5, -39.5, 4.6], [-78.5, 39.5, 4.6], [78.5, 39.5, 4.6], [0, -40.6, 4.1], [0, 40.6, 4.1]]) {
    g.add(cyl(r, r, 1.2, negroBoca, sx + dx, 61.2, sz + dz, 18));
    g.add(cyl(r * 0.95, r * 0.6, 9, std('#2a1a12', { roughness: 1 }), sx + dx, 55.5, sz + dz, 12)); // sacola
  }
  // a moldura e as cantoneiras cobrem a parte de fora da boca: recorta a borda interna da moldura por cima
  for (const [dx, dz, r] of [[-78.5, -39.5, 4.6], [78.5, -39.5, 4.6], [-78.5, 39.5, 4.6], [78.5, 39.5, 4.6], [0, -40.6, 4.1], [0, 40.6, 4.1]]) {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(r, 20), negroBoca); hole.rotation.x = -Math.PI / 2; hole.position.set(sx + dx, 64.6, sz + dz); g.add(hole);
  }
  // caixa de fórmica com filetes vinho, plaquinha, gaveta de fichas e a saída das bolas
  g.add(box(180, 16, 102, formica, sx, 51.5, sz));
  g.add(box(180.6, 1.6, 102.6, vinho, sx, 59, sz), box(180.6, 1.6, 102.6, vinho, sx, 44.2, sz));
  g.add(box(26, 7, 1.2, std('#2a2a2a', { metalness: 0.6, roughness: 0.35 }), sx + 30, 51.5, sz + 51.4), box(8, 3, 1.4, std('#c9ccc4', { metalness: 0.8, roughness: 0.2 }), sx + 30, 52, sz + 52));
  g.add(box(18, 5, 1.2, std('#c9ccc4', { metalness: 0.7, roughness: 0.3 }), sx - 40, 52, sz + 51.4));
  g.add(box(1.2, 6, 16, std('#111'), sx + 90.6, 49, sz));
  // pés em trapézio, largos (do comprimento da caixa) e com travessa perto do chão
  // pés: painéis de madeira em trapézio (largos em cima), vistos de lado como na mesa de boteco
  for (const dx of [-54, 54]) {
    const t = new THREE.Shape(); t.moveTo(-34, 0); t.lineTo(34, 0); t.lineTo(42, 44); t.lineTo(-42, 44); t.closePath();
    const pg = new THREE.ExtrudeGeometry(t, { depth: 22, bevelEnabled: false }); pg.translate(0, 0, -11);
    const pe = new THREE.Mesh(pg, madeiraPe); pe.rotation.y = Math.PI / 2; pe.position.set(sx + dx, 0, sz); pe.castShadow = pe.receiveShadow = true; g.add(pe);
  }
  g.add(box(92, 6, 8, madeiraPe, sx, 9, sz));
  // sombra de contato no chão (a mesa assenta)
  {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 6, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(220, 140), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(sx, 0.4, sz); sh.renderOrder = -1; g.add(sh);
  }
  const decor = [];
  for (const [c, dx, dz] of [['#f4f1ea', -40, 0], ['#e2b63a', 30, 0], ['#2f6aa3', 36, -4], ['#c23a2e', 36, 4]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(2, 10, 8), std(c, { roughness: 0.15 })); b.position.set(sx + dx * 0.9, 63, sz + dz * 0.6); g.add(b); decor.push(b);
  }
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(12, 34, 16, 18, 1, true), std('#2e5a3a', { side: THREE.DoubleSide, roughness: 0.5 }));
  shade.position.set(sx, 168, sz); g.add(shade, box(1, 60, 1, basic('#111'), sx, 206, sz));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(6, 8, 6), basic('#eaffd8')).translateX(sx).translateY(162).translateZ(sz));
  const green = new THREE.SpotLight('#b9ffa8', 40, 300, 0.62, 0.45, 1.1);
  green.position.set(sx, 160, sz); green.target.position.set(sx, 0, sz); green.castShadow = true; g.add(green, green.target);
  // taco encostado e giz
  g.add(box(2, 120, 2, std('#c9a26b'), 312, 60, 118).rotateZ(0.25));
  g.add(box(3, 3, 3, basic('#2f6aa3'), sx + 80, 62, sz - 40));

  // espaço do DOMINÓ: mesa amarela, pedras, cadeiras de plástico
  const dx = 70, dz = 290, tx = 450, tz = 120;
  const seat = (color, x, z, ry) => { const c = plasticChair(color); c.position.set(x, 0, z); c.rotation.y = ry; g.add(c); return c; };
  const dT = plasticTable('#e2b63a', 46); dT.position.set(dx, 0, dz); g.add(dT);
  for (let i = 0; i < 9; i++) g.add(box(6, 1.6, 3, std('#f6f1e4', { roughness: 0.4 }), dx - 16 + (i % 5) * 8, 32.8, dz - 8 + Math.floor(i / 5) * 10, (i % 3) * 0.5));
  seat('#e2b63a', dx - 30, dz, Math.PI / 2); seat('#e2b63a', dx + 30, dz + 10, -Math.PI / 2 - 0.3);
  // espaço do TRUCO: baralho, cerveja e copos
  const tT = plasticTable('#e2b63a', 42); tT.position.set(tx, 0, tz); g.add(tT);
  for (let i = 0; i < 5; i++) g.add(box(6, 0.6, 9, basic(i === 2 ? '#c23a2e' : '#f6f1e4'), tx - 12 + i * 6, 32.4, tz + (i % 2) * 4, i * 0.3));
  { const b2 = bottle('cerveja', '#5a3a1a', 0.9); b2.scale.setScalar(1.15); b2.position.set(tx - 14, 32, tz - 12); g.add(b2); for (const [cx2, cz2] of [[tx + 12, tz - 12], [tx - 4, tz + 14]]) { const c2 = copo(0.75); c2.position.set(cx2, 32, cz2); g.add(c2); } }
  seat('#e2b63a', tx + 30, tz + 18, -Math.PI / 2 - 0.4); seat('#e2b63a', tx - 32, tz - 10, Math.PI / 2 + 0.3);

  // geladeira vermelha de porta de vidro, acesa por dentro
  g.add(box(44, 100, 34, std('#b8352b', { roughness: 0.4 }), 285, 50, 20));
  g.add(box(36, 78, 1, new THREE.MeshBasicMaterial({ color: '#d8f0ff', transparent: true, opacity: 0.55 }), 285, 54, 37.6));
  g.add(box(38, 80, 1, new THREE.MeshBasicMaterial({ color: '#eef8ff' }), 285, 54, 4));
  for (let r = 0; r < 3; r++) { g.add(box(36, 1.2, 26, std('#c8d0d4', { metalness: 0.4, roughness: 0.4 }), 285, 22 + r * 26, 20)); for (let i = 0; i < 6; i++) { const b2 = bottle(r === 1 ? 'cachaca' : 'cerveja', ['#5a3a1a', '#3f7a44', '#b8862a'][r], 0.92); b2.scale.setScalar(r === 1 ? 0.9 : 1); b2.position.set(270 + i * 6, 23 + r * 26, 28); g.add(b2); } }
  const frL = new THREE.PointLight('#cfeeff', 0.9, 90, 1.5); frL.position.set(285, 60, 60); g.add(frL);
  // troféus da sinuca na prateleira de cima e alvo de dardo na parede lateral
  for (let i = 0; i < 4; i++) { g.add(cyl(3, 5, 6, std('#3a2f24'), 60 + i * 18, 133, 8), cyl(5 - i % 2, 2, 10 + i * 2, std('#e2b63a', { metalness: 0.8, roughness: 0.25 }), 60 + i * 18, 142 + i, 8)); }
  const dart = cyl(18, 18, 4, std('#1b1a18'), 2, 120, 230); dart.rotation.z = Math.PI / 2; g.add(dart);
  for (const [r2, c] of [[13, '#c23a2e'], [8, '#f2efe8'], [3, '#3f8a44']]) { const d = cyl(r2, r2, 4.4, basic(c), 2.2, 120, 230); d.rotation.z = Math.PI / 2; g.add(d); }
  // engradados empilhados, vasos de planta na esquina
  for (let i = 0; i < 5; i++) g.add(box(30, 16, 22, std(i % 2 ? '#c2a23a' : '#c23a2e', { roughness: 0.7 }), 395 - (i > 2 ? 0 : 0), 8 + (i % 3) * 16, 30 + (i > 2 ? 26 : 0)));
  const leaf = std('#3f7a44'), pot = std('#a0522d');
  for (const [px, pz] of [[RW + 30, RD + 40], [RW + 30, 40], [40, RD + 40]]) { g.add(cyl(10, 8, 18, pot, px, 13, pz)); for (let k = 0; k < 5; k++) g.add(new THREE.Mesh(new THREE.ConeGeometry(5, 34, 4), leaf).translateX(px + Math.cos(k) * 5).translateY(36).translateZ(pz + Math.sin(k) * 5).rotateZ(Math.cos(k * 2) * 0.4)); }
  // mesas de plástico na calçada, com cerveja, copos e cadeiras
  for (const [mx, mz] of [[180, RD + 36], [RW + 36, 160]]) {
    const tb = plasticTable('#c23a2e', 40); tb.position.set(mx, 4, mz); g.add(tb);
    const b2 = bottle('cerveja', '#5a3a1a', 0.9); b2.scale.setScalar(1.15); b2.position.set(mx + 8, 36, mz - 6); g.add(b2);
    const c2 = copo(0.8); c2.position.set(mx - 8, 36, mz + 4); g.add(c2);
  }
  seat('#c23a2e', 206, RD + 36, -Math.PI / 2).position.y = 4;
  seat('#c23a2e', 154, RD + 36, Math.PI / 2).position.y = 4;
  seat('#c23a2e', RW + 36, 190, Math.PI).position.y = 4;

  // ventilador de coluna girando, virado pro salão
  const fan = standFan(); fan.position.set(470, 0, 300); fan.rotation.y = -2.3; g.add(fan);

  // gente: Naldo no balcão, Dona Lúcia no caixa, Nego Zé com o taco, Marreco no dominó, Tião na calçada, freguesia
  const cast = {}, anim = [];
  const put = (id, look, pose, x, y, z, ry, seedN) => { const c = buildCharacter({ ...look, pose, seed: seedN }); c.position.set(x, y, z); c.rotation.y = ry; g.add(c); if (id) cast[id] = c; anim.push(c); return c; };
  put('naldo', CAST.naldo, 'stand', 150, 0, 20, 0, 1);
  put('lucia', CAST.lucia, 'stand', 225, 0, 18, 0.3, 2);
  put('negoze', CAST.negoze, 'cue', sx + 60, 0, sz - 78, -0.7, 3); // afastado: antes o corpo entrava na borda da mesa
  put('marreco', CAST.marreco, 'sit', dx + 30, 0, dz + 10, -Math.PI / 2 - 0.3, 4);
  put('tiao', CAST.tiao, 'sit', 206, 4, RD + 36, -Math.PI / 2, 5);
  put(null, { skin: '#6e4a32', shirt: '#c23a2e', cap: '#222', belly: 0.8, shoulders: 13, headR: 10.5, headShape: [1, 1, 1] }, 'sit', tx + 30, 0, tz + 18, -Math.PI / 2 - 0.4, 6);
  put(null, { skin: '#e4b083', shirt: '#f2efe8', hair: '#6b4a2a', stache: '#6b4a2a', belly: 1.2, shoulders: 13, headR: 11, headShape: [1.05, 0.95, 1] }, 'sit', tx - 32, 0, tz - 10, Math.PI / 2 + 0.3, 7);
  put(null, { skin: '#a06a42', shirt: '#2a2a33', hair: '#1b1410', belly: 0.4, shoulders: 12, headR: 10.5, headShape: [0.95, 1.05, 1], height: 1.05 }, 'sit', RW + 36, 4, 190, Math.PI, 8);
  put(null, { skin: '#c98d5c', shirt: '#e2b63a', hair: '#1b1410', bun: true, belly: 0.4, shoulders: 11, headR: 10, headShape: [0.95, 1.05, 0.95], height: 0.95 }, 'drink', RW + 46, 4, RD + 30, -0.8, 9);
  // Vô Dimas: cadeira de plástico do lado da sinuca, o melhor lugar pra palpitar
  seat('#c23a2e', sx + 100, sz + 70, -2.4);
  put('avo', CAST.avo, 'sit', sx + 100, 0, sz + 70, -2.4, 10);
  put('dimas', CAST.dimas, 'lean', 205, 0, 88, Math.PI, 11);

  // vira-lata caramelo deitado perto da porta
  const dog = buildDog();
  dog.position.set(RW + 20, 4, RD + 20); dog.rotation.y = 2.4; g.add(dog);

  // luz em hierarquia: balcão quente (principal), salão moderado, sinuca verde (spot), rua fria e discreta
  for (const [lx, lz, k, col] of [[120, 60, 1.9, '#ffc27a'], [80, 220, 0.9, '#ffcf96'], [360, 110, 0.9, '#ffcf96']]) {
    const l = new THREE.PointLight(col, k * 2.4, 320, 1.1); l.position.set(lx, 150, lz); g.add(l);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(4, 8, 6), basic('#fff0c0')).translateX(lx).translateY(150).translateZ(lz));
    g.add(box(1, 50, 1, basic('#111'), lx, 178, lz));
  }
  const rua = new THREE.PointLight('#9fc4ff', 1.6, 300, 1.2); rua.position.set(RW + 140, 170, RD + 140); g.add(rua);
  g.position.set(o.x, 0, o.z);
  scene.add(g);
  const dogHead = dog.children[1];
  let tvT = 0;
  return {
    pool: { x: o.x + sx, z: o.z + sz, y: 61, decor, group: g, cast },
    center: { x: o.x + (RW + 40) / 2, y: o.z + (RD + 40) / 2 },
    spots: {
      naldo: { x: o.x + 150, y: o.z + 20, h: 92 }, avo: { x: o.x + sx + 150, y: o.z + sz + 70, h: 40 }, // ao lado dele, fora da mesa
      lucia: { x: o.x + 225, y: o.z + 18, h: 92 },
      negoze: { x: o.x + sx - 26, y: o.z + sz - 22, h: 40 }, tiao: { x: o.x + 206, y: o.z + RD + 36, h: 80 },
      domino: { x: o.x + dx + 30, y: o.z + dz + 10, h: 80 }, truco: { x: o.x + tx, y: o.z + tz, h: 56 },
      porta: { x: o.x + 360, y: o.z + RD + 22, h: 6 }, // perto do Tião, longe das plantas
    },
    wakeDog(t) {
      dogHead.position.y = 10 + Math.max(0, Math.sin(t * 2)) * 5;
      tvT += 1 / 60;
      tvL.intensity = 0.4 + Math.abs(Math.sin(tvT * 7) * Math.sin(tvT * 2.3)) * 0.5;
      tv.update(t, 1 / 60); fan.userData.update(t, 1 / 60);
      for (const c of anim) c.userData.update(t);
    },
  };
}
