// Texturas: foto real se existir (data/materials.json), senão procedural.
import * as THREE from 'three';

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function grain(g, w, h, base, amt) {
  const img = g.createImageData(w, h);
  const [r, gg, b] = rgb(base);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * amt;
    img.data[i] = r + n; img.data[i + 1] = gg + n; img.data[i + 2] = b + n; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

function blotches(g, w, h, n, colors, rMin, rMax) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = rMin + Math.random() * (rMax - rMin);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, colors[i % colors.length]);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.beginPath(); g.ellipse(x, y, r, r * (0.5 + Math.random() * 0.6), Math.random() * 3, 0, 7); g.fill();
  }
}

function cracks(g, w, h, n, color) {
  g.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    let x = Math.random() * w, y = Math.random() * h, a = Math.random() * 7;
    g.lineWidth = 0.8 + Math.random();
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 18; s++) {
      a += (Math.random() - 0.5) * 1.1;
      x += Math.cos(a) * 9; y += Math.sin(a) * 9;
      g.lineTo(x, y);
    }
    g.stroke();
  }
}

const GEN = {
  concrete() {
    const S = 512, [c, g] = makeCanvas(S);
    grain(g, S, S, '#8a877f', 26);
    blotches(g, S, S, 22, ['rgba(40,36,30,.10)', 'rgba(255,255,255,.06)'], 40, 140);
    blotches(g, S, S, 6, ['rgba(30,24,16,.35)'], 15, 45); // óleo
    cracks(g, S, S, 4, 'rgba(40,38,34,.55)');
    g.strokeStyle = 'rgba(30,28,25,.5)'; g.lineWidth = 3;
    g.strokeRect(0, 0, S, S); // junta de dilatação
    return c;
  },

  plaster() {
    const S = 512, [c, g] = makeCanvas(S);
    grain(g, S, S, '#cfc4ae', 20);
    blotches(g, S, S, 30, ['rgba(90,75,50,.14)', 'rgba(255,250,240,.12)'], 30, 110);
    // reboco descascado mostrando tijolo
    for (let i = 0; i < 4; i++) {
      const cx = Math.random() * S, cy = Math.random() * S, r = 30 + Math.random() * 50;
      g.save();
      g.beginPath();
      for (let a = 0; a < 7; a += 0.5) {
        const rr = r * (0.6 + Math.random() * 0.5);
        g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.7);
      }
      g.closePath();
      g.fillStyle = '#b5a68a'; g.fill();
      g.clip();
      for (let y = cy - r; y < cy + r; y += 14) {
        const off = (Math.round(y / 14) % 2) * 16;
        for (let x = cx - r - off; x < cx + r; x += 32) {
          g.fillStyle = `rgb(${150 + Math.random() * 20},${80 + Math.random() * 15},${55})`;
          g.fillRect(x + 1, y + 1, 30, 12);
        }
      }
      g.restore();
      g.strokeStyle = 'rgba(240,232,216,.8)'; g.lineWidth = 2; g.stroke();
    }
    // encardido de baixo
    const grd = g.createLinearGradient(0, S * 0.55, 0, S);
    grd.addColorStop(0, 'rgba(60,50,35,0)'); grd.addColorStop(1, 'rgba(60,50,35,.45)');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    return c;
  },

  tile() {
    const S = 512, N = 4, T = S / N, [c, g] = makeCanvas(S);
    grain(g, S, S, '#7f8587', 14); // rejunte
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const tint = 228 + Math.random() * 14;
      g.fillStyle = `rgb(${tint - 6},${tint},${tint + 2})`;
      g.fillRect(i * T + 3, j * T + 3, T - 6, T - 6);
      if (Math.random() < 0.18) cracks(g, 0, 0, 0, '');
    }
    blotches(g, S, S, 14, ['rgba(120,110,80,.16)', 'rgba(90,130,150,.12)'], 20, 70); // limo e calcário
    g.save(); g.globalAlpha = 0.5; cracks(g, S, S, 3, 'rgba(60,60,60,.6)'); g.restore();
    return c;
  },

  grass() {
    const S = 512, [c, g] = makeCanvas(S);
    grain(g, S, S, '#5c9a3a', 22);
    blotches(g, S, S, 26, ['rgba(40,70,20,.28)', 'rgba(170,170,80,.22)', 'rgba(120,150,60,.25)'], 30, 120);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * S, y = Math.random() * S, h = 3 + Math.random() * 6;
      g.strokeStyle = Math.random() > 0.5 ? 'rgba(45,80,25,.5)' : 'rgba(150,175,90,.45)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3, y - h); g.stroke();
    }
    blotches(g, S, S, 4, ['rgba(140,110,70,.35)'], 15, 40); // terra aparecendo
    return c;
  },

  dirt() {
    const S = 512, [c, g] = makeCanvas(S);
    grain(g, S, S, '#8c6c4a', 28);
    blotches(g, S, S, 30, ['rgba(60,40,20,.2)', 'rgba(200,170,130,.15)'], 20, 90);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = Math.random() > 0.5 ? 'rgba(70,55,40,.6)' : 'rgba(200,185,160,.5)';
      g.beginPath(); g.arc(Math.random() * S, Math.random() * S, 1 + Math.random() * 2.5, 0, 7); g.fill();
    }
    return c;
  },

  azulejoAntigo() {
    // azulejo português de boteco: branco com desenho azul, rejunte encardido, alguns quebrados
    const S = 512, N = 4, T = S / N, [c, g] = makeCanvas(S);
    grain(g, S, S, '#8a857a', 10);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = i * T + 3, y = j * T + 3, w = T - 6;
      g.fillStyle = `rgb(${232 + Math.random() * 10},${230 + Math.random() * 8},${218})`; g.fillRect(x, y, w, w);
      g.strokeStyle = '#2f5f9a'; g.lineWidth = 7;
      for (const [cx, cy] of [[x, y], [x + w, y], [x, y + w], [x + w, y + w]]) { g.beginPath(); g.arc(cx, cy, w * 0.38, 0, 7); g.stroke(); }
      g.fillStyle = '#2f5f9a'; g.beginPath(); g.arc(x + w / 2, y + w / 2, w * 0.12, 0, 7); g.fill();
      g.lineWidth = 3; g.beginPath(); g.arc(x + w / 2, y + w / 2, w * 0.24, 0, 7); g.stroke();
      if (Math.random() < 0.15) { g.fillStyle = '#9a9384'; g.beginPath(); g.moveTo(x + w * 0.6, y + w); g.lineTo(x + w, y + w * 0.5); g.lineTo(x + w, y + w); g.fill(); }
    }
    cracks(g, S, S, 5, 'rgba(50,45,40,.55)');
    blotches(g, S, S, 16, ['rgba(110,90,50,.18)', 'rgba(60,50,30,.12)'], 20, 90); // gordura e tempo
    return c;
  },

  calcada() {
    // pedra portuguesa: ondas pretas sobre branco
    const S = 512, [c, g] = makeCanvas(S);
    grain(g, S, S, '#e4ded2', 18);
    g.fillStyle = '#2d2b28';
    for (let y = -64; y < S + 64; y += 128) {
      g.beginPath();
      for (let x = 0; x <= S; x += 8) g.lineTo(x, y + Math.sin((x / S) * Math.PI * 2) * 34);
      for (let x = S; x >= 0; x -= 8) g.lineTo(x, y + 44 + Math.sin((x / S) * Math.PI * 2) * 34);
      g.closePath(); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1;
    for (let i = 0; i < 1400; i++) { const x = Math.random() * S, y = Math.random() * S; g.strokeRect(x, y, 6 + Math.random() * 4, 6 + Math.random() * 4); }
    blotches(g, S, S, 10, ['rgba(80,70,50,.15)'], 20, 70);
    return c;
  },

  // ladrilho hidráulico gasto de boteco: creme com losango terracota e cantos escuros, desbotado pelo uso
  ladrilho() {
    const S = 512, N = 4, T = S / N, [c, g] = makeCanvas(S);
    g.fillStyle = '#7a6a58'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = i * T, y = j * T, v = Math.random() * 14;
      g.fillStyle = `rgb(${206 + v},${190 + v},${160 + v})`; g.fillRect(x + 2, y + 2, T - 4, T - 4);
      g.fillStyle = '#b48a6c'; g.beginPath(); g.moveTo(x + T / 2, y + 14); g.lineTo(x + T - 14, y + T / 2); g.lineTo(x + T / 2, y + T - 14); g.lineTo(x + 14, y + T / 2); g.closePath(); g.fill();
      g.fillStyle = `rgb(${206 + v},${190 + v},${160 + v})`; g.beginPath(); g.moveTo(x + T / 2, y + 30); g.lineTo(x + T - 30, y + T / 2); g.lineTo(x + T / 2, y + T - 30); g.lineTo(x + 30, y + T / 2); g.closePath(); g.fill();
      g.fillStyle = '#8a8e78'; for (const [cx, cy] of [[x + 2, y + 2], [x + T - 2, y + 2], [x + 2, y + T - 2], [x + T - 2, y + T - 2]]) { g.beginPath(); g.moveTo(cx, cy - 16); g.lineTo(cx + 16, cy); g.lineTo(cx, cy + 16); g.lineTo(cx - 16, cy); g.closePath(); g.fill(); }
      g.fillStyle = '#b48a6c'; g.beginPath(); g.arc(x + T / 2, y + T / 2, 7, 0, 7); g.fill();
    }
    blotches(g, S, S, 22, ['rgba(60,40,20,.16)', 'rgba(255,240,210,.10)'], 20, 90);
    return c;
  },

  lajota() {
    const S = 512, N = 4, T = S / N, [c, g] = makeCanvas(S);
    grain(g, S, S, '#6b3a2a', 12);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = Math.random() * 18;
      g.fillStyle = `rgb(${158 + v},${74 + v / 2},${52})`;
      g.fillRect(i * T + 3, j * T + 3, T - 6, T - 6);
    }
    blotches(g, S, S, 16, ['rgba(40,20,10,.18)', 'rgba(255,220,190,.08)'], 20, 80);
    return c;
  },

  asphalt() {
    const S = 512, [c, g] = makeCanvas(S);
    grain(g, S, S, '#4a4946', 30);
    blotches(g, S, S, 18, ['rgba(20,20,20,.25)', 'rgba(120,120,115,.12)'], 30, 100);
    cracks(g, S, S, 5, 'rgba(20,20,20,.6)');
    blotches(g, S, S, 3, ['rgba(30,30,30,.5)'], 20, 50); // remendo
    return c;
  },

  slot() {
    const W = 256, H = 512, [c, g] = makeCanvas(W, H);
    g.strokeStyle = 'rgba(240,236,225,.75)'; g.lineWidth = 12; g.setLineDash([46, 30]);
    g.strokeRect(14, 14, W - 28, H - 28);
    wear(g, W, H, 900);
    return c;
  },

  arrow() {
    const S = 256, [c, g] = makeCanvas(S);
    g.fillStyle = '#f2c230';
    g.beginPath();
    g.moveTo(40, 100); g.lineTo(150, 100); g.lineTo(150, 60); g.lineTo(225, 128);
    g.lineTo(150, 196); g.lineTo(150, 156); g.lineTo(40, 156); g.closePath(); g.fill();
    wear(g, S, S, 500);
    return c;
  },

  sign({ text, sub }) {
    const W = 1024, H = 256, [c, g] = makeCanvas(W, H);
    grain(g, W, H, '#ece4d2', 16);
    g.fillStyle = '#2f6aa3'; g.fillRect(0, 0, W, 14); g.fillRect(0, H - 14, W, 14);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '112px "Titan One", sans-serif'; g.fillStyle = '#b8352b';
    g.fillText(text, W / 2, 104);
    g.font = '800 44px "Nunito", sans-serif'; g.fillStyle = '#2a2622';
    g.fillText(sub, W / 2, 196);
    wear(g, W, H, 2500);
    blotches(g, W, H, 10, ['rgba(80,60,30,.18)'], 30, 120);
    return c;
  },
};

