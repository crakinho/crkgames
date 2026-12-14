// Retratos grandes (48x48) do elenco, pixel a pixel em canvas: contorno, sombra de um lado só,
// marcas próprias de cada personagem e três expressões (serio, feliz, bravo).
// Uso: bust('negoze', 'bravo') -> dataURL; bustImg(id, mood, cls) -> <img>.
const N = 48;
const OUT = [42, 29, 20];

const CAST = {
  dimas: { skin: '#a06a42', shade: '#7e5232', shirt: '#f2efe8', shirtD: '#cfc8b8', head: [15, 17], jaw: 0.8, hair: '#1b1410',
    hat: { type: 'bone', color: '#c23a2e', dark: '#8f2a21' }, stache: '#1b1410', goatee: true, nose: 'round' },
  avo: { skin: '#a06a42', shade: '#7e5232', shirt: '#f2efe8', shirtD: '#cfc8b8', head: [15, 17], jaw: 0.85, hair: '#d8d4cc', hairD: '#a8a49c',
    bald: true, sideHair: true, stache: '#e8e4dc', bigStache: true, glasses: '#3a2f24', nose: 'big', wrinkles: true },
  naldo: { skin: '#c98d5c', shade: '#a26f45', shirt: '#f2efe8', shirtD: '#cfc8b8', head: [16, 17], jaw: 0.9, hair: '#3a2c22',
    bald: true, sideHair: true, stache: '#3a2c22', bigStache: true, nose: 'big', towel: true, cheeks: true },
  lucia: { skin: '#8a5a3a', shade: '#6c432a', shirt: '#7a3a8a', shirtD: '#5a2a68', head: [14, 17], jaw: 0.7, hair: '#d8d4cc', hairD: '#a8a49c',
    bun: true, glasses: '#c9a26b', hoops: '#e2b63a', lips: '#7a2a2a', nose: 'small', lashes: true },
  negoze: { skin: '#4a2e1a', shade: '#331f11', shirt: '#3f8a44', shirtD: '#2c6630', stripes: '#f2efe8', head: [16, 16], jaw: 1, hair: '#1b1410',
    bald: true, beard: '#1b1410', nose: 'big', toothpick: true, chain: '#e2b63a', shine: true },
  marreco: { skin: '#e4b083', shade: '#c08a5e', shirt: '#c2a23a', shirtD: '#93782a', head: [14, 18], jaw: 0.75, hair: '#6b4a2a',
    hat: { type: 'aba', color: '#1f3f7a', dark: '#142a52' }, stache: '#6b4a2a', thinStache: true, nose: 'long', goldTooth: true, cheeks: true },
  tiao: { skin: '#b07850', shade: '#8a5a38', shirt: '#2f6aa3', shirtD: '#22507c', head: [15, 17], jaw: 0.85, hair: '#8c8c86',
    hat: { type: 'palha', color: '#e6c46b', dark: '#b8933f' }, glasses: '#3a2f24', round: true, nose: 'round', gap: true, wrinkles: true },
};

const cache = new Map();

