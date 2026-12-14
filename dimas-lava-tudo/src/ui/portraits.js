// Retratos em pixel art (24×24, ampliados sem suavizar), gerados por semente.
// Variedade: pele, cabelo (curto, careca, black, coque, comprido), boné/chapéu de palha,
// bigode/barba, óculos (de grau ou escuro), brinco, camisa lisa ou listrada de time.
// Expressão muda com o humor: 'feliz', 'serio', 'bravo'.
const SKIN = ['#f3cfa8', '#e4b083', '#c98d5c', '#a06a42', '#7a4c2e', '#5b3820'];
const HAIR = ['#1b1410', '#3a2618', '#6b4428', '#a87a3a', '#8c8c86', '#d9c9a0'];
const SHIRT = ['#2f6aa3', '#c23a2e', '#3f8a44', '#e2b63a', '#5a5a5a', '#f2efe8', '#7a4fa3', '#e07a2a'];
const cache = new Map();

function rng(seed) { let s = (seed * 9301 + 49297) % 233280; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

export function makeLook(seed) {
  const r = rng(seed + 11);
  const p = (a) => a[Math.floor(r() * a.length)];
  return {
    skin: p(SKIN), hair: p(HAIR), shirt: p(SHIRT), shirt2: p(SHIRT),
    style: p(['curto', 'curto', 'careca', 'black', 'comprido', 'coque']),
    hat: r() < 0.3 ? p(['bone', 'bone', 'palha']) : null, hatColor: p(SHIRT),
    stache: r() < 0.3, beard: r() < 0.2, glasses: r() < 0.15 ? 'grau' : r() < 0.12 ? 'escuro' : null,
    earring: r() < 0.2, stripes: r() < 0.35,
  };
}

export const LOOKS = {
  dimas: { skin: '#a06a42', hair: '#1b1410', shirt: '#f2efe8', style: 'curto', hat: 'bone', hatColor: '#c23a2e', stache: true, beard: true },
  naldo: { skin: '#c98d5c', hair: '#3a2c22', shirt: '#f2efe8', style: 'careca', stache: true, glasses: null },
  lucia: { skin: '#8a5a3a', hair: '#d8d4cc', shirt: '#7a3a8a', style: 'coque', earring: true, glasses: 'grau' },
  negoze: { skin: '#4a2e1a', hair: '#1b1410', shirt: '#3f8a44', shirt2: '#f2efe8', style: 'careca', stripes: true, beard: true, glasses: null },
  marreco: { skin: '#e4b083', hair: '#6b4a2a', shirt: '#c2a23a', style: 'curto', hat: 'bone', hatColor: '#1f3f7a', stache: true },
  tiao: { skin: '#b07850', hair: '#8c8c86', shirt: '#2f6aa3', style: 'curto', hat: 'palha', hatColor: '#d8b860', glasses: 'grau' },
};

export function portrait(look, mood = 'serio') {
  const key = JSON.stringify(look) + mood;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 24;
  const g = c.getContext('2d');
  const px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const dark = (hex, k = 0.75) => { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.round(v * k); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };

  px(0, 0, 24, 24, '#e9dfc8');                           // fundo
  // ombros / camisa
  px(3, 19, 18, 5, look.shirt);
  if (look.stripes) for (let x = 4; x < 21; x += 3) px(x, 19, 1, 5, look.shirt2 || '#fff');
  px(10, 18, 4, 2, look.skin);                           // pescoço
  // rosto
  px(7, 6, 10, 12, look.skin); px(6, 8, 1, 8, look.skin); px(17, 8, 1, 8, look.skin);
  px(7, 17, 10, 1, dark(look.skin, 0.85));                // queixo sombra
  px(6, 11, 1, 2, dark(look.skin)); px(17, 11, 1, 2, dark(look.skin)); // orelhas
  // cabelo
  const h = look.hair;
  if (look.style === 'black') { px(5, 2, 14, 6, h); px(4, 4, 1, 6, h); px(19, 4, 1, 6, h); px(6, 8, 1, 3, h); px(17, 8, 1, 3, h); }
  else if (look.style === 'comprido') { px(6, 4, 12, 4, h); px(5, 6, 2, 12, h); px(17, 6, 2, 12, h); }
  else if (look.style === 'coque') { px(6, 4, 12, 4, h); px(9, 1, 6, 3, h); px(6, 7, 1, 3, h); px(17, 7, 1, 3, h); }
  else if (look.style === 'curto') { px(6, 4, 12, 3, h); px(6, 7, 1, 2, h); px(17, 7, 1, 2, h); }
  else { px(7, 5, 10, 1, dark(look.skin, 0.9)); }        // careca: brilho
  // chapéu
  if (look.hat === 'bone') { px(6, 3, 12, 4, look.hatColor); px(12, 6, 8, 1, dark(look.hatColor)); }
  if (look.hat === 'palha') { px(4, 5, 16, 1, '#d8b45a'); px(7, 2, 10, 3, '#e6c46b'); px(7, 4, 10, 1, '#8a5a2a'); }
  // olhos e sobrancelhas por humor
  const eye = '#1b1410';
  if (mood === 'bravo') { px(8, 9, 3, 1, h); px(13, 9, 3, 1, h); px(9, 10, 1, 1, h); px(14, 10, 1, 1, h); }
  else px(8, 9, 2, 1, dark(h, 1)), px(14, 9, 2, 1, dark(h, 1));
  px(9, 11, 1, 2, eye); px(14, 11, 1, 2, eye);
  if (look.glasses) {
    const gc = look.glasses === 'escuro' ? '#111' : '#3a3a3a';
    px(8, 10, 3, 3, look.glasses === 'escuro' ? '#111' : 'transparent'); px(13, 10, 3, 3, look.glasses === 'escuro' ? '#111' : 'transparent');
    g.strokeStyle = gc; g.lineWidth = 1; g.strokeRect(7.5, 9.5, 4, 4); g.strokeRect(12.5, 9.5, 4, 4); px(11, 11, 2, 1, gc);
  }
  px(12, 12, 1, 2, dark(look.skin, 0.8));                 // nariz
  // barba / bigode
  if (look.beard) { for (let i = 0; i < 18; i++) px(7 + (i * 7) % 10, 14 + (i % 4), 1, 1, dark(h, 1.2)); }
  if (look.stache) px(9, 14, 6, 1, h);
  // boca por humor
  const mouth = '#7a2a22';
  if (mood === 'feliz') { px(10, 15, 4, 1, mouth); px(9, 14, 1, 1, mouth); px(14, 14, 1, 1, mouth); }
  else if (mood === 'bravo') { px(10, 15, 4, 1, mouth); px(9, 16, 1, 1, mouth); px(14, 16, 1, 1, mouth); }
  else px(10, 15, 4, 1, mouth);
  if (look.earring) px(6, 13, 1, 1, '#e7c34a');
  // contorno do quadro
  g.strokeStyle = '#3a2f24'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, 23, 23);

  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}

export const img = (look, mood, cls = 'pxav') => `<img class="${cls}" src="${portrait(look, mood)}" alt="">`;
export const moodOf = (patience) => (patience > 0.6 ? 'feliz' : patience > 0.3 ? 'serio' : 'bravo');
