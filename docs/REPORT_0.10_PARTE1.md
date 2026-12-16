# Perfect 90 — 0.10.0 Rhythm Mastery, Parte 1: relatório

Base: 0.9.0 (cópia intacta usada para todas as comparações, rodando na mesma máquina).
Simulações sem tela com os agentes de `tests/simulation/agents.ts`. Medições de navegador no Chrome
sem tela e sem GPU, com celular emulado (CPU 4× mais lenta). Nada foi testado em aparelho físico:
não havia nenhum disponível neste ambiente.

## Decisões tomadas com o usuário
- **Duas partes.** Esta entrega cobre baseline, acertos sem efeito, identidade e variações das frases, domínio por frase e Treino. A Parte 2 cobre editor interno, áudio/sincronização, balanceamento (pressão, linhas de passe, goleiro, transições) e o relatório final.
- **Domínio na partida: selo curto.** Uma frase tocada sem erro pisca o nome em dourado por um instante. Na primeira vez que vira DOMINADA, aparece "DOMINADA: NOME".

## 1. Baseline (0.9.0) e investigação
- **Matriz nova** (`tests/simulation/matrix.ts`): 30 sementes × 3 dificuldades × 3 jogadores (perfeito, intermediário, aleatório) = 270 partidas de 3 min no Reverse. Os dados brutos ficam em `docs/audit/matrix-0.9.0.json`.
- **Referências do documento, reproduzidas:**
  - acerto sem efeito: 2,23% nas 270 partidas (a referência era 2,3%);
  - notas por minuto no Normal: 88 com o jogador perfeito, 87 com o intermediário (referência: 87).
- **Ociosidade.** O número do documento (21%) vem da tabela de ritmo do agente bom (`pace-0.9.0.json`), que dá 21,0% no Normal. A matriz usa a partida inteira, com bolas paradas e gols, e por isso dá 29–46%. As duas medidas estão no relatório sempre lado a lado com a mesma metodologia.
- **Por que o jogador perfeito não sofre gols:** o adversário nunca chega a finalizar contra ele. Foram 0 chutes no Fácil e no Difícil e 0,13 por partida no Normal.
  - Uma DISPUTA, PRESSÃO ou MARCAÇÃO perfeita sempre recupera a bola.
  - O adversário só finaliza numa frase crítica (portador a até 24 m do gol) ou depois de uma sequência de erros do jogador.
  - Não é um gol escondido nem uma punição ausente: é a regra "defesa perfeita segura", que o documento manda preservar.
  - O caminho para o Difícil ficar mais exigente sem placar pré-decidido é o adversário criar chances por inteligência tática (chute de média distância, passe de ruptura). Essas chances viram notas de DEFESA que o jogador perfeito ainda defende. Isso entra no balanceamento da Parte 2.
- **Variação entre dificuldades:** o jogador perfeito faz mais gols no Difícil (5,3) que no Fácil (2,5). Há mais notas, logo mais jogadas. O intermediário sofre mais no Difícil (0,87 contra 0 no Fácil). A dificuldade já cresce por densidade; a inteligência tática fica para a Parte 2.

## 2. Acertos sem efeito: causa raiz e correção
Diagnóstico em 162 partidas (`timeout` = a nota esperou a bola e o prazo acabou):

| Causa | O que acontecia | Correção |
|---|---|---|
| Passe que passava do receptor | O alvo do passe era calculado quando a nota era planejada, ~1,4 s antes. Na hora do passe o receptor já tinha corrido e a bola passava por ele. Resultado: lateral, tiro de meta ou posse perdida. | O passe é jogado na corrida do receptor (`leadTarget`, até 4 m à frente). |
| Goleiro roubando passe colado nele | A exceção "goleiro sempre vem na bola da área" valia desde o primeiro metro do passe. | A exceção só vale depois de 4 m de percurso. |
| Passe que não vai chegar (curto, fora ou cortado) | As notas do receptor continuavam na pista e podiam ser acertadas à toa. | Somem na hora, como cancelamento neutro (não julgado, sem penalidade). |
| Bola ainda a caminho | O prazo de espera da nota acertada vencia enquanto a bola voava ou o companheiro ainda ia passar. | A nota acertada espera a bola enquanto ela vem para o atleta (no máximo 1,6 s a mais). |
| Especial cancelando nota já acertada | O botão de especial ou a nota dourada da PRESSÃO TOTAL invalidava a jogada que o jogador tinha acabado de acertar. | O especial espera a nota acertada acontecer. A nota dourada entra na fila antes de disparar o especial. |

