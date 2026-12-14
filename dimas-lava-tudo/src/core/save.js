// Save no navegador (localStorage). Salva à noite, depois de fechar o caixa.
const KEY = 'dimas-lavatudo-save-v1';
const FIELDS = ['day', 'cash', 'owned', 'stock', 'rep', 'fiado', 'energy', 'tomorrow', 'known', 'hangover', 'indicacao', 'stats', 'rentPaid', 'debtDue', 'rentLate', 'sunday', 'wagesPaid', 'liso', 'cofre', 'terreno', 'ademarMet', 'trophies', 'festa', 'broken', 'fixed', 'paulistaDone', 'freeMode', 'endShown'];

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(FIELDS.map((k) => [k, state[k]])))); } catch {}
}
export function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.day ? s : null; } catch { return null; }
}
export function clearSave() { try { localStorage.removeItem(KEY); } catch {} }
