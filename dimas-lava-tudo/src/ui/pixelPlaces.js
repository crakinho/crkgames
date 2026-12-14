// Ilustrações em pixel art (64x40) dos lugares da noite. Desenhadas em baixa resolução, pixel a pixel,
// e ampliadas sem suavizar. Paleta curta por cena, luz da lua/lâmpada definindo volume.
const W = 64, H = 40;

function scene(draw) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const P = (x, y, col) => R(x, y, 1, 1, col);
  draw(R, P);
  return c.toDataURL();
}

// céu noturno com dithering e estrelas, comum às três
function ceu(R, P, seed) {
  R(0, 0, W, H, '#1b1a33');
  for (let y = 0; y < 16; y++) for (let x = 0; x < W; x++) if ((x + y) % 2 === 0 && y > 8) P(x, y, '#232246');
  let s = seed; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 14; i++) P((rnd() * W) | 0, (rnd() * 14) | 0, rnd() < 0.3 ? '#fff6c8' : '#8a88b8');
}

export const CASA = () => scene((R, P) => {
  ceu(R, P, 3);
  // lua minguante
  R(50, 3, 6, 6, '#f6e8a8'); R(52, 3, 5, 5, '#1b1a33'); P(50, 4, '#fff6c8');
  // morro/vizinhança ao fundo
  R(0, 22, 14, 18, '#2a2a4a'); R(2, 19, 8, 3, '#2a2a4a'); P(4, 24, '#e8c04a'); P(8, 27, '#e8c04a');
  R(52, 24, 12, 16, '#2a2a4a'); P(56, 27, '#e8c04a');
  // casa: parede rosa com sombra no lado direito
  R(16, 20, 32, 16, '#f2b8b0'); R(38, 20, 10, 16, '#c98a84'); R(16, 20, 32, 1, '#ffd6cc');
  // telhado de barro em degraus
  for (let i = 0; i < 8; i++) R(14 + i * 2 - 2, 19 - i, 40 - i * 4 + 4, 1, i % 2 ? '#b06a44' : '#c87a4a');
  R(12, 19, 40, 2, '#8a4a2a');
  // chaminé com fumaça
  R(40, 10, 3, 6, '#7a6a5a'); P(41, 8, '#5a5a7a'); P(42, 6, '#4a4a6a'); P(41, 4, '#3a3a5a');
  // janela acesa com luz caindo
  R(21, 24, 8, 7, '#2a1608'); R(22, 25, 6, 5, '#ffd870'); R(24, 25, 1, 5, '#2a1608'); R(22, 27, 6, 1, '#2a1608'); P(22, 25, '#fff6c8');
  R(20, 36, 10, 1, '#ffd87044');
  // porta verde-água
  R(33, 25, 7, 11, '#2f8f78'); R(34, 26, 5, 9, '#4fb89a'); P(38, 31, '#e8c04a');
  // calçada e muretinha
  R(0, 36, W, 4, '#4a4a5a'); R(0, 36, W, 1, '#6a6a7a');
  // vaso de planta
  R(12, 33, 3, 3, '#b06a44'); P(12, 31, '#5aa86a'); P(14, 30, '#5aa86a'); P(13, 32, '#3f8a5a');
  // gato na janela
  P(27, 29, '#1d2230'); P(26, 28, '#1d2230'); P(28, 28, '#1d2230'); P(27, 30, '#1d2230');
});

export const ESCRITORIO = () => scene((R, P) => {
  // interior à noite: parede verde-água com lâmpada
  R(0, 0, W, H, '#2f5a54'); for (let y = 0; y < 26; y += 2) for (let x = (y / 2) % 2; x < W; x += 2) P(x, y, '#2a524c');
  // facho da lâmpada (triângulo amarelado)
  for (let y = 4; y < 30; y++) { const w = (y - 4) * 1.4; R(32 - w / 2, y, w, 1, '#4a7a6a'); }
  R(30, 0, 1, 3, '#1d2230'); R(28, 3, 6, 2, '#e8c04a'); R(29, 5, 4, 1, '#fff6c8');
  // quadro de avisos com papéis
  R(4, 6, 16, 12, '#b06a44'); R(5, 7, 14, 10, '#d9a86a');
  R(6, 8, 5, 6, '#fffaf0'); R(12, 9, 6, 4, '#f2b8b0'); R(7, 10, 3, 1, '#7a7a8a'); R(7, 12, 2, 1, '#7a7a8a'); P(8, 8, '#e8312a'); P(14, 9, '#2a55b8');
  // monitor CRT
  R(36, 10, 18, 13, '#cfc4ac'); R(37, 11, 16, 11, '#a49c8a'); R(38, 12, 14, 9, '#1a3a5a');
  R(39, 13, 8, 1, '#6af0a8'); R(39, 15, 11, 1, '#6af0a8'); R(39, 17, 6, 1, '#6af0a8'); P(46, 17, '#6af0a8');
  R(42, 23, 6, 2, '#8a8070');
  // mesa
  R(0, 26, W, 3, '#8a4a2a'); R(0, 26, W, 1, '#b06a44'); R(0, 29, W, 11, '#4a2a18'); R(4, 29, 2, 11, '#3a1e10'); R(58, 29, 2, 11, '#3a1e10');
  // telefone vermelho de disco
  R(8, 22, 10, 4, '#c23a2e'); R(7, 21, 12, 2, '#1d2230'); R(11, 23, 4, 2, '#fffaf0'); P(12, 23, '#c23a2e');
  // caneca, galão de shampoo e caixa de cera
  R(22, 22, 4, 4, '#fffaf0'); P(26, 23, '#fffaf0'); P(22, 22, '#e6dcc4');
  R(28, 18, 5, 8, '#2a55b8'); R(29, 17, 2, 1, '#e8c04a'); R(29, 20, 3, 3, '#fffaf0');
  R(55, 21, 7, 5, '#e8c04a'); R(56, 22, 5, 2, '#c89a2a');
});

