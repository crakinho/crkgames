// Estado persistente da partida (serializável → save/load).
export function createState() {
  return {
    day: 0,
    cash: 0,
    dayTime: 0,
    phase: 'night',          // 'day' | 'night'
    owned: [],               // ids de upgrades comprados
    stock: {},               // materiais: { shampoo: 6, cera: 2 }
    rep: 2.5,                // reputação 0..5 (estrelas)
    fiado: [],               // valores a receber amanhã
    rentPaid: 0,             // aluguel cobrado nesta noite
    over: false,
    energy: 0,               // ações no bar por noite
    tomorrow: null,          // modificador sorteado para amanhã
    today: null,
    known: false,            // já descobriu o que vem amanhã (fofoca)
    hangover: false,
    indicacao: false,
    stats: { earned: 0, served: 0, lost: 0 },
  };
}

export const serialize = (s) => JSON.stringify(s);
export const deserialize = (str) => ({ ...createState(), ...JSON.parse(str) });
