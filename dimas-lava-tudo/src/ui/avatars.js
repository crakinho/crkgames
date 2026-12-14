// Avatares desenhados em SVG (sem imagens externas). Mesmo cliente = mesmo rosto.
const SKIN = ['#f1c7a0', '#e0ac7e', '#c68a5a', '#9c6640', '#6e4a32'];
const HAIR = ['#1d1612', '#3b2a1e', '#6b4b2e', '#8a8a86', '#c9b48a'];
const SHIRT = ['#2f6aa3', '#b8352b', '#3f7a44', '#e7d35a', '#5b5b5b', '#e9e2d3'];

function face({ skin, hair, shirt, cap, mustache, glasses }) {
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#ddd5c4"/>
<path d="M6 40c1-9 7-12 14-12s13 3 14 12z" fill="${shirt}"/>
<circle cx="20" cy="18" r="9.5" fill="${skin}"/>
${cap ? `<path d="M10 16a10 9 0 0 1 20 0z" fill="${cap}"/><rect x="18" y="14" width="15" height="3" rx="1.5" fill="${cap}"/>` : `<path d="M10.5 17a9.5 9 0 0 1 19 0c-3-3-6-4-9.5-4s-6.5 1-9.5 4z" fill="${hair}"/>`}
<circle cx="16.5" cy="19" r="1.2" fill="#1d1612"/><circle cx="23.5" cy="19" r="1.2" fill="#1d1612"/>
${glasses ? '<g fill="none" stroke="#1d1612" stroke-width="1"><circle cx="16.5" cy="19" r="2.8"/><circle cx="23.5" cy="19" r="2.8"/><path d="M19.3 19h1.4"/></g>' : ''}
${mustache ? `<path d="M15.5 23.5q4.5-2.5 9 0q-4.5 1.5-9 0z" fill="${hair}"/>` : '<path d="M17 24q3 1.6 6 0" stroke="#5a3a28" stroke-width="1" fill="none"/>'}
</svg>`;
}

export const DIMAS = face({ skin: '#a8714a', hair: '#2a1d14', shirt: '#f2efe8', cap: '#b8352b', mustache: true });

export const CIDA = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#ddd5c4"/>
<path d="M6 40c1-9 7-12 14-12s13 3 14 12z" fill="#b8352b"/>
<circle cx="20" cy="9" r="5" fill="#2a1d14"/>
<circle cx="20" cy="18" r="9.5" fill="#c68a5a"/>
<path d="M10.5 18a9.5 9.5 0 0 1 19 0c-2-4-5-6-9.5-6s-7.5 2-9.5 6z" fill="#2a1d14"/>
<circle cx="16.5" cy="19" r="1.2" fill="#1d1612"/><circle cx="23.5" cy="19" r="1.2" fill="#1d1612"/>
<circle cx="10.5" cy="21" r="1.4" fill="#e7c34a"/><circle cx="29.5" cy="21" r="1.4" fill="#e7c34a"/>
<path d="M16.5 23.5q3.5 2.2 7 0" stroke="#8e2f2a" stroke-width="1.4" fill="none"/></svg>`;

export function customerAvatar(seed) {
  let s = seed % 233280;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const pick = (a) => a[Math.floor(r() * a.length)];
  return face({ skin: pick(SKIN), hair: pick(HAIR), shirt: pick(SHIRT), cap: r() < 0.25 ? pick(SHIRT) : null, mustache: r() < 0.35, glasses: r() < 0.25 });
}

// retratos em pixel art substituem os SVG simples
import { img, makeLook, LOOKS } from './portraits.js';
export const DIMAS_PX = img(LOOKS.dimas, 'feliz');
export const NALDO_PX = img(LOOKS.naldo, 'feliz');
export const NEGOZE_PX = img(LOOKS.negoze, 'serio');
export const customerPx = (seed, mood) => img(makeLook(seed), mood);