export function bust(id, mood = 'serio') {
  if (id === 'osmazin') id = 'dimas'; // o rosto jovem de boné vermelho é o do neto
  const key = id + mood;
  if (cache.has(key)) return cache.get(key);
  const c = CAST[id];
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const cx = 24, [hw, hh] = c.head, top = 9, eyeY = top + Math.round(hh * 0.95);

  // ombros e camisa
  for (let y = 38; y < N; y++) { const w = 15 + Math.min(6, (y - 38) * 1.4); px(cx - w, y, w * 2, 1, c.shirt); px(cx + w - 5, y, 5, 1, c.shirtD); }
  if (c.stripes) for (let y = 40; y < N; y += 3) px(cx - 20, y, 40, 1, c.stripes);
  px(cx - 4, 34, 8, 6, c.skin); px(cx + 1, 34, 3, 6, c.shade); // pescoço
  px(cx - 5, 38, 10, 2, c.shirtD); // gola
  if (c.towel) { px(cx - 20, 37, 9, 11, '#f6f1e4'); px(cx - 20, 40, 9, 1, '#c23a2e'); px(cx - 20, 44, 9, 1, '#c23a2e'); }
  if (c.chain) { for (let i = -5; i <= 5; i++) px(cx + i, 40 + Math.round(Math.abs(i) * -0.4 + 2), 1, 1, i % 2 ? c.chain : '#a8862a'); }

  // cabeça (largura por linha com queixo)
  for (let y = 0; y < hh * 2; y++) {
    const t = y / (hh * 2);
    let w = hw * Math.sqrt(1 - ((t - 0.45) / 0.55) ** 2 * (t > 0.45 ? 1 : 0.9));
    if (t > 0.7) w *= 1 - (t - 0.7) * (1 - c.jaw) * 2;
    w = Math.round(w);
    px(cx - w, top + y, w * 2, 1, c.skin);
    px(cx + w - Math.max(2, Math.round(w * 0.3)), top + y, Math.max(2, Math.round(w * 0.3)), 1, c.shade);
  }
  // orelhas
  px(cx - hw - 2, eyeY - 1, 3, 6, c.skin); px(cx + hw - 1, eyeY - 1, 3, 6, c.shade);
  if (c.hoops) { px(cx - hw - 2, eyeY + 5, 1, 3, c.hoops); px(cx - hw - 1, eyeY + 8, 2, 1, c.hoops); px(cx + hw + 1, eyeY + 5, 1, 3, c.hoops); px(cx + hw, eyeY + 8, 2, 1, c.hoops); }

  // cabelo / careca / chapéu
  if (c.bald) {
    if (c.shine) { px(cx - 7, top + 3, 4, 1, '#7a5a3e'); px(cx - 8, top + 4, 2, 1, '#7a5a3e'); }
    if (c.sideHair) { px(cx - hw, eyeY - 4, 2, 7, c.hair); px(cx + hw - 2, eyeY - 4, 2, 7, c.hair); }
  } else if (!c.hat || c.hat.type === 'palha') {
    for (let y = 0; y < 8; y++) { const w = Math.round(hw * Math.sqrt(1 - ((7 - y) / 8) ** 2)) + 1; px(cx - w, top - 1 + y, w * 2, 1, c.hair); }
    if (c.hairD) px(cx + 3, top + 1, 7, 5, c.hairD);
    px(cx - hw, top + 6, 2, 6, c.hair); px(cx + hw - 2, top + 6, 2, 6, c.hair);
  }
  if (c.bun) { px(cx - 5, top - 6, 10, 6, c.hair); px(cx - 4, top - 7, 8, 1, c.hair); px(cx + 1, top - 5, 3, 4, c.hairD); }
  if (c.hat?.type === 'bone') {
    px(cx - hw - 1, top + 1, hw * 2 + 2, 7, c.hat.color); px(cx - hw + 2, top - 1, hw * 2 - 4, 2, c.hat.color);
    px(cx + hw - 4, top, 5, 8, c.hat.dark); px(cx - hw - 6, top + 7, hw + 4, 2, c.hat.dark); // aba virada pro lado
    px(cx - 2, top + 2, 4, 3, '#f6f1e4');
  }
  if (c.hat?.type === 'aba') {
    px(cx - hw - 1, top + 1, hw * 2 + 2, 7, c.hat.color); px(cx - hw + 2, top - 1, hw * 2 - 4, 2, c.hat.color);
    px(cx - hw - 2, top + 7, hw * 2 + 4, 2, c.hat.dark); px(cx + hw - 4, top, 5, 7, c.hat.dark);
    px(cx - 3, top + 2, 6, 3, '#e2b63a');
  }
  if (c.hat?.type === 'palha') {
    px(cx - hw - 7, top + 5, hw * 2 + 14, 2, c.hat.color); px(cx - hw - 5, top + 7, hw * 2 + 10, 1, c.hat.dark);
    px(cx - hw + 1, top - 3, hw * 2 - 2, 8, c.hat.color); px(cx - hw + 1, top + 2, hw * 2 - 2, 2, '#8a3a2a');
    for (let i = 0; i < hw * 2 - 2; i += 3) px(cx - hw + 1 + i, top - 2, 1, 4, c.hat.dark);
  }

  // olhos e sobrancelhas por humor
  const ex = [cx - 6, cx + 3];
  const browC = c.hair === '#d8d4cc' ? '#8a8680' : c.stache || c.hair;
  for (const [i, x] of ex.entries()) {
    if (mood === 'feliz') { px(x, eyeY + 1, 3, 1, '#1a1410'); px(x - 1, eyeY + 2, 1, 1, '#1a1410'); px(x + 3, eyeY + 2, 1, 1, '#1a1410'); }
    else {
      px(x, eyeY, 3, 3, '#f6f1e4'); px(x + 1, eyeY, 2, 3, '#1a1410'); px(x + 1, eyeY, 1, 1, '#f6f1e4');
      if (c.lashes) px(x - 1, eyeY - 1, 1, 1, '#1a1410');
    }
    // sobrancelha: reta, levantada (feliz) ou em V (bravo)
    if (mood === 'bravo') {
      // V bem marcado: alta por fora, desce até o nariz
      for (let k = 0; k < 5; k++) { const yy = eyeY - 5 + Math.floor(k * 0.8); px(i === 0 ? x - 1 + k : x + 3 - k, yy, 1, 2, browC); }
    }
    else px(x - 1, eyeY - (mood === 'feliz' ? 4 : 3), 5, mood === 'serio' && c.bald ? 2 : 1, browC);
  }
  if (c.glasses) {
    for (const x of ex) { if (c.round) { px(x - 1, eyeY - 1, 5, 1, c.glasses); px(x - 1, eyeY + 3, 5, 1, c.glasses); px(x - 2, eyeY, 1, 3, c.glasses); px(x + 4, eyeY, 1, 3, c.glasses); } else { px(x - 2, eyeY - 1, 7, 1, c.glasses); px(x - 2, eyeY + 3, 7, 1, c.glasses); px(x - 2, eyeY, 1, 3, c.glasses); px(x + 4, eyeY, 1, 3, c.glasses); } }
    px(cx - 2, eyeY, 2, 1, c.glasses);
  }
  if (c.wrinkles) { px(cx - 10, eyeY + 1, 1, 2, c.shade); px(cx + 8, eyeY + 1, 1, 2, c.shade); px(cx - 3, top + 7, 6, 1, c.shade); }
  if (c.cheeks && mood === 'feliz') { px(cx - 10, eyeY + 5, 3, 2, '#d8735a'); px(cx + 7, eyeY + 5, 3, 2, '#c0644e'); }
  if (mood === 'bravo') { px(cx - 1, eyeY - 6, 1, 2, c.shade); px(cx + 1, eyeY - 6, 1, 2, c.shade); px(cx + hw - 5, top + 5, 2, 3, '#8ad0f0'); px(cx + hw - 5, top + 8, 1, 1, '#8ad0f0'); } // gota de suor

  // nariz
  const ny = eyeY + 4;
  if (c.nose === 'big') { px(cx - 2, ny - 1, 4, 4, c.shade); px(cx - 3, ny + 2, 6, 2, c.shade); px(cx - 1, ny, 1, 1, c.skin); }
  else if (c.nose === 'long') { px(cx - 1, eyeY + 1, 2, 6, c.shade); px(cx - 2, ny + 2, 4, 2, c.shade); }
  else if (c.nose === 'round') { px(cx - 2, ny, 4, 3, c.shade); px(cx - 1, ny, 1, 1, c.skin); }
  else { px(cx - 1, ny + 1, 2, 2, c.shade); }

  // boca por humor
  const my = ny + 6, dark = '#3a1a14', teeth = '#f6f1e4';
  if (mood === 'feliz') {
    px(cx - 5, my, 10, 3, dark); px(cx - 4, my, 8, 1, teeth); px(cx - 6, my - 1, 1, 1, dark); px(cx + 5, my - 1, 1, 1, dark);
    if (c.goldTooth) px(cx + 1, my, 2, 1, '#e2b63a');
    if (c.gap) px(cx - 1, my, 1, 1, dark);
  } else if (mood === 'bravo') {
    px(cx - 4, my + 1, 8, 2, dark); px(cx - 3, my + 1, 6, 1, teeth); px(cx - 5, my + 2, 1, 1, dark); px(cx + 4, my + 2, 1, 1, dark);
  } else px(cx - 3, my + 1, 6, 1, c.lips || dark);
  if (c.lips && mood !== 'serio') px(cx - 5, my - 1, 10, 1, c.lips);

  // pelos do rosto
  if (c.beard) { for (let y = my - 2; y < top + hh * 2; y++) { const w = Math.max(3, hw - 3 - Math.max(0, y - (my + 2)) * 1.4); px(cx - w, y, w * 2, 1, c.beard); } px(cx - 4, my + (mood === 'feliz' ? 0 : 1), 8, mood === 'serio' ? 1 : 2, mood === 'serio' ? '#5a2a20' : dark); if (mood === 'feliz') px(cx - 3, my, 6, 1, teeth); }
  if (c.stache) { if (c.bigStache) { px(cx - 6, my - 2, 12, 2, c.stache); px(cx - 7, my - 1, 2, 2, c.stache); px(cx + 5, my - 1, 2, 2, c.stache); } else if (c.thinStache) px(cx - 4, my - 1, 8, 1, c.stache); else px(cx - 4, my - 2, 8, 2, c.stache); }
  if (c.goatee) px(cx - 2, my + 4, 4, 3, c.stache);
  if (c.toothpick && mood !== 'feliz') { px(cx + 3, my + 1, 4, 1, '#e8d8a8'); px(cx + 7, my, 2, 1, '#e8d8a8'); }

  // contorno: pinta de escuro todo pixel vazio vizinho de pixel cheio
  const im = g.getImageData(0, 0, N, N), d = im.data, solid = (x, y) => x >= 0 && y >= 0 && x < N && y < N && d[(y * N + x) * 4 + 3] > 0;
  const mark = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) mark.push((y * N + x) * 4);
  for (const i of mark) { d[i] = OUT[0]; d[i + 1] = OUT[1]; d[i + 2] = OUT[2]; d[i + 3] = 255; }
  g.putImageData(im, 0, 0);

  const url = cv.toDataURL();
  cache.set(key, url);
  return url;
}

export const bustImg = (id, mood, cls = 'bust') => `<img class="${cls}" src="${bust(id, mood)}" alt="">`;
export const hasBust = (id) => id in CAST;
