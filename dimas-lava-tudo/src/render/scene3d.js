// Cena isométrica (Three.js). Lê o estado da simulação e desenha. Não decide regra.
// Mundo 2D da simulação (x, y) → 3D (x, altura, y).
import * as THREE from 'three';
import { stylize, B4 } from './stylize.js';
import { buildBeachChair, buildCharacter, CAST as CAST3 } from './characters.js';
import { events } from '../core/events.js';
import { procedural, tiled, normalTex } from './textures.js';
import { buildCar, buildProps, buildProp, buildRamp, rampHeightAt, buildPerson, buildObstacle, setHeadlights, buildOffice, buildDecor } from './models.js';
import { buildBarInterior } from './barInterior.js';
import { buildOfficeInterior } from './officeInterior.js';
import { buildStreet } from './street.js';
import { createPixelPass } from './pixel.js';

export function createScene3D(canvas, level, mats, T) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 3)); // saída na densidade real: o navegador não borra
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = B4 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; // estilo B: sombra de borda dura
  let gfx0 = 'C'; try { gfx0 = localStorage.getItem('gfx') || 'C'; } catch { /* sem storage */ }
  if (B4) gfx0 = 'E';
  const pixel = createPixelPass(renderer, gfx0);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(B4 ? '#bfe6dc' : '#7fb8e0');
  scene.fog = new THREE.Fog('#9cc7e4', 2400, 4200);

  // câmera isométrica
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  // câmera de cinema (perspectiva, na altura dos olhos) usada só na intro
  const cineCam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 2, 6000); cineCam.userData.on = false;
  addEventListener('resize', () => { cineCam.aspect = innerWidth / innerHeight; cineCam.updateProjectionMatrix(); });
  const OFFSET = new THREE.Vector3(700, 700, 700);
  const focus = new THREE.Vector3(level.world.w / 2, 0, level.world.h / 2);

  let zoomK = 1, zoomTarget = null, zoomWant = 1, camYaw = 0, camYawWant = 0;
  const OFF2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    applyZoom();
  }
  function applyZoom() {
    const a = innerWidth / innerHeight;
    let hw, hh;
    if (a >= 1) { hh = T.halfLandscape; hw = hh * a; } else { hw = T.halfPortrait; hh = hw / a; }
    hw *= zoomK; hh *= zoomK;
    Object.assign(cam, { left: -hw, right: hw, top: hh, bottom: -hh });
    cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  // luz de fim de tarde nublado
  // estilo B: menos luz ambiente = sombra mais escura e desenhada
  scene.add(new THREE.HemisphereLight(B4 ? '#cfe6ff' : '#b5dcff', B4 ? '#6a5a7a' : '#7a5a70', B4 ? 0.7 : 1.2));
  const sun = new THREE.DirectionalLight('#ffcf94', 2.0);
  sun.position.set(-200, 700, -100);
  sun.target.position.set(level.world.w / 2, 0, level.world.h / 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(B4 ? 4096 : 2048, B4 ? 4096 : 2048);
  Object.assign(sun.shadow.camera, { left: -800, right: 800, top: 800, bottom: -800, near: 10, far: 2000 });
  sun.shadow.bias = B4 ? -0.0015 : -0.0005; sun.shadow.normalBias = B4 ? 2.2 : 0; // sem isso o muro fica listrado (acne de sombra)
  scene.add(sun, sun.target);
  const SUN_D = new THREE.Vector3(Math.sin(-0.3) * 900, 260 + Math.cos(-0.3) * 560, -420).normalize();
  const SUN_R = new THREE.Vector3().crossVectors(SUN_D, new THREE.Vector3(0, 1, 0)).normalize(), SUN_U = new THREE.Vector3().crossVectors(SUN_R, SUN_D).normalize();
  const SHADOW_HALF = 800;
  function snapSun(at) {
    const tex = (2 * SHADOW_HALF) / sun.shadow.mapSize.x;
    const r = Math.round(at.dot(SUN_R) / tex) * tex, u = Math.round(at.dot(SUN_U) / tex) * tex, d = at.dot(SUN_D);
    const c = new THREE.Vector3().addScaledVector(SUN_R, r).addScaledVector(SUN_U, u).addScaledVector(SUN_D, d);
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN_D, 1000);
    sun.target.updateMatrixWorld();
  }
  snapSun(focus);

  const W = level.world.w, H = level.world.h;
  const flat = (w, h, mat, x, z, y = 0.5) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
    scene.add(m); return m;
  };

  // chão (com sobra fora do muro, vira calçada)
  // terreno: gramado em volta, estrada de terra até o portão
  // cidade: em volta é chão batido/cimento de terreno, não gramado (grama só na praça)
  flat(W + 2400, H + 2400, new THREE.MeshStandardMaterial({ map: tiled(mats.chao, W + 2400, H + 2400), color: '#a49c8e', roughness: 1 }), W / 2, H / 2, 0);
  const rd = level.road;
  const dirtMat = (w, h) => new THREE.MeshStandardMaterial({ map: tiled(mats.terra, w, h), roughness: 1 });
  const street = buildStreet(scene, level, mats);
  const office = buildOffice(level.office);
  scene.add(office.group);
  // lâmpada fluorescente no muro, sobre as rampas (pisca de vez em quando)
  const tubeM = new THREE.MeshBasicMaterial({ color: '#eaf4ff' });
  const tube = new THREE.Mesh(new THREE.BoxGeometry(80, 4, 4), tubeM); tube.position.set(750, 128, 28); scene.add(tube);
  const tubeBox = new THREE.Mesh(new THREE.BoxGeometry(90, 3, 8), new THREE.MeshStandardMaterial({ color: '#9aa0a4' })); tubeBox.position.set(750, 131, 28); scene.add(tubeBox);
  const tubeL = new THREE.PointLight('#dff0ff', 0.5, 420, 1.3); tubeL.position.set(750, 120, 70); scene.add(tubeL);
  let flick = 0;
  // árvores simples
  const trunkM = new THREE.MeshStandardMaterial({ color: '#5a4330', roughness: 1 });
  const leafMs = (B4 ? ['#5aa86a', '#3f8a5a', '#8cc06a'] : ['#4f6e33', '#5d7d3a', '#466530']).map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
  level.trees.forEach(([x, z], i) => {
    const hgt = 70 + (i * 37) % 50;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(6, 9, hgt, 7), trunkM);
    t.position.set(x, hgt / 2, z); t.castShadow = true;
    // copa em 4 bolotas (mangueira/oiti), não uma bola só
    const R0 = 30 + (i * 13) % 16;
    for (const [dx, dy, dz, k, j] of [[0, 18, 0, 1, 0], [-0.55, 6, 0.3, 0.72, 1], [0.55, 9, -0.25, 0.75, 2], [0.1, 34, 0.1, 0.62, 1]]) {
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(R0 * k, 1), leafMs[(i + j) % 3]);
      c.position.set(x + dx * R0, hgt + dy, z + dz * R0); c.scale.y = 0.88; c.castShadow = true; scene.add(c);
    }
    scene.add(t);
  });
  { const mp = tiled(mats.chao, W, H); flat(W, H, new THREE.MeshStandardMaterial({ map: mp, normalMap: normalTex('chao', mp), normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.9 }), W / 2, H / 2, 0.3); }

  // estilo B: detalhes pintados no chão do pátio (faixa amarela, ralos, poças)
  if (B4) {
    const tinta = new THREE.MeshStandardMaterial({ color: '#e8c04a', roughness: 0.8 });
    const ralo = new THREE.MeshStandardMaterial({ color: '#3f4a62', roughness: 0.6 });
    const poca = new THREE.MeshStandardMaterial({ color: '#6fa8c0', roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.7 });
    for (const b of level.bays.filter((x) => !x.lockedBy)) {
      flat(b.w + 30, 5, tinta, b.x + b.w / 2, b.y - 6, 0.5); flat(b.w + 30, 5, tinta, b.x + b.w / 2, b.y + b.h + 6, 0.5);
      const r = new THREE.Mesh(new THREE.BoxGeometry(34, 1, 12), ralo); r.position.set(b.x - 24, 0.6, b.y + b.h / 2); scene.add(r);
      const pc = new THREE.Mesh(new THREE.CircleGeometry(1, 24), poca); pc.rotation.x = -Math.PI / 2; pc.scale.set(30, 14, 1); pc.position.set(b.x - 50, 0.55, b.y + b.h / 2 + 18); scene.add(pc);
    }
    // faixas de vaga da fila
    for (const q of level.queueSlots || []) { const x = q.x ?? q[0], z = q.y ?? q[1]; flat(4, 70, tinta, x - 36, z, 0.5); flat(4, 70, tinta, x + 36, z, 0.5); }
  }

  // muros e pilares
  for (const w of level.walls) {
    const h = w.height;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w.w, h, w.h),
      new THREE.MeshStandardMaterial({ map: tiled(mats.reboco, Math.max(w.w, w.h), h), color: B4 ? '#d98a78' : '#ffd98a', roughness: 0.95 }),
    );
    m.position.set(w.x + w.w / 2, h / 2, w.y + w.h / 2);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  // objetos do pátio: trocam a cada dia (setObstacles)
  const obstacles = new THREE.Group(); scene.add(obstacles);
  scene.add(buildDecor());
  const setObstacles = (list) => { obstacles.clear(); for (const p of list) obstacles.add(buildObstacle(p)); };
  setObstacles(level.pillars);

  // placa pintada no muro
  const s = level.sign;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshStandardMaterial({
    map: procedural('sign', s), transparent: true, roughness: 0.9,
  }));
  sign.position.set(s.x, s.y, 24.6);
  scene.add(sign);
  // terreno comprado: a placa muda
  const setOwned = (on) => { if (!on || sign.userData.owned) return; sign.userData.owned = true; sign.material.map = procedural('sign', { ...s, sub: 'TERRENO PRÓPRIO · DESDE 1987' }); sign.material.needsUpdate = true; };

  // vagas de fila
  const slotMat = new THREE.MeshStandardMaterial({ map: procedural('slot'), transparent: true, depthWrite: false });
  const slotMeshes = level.queueSlots.map((q) => {
    const m = flat(74, 136, slotMat, q.x, q.y, 0.8);
    m.rotation.z = -(q.angle + Math.PI / 2);
    return m;
  });


  // boxes (piso de azulejo + luz de guia)
  const glow = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  const bayMeshes = level.bays.map((b) => {
    const floor = flat(b.w, b.h, new THREE.MeshStandardMaterial({ map: tiled(mats.azulejo, b.w, b.h), roughness: 0.35 }), b.x + b.w / 2, b.y + b.h / 2, 0.6);
    const hl = flat(b.w, b.h, glow('#f2c230'), b.x + b.w / 2, b.y + b.h / 2, 1.2);
    const ramp = buildRamp(b, level.ramp);
    scene.add(ramp);
    for (const m of [floor, hl, ramp]) m.userData.ground = true; // rampa nunca some no minigame de perto
    return { floor, hl, ramp };
  });
  const e = level.exit.highlight;
  const exitHl = flat(e.w, e.h, glow('#f2c230'), e.x + e.w / 2, e.y + e.h / 2, 1.2);

  // setas de guia (dia 1)
  const arrowMat = new THREE.MeshBasicMaterial({ map: procedural('arrow'), transparent: true, depthWrite: false });
  const guides = {};
  for (const [name, pts] of Object.entries(level.guides)) {
    const grp = new THREE.Group();
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
      for (let d = 20; d < len; d += 60) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), arrowMat);
        m.rotation.x = -Math.PI / 2; m.rotation.z = -ang;
        m.position.set(ax + Math.cos(ang) * d, 1.6, az + Math.sin(ang) * d);
        grp.add(m);
      }
    }
    grp.visible = false;
    scene.add(grp);
    guides[name] = grp;
  }

  // anel de seleção
  const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.12, 48), new THREE.MeshBasicMaterial({ color: '#f2c230', transparent: true, opacity: 0.9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);

  const { leaves } = buildProps(scene, level);
  let gateOpen = 0, gateWas = false, gateHours = false; // expediente: portão aberto o dia todo
  events.on('gate:closed', () => { gateHours = false; });
  const dimas = buildPerson({ look: { ...CAST3.dimas, pose: 'stand', seed: 2 } }); // Osmazin
  dimas.position.set(level.dimas.x, 0, level.dimas.y);
  dimas.rotation.y = Math.PI * 0.75;
  // Vô Dimas, aposentado, na cadeira de praia ao lado do portão: palpita o dia inteiro
  const avo = buildCharacter({ ...CAST3.avo, pose: 'sit', seed: 3 });
  avo.position.set(490, 0, 612); avo.rotation.y = Math.PI * 0.85; avo.scale.multiplyScalar(0.55); scene.add(avo);
  let cineTgt = null, cineFace = null; const cineLamp = new THREE.PointLight('#ffb35a', 0, 260, 1.4); cineLamp.position.set(level.office.x + level.office.w / 2, 70, level.office.y + level.office.d + 30); scene.add(cineLamp);
  // cadeira de praia de alumínio debaixo do Vô (filha dele: senta certinho e some junto quando ele vai pro bar)
  avo.add(buildBeachChair());
  scene.add(dimas);
  const propObjs = new Map();
  function syncProps(props) {
    for (const p of props) {
      let o = propObjs.get(p.id);
      if (!o) { o = buildProp(p); scene.add(o); propObjs.set(p.id, o); }
      o.position.set(p.x, 0, p.y);
      o.rotation.y = -p.rot;
      o.children[0].rotation.x = p.fall * 1.45;
      o.children[0].position.y = p.fall * 8;
      if (o.userData.legs) {
        const up = p.flee > 0;
        o.userData.legs.visible = up;
        o.userData.body.position.y = up ? 20 : 10;
        o.userData.head.position.y = up ? 26 : 10;
        o.userData.body.scale.y = up ? 0.8 : 0.7 + Math.sin(performance.now() / 600) * 0.03;
      }
    }
  }

  // carros
  const carObjs = new Map();
  function syncCars(cars, defs) {
    const alive = new Set(cars.map((c) => c.uid));
    for (const [uid, o] of carObjs) if (!alive.has(uid)) { scene.remove(o.group); carObjs.delete(uid); }
    for (const c of cars) {
      if (!carObjs.has(c.uid)) {
        const o = buildCar(c, defs.find((d) => d.id === c.id)?.model);
        scene.add(o.group);
        carObjs.set(c.uid, o);
      }
    }
  }

  // ---------- frame ----------
  const sunCol = new THREE.Color(), COOL = new THREE.Color('#bcd4ff'), WARM = new THREE.Color('#ff8a3a'), HEMI_WARM = new THREE.Color('#ffc9a0'), SKY_WARM = new THREE.Color('#f2a66b');
  let follow = true;
  const YARD_C = { x: 560, y: 330 };
  let gradeT = 0.3;
  const C = (h) => new THREE.Color(h);
  const GRADES = [ // [pos do dia, sombra, luz, névoa]
    [0.0, C('#3c3c72'), C('#ffe2b0'), C('#c8b8d8')],
    [0.45, C('#3e4878'), C('#fff4e0'), C('#b8c8dc')],
    [0.8, C('#5a2a62'), C('#ffb878'), C('#d890a8')],
    [1.0, C('#4a2460'), C('#ff9a60'), C('#a06890')],
  ];
  if (B4) GRADES.splice(0, 4, // azulejo: sombra azul-esverdeada, luz de fim de tarde quente
    [0.0, C('#3a5a70'), C('#fff0d8'), C('#cfe8e0')], [0.45, C('#3e6274'), C('#fff6e6'), C('#cfe8e0')],
    [0.8, C('#4a4a78'), C('#ffd8b0'), C('#f0c8c0')], [1.0, C('#40406e'), C('#ffc49a'), C('#c8a8c0')]);
  const NIGHT_G = [C('#3a4a96'), C('#ffd08a'), C('#2e3468')], BAR_G = [C('#3a1f4c'), C('#ffd6a0'), C('#2a1830')];
  const gS = new THREE.Color(), gL = new THREE.Color(), gF = new THREE.Color();
  function gradeFor(t, n, bar) {
    if (bar) return B4 ? { shadow: C('#5a2414'), light: C('#ffc888'), fog: C('#1a0a06'), amt: 0.38, fogAmt: 0 } : { shadow: BAR_G[0], light: BAR_G[1], fog: BAR_G[2], amt: 0.18, fogAmt: 0 };
    let i = 0; while (i < GRADES.length - 2 && t > GRADES[i + 1][0]) i++;
    const [a0, s0, l0, f0] = GRADES[i], [a1, s1, l1, f1] = GRADES[i + 1], k = Math.max(0, Math.min(1, (t - a0) / (a1 - a0)));
    gS.copy(s0).lerp(s1, k).lerp(NIGHT_G[0], n); gL.copy(l0).lerp(l1, k).lerp(NIGHT_G[1], n); gF.copy(f0).lerp(f1, k).lerp(NIGHT_G[2], n);
    return { shadow: gS, light: gL, fog: gF, amt: 0.28, fogAmt: 0.3 };
  }
  // partículas: poeira no ar de dia (dourada contra o sol), vagalume/mosquito na luz à noite
  const motes = (() => {
    const N = 70, pos = new Float32Array(N * 3), seed = Array.from({ length: N }, () => Math.random());
    for (let i = 0; i < N; i++) { pos[i * 3] = -200 + Math.random() * 1400; pos[i * 3 + 1] = 10 + Math.random() * 150; pos[i * 3 + 2] = -100 + Math.random() * 1000; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mt = new THREE.PointsMaterial({ color: '#fff2c8', size: 1.6, transparent: true, opacity: 0.3, depthWrite: false, sizeAttenuation: false });
    const pts = new THREE.Points(geo, mt); pts.frustumCulled = false; scene.add(pts);
    return { update(dt, t, n, p) {
      for (let i = 0; i < N; i++) {
        pos[i * 3] += Math.sin(t * 0.3 + seed[i] * 20) * 4 * dt + 2 * dt;
        pos[i * 3 + 1] += Math.sin(t * (n > 0.5 ? 2 : 0.6) + seed[i] * 9) * (n > 0.5 ? 10 : 2.5) * dt; // flutua, não cai (nada de neve!)
        if (pos[i * 3 + 1] < 5) pos[i * 3 + 1] = 160; if (pos[i * 3] > 1200) pos[i * 3] = -200;
      }
      geo.attributes.position.needsUpdate = true;
      mt.color.set(n > 0.5 ? '#d8ff9a' : '#ffd8a0');
      mt.opacity = n > 0.5 ? 0.35 + Math.sin(t * 3) * 0.25 : 0.18; mt.size = n > 0.5 ? 2.4 : 1.4;
    } };
  })();
  const helpers = [], streams = [], UPV = new THREE.Vector3(0, 1, 0);
  function update({ manualPlayer = false, dayP = 0.3, driving = false, cars, defs, props, slots, selected, focus: focusCar, bays, guide, highlight, time, dt }) {
    stepRain(dt || 0.016);
    syncCars(cars, defs);
    syncProps(props);
    // portão: aberto durante todo o expediente; depois que fecha, só abre pra deixar sair o último carro
    const g = level.exit.gate, gx = g.x + g.w / 2;
    const near = gateHours || cars.some((c) => (c.state === 'arriving' || c.state === 'leaving') && Math.abs(c.x - gx) < 180 && c.y > 520 && c.y < 900);
    if (near !== gateWas) { gateWas = near; events.emit('gate:moving', { open: near }); }
    gateOpen += ((near ? 1 : 0) - gateOpen) * Math.min(1, 3 * dt);
    leaves[0].rotation.y = -gateOpen * 1.75;
    leaves[1].rotation.y = Math.PI + gateOpen * 1.75;
    // dia andando: 8h luz fria, meio-dia branca, 17h laranja e baixa
    const P = Math.max(0, Math.min(1, dayP));
    // sombra estável: o sol não anda mais durante o dia (andando, a borda da sombra "tremia" a cada frame);
    // a hora do dia aparece pela cor e pela força da luz. A caixa de sombra segue a câmera, encaixada na grade
    // de texels do mapa de sombra, então nada sai da área com sombra nem tremula quando a câmera anda.
    snapSun(focus);
    const warm = Math.max(0, (P - 0.55) / 0.45), cool = Math.max(0, 1 - P / 0.3);
    sunCol.set('#fff2dc').lerp(COOL, cool * 0.7).lerp(WARM, warm * 0.85);
    if (night < 0.05) { sun.color.copy(sunCol); sun.intensity = (1.7 + Math.sin(P * Math.PI) * 0.6) * (1 - night) * (B4 ? 1.45 : 1) * (rain.visible ? 0.45 : 1); }
    hemi.color.set('#b5dcff').lerp(HEMI_WARM, warm * 0.6);
    if (night < 0.05) scene.background.copy(dayBg).lerp(SKY_WARM, warm * 0.55);
    // fluorescente: mais forte no fim do dia, falha às vezes
    flick -= dt;
    const off = flick < 0 && Math.random() < 0.004 ? ((flick = 0.25), true) : flick > 0;
    tubeL.intensity = off ? 0.05 : 0.5 + Math.max(warm, night) * 1.8;
    tubeM.color.set(off ? '#6b7680' : '#eaf4ff');
    setHeadlights(Math.max(0, (P - 0.8) / 0.2));
    street.update(dt, night, warm);
    office.setLit(Math.max(night, warm * 0.4));
    // Osmazin de verdade: dirigindo, está dentro do carro (some); fora do volante, anda até o carro na rampa
    // (ou até a porta do escritório) e fica de olho na lavagem
    const wash = manualPlayer ? null : cars.find((c) => c.state === 'washing');
    const tgt = cineTgt ? cineTgt : wash ? { x: wash.x - 10, y: wash.y + 52 } : { x: level.office.x + level.office.w / 2, y: level.office.y + level.office.d + 24 };
    const busy = driving || (selected && Math.abs(selected.speed || 0) > 4);
    dimas.userData.update(time); avo.userData.update(time);
    avo.visible = night < 0.5; // fechou o lava-jato, o Vô vai pro bar do Naldo
    if (manualPlayer) { /* protótipo TURNO move o boneco */ } else {
    dimas.visible = !busy;
    const ddx = tgt.x - dimas.position.x, ddz = tgt.y - dimas.position.z, dd = Math.hypot(ddx, ddz);
    if (busy && selected) dimas.position.set(selected.x, 0, selected.y); // desce do carro onde parou
    else if (dd > 3) {
      const k = Math.min(1, 110 * dt / dd);
      dimas.position.x += ddx * k; dimas.position.z += ddz * k;
      dimas.rotation.y = Math.atan2(ddx, ddz);
      dimas.position.y = 0; dimas.userData.walk(1, time);
    } else {
      dimas.position.y = 0; dimas.userData.walk(0, time);
      if (cineTgt && cineFace != null) dimas.rotation.y = cineFace; else if (cineTgt) dimas.rotation.y = Math.atan2(avo.position.x - dimas.position.x, avo.position.z - dimas.position.z);
      else if (wash) dimas.rotation.y = Math.atan2(wash.x - dimas.position.x, wash.y - dimas.position.z);
    }
    }
    slotMeshes.forEach((m, i) => { m.visible = i < slots; });
    for (const c of cars) {
      const o = carObjs.get(c.uid);
      // frente sobe primeiro: altura em cada eixo
      const ax = c.length * 0.31, cs = Math.cos(c.angle), sn = Math.sin(c.angle);
      const hAt = (x, y) => Math.max(0, ...bays.filter((b) => b.open).map((b) => rampHeightAt(x, y, b, level.ramp)));
      const hf = hAt(c.x + cs * ax, c.y + sn * ax), hr = hAt(c.x - cs * ax, c.y - sn * ax);
      if (o.roll) { const lx = o.lastX ?? c.x, ly = o.lastY ?? c.y, d = Math.hypot(c.x - lx, c.y - ly); o.roll(d < 40 ? d * Math.sign(c.speed || 1) : 0, c.steer || 0); o.lastX = c.x; o.lastY = c.y; }
      o.group.position.set(c.x, (hf + hr) / 2, c.y);
      o.group.rotation.set(0, -c.angle, Math.atan2(hf - hr, ax * 2));
      // barro de verdade: quem lavou na mão deixou a máscara como ficou; ajudante lava "por fade"
      if (!c.handWashed) o.setDirt(c.state === 'washing' ? 1 - c.washT / c.washTotal : c.isClean ? 0 : 1);
      else o.setDirt(1);
      if (o.shell) { o.shell.uniforms.uTime.value = time; o.shell.tick(dt, c.state !== 'washing', c.state !== 'washing' && c.isClean && (c.quality ?? 1) >= 0.6); }
      const foam = c.inSession ? (c.foamLevel || 0) : 1;
      o.foam.visible = false; // espuma agora é pintada na lataria (dirtShell)
      if (o.foam.visible) o.foam.children.forEach((b, i) => b.scale.setScalar((0.3 + 0.8 * foam) * (0.85 + 0.2 * Math.sin(time * 5 + i))));
    }

    ring.visible = !!selected && !zoomTarget;
    if (selected) {
      const r = selected.length / 2 + 14;
      ring.scale.setScalar(r + Math.sin(time * 4) * 2);
      ring.position.set(selected.x, 1.8, selected.y);
    }

    const pulse = 0.22 + 0.14 * Math.sin(time * 4);
    bays.forEach((b, i) => {
      bayMeshes[i].floor.visible = bayMeshes[i].ramp.visible = b.open;
      // ajudante da rampa (Tião na 2ª, Juninho na 3ª): fica do lado e trabalha quando tem carro
      if (i > 0) {
        const hp = helpers[i] ??= (() => { const h = buildPerson(i === 1 ? { look: { ...CAST3.tiao, pose: 'stand', seed: 21 } } : { shirt: '#3f8a44', cap: '#c23a2e', seed: 22 }); scene.add(h); return h; })();
        hp.visible = b.open && night < 0.5;
        const c = b.car != null ? cars.find((x) => x.uid === b.car) : null, o = c && carObjs.get(c.uid);
        const st = streams[i] ??= (() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: '#dff3ff', transparent: true, opacity: 0.6, depthWrite: false })); m.userData.keep = true; m.material.userData.keep = true; scene.add(m); return m; })();
        st.visible = false;
        if (c && o && c.state === 'washing' && c.byHelper && hp.visible) {
          // o ajudante lava de verdade: espuma, jato e pano, dando a volta no carro (uma volta por etapa)
          c.handWashed = true;
          const k = Math.min(1, c.washT / c.washTotal);
          const mode = k < 0.3 ? 'foam' : k < 0.78 ? 'wash' : 'dry';
          const lap = mode === 'foam' ? k / 0.3 : mode === 'wash' ? (k - 0.3) / 0.48 : (k - 0.78) / 0.22;
          const A = c.length / 2 + 18, B = c.width / 2 + 16, per = 4 * A + 4 * B; let d = (lap % 1) * per, lx, lz;
          if (d < 2 * A) { lx = -A + d; lz = B; } else if ((d -= 2 * A) < 2 * B) { lx = A; lz = B - d; } else if ((d -= 2 * B) < 2 * A) { lx = A - d; lz = -B; } else { d -= 2 * A; lx = -A; lz = -B + d; }
          const ca = Math.cos(c.angle), sa = Math.sin(c.angle), wx = c.x + ca * lx - sa * lz, wz = c.y + sa * lx + ca * lz;
          hp.position.set(wx, 0, wz); hp.rotation.y = Math.atan2(c.x - wx, c.y - wz);
          hp.userData.update(time); hp.userData.walk(0.45, time);
          // ponto da lataria que ele está lavando (mais perto dele), subindo e descendo
          const hL = c.length / 2 - 4, hW = c.width / 2;
          const tx = Math.max(-hL, Math.min(hL, lx)), tz = Math.abs(lz) >= B - 0.5 ? Math.sign(lz) * hW : Math.max(-hW, Math.min(hW, lz));
          const ty = 12 + 16 * (0.5 + 0.5 * Math.sin(time * (mode === 'dry' ? 5 : 2.6) + i));
          const uv = o.shell?.uvOf(new THREE.Vector3(tx, ty, tz));
          if (uv) o.shell.brush(uv.u, uv.v, mode === 'dry' ? 0.1 : 0.14, mode, Math.min(1, dt * (mode === 'dry' ? 5 : 4)));
          if (mode !== 'dry') {
            // jato/espuma saindo da mão até a lataria
            const a = new THREE.Vector3(wx, 19, wz), bpt = o.group.localToWorld(new THREE.Vector3(tx, ty, tz)), dv = bpt.clone().sub(a), len = dv.length();
            st.visible = true; st.material.color.set(mode === 'foam' ? '#ffffff' : '#cfeeff'); st.scale.set(mode === 'foam' ? 2 : 1, len, mode === 'foam' ? 2 : 1);
            st.position.copy(a).addScaledVector(dv, 0.5); st.quaternion.setFromUnitVectors(UPV, dv.normalize());
          }
          hp.userData.lastCar = c.uid;
        } else {
          // terminou: o resto da lataria fica como ele deixou (limpa e seca)
          const lo = hp.userData.lastCar != null && carObjs.get(hp.userData.lastCar);
          if (lo) { lo.shell?.brush(0.5, 0.5, 2, 'wash', 1); lo.shell?.brush(0.5, 0.5, 2, 'dry', 1); } hp.userData.lastCar = null;
          hp.position.set(b.x + b.w / 2 - 10, 0, b.y + b.h + 8);
          hp.rotation.y = Math.PI; hp.userData.update(time); hp.userData.walk(0, time);
        }
      }
      bayMeshes[i].hl.material.opacity = highlight.bays.has(b.id) ? pulse : 0;
    });
    exitHl.material.opacity = highlight.exit ? pulse : 0;
    for (const [name, g] of Object.entries(guides)) g.visible = name === guide;


    // câmera segue o carro selecionado
    // sem carro selecionado, a câmera volta pro meio do pátio (nunca fica presa na rua)
    const fc = zoomTarget || selected || (mode === 'garage' && night < 0.5 ? YARD_C : null);
    const zk = zoomTarget ? zoomWant : driving ? T.driveZoom : 1;
    if (Math.abs(zk - zoomK) > 0.002) { zoomK += (zk - zoomK) * Math.min(1, 6 * dt); applyZoom(); }
    const fy = zoomTarget ? (zoomTarget.uid ? lift(zoomTarget) + 18 : 8) : 0;
    if (fc && (follow || zoomTarget)) focus.lerp(new THREE.Vector3(fc.x, fy, fc.y), Math.min(1, (zoomTarget ? 8 : driving ? 6 : T.follow) * dt));
    nightStep(dt);
    // grade de cor: manhã dourada → tarde clara → fim de tarde magenta/laranja → noite azul-arroxeada
    gradeT = P;
    motes.update(dt, time, night, P);
    camYaw += (camYawWant - camYaw) * Math.min(1, 3.2 * dt);
    cam.position.copy(focus).add(OFF2.copy(OFFSET).applyAxisAngle(UP, camYaw));
    if (hangover) cam.position.x += Math.sin(time * 1.3) * 6, cam.position.z += Math.cos(time * 0.9) * 6;
    cam.lookAt(focus);
    hideOccluders(!!zoomTarget && zoomWant < 0.3);
  }


  // tela → chão do mundo
  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function toWorld(sx, sy) {
    ray.setFromCamera(new THREE.Vector2((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1), cam);
    const p = new THREE.Vector3();
    ray.ray.intersectPlane(ground, p);
    return { x: p.x, y: p.z };
  }

  // mundo → tela (para barras e textos em DOM)
  const v = new THREE.Vector3();
  function toScreen(x, y, h = 0) {
    v.set(x, h, y).project(cineCam.userData.on ? cineCam : cam);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }

  const lift = (c) => carObjs.get(c.uid)?.group.position.y || 0;

  const zoomTo = (car, k = T.zoom) => { zoomTarget = car; zoomWant = k; };
  // gira a câmera em volta do alvo (minigames de perto: ver o outro lado do carro)
  // de perto: o que fica entre a câmera e o carro (muro, poste, árvore) some
  const hidden = new Set(), ray3 = new THREE.Raycaster();
  function hideOccluders(on) {
    for (const o of hidden) o.visible = true;
    hidden.clear();
    if (!on) return;
    const carMeshes = new Set(); for (const o of carObjs.values()) carMeshes.add(o.group);
    const dir = cam.position.clone().sub(focus).normalize();
    for (const dx of [-95, -50, 0, 50, 95]) for (const dy of [-30, -16, -4, 10, 26]) {
      // da câmera pro carro (raio de fora pra dentro acerta a face da frente do muro)
      const to = focus.clone().add(new THREE.Vector3(dx * dir.z, dy, -dx * dir.x));
      const from = to.clone().addScaledVector(dir, 1400);
      ray3.set(from, dir.clone().negate()); ray3.far = 1400 - 25;
      for (const h of ray3.intersectObjects(scene.children, true)) {
        let o = h.object; while (o.parent && o.parent !== scene) o = o.parent;
        if (carMeshes.has(o) || !o.visible || o.isLight) continue;
        if (o.userData.ground) continue;
        // o que está embaixo do carro (rampa, piso, ralo) fica: só some o que está na frente, acima da base
        if (h.point.y < focus.y - 14) continue;
        hidden.add(o);
      }
    }
    if (focus.distanceTo(tube.position) < 260) { hidden.add(tube); hidden.add(tubeBox); } // a lâmpada do muro passa na frente da câmera
    for (const o of hidden) o.visible = false;

  }
  const setYaw = (a) => { camYawWant = a + Math.PI * 2 * Math.round((camYaw - a) / (Math.PI * 2)); };
  const flipYaw = () => { camYawWant += Math.PI; };
  const yawDone = () => Math.abs(camYaw - camYawWant) < 0.03;
  const carView = (c) => carObjs.get(c.uid);
  // toque na tela → ponto na lataria (coords locais do carro) e uv da máscara
  const ray2 = new THREE.Raycaster(), ndc2 = new THREE.Vector2();
  function hitCar(c, sx, sy) {
    const o = carObjs.get(c.uid); if (!o?.shell) return null;
    ndc2.set(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1);
    ray2.setFromCamera(ndc2, cam);
    const h = ray2.intersectObject(o.shell.mesh, false)[0]; if (!h) return null;
    const p = o.shell.mesh.worldToLocal(h.point.clone());
    return o.shell.uvOf(p);
  }
  // de que lado (z local do carro) a câmera está olhando
  function viewSide(c) {
    const o = carObjs.get(c.uid); if (!o) return 1;
    const p = o.group.worldToLocal(cam.position.clone()); return p.z >= 0 ? 1 : -1;
  }
  // ponto local do carro → tela
  function localToScreen(c, x, y, z) {
    const o = carObjs.get(c.uid); const w = o.group.localToWorld(new THREE.Vector3(x, y, z)).project(cam);
    return { x: (w.x + 1) / 2 * innerWidth, y: (1 - w.y) / 2 * innerHeight };
  }
  function localToWorld(c, x, y, z) { const w = carObjs.get(c.uid).group.localToWorld(new THREE.Vector3(x, y, z)); return { x: w.x, y: w.z }; }
  // arrastar: move a câmera pelo chão e para de seguir o carro até você voltar a dirigir/selecionar
  function panBy(dx, dy) {
    const a = toWorld(innerWidth / 2, innerHeight / 2), b = toWorld(innerWidth / 2 + dx, innerHeight / 2 + dy);
    focus.x = Math.max(-300, Math.min(W + 500, focus.x - (b.x - a.x)));
    focus.z = Math.max(-200, Math.min(H + 400, focus.z - (b.y - a.y)));
    follow = false;
  }
  const setFollow = (v) => { follow = v; };

  // noite: luz cai, lâmpada do bar acende
  let night = 0, nightTarget = 0, hangover = false;
  const dayBg = scene.background.clone(), nightBg = new THREE.Color('#0e1226');
  const baseSun = sun.intensity, baseHemi = scene.children.find((c) => c.isHemisphereLight).intensity;
  const hemi = scene.children.find((c) => c.isHemisphereLight);
  function nightStep(dt) {
    if (Math.abs(night - nightTarget) < 0.001) return;
    night += (nightTarget - night) * Math.min(1, 2 * dt);
    sun.intensity = baseSun * (1 - night * 0.7); // luar: dá pra ver o pátio
    sun.color.set('#9fb4ff');
    hemi.intensity = baseHemi * (1 - night * 0.42);
    scene.background.copy(dayBg).lerp(nightBg, night);
    scene.fog.color.copy(scene.background);
  }
  const setNight = (v, now = false) => { nightTarget = v ? 1 : 0; if (now) night = nightTarget - 0.002 * Math.sign(nightTarget - night || 1); };
  // chuva: riscos caindo em volta da câmera + céu fechado
  const rainN = 900, rainPos = new Float32Array(rainN * 6);
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#a8c0e8', transparent: true, opacity: 0.55 }));
  rain.visible = false; rain.frustumCulled = false; scene.add(rain);
  for (let i = 0; i < rainN; i++) { rainPos[i * 6] = Math.random() * 1400 - 200; rainPos[i * 6 + 1] = Math.random() * 500; rainPos[i * 6 + 2] = Math.random() * 1400 - 200; }
  const setRain = (v) => { rain.visible = v; };
  function stepRain(dt) {
    if (!rain.visible) return;
    for (let i = 0; i < rainN; i++) { let y = rainPos[i * 6 + 1] - dt * 520; if (y < 0) y += 500; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 3] = rainPos[i * 6] - 4; rainPos[i * 6 + 4] = y + 22; rainPos[i * 6 + 5] = rainPos[i * 6 + 2] - 4; }
    rainGeo.attributes.position.needsUpdate = true;
  }
  const setHangover = (v) => { hangover = v; };

  // ---------- Naldo's Bar: outro ambiente (cena e câmera próprias) ----------
  const barScene = new THREE.Scene();
  barScene.background = new THREE.Color(B4 ? '#141210' : '#0d0907');
  barScene.add(new THREE.HemisphereLight('#ffe8d0', '#6a5444', 1.55));
  const inside = buildBarInterior(barScene, { x: 0, z: 0 });
  // estilo diorama (luz chapada + paleta autoral): padrão; localStorage style=pbr volta ao material realista
  let style0 = 'toon'; try { style0 = localStorage.getItem('style') || 'toon'; } catch { /* */ }
  if (style0 === 'toon') stylize(barScene);
  // só a mesa de sinuca (tampo, bordas, feltro) deixa de receber sombra; o resto do bar fica igual
  const noShadowOnTable = () => {
    barScene.updateMatrixWorld(true);
    const w = new THREE.Vector3();
    barScene.traverse((m) => {
      if (!m.isMesh) return; m.getWorldPosition(w);
      if (Math.abs(w.x - inside.pool.x) < 100 && Math.abs(w.z - inside.pool.z) < 60 && w.y > 40 && w.y < 75) m.receiveShadow = false;
    });
  };
  noShadowOnTable();
  // estilo B: luz de "janela" que projeta sombra dura (mesa, cadeiras, gente) no ladrilho
  let key = null;
  if (B4) {
    key = new THREE.DirectionalLight('#ffbe7a', 2.4); // conceito: luz âmbar forte, sombra longa
    key.position.set(inside.center.x - 380, 330, inside.center.y + 260); key.target.position.set(inside.center.x, 0, inside.center.y);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0015; key.shadow.normalBias = 1.8;
    Object.assign(key.shadow.camera, { left: -320, right: 320, top: 320, bottom: -320, near: 10, far: 1200 });
    barScene.add(key, key.target);
    { const h = barScene.children.find((c) => c.isHemisphereLight); h.intensity = 1.0; h.color.set('#ffd2a0'); h.groundColor.set('#6a3420'); }
  }
  let styleTick = 0;
  const barCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  const bc = new THREE.Vector3(inside.center.x, 0, inside.center.y);
  // bar: arrastar e zoom de leve (fora da sinuca)
  const barPan = new THREE.Vector3(); let barZoom = 1, inPool = false;
  function barPanBy(dx, dy) {
    if (inPool) return;
    const k = (barCam.right - barCam.left) / innerWidth;
    const r = new THREE.Vector3(1, 0, -1).normalize(), f = new THREE.Vector3(1, 0, 1).normalize();
    barPan.addScaledVector(r, -dx * k).addScaledVector(f, -dy * k * 1.41);
    barPan.x = Math.max(-160, Math.min(160, barPan.x)); barPan.z = Math.max(-160, Math.min(160, barPan.z));
    fitBar();
  }
  function barZoomBy(f) { if (inPool) return; barZoom = Math.max(0.72, Math.min(1.18, barZoom * f)); fitBar(); }
  function fitBar() {
    const a = innerWidth / innerHeight;
    let hw, hh;
    if (a >= 1) { hh = 280; hw = hh * a; } else { hw = 255; hh = hw / a; }
    hh *= barZoom; hw *= barZoom;
    Object.assign(barCam, { left: -hw, right: hw, top: hh, bottom: -hh });
    barCam.updateProjectionMatrix();
    const c = bc.clone().add(barPan);
    barCam.position.copy(c).add(OFFSET);
    barCam.lookAt(c);
  }
  fitBar();
  addEventListener('resize', fitBar);
  let mode = 'garage', barT = 0;
  const setMode = (m) => { mode = m; };
  // ---------- Escritório: salinha própria, mesma câmera isométrica e luz âmbar do bar ----------
  const offScene = new THREE.Scene();
  offScene.background = new THREE.Color('#141210');
  const offHemi = new THREE.HemisphereLight('#ffd2a0', '#6a3420', 0.9); offScene.add(offHemi);
  const offRoom = buildOfficeInterior(offScene);
  if (style0 === 'toon') stylize(offScene);
  { const k = new THREE.DirectionalLight('#ffbe7a', 2.2); k.position.set(offRoom.center.x - 300, 320, offRoom.center.y + 240); k.target.position.set(offRoom.center.x, 0, offRoom.center.y);
    k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0015; k.shadow.normalBias = 1.8;
    Object.assign(k.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 10, far: 1200 }); offScene.add(k, k.target); }
  const offCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  const oc = new THREE.Vector3(offRoom.center.x, 0, offRoom.center.y);
  function fitOffice() {
    const a = innerWidth / innerHeight; let hw, hh;
    if (a >= 1) { hh = 190; hw = hh * a; } else { hw = 175; hh = hw / a; }
    Object.assign(offCam, { left: -hw, right: hw, top: hh, bottom: -hh }); offCam.updateProjectionMatrix();
    offCam.position.copy(oc).add(OFFSET); offCam.lookAt(oc); offCam.updateMatrixWorld();
  }
  fitOffice(); addEventListener('resize', fitOffice);
  const ov = new THREE.Vector3();
  function officeToScreen(name) { const s = offRoom.spots[name]; ov.set(s.x, s.h, s.y).project(offCam); return { x: (ov.x + 1) / 2 * innerWidth, y: (1 - ov.y) / 2 * innerHeight }; }

  const bv = new THREE.Vector3();
  function barToScreen(name) {
    const s = inside.spots[name];
    barCam.updateMatrixWorld(); bv.set(s.x, s.h, s.y).project(barCam); // matriz em dia: ícone anda junto com a câmera arrastada
    return { x: (bv.x + 1) / 2 * innerWidth, y: (1 - bv.y) / 2 * innerHeight };
  }

  // sinuca: a câmera desce até a mesa (mesmo ângulo isométrico, mais perto) e o toque vira ponto no feltro
  const pRay = new THREE.Raycaster(), ndc = new THREE.Vector2(), feltPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -64), hit = new THREE.Vector3();
  let poolLamp = null;
  const pool = {
    ...inside.pool, scene: barScene, stylize: (o) => { if (style0 === 'toon') stylize(o); o.traverse((m) => { if (m.isMesh) m.receiveShadow = false; }); }, // bolas e taco: sem sombra de gente por cima
    focus(on) {
      inPool = on;
      if (!on) return fitBar();
      const a = innerWidth / innerHeight;
      let hw, hh;
      if (a >= 1) { hh = 92; hw = hh * a; } else { hw = 96; hh = hw / a; }
      Object.assign(barCam, { left: -hw, right: hw, top: hh, bottom: -hh });
      barCam.updateProjectionMatrix();
      const c = new THREE.Vector3(inside.pool.x, a >= 1 ? 40 : 100, inside.pool.z);
      barCam.position.copy(c).add(OFFSET); barCam.lookAt(c);
    },
    pick(cx, cy) {
      ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
      pRay.setFromCamera(ndc, barCam);
      return pRay.ray.intersectPlane(feltPlane, hit) ? { x: hit.x, z: hit.z } : null;
    },
    toScreen(x, y, z) { bv.set(x, y, z).project(barCam); return { x: (bv.x + 1) / 2 * innerWidth, y: (1 - bv.y) / 2 * innerHeight }; },
  };

  let pal0 = null; try { pal0 = localStorage.getItem('pal'); } catch { /* */ } if (pal0) pixel.setPalette(pal0);
  const gfx = { get: () => pixel.preset, set(k) { pixel.setPreset(k); try { localStorage.setItem('gfx', k); } catch { /* */ } },
    palette(n) { if (n === undefined) return pixel.palette; pixel.setPalette(n); try { n ? localStorage.setItem('pal', n) : localStorage.removeItem('pal'); } catch { /* */ } },
    focus: (r) => pixel.setFocus(r) };
  return {
    // protótipo do turno a pé: boneco do jogador, adicionar objetos e o canvas pra toques
    player: dimas, addToScene: (o) => { scene.add(o); }, canvas,
    pool, gfx,
    setGateHours: (v) => { gateHours = v; }, setObstacles,
    update, toWorld, toScreen, lift, zoomTo, setYaw, flipYaw, yawDone, carView, hitCar, viewSide, localToScreen, localToWorld, panBy, setFollow, setNight, setRain, setOwned, charAt: (n, h = 52) => { const o = n === 'avo' ? avo : dimas; cam.updateMatrixWorld(); return toScreen(o.position.x, o.position.z, h); }, placeOsmazin: (x, y) => { dimas.position.set(x, 0, y); cineTgt = { x, y }; cineFace = null; dimas.rotation.y = Math.atan2(avo.position.x - x, avo.position.z - y); }, clearCine: () => { cineTgt = null; cineLamp.intensity = 0; cineCam.userData.on = false; }, cineLamp: (on, x, y, z, i = 2.2) => { cineLamp.intensity = on ? i : 0; if (x != null) cineLamp.position.set(x, y, z); },
    cineShot: (pos, look, fov = 32) => { if (!pos) { cineCam.userData.on = false; return; } cineCam.userData.on = true; cineCam.position.set(pos[0], pos[1], pos[2]); cineCam.lookAt(look[0], look[1], look[2]); if (cineCam.fov !== fov) { cineCam.fov = fov; cineCam.updateProjectionMatrix(); } cineCam.updateMatrixWorld(); },
    headOf: (n) => { const o = n === 'avo' ? avo : dimas; const b = new THREE.Box3().setFromObject(o); return { x: o.position.x, z: o.position.z, top: b.max.y, rot: o.rotation.y }; },
    setTalking: (n, on) => { (n === 'avo' ? avo : dimas).userData.talking = on; }, faceOsmazin: (ang) => { dimas.rotation.y = ang; cineFace = ang; }, setHangover, setMode, barToScreen, barPanBy, barZoomBy, officeToScreen, setOfficeStock: (st, tr) => { offRoom.setStock(st); offRoom.setTrophies(tr || 0); },
    render(dt = 0) {
      if (mode === 'office') { barT += 1 / 60; offRoom.update(barT); if (style0 === 'toon') pixel.setGrade(gradeFor(0, 0, true)); pixel.render(offScene, offCam); }
      else if (mode === 'bar') { barT += 1 / 60; inside.wakeDog(barT); if (style0 === 'toon') pixel.setGrade(gradeFor(0, 0, true)); pixel.render(barScene, barCam); }
      else {
        // lava-jato no mesmo estilo diorama; carros e pessoas que chegam depois são convertidos a cada meio segundo
        if (style0 === 'toon' && (styleTick++ % 30 === 0)) stylize(scene);
        if (style0 === 'toon') pixel.setGrade(gradeFor(gradeT, night, false));
        pixel.render(scene, cineCam.userData.on ? cineCam : cam);
      }
    },
  };
}
