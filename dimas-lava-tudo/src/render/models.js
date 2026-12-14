// Modelos 3D simples (caixas e cilindros). Trocar por GLB depois mexe só aqui.
import * as THREE from 'three';
import { createDirtShell } from './dirtShell.js';
import { B4 } from './stylize.js';
import { PROFILES } from './carProfiles.js';
import { buildCharacter } from './characters.js';
// escala das pessoas no pátio: carros têm ~23 unidades por metro → gente de 1,70 m ≈ 0,55 do boneco do bar
export const PERSON_SCALE = 0.55;

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const box = (w, h, d, mat) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cyl = (rt, rb, h, mat, seg = 16) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
};

const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

const M = {
  glass: std('#1f2a30', { roughness: 0.15, metalness: 0.4 }),
  tire: std('#161616', { roughness: 0.95 }),
  trim: std('#232323', { roughness: 0.7 }),
  plate: std('#f2f2ee'),
  head: new THREE.MeshStandardMaterial({ color: '#fff4cf', emissive: '#6b6040' }),
  tail: new THREE.MeshStandardMaterial({ color: '#b3261e', emissive: '#3a0a08' }),
  foam: std('#f6f8fa', { roughness: 1 }),
  white: std('#ecebe6', { roughness: 0.6 }),
  amber: new THREE.MeshStandardMaterial({ color: '#f39a1e', emissive: '#5a3008' }),
};
const MUD = new THREE.Color('#5e4630');
const tireMat = () => { const m = std('#1c1c1c', { roughness: 0.95 }); m.userData.keep = true; return m; };
// faróis acendem no fim da tarde
export function setHeadlights(k) { M.head.emissive.setRGB(0.42 + k * 1.6, 0.38 + k * 1.4, 0.25 + k * 0.9); }

// ---------- carro ----------
// Silhueta lateral extrudada com bordas arredondadas (bevel). Parâmetros em cars.json → model.
const CHROME = std('#c9ccce', { roughness: 0.25, metalness: 0.8 });

function extrude(shape, depth, bevel, mat) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * (bevel > 4 ? 0.8 : 1), bevelSegments: bevel > 4 ? 5 : 3, curveSegments: 10,
  });
  geo.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ---------- clássicos caricatos (Besourão, Kombosa, Opalão) ----------
// Silhuetas que lembram os carros de rua do Brasil, exageradas no estilo do jogo, sem logotipo e com nome fictício.
const V2 = (x, y) => new THREE.Vector2(x, y);
function sideShape(h, AX, R, top, smooth, bottom = 10) {
  const s = new THREE.Shape();
  s.moveTo(-h, bottom);
  for (const ax of [-AX, AX]) { s.lineTo(ax - R - 3, bottom); s.absarc(ax, R, R + 3, Math.PI, 0, true); }
  s.lineTo(h, bottom);
  s.lineTo(top[0][0], top[0][1]);
  if (smooth) s.splineThru(top.slice(1).map(([x, y]) => V2(x, y))); else for (const [x, y] of top.slice(1)) s.lineTo(x, y);
  s.closePath();
  return s;
}
function polyShape(pts, smooth) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
  if (smooth) s.splineThru(pts.slice(1).map(([x, y]) => V2(x, y))); else for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
  s.closePath(); return s;
}
function wheels(g, AX, R, W, capMat = CHROME) {
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const w = cyl(R, R, 7, M.tire, 16); w.rotation.x = Math.PI / 2; w.position.set(sx * AX, R, sz * (W / 2 - 4));
    const cap = cyl(R * 0.55, R * 0.55, 7.6, capMat, 12); cap.rotation.x = Math.PI / 2; cap.position.copy(w.position);
    g.add(w, cap);
  }
}
function roundLight(g, x, y, z, r, mat = M.head) { const l = cyl(r, r, 2, mat, 12); l.rotation.z = Math.PI / 2; l.position.set(x, y, z); g.add(l); return l; }