export const BAR = () => scene((R, P) => {
  ceu(R, P, 11);
  // prédio vizinho escuro
  R(0, 10, 10, 30, '#2a2a4a'); P(3, 14, '#e8c04a'); P(6, 18, '#e8c04a');
  // fachada salmão
  R(8, 12, 50, 26, '#e8958a'); R(48, 12, 10, 26, '#c87a70'); R(8, 12, 50, 1, '#f2b8b0');
  // letreiro aceso
  R(10, 4, 46, 8, '#1d2230'); R(11, 5, 44, 6, '#c23a2e');
  // "BAR" em letras de 3x5 + lampadinhas em volta
  const L = { B: ['110', '101', '110', '101', '110'], A: ['010', '101', '111', '101', '101'], R: ['110', '101', '110', '101', '101'] };
  let lx = 24; for (const ch of 'BAR') { L[ch].forEach((r, j) => [...r].forEach((b, k) => { if (b === '1') R(lx + k * 2, 5 + j, 2, 1, '#fffaf0'); })); lx += 8; }
  for (let x = 12; x < 55; x += 3) { P(x, 5, '#ffcf7a'); P(x, 10, '#ffcf7a'); }
  P(11, 3, '#ffcf7a'); P(54, 3, '#ffcf7a');
  // toldo listrado
  for (let x = 8; x < 58; x += 4) { R(x, 13, 2, 4, '#fffaf0'); R(x + 2, 13, 2, 4, '#d06a5e'); }
  for (let x = 8; x < 58; x += 2) P(x, 17, x % 4 ? '#d06a5e' : '#fffaf0');
  // porta de aço meio aberta, luz âmbar saindo
  R(12, 20, 20, 18, '#3a3a44'); for (let y = 20; y < 26; y += 2) R(12, y, 20, 1, '#5a5a66');
  R(12, 26, 20, 12, '#ffb45a'); R(13, 27, 18, 11, '#ffcf7a');
  // mesa de sinuca vista pela porta
  R(15, 32, 14, 3, '#2f7a44'); R(14, 31, 16, 1, '#8a2a1a'); R(14, 35, 16, 1, '#8a2a1a'); P(18, 33, '#fffaf0'); P(24, 33, '#e8312a');
  // silhueta de um cara com taco
  R(28, 28, 2, 6, '#2a1608'); P(28, 27, '#2a1608'); P(29, 27, '#2a1608'); for (let i = 0; i < 6; i++) P(25 + i, 29 + i * 0.5 | 0, '#c9a26b');
  // janela com garrafas
  R(36, 22, 18, 10, '#2a1608'); R(37, 23, 16, 8, '#ffcf7a');
  for (let x = 38; x < 52; x += 3) { R(x, 26, 2, 5, ['#3f8a5a', '#7a3430', '#c89a2a', '#3f8a5a', '#7a3430'][(x / 3) % 5 | 0]); P(x, 25, '#1d2230'); }
  // calçada e cadeira de plástico vermelha
  R(0, 38, W, 2, '#4a4a5a'); R(55, 33, 6, 1, '#e8312a'); R(55, 34, 1, 4, '#e8312a'); R(60, 34, 1, 4, '#e8312a'); R(59, 29, 2, 4, '#e8312a');
  // vira-lata dormindo
  R(40, 36, 6, 2, '#b08050'); P(46, 36, '#b08050'); P(39, 35, '#b08050');
});