**Resultado** (mesmas 270 partidas, mesmo critério da auditoria: nota principal acertada cujo lance não aconteceu em campo):
- **2,23% → 0,02%.**
- Na auditoria física de 130 partidas: **2,3% → 0%**.
- **Executado / convertido / neutro:** nenhuma conversão foi necessária. Não há nota que vire outra ação depois de acertada, e o número acima não esconde nada atrás de "convertido".
- **Cancelamentos neutros antecipados:** 24 notas por partida em média. A maioria são notas que antes caíam no cancelamento por troca de posse, só que mais tarde; agora somem antes de poderem ser tocadas. Elas aparecem separadas na telemetria (`neutralEarly`).
- **Efeito colateral no futebol:** passes completados sobem e trocas de posse caem (Normal 7,7 → 6,8 por minuto). A bola rola um pouco mais com o time que a tem.
- O teste de sequência de erros do Fácil precisou de janela maior (22 → 30 s). As cinco falhas defensivas levam mais tempo para se acumular porque notas de passe perdido agora somem antes. As seis sementes continuam abrindo a chance e sofrendo o gol.

## 3. Identidade das frases e variações versionadas
- **Assinatura** (`skeleton` em `validate.ts`): ações principais em ordem, passos, holds e duração, acordes, finalização de primeira e nota dourada. Enfeites (toques, fintas, aproximações) não fazem parte dela.
- **15 frases ganharam uma variação B autoral e versionada** (`variants: [{ id: "B", version: 1, charts }]`):
  - TABELA RELÂMPAGO, TOQUE CURTO, TRIÂNGULO, PIVÔ;
  - GINGA, ELÁSTICO, PEDALADA, CANETA;
  - CONTRA MORTAL, TRÊS TOQUES, FINTA E CHUTE, CHUTE CRUZADO;
  - COBERTURA, LINHA DE PASSE, PRESSÃO ALTA.
- O validador recusa uma variação que mude a assinatura em qualquer dificuldade, e um teste prova isso com uma variação errada.
- **Quando a B aparece:** só nas frases que o jogador já domina naquela dificuldade, uma vez sim, uma vez não. A lista de frases dominadas entra nas opções da partida, então o replay escolhe igual.
- **Ritmo mantido na partida:**
  - Até um passo (colcheia) de atraso, a nota fica no tempo dela e o atleta executa quando está pronto. Antes, a frase inteira escorregava.
  - Uma MARCAÇÃO a menos de quatro passos da resposta anterior agora é o mesmo defensor ainda acompanhando (passo de aproximação). Antes era uma nova ação do adversário, impossível a cada meio tempo, que sempre atrasava a frase.

  Frases que terminaram com o ritmo intacto (sem deslizar nem perder enfeite), 3 sementes por nível. "Antes" é a lógica de ritmo da 0.9, já com as correções de acertos sem efeito:

  | | Antes | 0.10 |
  |---|---|---|
  | Fácil | 60% | 91% |
  | Normal | 54% | 83% |
  | Difícil | 45% | 75% |

  As que não estão intactas são cortadas pelo lance (posse, bola parada, ação impossível) e terminam sem penalidade.
- **Dois polegares:** a variação B passa pelas mesmas regras de polegar, holds, acordes e rajadas nas três dificuldades (0 erros no catálogo).
- `CATALOG_VERSION` passou para "0.10.0". Os recordes de 0.9.0 ficam separados dos novos.

## 4. Domínio por frase
- `PhraseTracker` acompanha cada execução até a última nota. O diretor planeja a frase antes de ela ser tocada, então "fim do planejamento" não é "fim da frase". Ao final, ele emite `PHRASE_RESULT` com notas, acertos, perfeitos, erros, precisão e se foi concluída ou cortada.
- `MasteryStore` (guardado no aparelho, `perfect90.mastery.v1`) registra por frase e dificuldade: exposição, tentativas, conclusões, notas, acertos, perfeitos, erros e as últimas tentativas.
- **Domínio é consistência.**
  - **DOMINADA:** nas últimas 5 tentativas, pelo menos 3 concluídas sem erro, média de 90% ou mais e dispersão (desvio padrão) de até 8 pontos.
  - **CONSISTENTE:** média de 75% ou mais e dispersão até 15.
  - Uma execução perfeita isolada não basta. Alternar 100% e 40% não domina.
  - Frases cortadas pelo lance contam como exposição, não como tentativa.