function buildClassic(car, md) {
  const g = new THREE.Group();
  const base = new THREE.Color(car.color);
  const paint = std(car.color, { roughness: 0.42, metalness: 0.2 });
  const L = car.length, W = car.width, h = L / 2;
  let roofTop = 46;

  if (md.type === 'bug') {
    // Besourão: cúpula redonda, capô e traseira caindo, para-lamas saltados, farol redondo, estribo
    const R = 10, AX = L * 0.33;
    g.add(extrude(sideShape(h, AX, R, [[h, 13], [h - 3, 20], [h - 14, 25], [h - 26, 28], [-h + 22, 28], [-h + 8, 24], [-h + 1, 16], [-h, 12]], true), W - 10, 4, paint));
    const dome = polyShape([[h - 26, 27], [h - 34, 40], [h - 46, 48], [-h + 34, 48], [-h + 22, 40], [-h + 16, 27]], true);
    g.add(extrude(dome, W * 0.8 - 6, 3, M.glass));
    const cap = polyShape([[h - 40, 45], [h - 46, 49], [-h + 34, 49], [-h + 28, 45]], true);
    g.add(extrude(cap, W * 0.8 - 4, 3, paint));
    for (const sz of [-1, 1]) { const pil = box(3, 18, 1.5, paint); pil.position.set(-2, 37, sz * (W * 0.4 + 0.6)); pil.rotation.z = 0.15; g.add(pil); }
    for (const sx of [1, -1]) for (const sz of [1, -1]) { const f = cyl(R + 5, R + 5, 9, paint, 16); f.rotation.x = Math.PI / 2; f.scale.set(1.05, 0.95, 1); f.position.set(sx * AX, R + 3, sz * (W / 2 - 4)); g.add(f); }
    for (const sz of [1, -1]) { const st = box(AX * 2 - 26, 2, 5, M.trim); st.position.set(0, 9, sz * (W / 2 - 1)); g.add(st); roundLight(g, h - 2, 21, sz * (W / 2 - 5), 3.2); }
    for (const sx of [1, -1]) { const bp = box(2.5, 3, W + 2, CHROME); bp.position.set(sx * (h + 1), 12, 0); g.add(bp); }
    for (const sz of [1, -1]) { const tl = box(2, 5, 4, M.tail); tl.position.set(-h + 1, 22, sz * (W / 2 - 4)); g.add(tl); }
    wheels(g, AX, R, W); roofTop = 48;
  } else if (md.type === 'van') {
    // Kombosa: caixa alta duas cores (saia colorida, cima branco), para-brisa dividido, fileira de janelas
    const R = 10, AX = L * 0.36;
    g.add(extrude(sideShape(h, AX, R, [[h, 34], [-h, 34]], false), W - 8, 4, paint));
    const up = polyShape([[h, 34], [h, 58], [h - 4, 64], [-h + 4, 64], [-h, 58], [-h, 34]], false);
    g.add(extrude(up, W - 8, 4, M.white));
    const band = polyShape([[h - 14, 40], [h - 14, 56], [-h + 6, 56], [-h + 6, 40]], false);
    g.add(extrude(band, W + 0.6, 0.5, M.glass));
    for (let x = h - 30; x > -h + 10; x -= 18) for (const sz of [-1, 1]) { const p = box(3, 17, 1, M.white); p.position.set(x, 48, sz * (W / 2 + 0.8)); g.add(p); }
    for (const sz of [-1, 1]) { const ws = box(1.5, 15, W * 0.36, M.glass); ws.position.set(h + 4, 49, sz * W * 0.21); g.add(ws); }
    const vee = polyShape([[0, 0], [W * 0.5, 0], [0, -12]], false); void vee;
    const nose = box(1.5, 14, W * 0.7, paint); nose.position.set(h + 4.2, 32, 0); g.add(nose);
    const disk = cyl(4.5, 4.5, 1.5, M.white, 14); disk.rotation.z = Math.PI / 2; disk.position.set(h + 5, 34, 0); g.add(disk);
    for (const sz of [1, -1]) { roundLight(g, h + 4.5, 24, sz * W * 0.36, 3); const tl = box(2, 6, 4, M.tail); tl.position.set(-h - 3.5, 40, sz * (W / 2 - 5)); g.add(tl); }
    for (const sx of [1, -1]) { const bp = box(3, 4, W + 2, M.white); bp.position.set(sx * (h + 4), 14, 0); g.add(bp); }
    wheels(g, AX, R, W, M.white); roofTop = 64;
  } else {
    // Opalão: capô comprido, traseira caída (fastback), cromado, faróis duplos redondos
    const R = 11, AX = L * 0.3;
    g.add(extrude(sideShape(h, AX, R, [[h, 15], [h - 2, 24], [h - 40, 27], [-h + 26, 27], [-h + 4, 25], [-h, 17]], false), W - 6, 3, paint));
    const cab = polyShape([[h - 40, 27], [h - 50, 43], [-h + 44, 43], [-h + 20, 27]], false);
    g.add(extrude(cab, W * 0.8 - 4, 2, M.glass));
    const roof = polyShape([[h - 48, 40], [h - 50, 44], [-h + 44, 44], [-h + 38, 40]], false);
    g.add(extrude(roof, W * 0.8 - 2, 2, paint));
    for (const sz of [-1, 1]) { const pil = box(4, 15, 1.5, paint); pil.position.set(h - 64, 35, sz * (W * 0.4 + 1)); g.add(pil); }
    for (const sx of [1, -1]) { const bp = box(3, 4, W + 2, CHROME); bp.position.set(sx * (h + 1.2), 14, 0); g.add(bp); }
    const grille = box(1.5, 6, W * 0.5, M.trim); grille.position.set(h + 0.6, 21, 0); g.add(grille);
    for (const sz of [1, -1]) { roundLight(g, h + 0.8, 21, sz * W * 0.3, 2.6); roundLight(g, h + 0.8, 21, sz * W * 0.41, 2.6); const tl = box(2, 5, W * 0.3, M.tail); tl.position.set(-h - 0.4, 21, sz * W * 0.24); g.add(tl); }
    const stripe = box(L * 0.7, 1.2, 0.4, CHROME); for (const sz of [-1, 1]) { const st = stripe.clone(); st.position.set(4, 22, sz * (W / 2 - 2.6)); g.add(st); }
    wheels(g, AX, R, W); roofTop = 44;
  }
  for (const sz of [1, -1]) { const mir = box(3, 3, 5, M.trim); mir.position.set(h * 0.25, 30, sz * (W / 2 + 1.5)); g.add(mir); }
  if (car.plate) { const pl = box(1, 5, 13, M.plate); pl.position.set(-h - 1.5, 17, 0); g.add(pl); }

  const foam = new THREE.Group();
  let sd = car.seed;
  const rnd = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 26; i++) { const r = 5 + rnd() * 8; const bl = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), M.foam); bl.position.set((rnd() - 0.5) * L, 14 + rnd() * (roofTop - 8), (rnd() - 0.5) * W * 1.05); foam.add(bl); }
  foam.visible = false; g.add(foam);
  g.rotation.order = 'YZX';
  return { group: g, foam, setDirt(d) { paint.color.copy(base).lerp(MUD, 0.6 * d); paint.roughness = 0.35 + 0.6 * d; paint.metalness = 0.25 * (1 - d); } };
}

