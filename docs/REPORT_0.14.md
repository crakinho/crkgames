# Perfect 90 — 0.14.0 "Sensação competitiva"

O que foi feito, como foi medido, o que mudou nos números e o que ficou de fora. Nada aqui substitui o teste humano: todos os números vêm de robôs e de navegador headless.

## Escopo entregue e cortes

- **Entregue:**
  - medição da 0.13.1 (linha de base);
  - CHUTE PERFEITO: motor, barra na tela, replay e testes;
  - pista horizontal mais longa (layout A);
  - rebalanceamento das três dificuldades;
  - pressão da CPU;
  - reavaliação da COPA.
- **Cortado a pedido do dono durante o trabalho:**
  - layout horizontal B (60% campo / 40% pista);
  - treino de finalização no Treino;
  - vídeos comparativos;
  - medições de FPS, memória e latência;
  - amostras grandes (passaram de 24 para 8 partidas por célula, e de 1.008 para 768 copas).
- **Cópia para voltar atrás:** `perfect-90-v0.13.1.zip`.

## 1. Linha de base (0.13.1)

**Como foi medido:**
- `tests/simulation/competitive.test.ts` (`COMP=<arquivo> COMP_SEEDS=24`);
- 3 dificuldades × 4 perfis × 24 sementes = 288 partidas de 180 s, na variante reverse, com o grupo 3-4-3;
- 8 pares de seleções (`TEAMS[i % 8]` contra `TEAMS[(i + 3) % 8]`), as mesmas sementes para todos os perfis (pareado).

**Perfis** (`tests/simulation/profiles.ts`). Os erros são correlacionados: um erro aumenta a chance do próximo, e o efeito cai pela metade a cada nota.

| perfil | não aperta | coluna errada | desvio (ms) | soltar o hold cedo | 2º dedo do acorde | desvio na barra (ms) | não confirma a barra |
|---|---|---|---|---|---|---|---|
| iniciante | 20% | 10% | 110 | 50% | 35% | 120 | 25% |
| intermediário | 9% | 5% | 65 | 25% | 15% | 70 | 10% |
| avançado | 3% | 1,5% | 35 | 8% | 4% | 35 | 3% |
| perfeito | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Resultado** (dados brutos em `docs/audit/comp-baseline-0.13.1.json`). Colunas:
- vit/der: taxa de vitórias e de derrotas;
- GP/GC: gols pró e contra por jogo;
- prec: precisão nas notas, em %;
- chF/chC: chutes a favor e contra por jogo;
- g/ch: gols por chute.

| célula | vit | der | GP | GC | prec | chF | chC | g/ch |
|---|---|---|---|---|---|---|---|---|
| fácil/iniciante | 0 | 1 | 0 | 4,33 | 25 | 0,2 | 5,7 | 0 |
| fácil/intermediário | 0,58 | 0,17 | 1,13 | 0,38 | 73 | 6,4 | 0,7 | 0,175 |
| fácil/avançado | 0,96 | 0 | 2,17 | 0 | 93,5 | 8,8 | 0 | 0,248 |
| fácil/perfeito | 0,96 | 0 | 2,88 | 0 | 100 | 9,5 | 0 | 0,303 |
| normal/iniciante | 0 | 1 | 0 | 5,42 | 24 | 0,2 | 6,9 | 0 |
| normal/intermediário | 0,33 | 0,46 | 0,67 | 0,83 | 71 | 4,8 | 2,3 | 0,140 |
| normal/avançado | 0,96 | 0 | 2,17 | 0 | 93,8 | 9,7 | 0,2 | 0,224 |
| normal/perfeito | 0,96 | 0 | 2,71 | 0 | 100 | 9,9 | 0 | 0,273 |
| difícil/iniciante | 0 | 1 | 0 | 6,83 | 21 | 0 | 8,8 | 0 |
| difícil/intermediário | 0 | 0,83 | 0,21 | 1,83 | 70 | 2,7 | 4,5 | 0,078 |
| difícil/avançado | 0,96 | 0 | 3,33 | 0,08 | 93,7 | 10,3 | 0,5 | 0,324 |
| difícil/perfeito | 1 | 0 | 4,63 | 0 | 100 | 13,3 | 0 | 0,348 |

