// Paletas fechadas do mundo 3D (a interface não passa por aqui). Cores autorais, pensadas pro boteco e pra rua.
// Cada cor do quadro vira a mais próxima da paleta (com pontilhado leve entre as duas mais próximas).
export const PALETTES = {
  // 1. Boteco: quente e terroso, verde de garrafa, creme de azulejo, noite em azul petróleo
  boteco: ['#1a1410', '#2e211a', '#4a3226', '#6b4630', '#8f5f3c', '#b8814f', '#ddb27a', '#f2dcae', '#fff6e0',
    '#5a1f1c', '#9a3328', '#d0543a', '#ef8a54', '#1d2e2c', '#25463a', '#2f6b47', '#4f9a55', '#94c96a',
    '#17222e', '#24384a', '#3a5c74', '#6f93a8', '#e2b63a', '#c8c0b0'],
  // 2. Sépia de fotografia antiga: poucos tons, muito marrom, acentos de vermelho e verde de sinuca
  sepia: ['#140f0c', '#2a1f18', '#45332a', '#634a3a', '#86664f', '#a88768', '#c9ab88', '#e6d2b2', '#fbf1dc',
    '#7a2b22', '#b84a32', '#2c4a34', '#4f7f4a', '#8aa86a', '#3a4450', '#d8a040'],
  // 3. Noite de rua: frio com luzes quentes, saturação maior, cara de quadrinho
  noite: ['#0d0f1a', '#1a1d33', '#2a2f52', '#3d4775', '#566c9c', '#8aa3c8', '#c9d6e6', '#f4f1ea',
    '#2a1a22', '#5a2a34', '#a83c3c', '#e86a48', '#f6a64a', '#ffe08a', '#1f3a2e', '#2f6a44', '#58a858', '#a6d86a',
    '#4a3a34', '#7a6050', '#b08c68', '#dcc0960'.slice(0, 7)],
};