// ---------- carros por perfil real (carProfiles.js) ----------
// Proporções de verdade em metros → escala do jogo pelo comprimento. Rodas um pouco maiores (caricatura).
function buildProfiled(car, P) {
  const g = new THREE.Group();
  const base = new THREE.Color(car.color);
  const paint = std(car.color, { roughness: 0.4, metalness: 0.22 });
  const s = car.length / P.L, h = car.length / 2, W = car.width;
  const Wb = W * (P.bodyW || 1);
  const R = P.r * s * 1.1, fa = h - P.front * s, ra = fa - P.wb * s;
  const bottom = Math.min(R * 0.9, 0.24 * s + 2);
  const S = ([x, y]) => [x * s, y * s];
  const top = P.top.map(S);

  // silhueta inteira (carroceria + teto) com caixas de roda
  const sh = new THREE.Shape();
  sh.moveTo(-h, bottom);
  for (const ax of [ra, fa]) { sh.lineTo(ax - R - 2.5, bottom); sh.absarc(ax, R, R + 2.5, Math.PI, 0, true); }
  sh.lineTo(h, bottom);
  // Kombosa: a lataria colorida vai só até a linha da cintura; o branco de cima é outra peça (sem sobrepor)
  const bodyTop = P.twoTone ? [top[0], [top[1][0], P.twoTone * s], [top[top.length - 1][0], P.twoTone * s], top[top.length - 1]] : top;
  // carros de três volumes/hatch: lataria até a cintura em largura cheia + cabine mais estreita (o "ombro" do carro real)
  const split = !P.smooth && !P.twoTone && P.bl;
  const Wc = (Wb - 2 - 2 * 2) * 0.86;
  sh.lineTo(bodyTop[0][0], bodyTop[0][1]);
  if (P.smooth) sh.splineThru(bodyTop.slice(1).map(([x, y]) => new THREE.Vector2(x, y)));
  else if (split) { for (let i = 1; i <= P.ws[0]; i++) sh.lineTo(...top[i]); for (let i = P.bl[1]; i < top.length; i++) sh.lineTo(...top[i]); }
  else for (const [x, y] of bodyTop.slice(1)) sh.lineTo(x, y);
  sh.closePath();
  // estilo B: lataria de quina macia (bevel grande), mesma largura total
  const bev = 2; // arredondar de verdade pede remontar vidros junto (teste com 4 deixou vidro sobrando pra fora)
  const bodyMesh = extrude(sh, Wb - 2 - 2 * bev, bev, paint);
  if (bev > 2) {
    // o bevel engorda o contorno: encolhe de volta pro tamanho real (vidro e farol continuam aparecendo)
    const g0 = bodyMesh.geometry; g0.computeBoundingBox(); const bb = g0.boundingBox;
    const kx = (2 * h) / (bb.max.x - bb.min.x), top0 = Math.max(...top.map(([, y]) => y)), ky = (top0 - bottom) / (bb.max.y - bb.min.y);
    g0.translate(0, -bb.min.y, 0); g0.scale(kx, ky, 1); g0.translate(0, bottom, 0); g0.computeVertexNormals();
  }
  g.add(bodyMesh);
  if (split) {
    const c = new THREE.Shape(); c.moveTo(...top[P.ws[0]]); for (let i = P.ws[0] + 1; i <= P.bl[1]; i++) c.lineTo(...top[i]); c.closePath();
    const cm = extrude(c, Wc, 2, paint); cm.position.y = -0.5; g.add(cm);
  }
  const WG = split ? Wc + 4 + 1 : Wb; // largura dos vidros

  // Kombosa: metade de cima branca
  if (P.twoTone) {
    const y0 = P.twoTone * s, up = top.filter(([, y]) => y > y0);
    const u = new THREE.Shape(); u.moveTo(top[1][0], y0); for (const [x, y] of up) u.lineTo(x, y); u.lineTo(up[up.length - 1][0], y0); u.closePath();
    g.add(extrude(u, Wb - 4, 2, M.white));
  }

  // Kombosa: o "V" da cor do carro subindo na frente branca
  if (P.twoTone) {
    const y0 = P.twoTone * s, v = new THREE.Shape();
    v.moveTo(-Wb * 0.46, y0 - 1); v.lineTo(Wb * 0.46, y0 - 1); v.lineTo(Wb * 0.08, y0 + 0.34 * s); v.lineTo(-Wb * 0.08, y0 + 0.34 * s); v.closePath();
    const vg = new THREE.ExtrudeGeometry(v, { depth: 1.2, bevelEnabled: false }); const vm = new THREE.Mesh(vg, paint);
    vm.rotation.y = Math.PI / 2; vm.position.set(h + 2.4, 0, 0); g.add(vm);
  }
  // janelas laterais (atravessam a carroceria e aparecem dos dois lados)
  for (const w of P.win) {
    const pts = w.map(S), ws = new THREE.Shape(); ws.moveTo(...pts[0]); for (const q of pts.slice(1)) ws.lineTo(...q); ws.closePath();
    const geo = new THREE.ExtrudeGeometry(ws, { depth: WG + 0.8, bevelEnabled: false }); geo.translate(0, 0, -(WG + 0.8) / 2);
    g.add(new THREE.Mesh(geo, M.glass));
  }
  // para-brisa e vidro traseiro na inclinação da carroceria
  const slopeGlass = (i, j, split) => {
    const [x1, y1] = top[i], [x2, y2] = top[j], dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    const nx = dy / len, ny = -dx / len, inset = len * 0.08;
    const mk = (z, wz) => { const b = box(len - inset * 2, 0.9, wz, M.glass); b.position.set((x1 + x2) / 2 + nx * 2.3, (y1 + y2) / 2 + ny * 2.3, z); b.rotation.z = Math.atan2(dy, dx); g.add(b); };
    if (split) { mk(-WG * 0.22, WG * 0.38); mk(WG * 0.22, WG * 0.38); } else mk(0, WG * 0.84);
  };
  slopeGlass(P.ws[0], P.ws[1], !!P.twoTone);
  if (P.bl) slopeGlass(P.bl[0], P.bl[1]);

  // para-lamas do Besourão + estribo
  if (P.fenders) {
    for (const ax of [ra, fa]) for (const sz of [-1, 1]) {
      // arco por cima da roda (meio cilindro), o pneu aparece embaixo
      const fw = (W - Wb) / 2 + 5;
      const f = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.32, R * 1.32, fw, 18, 1, false, Math.PI / 2, Math.PI), paint); f.castShadow = true;
      f.rotation.x = Math.PI / 2; f.scale.set(1.12, 1, 1); f.position.set(ax + (ax > 0 ? 1.5 : -1.5), R + 0.5, sz * (Wb / 2 + fw / 2 - 3)); g.add(f);
    }
    for (const sz of [-1, 1]) { const st = box(fa - ra - R * 3, 1.6, (W - Wb) / 2 + 3, M.trim); st.position.set((fa + ra) / 2, bottom + 1.5, sz * (Wb / 2 + 1)); g.add(st); }
  }

  // para-choques, faróis, lanternas, grade, retrovisor, placa
  const bm = P.bumper === 'chrome' ? CHROME : P.bumper === 'white' ? M.white : std('#262626', { roughness: 0.6 });
  const by = 0.42 * s;
  for (const sx of [1, -1]) { const bp = box(2.6, 0.11 * s, W + 1.5, bm); bp.position.set(sx * (h + 2.6), by, 0); g.add(bp); }
  const fy = top[1][1] - 0.08 * s;
  if (P.lights === 'rect') {
    for (const sz of [1, -1]) { const hl = box(1.6, 0.12 * s, W * 0.24, M.head); hl.position.set(h + 2.6, fy, sz * W * 0.31); g.add(hl); }
    const gr = box(1.4, 0.1 * s, W * 0.3, M.trim); gr.position.set(h + 2.4, fy, 0); g.add(gr);
  } else if (P.lights === 'round2') {
    for (const sz of [1, -1]) for (const k of [0.25, 0.4]) { const l = cyl(0.075 * s, 0.075 * s, 1.6, M.head, 12); l.rotation.z = Math.PI / 2; l.position.set(h + 2.6, fy, sz * W * k); g.add(l); }
    const gr = box(1.4, 0.12 * s, W * 0.32, M.trim); gr.position.set(h + 2.4, fy, 0); g.add(gr);
  } else {
    const ly = P.fenders ? R * 1.25 + R * 0.55 : 0.98 * s, lx = P.fenders ? fa + R * 1.2 : h + 2.8;
    for (const sz of [1, -1]) { const l = cyl(0.09 * s, 0.09 * s, 2, M.head, 12); l.rotation.z = Math.PI / 2; l.position.set(lx, ly, sz * (P.fenders ? Wb / 2 + (W - Wb) / 4 : W * 0.34)); g.add(l); }
    if (P.twoTone) { const d = cyl(0.14 * s, 0.14 * s, 1.4, M.white, 16); d.rotation.z = Math.PI / 2; d.position.set(h + 3.4, 1.1 * s, 0); g.add(d); }
  }
  const ty = (P.top[P.top.length - 2][1] - 0.12) * s;
  for (const sz of [1, -1]) { const tl = box(1.6, 0.12 * s, W * 0.2, M.tail); tl.position.set(-h - 2.5, Math.max(ty, by + 4), sz * W * 0.32); g.add(tl); }
  const mirX = top[P.ws[0]][0] - 2;
  for (const sz of [1, -1]) { const mir = box(2.5, 2.2, 3.5, M.trim); mir.position.set(mirX, top[P.ws[0]][1] + 1.5, sz * (Wb / 2 + 1.8)); g.add(mir); }
  if (car.plate) { const pl = box(0.8, 0.11 * s, 0.32 * s, M.plate); pl.position.set(-h - 2.9, by + 0.14 * s, 0); g.add(pl); }
  // detalhes (desenhados no kiln, models-src/cars.kx.js): portas, maçanetas, friso, piscas, grade cromada, quinas do para-choque
  if (!P.twoTone) {
    const belt = top[P.ws[0]][1], w0 = P.win[0].map(S), dF = w0[0][0] + 1, dB = w0[w0.length - 1][0] - 0.5, dh = belt - bottom - 0.12 * s;
    for (const sz of [1, -1]) {
      const z = sz * (Wb / 2 - 0.6);
      const hd = box(2.6, 0.6, 1.8, CHROME); hd.position.set(dB - 3, belt - 0.12 * s, z); g.add(hd);
      const am = box(1.2, 0.06 * s, 0.12 * s, M.amber); am.position.set(h + 2.2, by + 0.14 * s, sz * W * 0.4); g.add(am);
      for (const sx of [1, -1]) { const q = box(0.26 * s, 0.11 * s, 2.2, bm); q.position.set(sx * (h - 0.1 * s), by, sz * (W / 2 + 0.2)); g.add(q); }
    }
    if (P.lights === 'rect') for (let k = 0; k < 3; k++) { const gb = box(1.6, 0.35, W * 0.28, CHROME); gb.position.set(h + 2.6, fy + 0.05 * s - k * 0.035 * s, 0); g.add(gb); }
  }

  const tires = [], wheels = [];
  for (const ax of [ra, fa]) for (const sz of [1, -1]) {
    const tm = tireMat(); const w = cyl(R, R, 6.5, tm, 18); w.rotation.x = Math.PI / 2; w.position.set(ax, R, sz * (W / 2 - 3.5)); tires.push({ mat: tm, x: ax, y: R, z: sz * (W / 2 - 3.5), r: R });
    const cap = cyl(R * 0.52, R * 0.52, 7.1, P.twoTone ? M.white : CHROME, 12); cap.rotation.x = Math.PI / 2;
    // roda: pivô de esterço (só as da frente viram) > giro > pneu, calota e 4 porcas (pra ver a roda girando)
    const steerG = new THREE.Group(); steerG.position.set(ax, R, sz * (W / 2 - 3.5));
    const spinG = new THREE.Group(); steerG.add(spinG);
    w.position.set(0, 0, 0); spinG.add(w, cap);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2, nut = box(R * 0.16, R * 0.16, 7.6, M.trim); nut.position.set(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3, 0); spinG.add(nut); }
    const tread = box(R * 0.12, R * 0.5, 6.7, std('#2c2c2c', { roughness: 0.9 })); tread.position.set(0, R * 0.78, 0); spinG.add(tread);
    g.add(steerG); wheels.push({ steerG, spinG, front: ax === fa, R });
  }

  const roofTop = Math.max(...top.map(([, y]) => y));
  const foam = new THREE.Group();
  let sd = car.seed || 7;
  const rnd = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 26; i++) { const r = 4 + rnd() * 7; const bl = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), M.foam); bl.position.set((rnd() - 0.5) * car.length, 12 + rnd() * (roofTop - 10), (rnd() - 0.5) * W * 1.05); foam.add(bl); }
  foam.visible = false; g.add(foam);
  g.rotation.order = 'YZX';
  const shell = createDirtShell(bodyMesh.geometry, car.length, roofTop, car.dirt ?? 1, car.seed || 7);
  g.add(shell.mesh);
  // para-lamas e outras peças pintadas soltas (Fusca, Kombi): mesma máscara, geometria trazida pro espaço do carro
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  g.traverse((m) => {
    if (!m.isMesh || m === bodyMesh || m === shell.mesh || m.material !== paint) return;
    const geo = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const extra = new THREE.Mesh(geo, shell.mesh.material); extra.scale.setScalar(1.01); extra.renderOrder = 2; extra.raycast = () => {};
    g.add(extra);
  });
  return { group: g, foam, shell, tires, setDirt(d) { shell.uniforms.uFade.value = d; },
    // anda (distância em unidades do jogo, com sinal) e esterça (rad): rodas giram, as da frente viram
    roll(dist, steer) { for (const wh of wheels) { wh.spinG.rotation.z -= dist / wh.R; if (wh.front) wh.steerG.rotation.y = -steer; } } };
}