- **Na pista:** selo dourado curto ao concluir sem erro; "DOMINADA: NOME" na primeira vez.

## 5. Treino
- Acesso pelo menu principal (TREINO) e pelo resultado da partida. O resultado abre o Treino já na frase com mais erros daquela partida. Lá, JOGAR volta para uma nova partida com as mesmas configurações (seleções, dificuldade, duração).
- Na configuração, o jogador escolhe:
  - escola (todas ou uma das 8; a lista mostra as frases que mais usam aquela dimensão);
  - frase, com o nível de domínio;
  - dificuldade;
  - velocidade: 50%, 75% ou 100%;
  - variação A/B, quando existe.

  As escolhas ficam salvas no aparelho.
- **VER:** a frase toca sozinha, nota a nota, com o groove e o motivo da família.
- **TREINAR:** a frase em loop, com um compasso de contagem e um compasso de respiro entre as voltas, sem adversário e sem consequência.
  - Cada toque mostra NO TEMPO, CEDO ou TARDE em milissegundos (sempre corrigidos pela calibração de latência do jogador).
  - Cada volta mostra a precisão e a tendência média (cedo ou tarde).
- **Velocidade reduzida** baixa o andamento (BPM), não alarga as janelas. As notas ficam mais espaçadas e o critério continua o mesmo.
- Só voltas a 100% contam para o domínio. Treino lento é aprendizado; a demonstração nunca conta.
- Feito sobre o mesmo motor de ritmo, a mesma pista (vertical ou horizontal) e os mesmos botões da partida.

## 6. Medições: 0.9.0 → 0.10.0 Parte 1

**Matriz** (270 partidas, `docs/audit/matrix-0.10.0-p1.json`; média e desvio padrão dos gols pró):

| Combinação | Gols pró 0.9 → 0.10 (dp) | Gols contra | Precisão % | Notas/min | Pista parada % | Família repetida | Acerto sem efeito |
|---|---|---|---|---|---|---|---|
| fácil/perfeito | 2,5 (1,25) → 2,73 (1,53) | 0 → 0 | 100 → 100 | 68 → 69 | 34,1 → 35,6 | 1,5% → 2,0% | 2,2% → 0% |
| fácil/intermediário | 0,83 (0,70) → 0,70 (0,75) | 0 → 0,07 | 73,7 → 74,0 | 68 → 71 | 30,8 → 30,8 | 1,8% → 2,7% | 2,51% → 0% |
| fácil/aleatório | 0 → 0 | 4,37 → 4,77 | 11,3 → 11,6 | 67 → 73 | 46,0 → 45,6 | 3,5% → 4,2% | 1,12% → 0% |
| normal/perfeito | 3,2 (1,40) → 2,93 (1,46) | 0 → 0 | 100 → 100 | 88 → 92 | 32,3 → 32,4 | 2,5% → 2,1% | 2,1% → 0% |
| normal/intermediário | 0,70 (0,79) → 0,53 (0,73) | 0,43 → 0,27 | 71,5 → 70,4 | 87 → 96 | 28,8 → 27,8 | 2,6% → 2,4% | 2,03% → 0% |
| normal/aleatório | 0 → 0 | 5,5 → 5,53 | 13,8 → 14,2 | 84 → 97 | 42,9 → 42,3 | 3,4% → 5,2% | 1,36% → 0% |
| difícil/perfeito | 5,3 (1,62) → 5,33 (1,63) | 0 → 0 | 100 → 100 | 136 → 147 | 31,8 → 32,8 | 1,6% → 2,1% | 2,76% → 0,02% |
| difícil/intermediário | 0,27 (0,58) → 0,40 (0,86) | 0,87 → 1,07 | 65,3 → 65,0 | 134 → 144 | 28,8 → 29,5 | 2,0% → 1,9% | 2,02% → 0,12% |
| difícil/aleatório | 0,03 (0,18) → 0 | 5,83 → 6,03 | 16,9 → 17,1 | 123 → 142 | 42,2 → 38,0 | 5,6% → 4,5% | 1,26% → 0,15% |

Nenhuma partida inconclusa e nenhum estado inválido nas 540 partidas das duas versões.

**Auditoria física** (130 partidas, `docs/audit/0.10.0-p1.json`):

