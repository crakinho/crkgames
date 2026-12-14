// Roteiro das 4 semanas (história principal). Cada dia pode ter: fala de abertura, mudança de movimento,
// chuva, máquina quebrada, visita da construtora, ajuda do doutor. Tudo em dados, fácil de ajustar.
export const STORY = {
  4: { say: 'Ô Osmazin, o patrão da firma vem aí hoje. Ele é chato, capricha!' },
  8: { say: 'O taxista gostou do serviço e espalhou no ponto. Vai chegar mais táxi essa semana.', spawnMul: 0.85 },
  10: { say: 'Chuva, rapaz. Ninguém lava carro com chuva... Hoje é lavagem de chuva: rápida e barata.', rain: true, spawnMul: 1.8 },
  11: { say: 'Parou de chover! Agora vem todo mundo com o carro imundo de barro.', spawnMul: 0.7, dirtMul: 1.4 },
  13: { say: 'Dona Lúcia mandou avisar: domingo que vem tem final valendo mil, com um tal de Paulista de fora. Treina essa sinuca.' },
  17: { say: 'Xi... a máquina de alta pressão pifou. Liga pro Seu Zeca, ou vai no jato velho mesmo (bem mais devagar).', broken: true },
  19: { say: 'Viu aqueles caras de capacete medindo o terreno? É a construtora. O Ademar tá de olho, hein.' },
  22: { say: 'O doutor do Opala ofereceu pagar um mês de lavagem adiantado. Ajuda no terreno!', doutor: true },
  23: { say: 'Última semana, Osmazin. É agora ou nunca. Cada carro conta.', spawnMul: 0.85 },
  27: { say: 'Amanhã o Ademar quer a resposta. Junta tudo no cofrinho hoje à noite!' },
};
export const storyFor = (day) => STORY[day] || null;