export function buildCar(car, model) {
  if (PROFILES[car.id]) return buildProfiled(car, PROFILES[car.id]);
  if (model && ['bug', 'van', 'coupe'].includes(model.type)) return buildClassic(car, model);
  const md = model || { type: 'hatch', belt: 26, roof: 46, hood: 20, ws: 14, rear: 8, bevel: 3 };
  const b = md.bevel ?? 3;
  const L = car.length - 2 * b, W = car.width;
  const R = 11, AX = car.length * 0.31;
  const g = new THREE.Group();
  const base = new THREE.Color(car.color);
  const paint = std(car.color, { roughness: 0.45, metalness: 0.2 });
  const h = L / 2;

  // carroceria com caixas de roda recortadas
  const body = new THREE.Shape();
  body.moveTo(-h, 10);
  for (const ax of [-AX, AX]) {
    body.lineTo(ax - R - 3, 10);
    body.absarc(ax, R, R + 3, Math.PI, 0, true);
  }
  body.lineTo(h, 10);
  body.lineTo(h, md.belt - 7);
  body.quadraticCurveTo(h, md.belt - 3, h - 5, md.belt - 2);
  body.lineTo(h - md.hood, md.belt);
  body.lineTo(-h + 2, md.belt + (md.type === 'sedan' ? 1 : 0));
  body.quadraticCurveTo(-h, md.belt, -h, md.belt - 5);
  body.closePath();
  const bodyMesh = extrude(body, W - 2 * b, b, paint);
  g.add(bodyMesh);

  // vidros (estufa)
  const rb = md.type === 'sedan' ? -h + md.trunk : -h + 2;
  const fb = h - md.hood;
  const rt = rb + md.rear, ft = fb - md.ws;
  const glass = new THREE.Shape();
  glass.moveTo(rb, md.belt); glass.lineTo(fb, md.belt); glass.lineTo(ft, md.roof); glass.lineTo(rt, md.roof); glass.closePath();
  g.add(extrude(glass, W * 0.8 - 4, 2, M.glass));

  // teto na cor do carro + colunas
  const roof = new THREE.Shape();
  roof.moveTo(rt + 1, md.roof - 4); roof.lineTo(ft - 1, md.roof - 4); roof.lineTo(ft - 2, md.roof + 1); roof.lineTo(rt + 2, md.roof + 1); roof.closePath();
  g.add(extrude(roof, W * 0.8 - 2, 2, paint));
  const mid = (rt + ft) / 2;
  for (const sz of [-1, 1]) {
    const pil = box(4, md.roof - md.belt, 1.5, paint);
    pil.position.set(mid + (md.type === 'sedan' ? 4 : -4), (md.belt + md.roof) / 2, sz * (W * 0.4 + 1.2));
    g.add(pil);
  }

  // detalhes
  const bumper = md.bumper === '#c9ccce' ? CHROME : std(md.bumper || '#2a2a2a', { roughness: 0.6 });
  for (const sx of [1, -1]) {
    const bp = box(5, 6, W + 1, bumper); bp.position.set(sx * (car.length / 2 + 0.5), 14, 0); g.add(bp);
  }
  const grille = box(2, 6, W * 0.42, M.trim); grille.position.set(car.length / 2 + 0.2, md.belt - 9, 0); g.add(grille);
  for (const sz of [1, -1]) {
    const hl = box(2, 6, W * 0.2, M.head); hl.position.set(car.length / 2 + 0.3, md.belt - 9, sz * W * 0.33); g.add(hl);
    const tl = box(2, 7, W * 0.24, M.tail); tl.position.set(-car.length / 2 - 0.3, md.belt - 8, sz * W * 0.3); g.add(tl);
    const mir = box(3, 3, 5, M.trim); mir.position.set(fb - 2, md.belt + 3, sz * (W / 2 + 2)); g.add(mir);
  }
  if (car.plate) { const p = box(1, 5, 13, M.plate); p.position.set(-car.length / 2 - 1.2, 21, 0); g.add(p); }

  const tires = [];
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const tm = tireMat(); const w = cyl(R, R, 7, tm, 16);
    w.rotation.x = Math.PI / 2;
    w.position.set(sx * AX, R, sz * (W / 2 - 4)); tires.push({ mat: tm, x: sx * AX, y: R, z: sz * (W / 2 - 4), r: R });
    const cap = cyl(6.5, 6.5, 7.6, CHROME, 12);
    cap.rotation.x = Math.PI / 2;
    cap.position.copy(w.position);
    g.add(w, cap);
  }

  // espuma
  const foam = new THREE.Group();
  let sd = car.seed;
  const rnd = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 24; i++) {
    const r = 5 + rnd() * 8;
    const bl = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), M.foam);
    bl.position.set((rnd() - 0.5) * car.length, 14 + rnd() * (md.roof - 8), (rnd() - 0.5) * W * 1.05);
    foam.add(bl);
  }
  foam.visible = false;
  g.add(foam);

  g.rotation.order = 'YZX';
  const shell = createDirtShell(bodyMesh.geometry, car.length, md.belt + 4, car.dirt ?? 1, car.seed || 7);
  g.add(shell.mesh);
  return { group: g, foam, shell, tires, setDirt(d) { shell.uniforms.uFade.value = d; } };
}