**Causas da facilidade, achadas no código:**
1. **O chute dependia só da nota e da construção.** Com 3 PERFEITOS numa chance clara, havia um piso de 40% a 62% (`flawlessFloor`/`flawlessHigh`), sem nenhuma exigência no momento do chute. Por isso o perfil avançado convertia 22% a 32% dos chutes.
2. **Inversão no Difícil.** O Difícil tem mais notas por minuto (96–116 contra 54–64 no Fácil), e portanto mais lances e mais chutes (13,3 contra 9,5 do perfil perfeito). A chance por chute era a mesma em todas as dificuldades: **mais notas viravam mais gols**.
3. **A defesa perfeita não sofre gol.** A DEFESA PERFEITA e a ÓTIMA eram sempre defesa (chance de gol 0). O passe ÓTIMO ou BOM nunca era cortado. Quem acerta 93% das notas quase não perde a bola nem leva gol.
4. **O pênalti PERFEITO era gol garantido** (chance 1). No Difícil, 6 de 21 gols do perfil perfeito vieram de pênalti.
5. **O intervalo entre chutes da CPU era igual em todas as dificuldades** (9 s).

**Pista horizontal na 0.13.1:**
- os alvos ficavam no meio da tela (50% da altura);
- o percurso útil das notas era de cerca de 87 px na resolução interna (270 px de altura);
- o tempo de leitura é o `leadMs` de cada dificuldade e não muda com a geometria.

## 2. CHUTE PERFEITO

**Arquivos:**
- `src/config/shot.config.ts`: parâmetros;
- `src/match/ShotBar.ts`: zona, centro e precisão, como funções puras;
- `src/match/MatchDirector.ts`: abrir, confirmar, fechar e cancelar;
- `src/ui/components/ShotBarView.ts`: desenho.

**Regras:**
- **Abre** depois de um CHUTE certo (PERFEITO, ÓTIMO ou BOM), só na variante reverse e fora do pênalti. Um especial que substitui o chute segue a regra antiga, sem barra.
- **Centro da zona:**
  - fica na batida que vem 1 tempo depois da nota (1,5 tempo no Fácil);
  - se a barra abrir atrasada (a bola ainda chegando), passa para a batida seguinte;
  - o marcador sai da esquerda quando a barra abre e passa pelo meio exatamente no centro.
- **Confirmação:**
  - é o mesmo botão do CHUTE;
  - a nota do chute ainda apertada não confirma: é preciso soltar e apertar de novo;
  - uma tentativa só, e apertos repetidos são ignorados;
  - outras colunas seguem para a pista normalmente;
  - na pausa, o botão conta como solto.
- **Precisão** pela distância até o centro, em frações da meia-largura da zona:

  | nível | distância até o centro |
  |---|---|
  | PERFEITO | ≤ 0,2 |
  | EXCELENTE | ≤ 0,45 |
  | BOM | ≤ 0,7 |
  | REGULAR | ≤ 1 |
  | IMPRECISO | fora da zona, ou nenhum aperto até o fim dela |

- **Largura da zona** (meia-largura): Fácil 170 ms, Normal 125 ms, Difícil 85 ms.
  - Multiplicadores: de primeira ×0,75, de longe (mais de 22 m) ×0,8, marcado ×0,85, jogada limpa (3 últimas notas PERFEITO ou ÓTIMO) ×1,15, cruzamento especial ×1,3.
  - Limites: 45 a 180 ms.
- **Consequência:**
  - a chance do lance (distância, ângulo, marcação, goleiro, construção) é multiplicada pela precisão: IMPRECISO ×0,3, REGULAR ×0,6, BOM ×0,85, EXCELENTE ×1,05, PERFEITO ×1,25 (sempre crescente);
  - depois entra o goleiro da dificuldade (veja a seção 4), com teto de 70%;
  - o piso da jogada perfeita só vale com EXCELENTE ou PERFEITO e não é multiplicado de novo pela precisão;
  - IMPRECISO sai mais para fora ou bloqueado.
- **Bônus contado uma vez só:** no cruzamento especial, a barra fica mais larga, e a chance extra antiga não se aplica quando há barra.
- **Agenda:**
  - quando um CHUTE nosso é marcado na pista, o agendador segura as notas seguintes até depois da barra;
  - a reserva é de `leadBeats` × batida + 180 ms + 1 passo da grade.
- **Contexto desfeito** (perda da bola, falta, fim de período): a barra fecha como "cancelado", sem penalidade.
- **Na tela:**
  - um contorno "MIRA" acima do alvo do CHUTE avisa quando vem uma nota de CHUTE;
  - a barra mostra faixas por nível e a etiqueta do contexto (DE PRIMEIRA, DE LONGE, MARCADO, JOGADA LIMPA);
  - o resultado aparece por 0,9 s, com a palavra do nível na cor do nível.
