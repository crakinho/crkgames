// Estilo "diorama": luz em 3 faixas chapadas (luz, meio-tom, sombra) e cor autoral de paleta fechada.
// Converte os materiais da cena para MeshToonMaterial e repinta cores e texturas (texel a texel, sem pontilhado)
// com a cor mais próxima da paleta — o detalhe das texturas continua, só a cor passa a ser "desenhada".
import * as THREE from 'three';

// paleta Diorama (48): madeira e terra, peles, creme de azulejo, verde de garrafa/sinuca, vermelhos de plástico,
// azuis de noite e do azulejo, amarelo de cerveja. Pensada pra pele e madeira não brigarem.
export const DIORAMA = [
  '#16110e', '#2b1f19', '#433026', '#5e4232', '#7d5a40', '#a07450', '#c49466', '#e2bf8c',
  '#f3e3c0', '#fff8e8', '#e4b083', '#c98d5c', '#a06a42', '#7a4c2e', '#4f3220', '#8a5a3a',
  '#5c1c18', '#922e24', '#c8462e', '#e8794a', '#f2b04a', '#f6d77a', '#1a2e26', '#245038',
  '#2f7a46', '#62a856', '#a8d478', '#18202e', '#2a3c56', '#46688a', '#86a8c2', '#c9ccc4',
  // sálvia da pintura velha, roxos de camisa, cinzas-azulados do asfalto molhado
  '#4e6650', '#7a9476', '#a8bca0', '#3a2448', '#6a4a86', '#2c2e38', '#454856', '#6a6e7e',
  // concreto e cimento (cinzas neutros quentes) e grama terrosa
  '#5e5a54', '#7e7870', '#9e978c', '#bdb6a8', '#d8d2c4', '#3e5a32', '#557a40', '#76984e',
];

// estilo B "azulejo" (prévia): creme, salmão, verde-água, azul cobalto, + escuros, peles, madeira, barro e carros
export const AZULEJO = [
  '#1d2230', '#2c3446', '#3f4a62', '#5a6780', '#7a7468', '#a49c8a', '#cfc4ac', '#eef1f2',
  '#fffaf0', '#f7efdc', '#efe3cc', '#e2d2b4', '#cdb894', '#b39a74', '#8f7656', '#6a5440',
  '#4a3a2e', '#2e231c', '#f2b8b0', '#e8958a', '#d06a5e', '#a84a42', '#7a3430', '#f6d0a8',
  '#f0a878', '#d98a5a', '#b06a44', '#7a4a3a', '#bfe6dc', '#8fd8b8', '#4fb89a', '#2f8f78',
  '#1f6a5a', '#16443c', '#a8c0e8', '#5aa86a', '#2a55b8', '#3f8a5a', '#f6e08a', '#e8c04a',
  '#c89a2a', '#e8312a', '#9a2a2a', '#f08a5a', '#8cc06a', '#7aa84a', '#4a7a36', '#e6dcc4',
];
export const B4 = (() => { try { return new URLSearchParams(location.search).get('estilo') !== 'antigo' && localStorage.getItem('estilo') !== 'antigo'; } catch { return true; } })();
const PALETTE = B4 ? AZULEJO : DIORAMA;
const pal = PALETTE.map((h) => new THREE.Color(h));
const palLin = pal.map((c) => [c.r, c.g, c.b]);
// distância perceptual simples (pesos de luminância), em sRGB
const palS = PALETTE.map((h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; });
function nearestS(r, g, b) {
  let best = 0, bd = 1e9;
  for (let i = 0; i < palS.length; i++) { const p = palS[i], dr = (r - p[0]) * 0.75, dg = (g - p[1]) * 1, db = (b - p[2]) * 0.6, d = dr * dr + dg * dg + db * db; if (d < bd) { bd = d; best = i; } }
  return best;
}
function nearestColor(c) { const s = c.clone().convertLinearToSRGB(); return pal[nearestS(s.r, s.g, s.b)].clone(); }