// ---------- cenário ----------
export function buildProps(scene, level) {
  const add = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };

  // caixa d'água azul no canto do muro
  const tank = cyl(44, 36, 52, std('#2f6db3', { roughness: 0.6 }), 24);
  add(tank, 64, 150 + 26, 64);
  add(cyl(46, 46, 6, std('#2a5f9c', { roughness: 0.6 }), 24), 64, 150 + 55, 64);

  // poste com fios (e um gato puxado pro muro)
  add(cyl(5, 7, 330, std('#9a968c')), 720, 165, -40);
  add(box(80, 6, 6, std('#7a766c')), 720, 310, -40);
  const wire = new THREE.LineBasicMaterial({ color: '#111' });
  const sag = (a, b, drop) => {
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(Math.PI * t) * drop, a.z + (b.z - a.z) * t));
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire));
  };
  for (const dz of [-3, 3]) {
    sag(new THREE.Vector3(-300, 300, -40 + dz), new THREE.Vector3(685, 310, -40 + dz), 30);
    sag(new THREE.Vector3(755, 310, -40 + dz), new THREE.Vector3(1400, 295, -40 + dz), 30);
  }
  sag(new THREE.Vector3(700, 305, -40), new THREE.Vector3(560, 140, 12), 20);

  // portão de ferro aberto (saída)
  const iron = std('#3d4447', { roughness: 0.6, metalness: 0.5 });
  const g = level.exit.gate;
  for (const px of [g.x - 6, g.x + g.w + 6]) add(box(14, 70, 14, std('#cfc4ae')), px, 35, g.y + 16);
  const leaf = (x, ry) => {
    const grp = new THREE.Group();
    grp.add(at(box(g.w / 2, 4, 3, iron), g.w / 4, 60, 0), at(box(g.w / 2, 4, 3, iron), g.w / 4, 8, 0));
    for (let i = 0; i <= 7; i++) grp.add(at(box(2.5, 56, 2.5, iron), (i / 7) * g.w / 2, 34, 0));
    return add(grp, x, 0, g.y + 16, ry);
  };
  const leaves = [leaf(g.x, 0), leaf(g.x + g.w, Math.PI)];

  return { leaves };
}

