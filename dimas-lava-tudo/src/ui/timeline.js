// "Chegando": próximos clientes com o carro desenhado, nome, tempo e pedido.
// O primeiro da fila tem barra de contagem; pedidos e especiais ganham etiqueta colorida.
const CAR = (color, type) => type === 'sedan'
  ? `<svg viewBox="0 0 60 26"><path d="M3 18v-5l8-2 7-6h18l8 6 12 2v5z" fill="${color}" stroke="#0006" stroke-width="1"/><path d="M20 7h7v5h-11zM30 7h6l6 5h-12z" fill="#2b3a44"/><circle cx="15" cy="19" r="4.5" fill="#1a1a1a"/><circle cx="46" cy="19" r="4.5" fill="#1a1a1a"/></svg>`
  : `<svg viewBox="0 0 60 26"><path d="M4 18v-6l7-2 6-6h20l8 7 11 1v6z" fill="${color}" stroke="#0006" stroke-width="1"/><path d="M19 6h8v5h-12zM30 6h6l6 5h-12z" fill="#2b3a44"/><circle cx="16" cy="19" r="4.5" fill="#1a1a1a"/><circle cx="45" cy="19" r="4.5" fill="#1a1a1a"/></svg>`;

export function createTimeline(root) {
  root.innerHTML = '<div class="tl-label">Chegando</div><div class="tl-row"></div>';
  const row = root.querySelector('.tl-row');
  let last = '';
  return {
    update(items, show) {
      root.hidden = !show || !items.length;
      if (root.hidden) return;
      const key = items.slice(0, 4).map((i) => `${i.def.id}${Math.ceil(i.in)}${i.trait?.id}${i.special?.id}`).join('|');
      if (key === last) return;
      last = key;
      row.innerHTML = '';
      items.slice(0, 4).forEach((i, n) => {
        const el = document.createElement('div');
        const tag = i.special ? ['patrão', 'sp'] : i.indicado ? ['indicado', 'ind'] : i.trait ? [i.trait.tag, i.trait.id] : null;
        el.className = 'tl' + (n === 0 ? ' next' : '');
        const secs = Math.ceil(i.in);
        el.innerHTML = `${CAR(i.special ? i.special.color : i.def.color, i.def.model?.type)}
          <div class="tl-txt"><b></b><span>${secs <= 0 ? 'no portão' : `em ${secs}s`}</span></div>
          ${tag ? `<em class="tl-tag ${tag[1]}"></em>` : ''}
          ${n === 0 ? `<i class="tl-bar" style="--p:${Math.max(0, Math.min(1, 1 - i.in / 20))}"></i>` : ''}`;
        el.querySelector('b').textContent = (i.def.name || i.def.id).replace(/ \d+$/, '');
        if (tag) el.querySelector('.tl-tag').textContent = tag[0];
        row.append(el);
      });
    },
  };
}