// rampa de luz em 3 faixas (sombra, meio-tom, luz)
const ramp = (() => {
  const d = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();

const texCache = new Map();
function recolorTexture(tex) {
  if (B4) return tex; // estilo B: textura pintada já vem na paleta; quantizar vira camuflado
  if (!tex || !tex.image || texCache.has(tex.uuid)) return texCache.get(tex?.uuid) || tex;
  const img = tex.image;
  if (!(img instanceof HTMLCanvasElement)) { texCache.set(tex.uuid, tex); return tex; }
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
  const memo = new Map();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const k = (d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | (d[i + 2] >> 3);
    let p = memo.get(k);
    if (p === undefined) { p = nearestS(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); memo.set(k, p); }
    const q = palS[p]; d[i] = q[0] * 255; d[i + 1] = q[1] * 255; d[i + 2] = q[2] * 255;
  }
  x.putImageData(id, 0, 0);
  const t = tex.clone(); t.image = c; t.needsUpdate = true; t.magFilter = THREE.NearestFilter;
  texCache.set(tex.uuid, t);
  return t;
}

const matCache = new Map();
function toon(m) {
  if (m.userData?.keep) return m;
  if (matCache.has(m.uuid)) return matCache.get(m.uuid);
  let out = m;
  if (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) {
    // cor de base: com textura, a cor vira multiplicador neutro (a textura já foi repintada)
    const color = m.map ? new THREE.Color(1, 1, 1).lerp(m.color, B4 ? 0.85 : 0.35) : nearestColor(m.color);
    out = new THREE.MeshToonMaterial({
      color, map: recolorTexture(m.map), gradientMap: ramp,
      transparent: m.transparent, opacity: m.opacity, side: m.side, alphaMap: m.alphaMap, alphaTest: m.alphaTest,
      emissive: m.emissive ? nearestColor(m.emissive) : undefined, emissiveMap: recolorTexture(m.emissiveMap), emissiveIntensity: m.emissiveIntensity,
      depthWrite: m.depthWrite,
      normalMap: (location.search.includes('semrelevo') ? null : m.normalMap) || null, normalScale: m.normalScale ? m.normalScale.clone() : undefined,
    });
    if (m.emissive && m.emissive.getHex() === 0) out.emissive.setHex(0);
  } else if (m.isMeshBasicMaterial) {
    out = m.clone();
    if (!m.map) out.color = nearestColor(m.color); else out.map = recolorTexture(m.map);
  }
  matCache.set(m.uuid, out);
  return out;
}

// contorno escuro (estilo B): casca empurrada pela normal, só faces de trás. Não vale pra chão, vidro, efeito.
const lineMat = new THREE.MeshBasicMaterial({ color: '#1d2230', side: THREE.BackSide });
lineMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 1.7;'); };
function outline(o) {
  if (true || !B4 || o.userData.outlined || o.userData.isLine) return; // trocado pelo contorno de tela (pixel.js, preset E)
  o.userData.outlined = true;
  const m = o.material, g = o.geometry;
  if (!g || Array.isArray(m) || m.transparent || m.isShaderMaterial || m.isMeshBasicMaterial || o.isInstancedMesh || o.isSkinnedMesh) return;
  if (g.type === 'PlaneGeometry' || !g.attributes.normal) return;
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox, sz = Math.min(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) * Math.max(o.scale.x, o.scale.y, o.scale.z);
  const big = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
  if (sz < 0.8 || big > 700) return; // chão gigante e coisas finíssimas ficam sem contorno
  const l = new THREE.Mesh(g, lineMat); l.userData.isLine = true; l.userData.outlined = true; l.raycast = () => {}; o.add(l);
}
export function stylize(root) {
  const list = [];
  root.traverse((o) => { if (o.isMesh) list.push(o); });
  for (const o of list) {
    if (o.userData.isLine) continue;
    // estilo B: todo objeto de verdade projeta sombra (mesa de sinuca, carro, cadeira...)
    if (B4 && !o.userData.noShadow && o.geometry?.type !== 'PlaneGeometry' && !o.material?.transparent && !o.material?.isShaderMaterial) { o.castShadow = true; o.receiveShadow = !o.userData.noRecv; }
    if (B4 && o.geometry?.type === 'PlaneGeometry') o.receiveShadow = true;
    o.material = Array.isArray(o.material) ? o.material.map(toon) : toon(o.material);
    outline(o);
  }
}
export { palLin };