// ---------- objetos soltos ----------
export function buildProp(p) {
  const grp = new THREE.Group();
  const inner = new THREE.Group();
  grp.add(inner);
  if (p.type === 'chair') {
    const plastic = std('#eeeeea', { roughness: 0.5 });
    inner.add(at(box(30, 3, 30, plastic), 0, 26, 0), at(box(3, 30, 30, plastic), -14, 42, 0));
    for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) inner.add(at(box(3, 26, 3, plastic), x, 13, z));
  } else if (p.type === 'cooler') {
    inner.add(at(box(36, 22, 24, std('#f4f4f0', { roughness: 0.9 })), 0, 11, 0), at(box(38, 5, 26, std('#2a6db0')), 0, 24, 0));
  } else if (p.type === 'bucket') {
    inner.add(at(cyl(11, 9, 22, std(p.color || '#c0392b')), 0, 11, 0));
  } else if (p.type === 'jug') {
    inner.add(at(box(18, 30, 14, std('#e7d35a', { roughness: 0.6 })), 0, 15, 0));
  } else if (p.type === 'dog') {
    const fur = std('#c8873f', { roughness: 1 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(16, 12, 10), fur);
    body.scale.set(1.5, 0.7, 1); body.position.y = 10; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(9, 10, 8), fur);
    head.position.set(22, 10, 0); head.castShadow = true;
    const legs = new THREE.Group();
    for (const [x, z] of [[-14, -8], [-14, 8], [14, -8], [14, 8]]) legs.add(at(box(5, 14, 5, fur), x, 7, z));
    legs.visible = false;
    inner.add(body, head, legs);
    grp.userData = { body, head, legs };
  }
  // escala real no pátio: cadeira de praia, isopor, balde, galão e o caramelo
  inner.scale.setScalar({ chair: 0.42, cooler: 0.42, bucket: 0.34, jug: 0.36, dog: 0.42 }[p.type] ?? 1);
  return grp;
}

// ---------- rampa de ferro (par de trilhos com subida) ----------
export function buildRamp(bay, R) {
  const grp = new THREE.Group();
  const paint = std('#d6a628', { roughness: 0.55, metalness: 0.35 });
  const dark = std('#2b2b2b', { roughness: 0.9 });
  const cz = bay.y + bay.h / 2;
  const flatLen = bay.w - R.slope - 14;
  const ang = Math.atan2(R.height, R.slope);
  const slopeLen = Math.hypot(R.height, R.slope);
  for (const sz of [-1, 1]) {
    const z = cz + sz * R.railOffset;
    const s = box(slopeLen, 4, R.railWidth, paint);
    s.rotation.z = ang;
    s.position.set(bay.x + R.slope / 2, R.height / 2, z);
    const top = box(flatLen, 4, R.railWidth, paint);
    top.position.set(bay.x + R.slope + flatLen / 2, R.height - 2, z);
    const stop = box(6, 10, R.railWidth, paint);
    stop.position.set(bay.x + R.slope + flatLen + 3, R.height + 3, z);
    // bordas laterais e pés
    for (const e of [-1, 1]) {
      const lip = box(flatLen, 6, 2, paint);
      lip.position.set(top.position.x, R.height + 1, z + e * (R.railWidth / 2));
      grp.add(lip);
    }
    for (let i = 0; i <= 3; i++) {
      const leg = box(4, R.height, 4, dark);
      leg.position.set(bay.x + R.slope + (i / 3) * flatLen, R.height / 2, z);
      grp.add(leg);
    }
    grp.add(s, top, stop);
  }
  // canaleta com grelha entre os trilhos
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(bay.w - 20, R.railOffset * 2 - R.railWidth - 4), std('#151515'));
  pit.rotation.x = -Math.PI / 2; pit.position.set(bay.x + bay.w / 2, 0.9, cz);
  grp.add(pit);
  for (let x = bay.x + 16; x < bay.x + bay.w - 14; x += 8) {
    const bar = box(2, 1, R.railOffset * 2 - R.railWidth - 4, std('#555', { metalness: 0.6 }));
    bar.position.set(x, 1.2, cz); bar.castShadow = false;
    grp.add(bar);
  }
  return grp;
}

// altura da rampa num ponto do chão (para inclinar o carro: frente sobe primeiro)
export function rampHeightAt(x, y, bay, R) {
  if (x < bay.x - 2 || x > bay.x + bay.w || y < bay.y || y > bay.y + bay.h) return 0;
  if (Math.abs(y - (bay.y + bay.h / 2)) > R.railOffset + R.railWidth / 2 + 4) return 0;
  return Math.min(1, Math.max(0, (x - bay.x) / R.slope)) * R.height;
}

