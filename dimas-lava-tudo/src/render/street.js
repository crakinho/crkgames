// Rua de bairro: asfalto gasto, calçada de pedra portuguesa, meio-fio, postes com fiação,
// casas vizinhas viradas pra rua, Naldo's Bar, orelhão, ponto de ônibus e gente passando.
import * as THREE from 'three';
import { procedural, tiled } from './textures.js';
import { buildPerson } from './models.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function flat(scene, w, h, mat, x, z, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
  scene.add(m); return m;
}
const rep = (tex, w, h, t) => { const c = tex.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(w / t, h / t); c.needsUpdate = true; return c; };

export function buildStreet(scene, level, mats) {
  const W = level.world.w, H = level.world.h, rd = level.road, SPAN = W + 2600, CX = W / 2;

  // asfalto, faixa amarela apagada, faixa de pedestre na frente do portão
  const asphalt = procedural('asphalt');
  flat(scene, SPAN, rd.w, new THREE.MeshStandardMaterial({ map: rep(asphalt, SPAN, rd.w, 200), roughness: 0.95 }), CX, rd.y, 0.15);
  const yellow = new THREE.MeshBasicMaterial({ color: '#b89a3a', transparent: true, opacity: 0.7 });
  for (let x = -1200; x < W + 1200; x += 70) flat(scene, 34, 2.5, yellow, x, rd.y, 0.2);
  const white = new THREE.MeshBasicMaterial({ color: '#e9e6de', transparent: true, opacity: 0.75 });
  for (let i = 0; i < 6; i++) flat(scene, 10, rd.w - 10, white, 520 + i * 18, rd.y, 0.21);

  // calçadas de pedra portuguesa + meio-fio
  const calcada = procedural('calcada');
  for (const [a, b] of [rd.walkNear, rd.walkFar]) {
    flat(scene, SPAN, b - a, new THREE.MeshStandardMaterial({ map: rep(calcada, SPAN, b - a, 90), roughness: 0.9 }), CX, (a + b) / 2, 0.32);
  }
  const curbM = std('#a8a294');
  scene.add(box(SPAN, 5, 4, curbM, CX, 2.5, rd.walkNear[1]), box(SPAN, 5, 4, curbM, CX, 2.5, rd.walkFar[0]));
  // rampa de concreto do portão até a calçada
  flat(scene, 160, rd.walkNear[0] - H, new THREE.MeshStandardMaterial({ map: tiled(mats.chao, 160, 80), roughness: 0.95 }), rd.gateX, H + (rd.walkNear[0] - H) / 2, 0.35);

  // ---------- do outro lado da rua: praça e um quarteirão de comércio ----------
  const pr = level.praca, farY = rd.walkFar[1];
  if (pr) {
    const pedra = procedural('calcada');
    flat(scene, pr.w, pr.h, new THREE.MeshStandardMaterial({ map: rep(pedra, pr.w, pr.h, 90), roughness: 0.9 }), pr.x + pr.w / 2, pr.y + pr.h / 2, 0.3);
    const grassM = std('#7aa84a', { roughness: 1 });
    // canteiros de grama com meio-fio
    for (const [gx, gz] of [[0.25, 0.27], [0.75, 0.27], [0.25, 0.75], [0.75, 0.75]]) {
      const cx = pr.x + pr.w * gx, cz = pr.y + pr.h * gz;
      scene.add(box(pr.w * 0.36, 3, pr.h * 0.34, grassM, cx, 1.5, cz));
      scene.add(box(pr.w * 0.36 + 6, 5, 3, curbM, cx, 2.5, cz - pr.h * 0.17 - 2), box(pr.w * 0.36 + 6, 5, 3, curbM, cx, 2.5, cz + pr.h * 0.17 + 2));
    }
    // coreto no meio (praça de interior: todo mundo tem um)
    const pcx = pr.x + pr.w / 2, pcz = pr.y + pr.h / 2, white = std('#ece6d8'), telha = std('#b5653b', { roughness: 0.9 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(46, 48, 8, 8), white); base.position.set(pcx, 4, pcz); base.castShadow = true; scene.add(base);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; scene.add(box(3, 48, 3, white, pcx + Math.cos(a) * 40, 32, pcz + Math.sin(a) * 40)); }
    const cone = new THREE.Mesh(new THREE.ConeGeometry(56, 26, 8), telha); cone.position.set(pcx, 69, pcz); cone.castShadow = true; scene.add(cone);
    // bancos de praça virados pro coreto
    const wood = std('#7a5232'), ferro = std('#2f3335');
    for (const [bx, bz, ry] of [[-110, 0, Math.PI / 2], [110, 0, -Math.PI / 2], [0, -105, 0], [0, 105, Math.PI]]) {
      const b = new THREE.Group(); b.add(box(44, 3, 12, wood, 0, 12, 0), box(44, 10, 2, wood, 0, 20, -6), box(3, 12, 10, ferro, -18, 6, 0), box(3, 12, 10, ferro, 18, 6, 0));
      b.position.set(pcx + bx, 0, pcz + bz); b.rotation.y = ry; b.traverse((m) => { if (m.isMesh) m.castShadow = true; }); scene.add(b);
    }
    // banca de jornal na esquina da praça
    const banca = std('#2f6aa3'); scene.add(box(50, 46, 34, banca, pr.x + pr.w - 40, 23, farY + 30), box(60, 4, 42, std('#e2b63a'), pr.x + pr.w - 40, 48, farY + 30));
  }
  // prédios baixos de comércio de frente pra rua (fora da praça)
  const lojas = ['#f2b8b0', '#bfe6dc', '#f6e08a', '#efe3cc', '#a8c0e8', '#e8958a', '#8fd8b8', '#f7efdc'];
  const toldos = ['#d06a5e', '#2a55b8', '#2f8f78', '#e8c04a'];
  let lx = -900, li = 0;
  while (lx < W + 900) {
    const w = 150 + ((li * 53) % 70), x0 = lx;
    lx += w + 8; li++;
    if (pr && x0 + w > pr.x - 20 && x0 < pr.x + pr.w + 20) continue;
    const h = 46 + ((li * 37) % 3) * 14, cz = farY + 12 + 75; // baixos: ficam entre a câmera e o pátio, não podem tampar
    const wall = new THREE.MeshStandardMaterial({ map: tiled(mats.reboco, w, h), color: lojas[li % lojas.length], roughness: 0.95 });
    scene.add(box(w, h, 150, wall, x0 + w / 2, h / 2, cz));
    // laje e platibanda: é o que a câmera vê; letreiro deitado com a cor do toldo
    scene.add(box(w + 4, 6, 154, std('#cfc4ac'), x0 + w / 2, h + 3, cz));
    scene.add(box(w * 0.7, 3, 40, std(toldos[li % toldos.length]), x0 + w / 2, h + 7, cz - 30));
    scene.add(box(w * 0.5, 4, 10, std('#fffaf0'), x0 + w / 2, h + 8, cz - 30));
    scene.add(box(w * 0.7, Math.min(40, h - 8), 2, std('#3a3a3a', { roughness: 0.5 }), x0 + w / 2, 22, farY + 11));          // porta de aço
    const tol = box(w * 0.86, 3, 26, std(toldos[li % toldos.length]), x0 + w / 2, Math.min(50, h - 4), farY + 2); tol.rotation.x = -0.25; scene.add(tol);
    if (h > 70) for (const k of [0.3, 0.7]) scene.add(box(34, 24, 2, std("#2b3a44", { roughness: 0.2 }), x0 + w * k, h - 30, farY + 11));
  }

  // casas vizinhas (fachada pra rua), muro baixo e portãozinho
  const roofM = std('#b5653b', { roughness: 0.9 });
  const glass = std('#2b3a44', { roughness: 0.2, metalness: 0.3 });
  const iron = std('#3d4447', { roughness: 0.6, metalness: 0.4 });
  for (const h of level.houses) {
    const front = rd.walkNear[0] - 30, depth = 150, cx = h.x + h.w / 2, cz = front - depth / 2;
    const wall = new THREE.MeshStandardMaterial({ map: tiled(mats.reboco, h.w, 90), color: h.color, roughness: 0.95 });
    scene.add(box(h.w, 90, depth, wall, cx, 45, cz));
    const roof = box(h.w + 14, 8, depth + 16, roofM, cx, 94, cz); roof.rotation.x = 0.06; scene.add(roof);
    scene.add(box(26, 50, 2, std('#6b4a2e'), cx - h.w * 0.22, 25, front + 1));      // porta
    scene.add(box(40, 26, 2, glass, cx + h.w * 0.18, 52, front + 1));               // janela
    scene.add(box(44, 3, 3, iron, cx + h.w * 0.18, 66, front + 2));                 // grade
    scene.add(box(h.w, 34, 8, wall, cx, 17, rd.walkNear[0] - 6));                   // muro
  }

  // casa do Dimas (2ª casa): janela que acende à noite + lâmpada da varanda
  const dh = level.houses[1], dFront = rd.walkNear[0] - 30;
  const homeWinM = new THREE.MeshStandardMaterial({ color: '#2b3a44', emissive: '#000' });
  scene.add(box(40, 26, 3, homeWinM, dh.x + dh.w / 2 + dh.w * 0.18, 52, dFront + 2));
  const porch = new THREE.PointLight('#ffcf8a', 0, 200, 1.6); porch.position.set(dh.x + dh.w * 0.28, 70, dFront + 30); scene.add(porch);
  scene.add(box(6, 6, 6, new THREE.MeshBasicMaterial({ color: '#fff1c9' }), dh.x + dh.w * 0.28, 66, dFront + 6));

  // Naldo's Bar: fachada pra rua, toldo listrado, mesas na calçada
  const bar = level.bar, bfront = rd.walkNear[0] - 30, bcz = bfront - bar.d / 2;
  scene.add(box(bar.w, 100, bar.d, new THREE.MeshStandardMaterial({ map: tiled(mats.reboco, bar.w, 100), color: '#e8d9a8', roughness: 0.95 }), bar.x, 50, bcz));
  scene.add(box(bar.w + 10, 6, bar.d + 10, std('#8a8f93', { metalness: 0.3 }), bar.x, 103, bcz));
  const door = box(100, 70, 2, std('#2a2420'), bar.x - 40, 35, bfront + 1);
  door.material = new THREE.MeshStandardMaterial({ color: '#2a2420', emissive: '#000' });
  scene.add(door);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(190, 44), new THREE.MeshStandardMaterial({ map: procedural('sign', { text: "NALDO'S BAR", sub: 'CERVEJA GELADA · SINUCA' }), transparent: true }));
  sign.position.set(bar.x, 84, bfront + 1.5); scene.add(sign);
  for (let i = 0; i < 8; i++) {
    const t = box(bar.w / 8, 3, 34, std(i % 2 ? '#f2efe8' : '#b8352b'), bar.x - bar.w / 2 + bar.w / 16 + (i * bar.w) / 8, 62, bfront + 16);
    t.rotation.x = 0.35; scene.add(t);
  }
  const plastic = std('#e2b63a', { roughness: 0.6 });
  for (const dx of [-60, 30, 90]) scene.add(box(30, 3, 30, plastic, bar.x + dx, 26, rd.walkNear[0] + 18), box(3, 26, 3, plastic, bar.x + dx, 13, rd.walkNear[0] + 18));
  // neon "BAR" vermelho piscando
  const neonM = new THREE.MeshBasicMaterial({ color: '#ff3b4a' });
  const neon = new THREE.Group();
  for (const [x, w] of [[-34, 4], [-26, 12], [-14, 4], [-4, 4], [4, 12], [16, 4], [28, 4], [36, 12]]) neon.add(box(w, 4, 2, neonM, x, 0, 0));
  neon.add(box(4, 26, 2, neonM, -36, -11, 0), box(4, 26, 2, neonM, -2, -11, 0), box(4, 26, 2, neonM, 26, -11, 0), box(4, 12, 2, neonM, 46, -4, 0));
  neon.position.set(bar.x + 60, 82, bfront + 3); neon.scale.set(0.8, 0.8, 1);
  scene.add(neon);
  const neonL = new THREE.PointLight('#ff3b4a', 1.2, 260, 1.6); neonL.position.set(bar.x + 60, 70, bfront + 30); scene.add(neonL);
  let neonT = 0;
  const lamp = new THREE.PointLight('#ffc477', 0, 380, 1.4);
  lamp.position.set(bar.x - 30, 80, bfront + 40); scene.add(lamp);

  // postes com fiação, orelhão, ponto de ônibus, lixeiras
  const poleM = std('#9a968c'), wireM = new THREE.LineBasicMaterial({ color: '#151515' });
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.5, '#ffffff66'); r.addColorStop(1, '#fff0');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const tops = level.poles.map((x) => {
    scene.add(box(7, 300, 7, poleM, x, 150, rd.walkFar[0] + 10), box(70, 5, 5, poleM, x, 285, rd.walkFar[0] + 10));
    const l = new THREE.PointLight('#ffc77a', 0, 420, 1.2); l.position.set(x, 170, rd.walkFar[0] - 30); scene.add(l);
    // poça de luz no chão (aditiva) + lâmpada
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshBasicMaterial({ color: '#ffb35a', map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.6, rd.walkFar[0] - 30); scene.add(pool);
    const bulb = box(10, 5, 10, new THREE.MeshBasicMaterial({ color: '#5a5040' }), x - 28, 280, rd.walkFar[0] + 10); scene.add(bulb);
    return { x, l, pool, bulb };
  });
  for (const dz of [-22, 0, 22]) {
    for (let i = 0; i < tops.length - 1; i++) {
      const a = new THREE.Vector3(tops[i].x, 285, rd.walkFar[0] + 10 + dz), b = new THREE.Vector3(tops[i + 1].x, 285, rd.walkFar[0] + 10 + dz);
      const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t, 285 - Math.sin(Math.PI * t) * 22, a.z)); }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    }
  }
  const [ox, oz] = level.street.orelhao;
  const shell = new THREE.Mesh(new THREE.SphereGeometry(18, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), std('#e07a2a', { side: THREE.DoubleSide }));
  shell.scale.set(1, 1.3, 1); shell.rotation.x = -0.5; shell.position.set(ox, 60, oz);
  scene.add(box(4, 60, 4, std('#2f6aa3'), ox, 30, oz - 6), shell);
  const [bx, bz] = level.street.busStop;
  scene.add(box(4, 80, 4, iron, bx - 40, 40, bz + 8), box(4, 80, 4, iron, bx + 40, 40, bz + 8), box(96, 4, 30, std('#cfd6d9', { transparent: true, opacity: 0.6 }), bx, 82, bz + 2), box(80, 3, 12, std('#7a4a2a'), bx, 22, bz + 6));
  for (const [tx, tz] of level.street.trash) scene.add(box(14, 22, 14, std('#3f7a44'), tx, 11, tz));

  // pedestres andando pelas calçadas
  const walkers = level.walkers.map((w, i) => {
    const p = buildPerson({ shirt: w.shirt, cap: i % 2 ? null : '#2f6aa3', hair: i % 2 ? '#2a1d14' : null, mustache: i % 3 === 0, seed: i + 4, skin: ['#f1c7a0', '#c68a5a', '#6e4a32', '#e0ac7e', '#9c6640'][i % 5] });
    scene.add(p);
    return { ...w, g: p, t: i };
  });
  function update(dt, night, late = 0) {
    neonT += dt;
    const on = Math.sin(neonT * 3) > -0.6 || Math.sin(neonT * 17) > 0.9;
    neonM.color.set(on ? '#ff3b4a' : '#5a1a1e');
    neonL.intensity = on ? 0.6 + Math.max(night, late) * 2.4 : 0.1;
    for (const w of walkers) {
      w.x += w.dir * w.speed * dt; w.t += dt;
      if (w.x > W + 900) w.dir = -1; if (w.x < -900) w.dir = 1;
      w.g.position.set(w.x, 0, w.y);
      w.g.rotation.y = w.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      w.g.userData.update(w.t); w.g.userData.walk(1, w.t);
      w.g.visible = night < 0.6;
    }
    lamp.intensity = night * 3.2;
    homeWinM.emissive.setRGB(night, night * 0.78, night * 0.4);
    porch.intensity = night * 1.6;
    door.material.emissive.set(night > 0.5 ? '#6b4a1e' : '#000');
    for (const t of tops) {
      const k = Math.max(night, late > 0.8 ? (late - 0.8) * 5 : 0);
      t.l.intensity = k * 3.2;
      t.pool.material.opacity = k * 0.55;
      t.bulb.material.color.set(k > 0.3 ? '#fff1c9' : '#5a5040');
    }
  }
  return { update };
}
