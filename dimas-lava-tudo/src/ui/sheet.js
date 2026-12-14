// Painel de atendimento (embaixo): aparece para o carro selecionado.
// Sem serviço: mostra o cliente e os serviços como botões grandes. Com serviço: diz o próximo passo.
import { customerAvatar } from './avatars.js';

const INFO = {
  basica: ['Básica', 'só água · jato'],
  ducha: ['Ducha', 'shampoo · jato'],
  completa: ['Completa', 'shampoo + cera · espuma e jato'],
};

export function createSheet(root, { quote, canDo, onChoose }) {
  let lastKey = '', car = null;

  root.addEventListener('click', (e) => {
    const id = e.target.closest('[data-svc]')?.dataset.svc;
    if (id && car) onChoose(car, id);
  });

  function render(c) {
    const name = (c.def?.name || c.name || c.id).replace(/ \d+$/, '');
    const head = `<div class="sh-head"><div class="av">${customerAvatar(c.seed)}</div><div><b>${c.special ? c.special.tag : 'Cliente'} · ${name}</b><small>${
      c.special ? 'serviço completo, sem ralar' : c.trait ? c.trait.line : c.indicado ? 'indicação do Tião' : 'quer lavar o carro'}</small></div></div>`;
    if (!c.service) {
      const ids = canDo('ducha') ? ['ducha', 'completa'] : ['basica', 'ducha', 'completa'];
      root.innerHTML = head + `<div class="sh-opts">${ids.map((id) => {
        const ok = canDo(id);
        return `<button data-svc="${id}" ${ok ? '' : 'disabled'}><b>${INFO[id][0]}</b><span class="price">R$ ${quote(c, id)}</span><small>${ok ? INFO[id][1] : id === 'completa' ? 'sem cera' : 'sem shampoo'}</small></button>`;
      }).join('')}${c.trait ? '<button data-svc="recusar" class="no"><b>Recusar</b><small>não atender</small></button>' : ''}</div>`;
    } else {
      root.innerHTML = head + `<p class="sh-next"><b>${INFO[c.service][0]} · R$ ${c.quoted}</b> — toque numa rampa acesa</p>`;
    }
  }

  return {
    update(selected, defs) {
      const c = selected && selected.state === 'waiting' && !selected.autoTo ? selected : null;
      const key = c ? `${c.uid}|${c.service}|${canDo('ducha')}|${canDo('completa')}` : '';
      if (key === lastKey) return;
      lastKey = key; car = c;
      root.hidden = !c;
      if (c) { c.def = defs.find((d) => d.id === c.id); render(c); }
    },
  };
}