// ---------- pessoas (Dimas, elenco do bar) ----------
export function buildPerson(o = {}) {
  // mesmo personagem do bar (cabeça, tronco, braços com cotovelo, sapatos), na escala dos carros
  const { skin = '#a8714a', shirt = '#f2efe8', pants = '#3b5b8a', cap = '#b8352b', hair = null, bun = false, mustache = true, seed = 1, look = null } = o;
  const g = buildCharacter(look || { skin, shirt, pants, cap, hair, bun, stache: mustache ? '#2a1d14' : null, goatee: null,
    belly: 0.4 + (seed % 3) * 0.4, shoulders: 12 + (seed % 2), headR: 10.5 + (seed % 2) * 0.5, headShape: [1, 1, 1], pose: 'stand', seed });
  g.scale.multiplyScalar(PERSON_SCALE);
  return g;
}

export function buildDog(awake = false) {
  const g = new THREE.Group();
  const fur = std('#c8873f', { roughness: 1 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(16, 12, 10), fur);
  body.scale.set(1.5, 0.7, 1); body.position.y = 10; body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(9, 10, 8), fur);
  head.position.set(22, 10, 0); head.castShadow = true;
  const ear = (z) => at(box(4, 6, 3, std('#a86a2c')), 22, 18, z);
  g.add(body, head, ear(-5), ear(5));
  return g;
}

// ---------- obstáculos fixos do pátio (no lugar das pilastras) ----------
export function buildObstacle(o) {
  // mesma área de batida do nível, preenchida com objetos em tamanho real (pneu 0,6 m, tambor 0,9 m)
  const g = new THREE.Group();
  const cx = o.x + o.w / 2, cz = o.y + o.h / 2;
  if (o.kind === 'pneus') {
    // pilhas de pneus velhos, uma meio torta, mais um pneu encostado
    const tire = std('#1c1c1c', { roughness: 0.95 }), rim = std('#6a6a66', { metalness: 0.4, roughness: 0.5 });
    const geo = new THREE.TorusGeometry(5.2, 2.4, 8, 18);
    [[-10, -10, 4], [10, -10, 3], [-10, 10, 2], [10, 10, 4]].forEach(([dx, dz, n], k) => {
      for (let i = 0; i < n; i++) { const t = new THREE.Mesh(geo, tire); t.rotation.x = Math.PI / 2; t.rotation.z = i * 0.5 + k; t.position.set(cx + dx + (i === n - 1 && k === 1 ? 1.5 : 0), 2.4 + i * 4.6, cz + dz); t.castShadow = true; g.add(t); }
    });
    const lean = new THREE.Mesh(geo, tire); lean.position.set(cx + 20, 7.4, cz - 2); lean.rotation.y = 0.4; lean.rotation.x = 0.25; lean.castShadow = true; g.add(lean);
    const r = cyl(3.2, 3.2, 3, rim, 12); r.rotation.x = Math.PI / 2; r.position.copy(lean.position); r.rotation.y = 0.4; g.add(r);
  } else if (o.kind === 'tambor') {
    // tambores de produto de 200 L, em duas fileiras, um de outra cor
    for (const [k, dx] of [-17, 0, 17].entries()) for (const dz of [-7, 7]) {
      const col = k === 1 && dz > 0 ? '#c23a2e' : '#2f5f9a';
      const b = cyl(6.5, 6.5, 20, std(col, { roughness: 0.5, metalness: 0.2 }), 16); b.position.set(cx + dx, 10, cz + dz); g.add(b);
      for (const y of [6, 14]) g.add(at(cyl(6.8, 6.8, 1, std('#1d3a60'), 16), cx + dx, y, cz + dz));
      g.add(at(cyl(6.6, 6.6, 0.8, std('#244d80'), 16), cx + dx, 20.2, cz + dz));
    }
  } else if (o.kind === 'cones') {
    // três cones de trânsito em fila
    const cone = std('#e8692e', { roughness: 0.6 }), faixa = std('#f6f3ea');
    for (const dx of [-15, 0, 15]) {
      g.add(at(box(9, 1.2, 9, std('#222')), cx + dx, 0.6, cz));
      g.add(at(cyl(0.8, 4, 16, cone, 12), cx + dx, 9, cz), at(cyl(2.4, 2.9, 2.4, faixa, 12), cx + dx, 9.5, cz));
    }
  } else if (o.kind === 'pallet') {
    // pallet de madeira com galões de produto e um saco de estopa
    const wood = std('#b88a52', { roughness: 0.9 });
    for (const dz of [-14, 0, 14]) g.add(at(box(44, 3, 8, wood), cx, 1.5, cz + dz));
    for (const dx of [-18, -6, 6, 18]) g.add(at(box(6, 1.5, 36, wood), cx + dx, 3.7, cz));
    for (const [dx, dz, col] of [[-12, -8, '#e7d35a'], [0, -8, '#e7d35a'], [12, -8, '#2a6db0'], [-12, 8, '#e7d35a'], [0, 8, '#c23a2e']]) {
      g.add(at(box(9, 11, 7, std(col, { roughness: 0.5 })), cx + dx, 10, cz + dz), at(cyl(1.6, 1.6, 2, std('#222'), 8), cx + dx + 2, 16.5, cz + dz));
    }
    g.add(at(box(12, 6, 10, std('#9a8a6a', { roughness: 1 })), cx + 15, 7.5, cz + 8));
  } else if (o.kind === 'moto') {
    // a moto do vizinho, parada no descanso (de novo)
    const tire = std('#161616'), red = std('#b8352b', { roughness: 0.35, metalness: 0.3 }), cromo = std('#c9ccc4', { metalness: 0.8, roughness: 0.25 });
    for (const dx of [-17, 17]) { const w = cyl(6.5, 6.5, 2.6, tire, 16); w.rotation.x = Math.PI / 2; w.position.set(cx + dx, 6.5, cz); g.add(w); const r = cyl(3.5, 3.5, 2.9, cromo, 12); r.rotation.x = Math.PI / 2; r.position.copy(w.position); g.add(r); }
    g.add(at(box(22, 7, 6, red), cx - 1, 15, cz), at(box(14, 3, 7, std('#1a1a1a')), cx - 8, 19.5, cz), at(box(8, 6, 7, red), cx + 6, 17, cz));
    g.add(at(box(3, 14, 2, cromo), cx + 14, 17, cz), at(box(2, 2, 18, std('#1a1a1a')), cx + 15, 24, cz), at(box(10, 3, 3, cromo), cx - 6, 9, cz + 4));
    g.rotation.z = 0; g.children.forEach((m) => { m.rotation.x += 0; });
  } else if (o.kind === 'aspirador') {
    // carrinho com o aspirador industrial e a mangueira enrolada
    g.add(at(box(30, 2, 20, std('#5a5a58', { metalness: 0.4 })), cx, 4, cz));
    for (const [dx, dz] of [[-12, -8], [12, -8], [-12, 8], [12, 8]]) { const w = cyl(2.2, 2.2, 1.6, std('#111'), 10); w.rotation.x = Math.PI / 2; w.position.set(cx + dx, 2.2, cz + dz); g.add(w); }
    g.add(at(cyl(6.5, 5.5, 14, std('#c23a2e', { roughness: 0.4 }), 16), cx - 6, 12, cz));
    g.add(at(cyl(6.8, 6.8, 2.5, std('#222'), 16), cx - 6, 20, cz));
    const hose = new THREE.Mesh(new THREE.TorusGeometry(5, 1.2, 6, 16), std('#333')); hose.rotation.x = Math.PI / 2; hose.position.set(cx + 8, 7, cz); g.add(hose);
    const hose2 = hose.clone(); hose2.position.y = 9.4; g.add(hose2);
  }
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  if (o.rot) { // sorteado de lado: gira o conjunto em volta do próprio centro
    const outer = new THREE.Group(); g.position.set(-cx, 0, -cz); outer.add(g); outer.position.set(cx, 0, cz); outer.rotation.y = Math.PI / 2; return outer;
  }
  return g;
}

