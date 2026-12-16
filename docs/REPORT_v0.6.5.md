# Perfect 90 v0.6.5 — Football Balance & Player Agency

## Mudanças

- Passe fraco de jogador de linha tem uma janela de 350 ms em que o próprio passador fica fora da disputa. Companheiros e adversários podem dominar imediatamente se chegarem à bola. A restrição termina com o passe e permite a recuperação posterior. Passes limpos, rebotes, dribles e a proteção de 500 ms do goleiro seguem suas regras existentes.
- Durante uma construção da CPU, a pressão ou um avanço contido leva o diretor a procurar um receptor com linha aberta e espaço para dominar. Quando a frente fecha, a CPU pode circular para um apoio lateral. Nessa circulação, a próxima nota espera o novo portador. A defesa ainda pode fechar espaços, atrasar o avanço ou vencer nos desarmes sinalizados. O passe alternativo é escolhido pelas posições e pelos parâmetros táticos existentes, sem roubo automático ou ajuste para um placar-alvo.
- Os calibradores de dificuldade, as regras de pênalti, os julgamentos e a geração de HOLDs e acordes são os mesmos da base. A mudança nas situações em campo altera a contagem de comandos observados em partidas individuais.

## Normal, v0.6.4 → v0.6.5

Brasil × Argentina no Reverse, 180 s, sementes 1 e 6 por perfil. A posse da CPU é média do tempo com domínio da bola. As outras colunas somam as duas partidas. “Entradas no último terço” conta posses que alcançam essa zona.

| Perfil | Posse CPU | Alternâncias | Chutes CPU | Grandes chances CPU | Gols CPU | Construções iniciadas CPU | Entradas no último terço CPU | Pênaltis |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Intermediário | 36,8% → 41,7% | 31 → 36 | 12 → 11 | 5 → 4 | 2 → 3 | 13 → 15 | 10 → 14 | 1 → 1 |
| Avançado | 30,6% → 34,0% | 31 → 24 | 4 → 9 | 4 → 6 | 0 → 0 | 15 → 10 | 7 → 9 | 1 → 1 |
| Perfeito | 27,6% → 32,6% | 36 → 33 | 0 → 3 | 0 → 1 | 0 → 0 | 17 → 12 | 2 → 7 | 1 → 1 |

- Passes fracos de linha, ambos os lados. Ocorrências 9 → 8. Recolhimentos do próprio passador antes de 150 ms 5 → 0. Domínios de companheiro 2 → 1, de adversário 2 → 6 e interrupções 0 → 1. O teste isolado reproduziu o problema no passo seguinte e verificou a recuperação posterior.
- Contra o avançado, as finalizações da CPU passaram de cruzamentos, último passe e construção por passes para incluir chutes de fora. Contra o perfeito, a CPU finalizou por cruzamento, chute de fora e construção por passes. As amostras ainda terminaram sem gols adversários contra os perfis avançado e perfeito.
- A alteração favoreceu a progressão da CPU nesses dois perfis. O perfil intermediário teve um chute adversário a menos e mais entradas no último terço. Com duas sementes por perfil, as diferenças descrevem essa amostra.

## Validação

- 35 testes únicos passaram entre passe fraco, circulação da CPU, oportunidades defensivas, regras da v0.6, retenção do goleiro e preservação da pista após troca de posse.
- Seis partidas de referência e seis de comparação no Normal. A rodada candidata foi repetida uma vez durante a checagem. Dois jogos pontuais do intermediário na semente 6, 120 s. Fácil terminou 2–0 para o jogador, com três chutes da CPU. Difícil terminou 0–2, com quatro chutes e três grandes chances da CPU.
- Typecheck e build de produção passaram. O Vite avisou que o arquivo JavaScript principal ultrapassa 1.600 kB minificados.
- Para repetir o comparativo, defina a variável P90_BALANCE_REPORT com o caminho do JSON e rode npm test -- tests/simulation/balance-report-065.test.ts. Para os dois jogos pontuais, acrescente P90_BALANCE_LEVELS=1.
- A matriz de 108 partidas e novos benchmarks de renderização ficaram fora desta rodada. A v0.6.4 é a referência para câmera, interface, apresentação e desempenho.