- **Replay e telemetria:**
  - os apertos de confirmação já são entradas do replay;
  - o REPLAY_VERSION passou para 3, e o hash de configuração inclui SHOT e COMPETITIVE;
  - um replay anterior avisa: "replay anterior à 0.14: sem o Chute Perfeito, os chutes podem terminar de outro jeito";
  - a telemetria registra barras abertas, o resultado de cada uma, os desvios e, em cada chute, a precisão e a chance.

## 3. Pista horizontal (layout A)

**Mudanças:**
- `REVERSE.landscapeHitFrac` = 0,4: os alvos ficam a 40% da altura, longe do topo;
- os botões passaram de 13% para 11% da altura;
- `ChaseProjection` e `ActionFraming` recebem o deslocamento, e o lance continua logo acima dos alvos;
- o retrato não mudou.

**Medido** (`tests/e2e/landscape-a.spec.ts`, Chrome headless):
- percurso das notas: **109 px**, contra cerca de 87 px antes (+25%), em 16:9, 16:10, ultrawide (2560×1080) e celular deitado (844×390);
- nenhum botão, alvo ou botão de especial sai da tela, e não houve erro de página;
- capturas em `docs/screenshots/v014/horizontal-A-*.png`.

**Paridade de tempo:** as janelas de julgamento e o `leadMs` não mudaram. A mudança é só de apresentação: as notas ficam mais espaçadas na tela, no mesmo tempo. O tempo de leitura em ms é o mesmo da 0.13.1.

## 4. Dificuldades e pressão (`src/config/competitive.config.ts`)

Configurações antes e depois:

| parâmetro | 0.13.1 | 0.14.0 (Fácil / Normal / Difícil) |
|---|---|---|
| chance de gol do jogador (goleiro e defesa do nível) | ×1 em todas | ×1 / ×0,85 / ×0,45 |
| pênalti PERFEITO | 100% | 90% / 85% / 78% |
| passe ÓTIMO cortado | 0 | 0 / 0 / 6% |
| passe BOM cortado | 0 | 0 / 8% / 20% |
| DEFESA ÓTIMA vaza | 0 | 0 / 8% / 20% |
| DEFESA errada numa chance clara | ×1 | ×0,55 / ×1 / ×1 |
| intervalo mínimo entre chutes da CPU | 9 s | 12 s / 8 s / 6 s |
| chute de longe da CPU (espaço exigido) | – / 0,8 / 0,7 | – / 0,7 / 0,5 (alcance no Difícil 32 → 34 m) |
| verticalidade da CPU no Difícil | 0,1 / 0,3 | 0,15 / 0,35 |

O PERFEITO continua garantindo a execução: o passe PERFEITO nunca é cortado e a DEFESA PERFEITA nunca vaza. Nenhuma regra olha o placar ou se adapta ao jogador.

## 5. Resultado (0.14.0)

Dados brutos em `docs/audit/comp-0.14.0.json`, com 8 partidas por célula (n menor que a linha de base). As iterações intermediárias estão em `comp-shot-proto.json` e `comp-rebal-1..3.json`.

| célula | vit | der | GP | GC | prec | chF | chC | g/ch | barras (níveis) |
|---|---|---|---|---|---|---|---|---|---|
| fácil/iniciante | 0 | 1 | 0 | 2,38 | 28,5 | 0,1 | 5,9 | 0 | 0 |
| fácil/intermediário | 0,63 | 0 | 1,00 | 0,13 | 73,4 | 7,0 | 0,4 | 0,143 | 38 (exc 13, bom 11, per 7, reg 4, imp 3) |
| fácil/avançado | 1 | 0 | 1,38 | 0 | 92,7 | 8,1 | 0,1 | 0,169 | 57 |
| fácil/perfeito | 0,88 | 0 | 1,75 | 0 | 100 | 9,5 | 0 | 0,184 | 67 (todas PERFEITO) |
| normal/iniciante | 0 | 1 | 0 | 4,88 | 24,6 | 0 | 6,8 | 0 | 0 |
| normal/intermediário | 0,50 | 0,50 | 0,63 | 0,75 | 70,5 | 4,4 | 2,3 | 0,143 | 25 |
| normal/avançado | 0,75 | 0 | 1,75 | 0 | 92,5 | 9,6 | 0,3 | 0,182 | 66 |
| normal/perfeito | 1 | 0 | 2,75 | 0 | 100 | 9,8 | 0,3 | 0,282 | 71 |
| difícil/iniciante | 0 | 1 | 0 | 7,00 | 22,3 | 0 | 9,3 | 0 | 0 |
| difícil/intermediário | 0 | 1 | 0 | 2,13 | 67,7 | 2,3 | 5,1 | 0 | 11 |
| difícil/avançado | 0,75 | 0 | 1,63 | 0,13 | 92,4 | 9,8 | 1,1 | 0,167 | 63 |
| difícil/perfeito | 1 | 0 | 2,63 | 0 | 100 | 12,5 | 0,1 | 0,210 | 88 |