// tinta gasta: furos transparentes
function wear(g, w, h, n) {
  g.save(); g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) {
    g.globalAlpha = Math.random();
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 3, 0, 7); g.fill();
  }
  g.restore();
}

// estilo B (azulejo): superfícies lisas com pinceladas leves, sem foto, sem mancha de óleo, sem rachadura
function painted(base, k = 0.05, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  const n = parseInt(base.slice(1), 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  for (let i = 0; i < 90; i++) {
    const s = 1 + (Math.random() - 0.5) * k * 2;
    g.fillStyle = `rgba(${Math.min(255, r * s)},${Math.min(255, gg * s)},${Math.min(255, b * s)},0.55)`;
    g.beginPath(); g.ellipse(Math.random() * size, Math.random() * size, 18 + Math.random() * 40, 5 + Math.random() * 9, Math.random() * 0.6 - 0.3, 0, 7); g.fill();
  }
  return c;
}
// cimento: juntas de dilatação + pontinhos de brita (pra não parecer areia)
function concreto(base) {
  const c = painted(base, 0.03), g = c.getContext('2d'), n = c.width;
  g.fillStyle = 'rgba(60,55,50,0.35)'; g.fillRect(0, n - 3, n, 3); g.fillRect(n - 3, 0, 3, n);
  for (let i = 0; i < 160; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(70,65,60,0.18)' : 'rgba(255,255,255,0.15)'; g.fillRect(Math.random() * n, Math.random() * n, 1, 1); }
  return c;
}
// reboco com tijolo à mostra onde o reboco caiu (bem de muro brasileiro)
function rebocoTijolo() {
  const c = painted('#ffffff', 0.035, 256), g = c.getContext('2d');
  for (let k = 0; k < 3; k++) {
    const cx = 30 + Math.random() * 196, cy = 30 + Math.random() * 196, rw = 34 + Math.random() * 40, rh = 22 + Math.random() * 22;
    g.save(); g.beginPath();
    for (let a = 0; a < 6.28; a += 0.5) { const r = 0.75 + Math.random() * 0.35; g.lineTo(cx + Math.cos(a) * rw * r, cy + Math.sin(a) * rh * r); }
    g.closePath(); g.fillStyle = '#e9ddd2'; g.lineWidth = 3; g.strokeStyle = '#f7f0e8'; g.fill(); g.stroke(); g.clip();
    for (let y = cy - rh - 8, row = 0; y < cy + rh + 8; y += 9, row++) for (let x = cx - rw - 20 + (row % 2) * 9; x < cx + rw + 20; x += 18) {
      g.fillStyle = ['#b4553a', '#a24a32', '#c2643f'][(Math.random() * 3) | 0]; g.fillRect(x + 1, y + 1, 16, 7);
    }
    g.restore();
  }
  return c;
}
const PAINTED = { chao: '#6e6a63', reboco: '#ffffff', terra: '#b39468', asphalt: '#59647a', calcada: '#cdbd9c', grama: '#6fa456' };
const isB4 = () => { try { return new URLSearchParams(location.search).get('estilo') !== 'antigo' && localStorage.getItem('estilo') !== 'antigo'; } catch { return true; } };
export function procedural(name, opts) {
  if (isB4() && PAINTED[name]) { const t = new THREE.CanvasTexture(name === 'chao' ? concreto(PAINTED.chao) : name === 'reboco' ? rebocoTijolo() : painted(PAINTED[name], name === 'asphalt' ? 0.05 : 0.035)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  const tex = new THREE.CanvasTexture(GEN[name](opts));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Retorna textura repetível para um material nomeado em materials.json.
export async function loadMaterialTextures(defs) {
  const out = {};
  const loader = new THREE.TextureLoader();
  for (const [key, def] of Object.entries(defs)) {
    if (key.startsWith('_')) continue;
    let tex = null;
    if (def.photo && !(isB4() && PAINTED[key])) {
      try { tex = await loader.loadAsync(def.photo); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }
      catch { tex = null; }
    }
    tex ||= procedural(isB4() && PAINTED[key] ? key : def.procedural);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    out[key] = { tex, tile: def.tile };
  }
  return out;
}

// relevo (normal map gerado no loom, textures-src/relevo.tx.js), com a mesma repetição da cor
const NCACHE = {};
export function normalTex(name, like) {
  if (!NCACHE[name]) { const t = new THREE.TextureLoader().load(`textures/${name}_normal.png`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; NCACHE[name] = t; }
  const t = NCACHE[name].clone(); if (like) t.repeat.copy(like.repeat); t.needsUpdate = true; return t;
}

// Cópia com repetição ajustada ao tamanho da superfície.
export function tiled(mat, w, h) {
  const t = mat.tex.clone();
  t.repeat.set(w / mat.tile, h / mat.tile);
  t.needsUpdate = true;
  return t;
}