| | 0.9.0 | 0.10.0 P1 |
|---|---|---|
| NaN / saltos da bola | 0 / 0 | 0 / 0 |
| Maior passo da bola (m) | 0,84 | 0,88 |
| Maior velocidade da bola (m/s) | 50,5 | 53 |
| Acerto sem efeito | 2,3% | 0% |

**Ritmo** (agente bom, 3 sementes, `pace-0.10.0-p1.json`):

| | Notas/min 0.9 → 0.10 | Pista parada % | Atletas (m/s) |
|---|---|---|---|
| Fácil | 66 → 68 | 26,5 → 27,7 | 4,07 → 3,72 |
| Normal | 87 → 94 | 21,0 → 26,3 | 4,62 → 4,61 |
| Difícil | 145 → 149 | 19,6 → 18,6 | 5,34 → 4,95 |

**Desempenho, mesma máquina, rodadas intercaladas** (`perf-same-env-*.json`):

| | Desktop FPS | Celular emulado FPS | Quadros > 50 ms | Memória (MB) |
|---|---|---|---|---|
| 0.9.0 (3 rodadas) | 56,2 / 52,5 / 55,8 | 37,3 / 35,9 / 36,2 | 89 / 88 / 73 | 16–19 |
| 0.10.0 P1 (3 rodadas) | 58,9 / 54,3 / 57,3 | 37,8 / 36,2 / 36,9 | 77 / 78 / 77 | 14–23 |

A máquina estava mais lenta hoje que nas medições da 0.9 (45 FPS então). Na comparação justa,
mesma hora e mesma máquina, a 0.10 fica igual ou um pouco melhor. Não há erros de página.

**Degradê inferior:** `comparacao-degrade-vertical.png` e `comparacao-degrade-horizontal.png`
mostram 0.9.0 e 0.10.0 na mesma semente. A luminância da faixa medida linha a linha é igual
(diferença só onde o campo aparece através do degradê). O componente da pista não foi alterado.

## 7. Testes
- **Vitest: 214 aprovados, 5 opcionais pulados.** Novos testes:
  - `hits.test.ts`: acertos sem efeito abaixo de 1,3% para os três jogadores nas três dificuldades, sem estado inválido;
  - `mastery.test.ts`: variações e assinatura, ritmo intacto em partidas, rastreio de frase, domínio por consistência, persistência e dados corrompidos;
  - `training.test.ts`: demonstração perfeita para as 60 frases × 3 dificuldades, velocidade, cedo/tarde, contagem só a 100%, ninguém tocando, variação B;
  - `matrix.test.ts`: a matriz de 270 partidas (opcional, `MATRIX=`).
- **Playwright:** os 17 testes da 0.9 mais `training.spec.ts` (Treino em retrato e paisagem com toques simulados nos botões reais: menu, troca de frase, VER, SAIR, TREINAR, recarregar mantendo a escolha). Rodada completa: **19/19 aprovados** (10,9 min).
- O replay determinístico continua idêntico nas três dificuldades (`replay.test.ts`).

## 8. Problemas pendentes e limites
- **Densidade subiu** (Normal 88 → 92–97 notas/min, Difícil 136 → 142–147). Não houve preenchimento de silêncio:
  - frases menos cortadas e menos deslizadas acabam mais rápido;
  - há menos trocas de posse;
  - a próxima frase vem antes.

  Se o Difícil ficar cansativo, a Parte 2 pode alargar a fronteira entre frases. É uma decisão de feeling que precisa de alguém jogando.
- **Velocidade média dos atletas caiu** no Fácil (4,07 → 3,72 m/s) e no Difícil (5,34 → 4,95 m/s). Com passes que chegam ao pé, há menos corrida atrás de bola perdida. A velocidade máxima e a da bola não mudaram.
- **Pista parada no Normal** (tabela de ritmo, 3 sementes): 21 → 26%. Na matriz de 270 partidas a mesma medida fica estável (32,3 → 32,4% no perfeito). Com 3 sementes a medida é ruidosa.
- O **adversário ainda não cria chances** contra um jogador perfeito (ver seção 1). Fica para o balanceamento da Parte 2.
- **Motivos das famílias** continuam sem ter sido ouvidos por uma pessoa. O áudio do Treino é o mesmo da partida.
- **Treino não roda o futebol:** pratica a frase, não o lance. Foi escolhido para "praticar sem interferência do adversário".
- **Parte 2:** editor interno, auditoria de áudio e relógio, balanceamento tático e relatório final.
- Sem aparelho físico. Tudo o que é toque foi testado com eventos de toque simulados no Chrome sem tela.