**Leitura:**
- **Normal como experiência principal:** o intermediário (≈70% de precisão) passou de 33% para 50% de vitórias, com derrotas iguais (50%). O avançado passou de 96% para 75% de vitórias.
- **Inversão do Difícil corrigida para o avançado:** 1,38 / 1,75 / 1,63 gols, contra 2,17 / 2,17 / 3,33 antes. No perfil perfeito (teto teórico), ainda há 2,63 no Difícil contra 1,75 no Fácil, porque continuam saindo mais chutes. Fica como pendência.
- **Fácil ensina mais:** o iniciante sofre 2,4 gols, contra 4,3 antes. Ainda perde todas.
- **Difícil exige domínio:** o intermediário perde todas. O avançado ganha 75%.
- **Não resolvido:** a CPU quase não marca no avançado (0 a 0,13 gols por jogo). Ver pendências.

## 6. COPA

**Como foi medido:**
- `tests/simulation/cup-sim.test.ts`: 4 modelos × 3 dificuldades × 8 seleções × 8 sementes = 768 copas;
- os modelos de jogador usam os números da seção 5 (`CUP_PLAYER_MODELS`), e o modelo "avançado" é novo.

**Resultado** (dados em `docs/audit/copa-0.14.0.json`):
- 0 copas travadas; o duelo mais longo teve 12 rodadas.
- Taxa de títulos:

  | modelo | Fácil | Normal | Difícil |
  |---|---|---|---|
  | perfeito | 100% | 100% | 100% |
  | avançado | 91% | 86% | 86% |
  | intermediário | 50% | 6% | 0% |
  | ausente | 0% | 0% | 0% |

- **Leitura:**
  - o Normal pede habilidade: o intermediário quase não é campeão;
  - o Difícil não é impossível: o avançado é campeão com frequência;
  - como o avançado quase não sofre gol (seção 5), a COPA no Difícil ainda é fácil para ele.

## 7. Testes executados

**Typecheck:** `tsc --noEmit` limpo.

**Vitest completo:** 39 arquivos e **331 testes passaram**; 74 foram pulados (simulações longas que só rodam com variável de ambiente). Os 9 testes novos estão em `tests/unit/shot-bar.test.ts`:
- limites de cada nível de precisão;
- modificador crescente e teto abaixo de 1;
- zona mais estreita com a dificuldade e com o contexto, dentro dos limites;
- centro na batida e adiado quando a barra abre tarde;
- chance de gol crescente com a precisão no mesmo lance;
- a nota ainda apertada não confirma, uma tentativa só, outras colunas passam;
- o perfil perfeito acerta todas as barras, e sem confirmação o chute sai IMPRECISO ou cancelado;
- nenhuma nota cai dentro de uma barra aberta (3 partidas, uma por dificuldade);
- o replay reproduz as barras e o resultado.

**Playwright novos:**
- `tests/e2e/shot-bar.spec.ts`: retrato e paisagem, com teclado e mouse reais. A barra abre, o robô confirma na batida e o nível sai dentro da zona. **2/2 passaram.**
- `tests/e2e/landscape-a.spec.ts`: 4 formatos. **4/4 passaram.**

**Playwright completo:** ver a seção 9.

**Simulações:** a matriz competitiva (96 partidas por rodada, 5 rodadas de ajuste) e a COPA (768 copas).

**Não executado:**
- teste humano;
- aparelho físico;
- FPS, p95 de quadro, memória e latência;
- vídeos;
- treino de finalização e a transferência dele para a partida (cortados).

## 8. Pendências

1. Mais ameaça da CPU para quem joga bem, sem bônus escondido. Por exemplo: mais jogadas de ruptura no Difícil e chutes de fora da área que gerem DEFESA com janela mais curta.
2. A inversão no teto (perfil perfeito no Difícil): limitar os chutes por posse no Difícil pela marcação, e não por regra.
3. Os itens cortados: treino de finalização, layout B, vídeos e desempenho.
4. Teste humano da barra: largura da zona, legibilidade no celular e se o "soltar e apertar de novo" é natural.

## 9. Playwright completo

**37/37 passaram (17,7 min)**, Chrome headless. A suíte inclui a COPA em retrato e paisagem, o fluxo, o áudio, o arcade, o Chute Perfeito e o horizontal A.
