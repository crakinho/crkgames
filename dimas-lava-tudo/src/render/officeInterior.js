// Escritório do lava-jato (isométrico, mesma câmera e luz âmbar do bar). Salinha nos fundos:
// mesa com computador de tubo, telefone vermelho, quadro de cortiça com as contas, prateleira com o
// estoque de verdade (galões e latas aparecem/somem conforme o estoque), ventilador, calendário de borracharia.
import * as THREE from 'three';
import { procedural } from './textures.js';
import { standFan } from './barProps.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const basic = (color) => new THREE.MeshBasicMaterial({ color });
function box(w, h, d, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; return m;
}
function cyl(rt, rb, h, mat, x, y, z, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}
const rep = (tex, rx, ry) => { const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t; };

// textura pixel pequena (nearest) desenhada à mão
function pxTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  draw((x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); });
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildOfficeInterior(scene) {
  const g = new THREE.Group(); scene.add(g);
  const RW = 300, RD = 230;
  // piso de cimento queimado com juntas
  const piso = pxTex(32, 32, (R) => { R(0, 0, 32, 32, '#9a8e7c'); R(0, 31, 32, 1, '#7a6e5e'); R(31, 0, 1, 32, '#7a6e5e'); for (let i = 0; i < 40; i++) R((i * 13) % 31, (i * 7) % 31, 1, 1, i % 2 ? '#a89c88' : '#8a7e6c'); });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), new THREE.MeshStandardMaterial({ map: rep(piso, RW / 60, RD / 60), roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(RW / 2, 0.5, RD / 2); floor.receiveShadow = true; g.add(floor);
  // paredes: barrado verde-água pintado + reboco creme em cima, rodapé
  const barrado = std('#4fa08a'), reboco = new THREE.MeshStandardMaterial({ map: rep(procedural('reboco'), 3, 1), color: '#f0e2c8', roughness: 0.95 });
  g.add(box(RW, 60, 8, barrado, RW / 2, 30, -4), box(RW, 100, 8, reboco, RW / 2, 110, -4));
  g.add(box(8, 60, RD, barrado, -4, 30, RD / 2), box(8, 100, RD, reboco, -4, 110, RD / 2));
  g.add(box(RW, 3, 10, std('#2f6a5a'), RW / 2, 61, -4), box(10, 3, RD, std('#2f6a5a'), -4, 61, RD / 2));
  // tijolo à mostra onde o reboco caiu
  const tijolo = pxTex(16, 8, (R) => { R(0, 0, 16, 8, '#8a3a2a'); for (let y = 0; y < 8; y += 2) { R(0, y, 16, 1, '#c86a4a'); R(((y / 2) % 2) * 4, y + 1, 7, 1, '#b4553a'); R(((y / 2) % 2) * 4 + 8, y + 1, 7, 1, '#a24a32'); } });
  const tj = new THREE.Mesh(new THREE.PlaneGeometry(40, 22), new THREE.MeshStandardMaterial({ map: tijolo })); tj.position.set(240, 120, 0.5); g.add(tj);

  // janela basculante na parede do fundo com luz de poste entrando
  g.add(box(70, 44, 4, std('#5a6a7a'), 230, 118, 1));
  const vidro = new THREE.Mesh(new THREE.PlaneGeometry(64, 38), basic('#ffcf8a')); vidro.position.set(230, 118, 3.2); g.add(vidro);
  for (let k = -1; k <= 1; k++) g.add(box(66, 2, 2, std('#3a4a5a'), 230, 118 + k * 12, 4));

  // mesa de madeira com computador de tubo
  const mad = std('#8a5a32'), madE = std('#5a3a20');
  const MX = 95, MZ = 70;
  g.add(box(120, 4, 54, mad, MX, 52, MZ), box(116, 46, 4, madE, MX, 26, MZ + 25), box(4, 50, 50, madE, MX - 58, 25, MZ), box(30, 46, 48, madE, MX + 44, 25, MZ));
  g.add(box(8, 3, 6, std('#c9a26b'), MX + 44, 40, MZ + 25)); // puxador gaveta
  // monitor CRT de 14": frente com moldura chanfrada, traseira em tronco de pirâmide, base giratória
  const bege = std('#d6cbb0', { roughness: 0.6 }), begeE = std('#b8ad92', { roughness: 0.6 });
  const crt = new THREE.Group();
  crt.add(box(30, 26, 4, bege, 0, 17, 10));                      // moldura frontal
  const back = new THREE.Mesh(new THREE.CylinderGeometry(9, 14, 20, 4, 1), begeE); back.rotation.x = Math.PI / 2; back.rotation.y = Math.PI / 4; back.position.set(0, 16, -2); back.castShadow = true; crt.add(back);
  crt.add(box(14, 3, 12, begeE, 0, 2.5, 2), box(18, 2, 14, bege, 0, 0.5, 2));   // pescoço e base
  crt.add(box(3, 1.5, 1, std('#3a8a3a'), 11, 6, 12.2));                          // led verde
  // tela: área de trabalho do Windows 98 (pixel)
  const win = pxTex(32, 24, (R) => {
    R(0, 0, 32, 24, '#008080');
    // ícones da área de trabalho
    R(2, 2, 3, 3, '#ffff88'); R(2, 6, 3, 3, '#c0c0c0'); R(2, 10, 3, 3, '#4a7aff');
    // janela "LavaTudo.xls"
    R(9, 3, 20, 14, '#c0c0c0'); R(9, 3, 20, 1, '#ffffff'); R(10, 4, 18, 2, '#000080'); R(26, 4, 2, 2, '#c0c0c0');
    R(10, 7, 18, 9, '#ffffff'); for (let y = 8; y < 16; y += 2) R(10, y, 18, 1, '#dfdfdf'); R(11, 8, 6, 1, '#000000'); R(11, 10, 9, 1, '#008000'); R(11, 12, 5, 1, '#c00000');
    // barra de tarefas + Iniciar
    R(0, 21, 32, 3, '#c0c0c0'); R(0, 21, 32, 1, '#ffffff'); R(1, 22, 6, 2, '#808080'); R(2, 22, 1, 1, '#ff0000'); R(3, 22, 1, 1, '#00a000'); R(2, 23, 1, 1, '#0000ff'); R(3, 23, 1, 1, '#ffd000'); R(27, 22, 4, 1, '#808080');
  });
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), new THREE.MeshBasicMaterial({ map: win })); sc.position.set(0, 18, 12.1); crt.add(sc);
  crt.position.set(MX + 8, 54, MZ - 8); crt.rotation.y = 0.35; g.add(crt);
  g.add(box(28, 2, 10, std('#e6dcc4'), MX + 12, 55, MZ + 14, 0.35), box(6, 2, 8, std('#e6dcc4'), MX + 32, 55, MZ + 12)); // teclado e mouse
  // telefone vermelho de disco
  const tel = new THREE.Group();
  tel.add(box(22, 9, 18, std('#c23a2e', { roughness: 0.4 }), 0, 4.5, 0), box(26, 5, 7, std('#1d1b18'), 0, 12, 0));
  const disco = cyl(7, 7, 1, std('#f6f1e4'), 0, 9.3, 4); disco.rotation.x = 0.4; tel.add(disco);
  tel.position.set(MX - 38, 54, MZ + 6); tel.rotation.y = 0.5; g.add(tel);
  // caneca, papelada e calculadora
  g.add(cyl(4, 4, 8, std('#fffaf0'), MX - 15, 58, MZ + 14), box(20, 1, 26, std('#fffaf0'), MX - 12, 54.6, MZ - 10, 0.2), box(10, 2, 14, std('#3a3a44'), MX - 30, 55, MZ - 14));
  // cadeira de escritório
  g.add(cyl(14, 14, 4, std('#3a3a44'), MX + 4, 34, MZ + 44), box(26, 26, 4, std('#3a3a44'), MX + 4, 50, MZ + 56), cyl(2, 2, 30, std('#777'), MX + 4, 17, MZ + 44));

  // quadro de cortiça com as contas
  const cort = pxTex(40, 26, (R) => {
    R(0, 0, 40, 26, '#7a4a2a'); R(1, 1, 38, 24, '#c8925a'); for (let i = 0; i < 60; i++) R(1 + (i * 17) % 38, 1 + (i * 11) % 24, 1, 1, '#b07a44');
    R(4, 4, 10, 12, '#fffaf0'); R(5, 6, 7, 1, '#7a7a8a'); R(5, 8, 6, 1, '#7a7a8a'); R(5, 10, 7, 1, '#c23a2e'); R(8, 3, 2, 2, '#c23a2e');
    R(17, 5, 9, 9, '#f2b8b0'); R(18, 7, 6, 1, '#7a4a4a'); R(18, 9, 5, 1, '#7a4a4a'); R(21, 4, 2, 2, '#2a55b8');
    R(29, 3, 8, 14, '#f6e08a'); R(30, 5, 5, 1, '#5a4a2a'); R(30, 7, 6, 1, '#5a4a2a'); R(30, 9, 4, 1, '#5a4a2a'); R(32, 2, 2, 2, '#3f8a5a');
    R(6, 19, 14, 5, '#fffaf0'); R(7, 21, 10, 1, '#c23a2e');
  });
  const quadro = new THREE.Mesh(new THREE.PlaneGeometry(80, 52), new THREE.MeshStandardMaterial({ map: cort })); quadro.position.set(0.6, 112, 70); quadro.rotation.y = Math.PI / 2; g.add(quadro);
  g.add(box(3, 56, 84, std('#5a3a20'), -1, 112, 70));
  // calendário de borracharia
  const cal = pxTex(16, 22, (R) => { R(0, 0, 16, 22, '#fffaf0'); R(0, 0, 16, 9, '#2a55b8'); R(3, 2, 10, 5, '#e8c04a'); R(5, 3, 6, 3, '#1d2230'); for (let y = 11; y < 21; y += 3) for (let x = 1; x < 15; x += 3) R(x, y, 2, 2, '#c4b8a4'); R(7, 14, 2, 2, '#c23a2e'); });
  const calM = new THREE.Mesh(new THREE.PlaneGeometry(26, 36), new THREE.MeshStandardMaterial({ map: cal })); calM.position.set(60, 116, 0.8); g.add(calM);

  // estante de madeira para os troféus da sinuca (vazia por enquanto: o campeonato enche)
  const est = std('#6a3e20'), estE = std('#4a2a14');
  const EX = 150, EZ = 14;
  g.add(box(64, 120, 4, estE, EX, 60, EZ - 12), box(4, 120, 26, est, EX - 32, 60, EZ), box(4, 120, 26, est, EX + 32, 60, EZ));
  for (const y of [2, 40, 78, 118]) g.add(box(64, 4, 26, est, EX, y, EZ));
  const trophies = new THREE.Group(); g.add(trophies);
  const ouro = std('#e8c04a', { roughness: 0.3, metalness: 0.5 }), baseT = std('#3a2a1c');
  function setTrophies(n = 0) {
    trophies.clear();
    for (let i = 0; i < Math.min(6, n); i++) {
      const tx = EX - 20 + (i % 3) * 20, ty = i < 3 ? 80 : 42, t = new THREE.Group();
      t.add(box(10, 4, 8, baseT, 0, 2, 0), cyl(1.5, 1.5, 6, ouro, 0, 7, 0), cyl(6, 3, 8, ouro, 0, 14, 0));
      t.position.set(tx, ty, EZ); trophies.add(t);
    }
    // placa "campeão de sinuca" de enfeite enquanto vazia
    if (!n) trophies.add(box(36, 10, 1, std('#2b2018'), EX, 92, EZ - 9.5));
  }
  setTrophies(0);

  // prateleira de aço com o estoque
  const aco = std('#6a7484', { roughness: 0.5, metalness: 0.3 });
  const PX = 28, PZ = 175;
  for (const [dx, dz] of [[-24, -12], [24, -12], [-24, 12], [24, 12]]) g.add(box(3, 110, 3, aco, PX + dx, 55, PZ + dz));
  for (const y of [8, 40, 72, 104]) g.add(box(52, 2, 28, aco, PX, y, PZ));
  const stockGroup = new THREE.Group(); g.add(stockGroup);
  const galaoM = std('#2a55b8', { roughness: 0.5 }), tampa = std('#e8c04a'), rot = std('#fffaf0'), lataM = std('#e8c04a', { roughness: 0.35, metalness: 0.2 }), lataT = std('#c89a2a');
  function setStock(stock = {}) {
    stockGroup.clear();
    const sh = Math.min(8, stock.shampoo || 0), ce = Math.min(8, stock.cera || 0);
    for (let i = 0; i < sh; i++) { const row = i < 4 ? 72 : 40, k = i % 4; const gl = new THREE.Group(); gl.add(box(10, 18, 10, galaoM, 0, 9, 0), cyl(2, 2, 3, tampa, 2, 19.5, 0), box(6, 6, 0.5, rot, 0, 9, 5.2)); gl.position.set(PX - 18 + k * 12, row + 1, PZ); gl.traverse((m) => { if (m.isMesh) m.castShadow = true; }); stockGroup.add(gl); }
    for (let i = 0; i < ce; i++) { const row = i < 4 ? 104 : 8, k = i % 4; stockGroup.add(cyl(5, 5, 9, lataM, PX - 18 + k * 12, row + 5.5, PZ), cyl(5.2, 5.2, 1, lataT, PX - 18 + k * 12, row + 10, PZ)); }
    // estoque zerado: placa "ACABOU" na prateleira vazia
    if (!sh && !ce) { const a = box(30, 10, 1, std('#c23a2e'), PX, 52, PZ + 14); stockGroup.add(a); }
  }
  setStock({});

  // ventilador, lixeira, cartaz e tapete de borracha na porta
  const fan = standFan(); fan.position.set(250, 0, 80); fan.rotation.y = -2.0; g.add(fan);
  g.add(cyl(9, 7, 20, std('#3f8a5a'), 200, 10, 30));
  g.add(box(50, 1, 30, std('#2a2a2a'), 255, 1, RD - 20));
  // lâmpada pendurada (luz âmbar)
  g.add(box(1, 50, 1, basic('#111'), 120, 175, 110), new THREE.Mesh(new THREE.SphereGeometry(5, 10, 8), basic('#ffe2a0')).translateX(120).translateY(148).translateZ(110));
  const lamp = new THREE.PointLight('#ffc070', 1.6, 360, 1.1); lamp.position.set(120, 145, 110); g.add(lamp);

  const fanUpdate = (t) => fan.userData.update?.(t, 1 / 60);
  return {
    center: { x: RW / 2, y: RD / 2 },
    spots: {
      pc: { x: MX + 10, y: MZ - 6, h: 100 }, phone: { x: MX - 38, y: MZ + 6, h: 72 },
      board: { x: 4, y: 70, h: 150 }, trophies: { x: 150, y: 30, h: 96 }, shelf: { x: PX, y: PZ, h: 122 }, porta: { x: 255, y: RD - 20, h: 6 },
    },
    setStock, setTrophies, update: fanUpdate,
  };
}