// ---------- vida do pátio: coisas encostadas nas paredes (não atrapalham a direção) ----------
export function buildDecor() {
  const g = new THREE.Group();
  const wood = std('#8a5a2e', { roughness: 0.85 }), metal = std('#6a6e72', { metalness: 0.5, roughness: 0.4 });
  // bancada de ferramentas no muro do fundo, com morsa, balde e rádio
  g.add(at(box(70, 3, 18, wood), 255, 21, 36));
  for (const dx of [-32, 32]) g.add(at(box(3, 20, 16, metal), 255 + dx, 10, 36));
  g.add(at(box(66, 2, 14, wood), 255, 6, 36), at(box(10, 5, 6, metal), 230, 25, 34), at(box(12, 7, 6, std('#2a2a2a')), 268, 26, 33), at(box(2, 5, 1, metal), 272, 31, 33));
  g.add(at(cyl(4, 3.4, 7, std('#2a6db0'), 10), 283, 26, 37));
  // estante de produtos: galões, frascos, flanelas dobradas
  g.add(at(box(46, 44, 3, metal), 350, 22, 26));
  for (const y of [4, 18, 32]) g.add(at(box(46, 1.5, 14, metal), 350, y, 33));
  const prod = ['#e7d35a', '#2a6db0', '#c23a2e', '#3f8a44', '#f6f1e4'];
  for (let i = 0; i < 12; i++) g.add(at(box(5, 8 + (i % 3), 5, std(prod[i % 5], { roughness: 0.5 })), 332 + (i % 6) * 7, (i < 6 ? 9 : 23) + (i % 3) * 0.5, 33));
  for (let i = 0; i < 4; i++) g.add(at(box(8, 2, 7, std(['#c23a2e', '#f6d77a', '#2a6db0', '#f6f1e4'][i])), 334 + i * 10, 35, 33));
  // varal de flanelas e o carretel da mangueira no muro do fundo
  for (const x of [440, 560]) g.add(at(box(2, 40, 2, metal), x, 20, 32));
  g.add(at(box(120, 0.6, 0.6, std('#ddd')), 500, 38, 32));
  ['#c23a2e', '#f6d77a', '#2a6db0', '#f6f1e4', '#c23a2e', '#3f8a44'].forEach((c, i) => g.add(at(box(9, 11, 0.6, std(c, { roughness: 1 })), 454 + i * 18, 32, 32)));
  const reel = cyl(9, 9, 5, std('#2f6aa3'), 16); reel.rotation.x = Math.PI / 2; reel.position.set(615, 14, 31); g.add(reel, at(box(4, 14, 4, metal), 615, 7, 31));
  // vasos de planta no muro lateral e o relógio de ponto do avô
  for (const [z, s] of [[240, 1], [300, 1.2], [380, 0.9]]) {
    g.add(at(cyl(6 * s, 5 * s, 9 * s, std('#a0522d'), 12), 34, 4.5 * s, z));
    for (let k = 0; k < 5; k++) { const l = new THREE.Mesh(new THREE.ConeGeometry(2.5 * s, 14 * s, 4), std('#3f7a44')); l.position.set(34 + Math.cos(k * 1.3) * 2, 15 * s, z + Math.sin(k * 1.3) * 2); l.rotation.z = Math.cos(k) * 0.35; g.add(l); }
  }
  g.add(at(cyl(7, 7, 1.5, std('#f6f1e4'), 16), 26, 60, 150).rotateZ(Math.PI / 2));
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}

// ---------- escritório (guarita no canto do pátio) ----------
export function buildOffice(o) {
  const g = new THREE.Group();
  const wall = std('#e9e0c8', { roughness: 0.9 });
  g.add(at(box(o.w, 80, o.d, wall), o.x + o.w / 2, 40, o.y + o.d / 2));
  g.add(at(box(o.w + 12, 6, o.d + 12, std('#8a8f93', { metalness: 0.3 })), o.x + o.w / 2, 83, o.y + o.d / 2));
  const glassM = new THREE.MeshStandardMaterial({ color: '#2b3a44', emissive: '#000' });
  const win = at(box(60, 26, 2, glassM), o.x + o.w / 2 + 20, 50, o.y + o.d + 1);
  const win2 = at(box(2, 26, 40, glassM), o.x + o.w + 1, 50, o.y + o.d / 2);
  g.add(win, win2, at(box(26, 54, 2, std('#6b4a2e')), o.x + 26, 27, o.y + o.d + 1));
  const plate = at(box(56, 12, 1, std('#2f6aa3')), o.x + o.w / 2 + 20, 72, o.y + o.d + 1.5);
  g.add(plate);
  const light = new THREE.PointLight('#ffd58a', 0, 220, 1.5);
  light.position.set(o.x + o.w / 2 + 20, 50, o.y + o.d + 30);
  g.add(light);
  return { group: g, setLit(k) { glassM.emissive.setRGB(1 * k, 0.8 * k, 0.45 * k); light.intensity = k * 1.8; } };
}
