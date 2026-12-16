# Perfect 90 v0.12 "Game Feel & Readability": relatório parcial (Fases A–D)

> Substituído por `docs/REPORT_0.12.md`. A proposta B foi a escolhida e agora é a interface padrão. Este arquivo fica como registro do estado antes da escolha.

Estado: as Fases A, B e C estão feitas. Na Fase D, as três propostas de UI estão prontas como protótipos alternáveis e **aguardam aprovação**. A Fase E, de consolidação, só começa depois da aprovação. A interface aprovada continua sendo a padrão.

Ambiente de medição: Windows 11, 16 CPUs lógicas, simulação headless determinística e Chrome via Playwright. **Não houve teste em aparelho físico.** O retrato e a paisagem foram emulados por viewport (390×844 e 844×390). **Não houve validação humana**; o roteiro está em `docs/AVALIACAO_HUMANA_0.12.md`.

## Fase A: auditoria e baseline

A auditoria usa `tests/simulation/movement.ts`, executado por `movement.test.ts` com `MOVEMENT_AUDIT=<arquivo>`. São 96 partidas de 180 s: 8 seleções × 3 dificuldades × jogador perfeito/intermediário × 2 seeds. A mesma bateria rodou numa cópia intocada da v0.11 final e no código atual.

As causas medidas na v0.11:

| Problema (§3) | Causa encontrada no código |
|---|---|
| Troca excessiva de destino, tremor | O alvo de cada atleta livre era recalculado do zero a cada passo, a partir de várias fontes (linha, formação, apoio, corte de linha, transição), e qualquer mudança pulava o alvo. A linha elástica tinha ainda uma oscilação senoidal no tempo por atleta. |
| Quem pressiona troca o tempo todo | Pressionador, perseguidor e cobertura eram escolhidos a cada passo pelo "mais próximo", sem memória: dois atletas a distâncias quase iguais se alternavam. |
| Correr sem propósito, longe da bola | A velocidade-limite saía só da distância ao alvo, sem marcha nem histerese. Com um alvo que pulava, o atleta acelerava e freava sem parar. |
| Marcação instável | A linha de passe marcada era recalculada pelo atacante mais próximo a cada passo. |

## Fase B: Tactical Choreography

- **Módulo novo `src/football/ai/Choreography.ts`**, com configuração em `src/config/choreography.config.ts`. Ele não decide o que o time faz; faz cada atleta se comprometer com a decisão:
  - **Funções fixas**: pressionador, perseguidor, cobertura e marcação ficam com o mesmo atleta enquanto ninguém está claramente mais perto (margem de 3,5 m), e por no mínimo 700 ms.
  - **Referência deslizante**: o ponto desejado anda a uma velocidade limitada, então uma decisão nova curva a corrida em vez de saltar.
  - **Parado perto do lugar**: entra a 0,9 m e sai a 2,2 m.
  - **Marchas** (andar, trote, corrida) com histerese. Longe da bola, um atacante não corre sem motivo; um defensor se recompõe correndo.
  - **Rampa** de 600 ms para entrar e sair de transições e infiltrações.
- **Intenções por atleta (§4)**: hold, support, lane, depth, width, press, mark, cover, intercept, recover, wait, ball e set (`Player.intent`). Aparecem no modo de diagnóstico (`?debug=1`) com sigla, cor, linha até o destino, marcha e anel de "parado". Nunca aparecem na UI comercial.
- **A oscilação senoidal das linhas** foi trocada por um desvio fixo por atleta.
- **Identidade das seleções (§9)**, em `CHOREO_STYLE`:

  | Seleção | Ajuste aplicado |
  |---|---|
  | Brasil | mais infiltrações (0,7× o intervalo) |
  | Argentina | apoio mais curto e mais forte (2,1) |
  | Alemanha | linha da frente mais profunda e linhas mais esticadas no ataque |
  | Itália | defesa compacta (0,78) e cobertura maior |
  | Espanha | apoio 1,9 |
  | França | transição 1,45 |
  | Japão | pressão de dois a partir do meio e histerese maior |
  | Holanda | amplitude 1,14 |

  Uma deriva pessoal maior para o Brasil (roam 1,9) foi **medida e removida**: custava 1,7 gol por partida ao jogador perfeito no Brasil × Argentina, uma vantagem injusta.

### Movimento: v0.11 → v0.12

Médias por atleta e por minuto em 96 partidas. Os arquivos estão em `docs/audit/movimento-0.11.0.json` e `movimento-0.12.0.json`.

| Métrica | v0.11 | v0.12 | Meta (definida após a baseline) |
|---|---|---|---|
| Saltos de destino /min | 22,61 | 3,77 | ≤ 25% da baseline ✔ |
| Trocas de pressionador /min | 21,65 | 15,28 | menos ✔ (−29%) |
| Pressão abandonada /min | 5,74 | 1,51 | ≤ 50% ✔ |
| Tremor (jitter) /min | 16,95 | 9,42 | ≤ 60% ✔ |
| Inversões bruscas /min | 1,96 | 1,92 | sem piora ✔; quase não mudou |
| Atletas correndo para a bola | 1,20 | 1,13 | sem piora ✔ |
| Pares aglomerados | 0,403 | 0,426 | sem piora relevante (+6%, a observar) |
| Corrida longe da bola (fração) | 0,171 | 0,146 | menos ✔ |
| Metros/min | 267,5 | 248,5 | menos corrida inútil ✔ |
| Largura no ataque (m) | 52,8 | 51,9 | manter ✔ |
| Distância de apoio (m) | 11,14 | 10,45 | apoio mais perto ✔ |

**Assinatura das seleções na v0.12** (média por time):
- Holanda: maior largura no ataque, 53,5 m.
- Argentina e Espanha: menores distâncias de apoio, 9,93 m e 9,79 m (as demais ficam entre 10,3 e 10,9 m).
- Itália: menor profundidade e largura defensivas, 28,9 m × 38,3 m.

A assinatura da Alemanha (profundidade) e a do Japão (pressão) ainda são fracas nessas métricas. Isso fica como limitação.

### Equilíbrio: matriz de 1.512 partidas

Os arquivos estão em `docs/audit/matrix-0.12.0-resumo.json` e `matrix-0.11.0-resumo.json`.

| | v0.11 | v0.12 |
|---|---|---|
| Vitórias (todos) | 45,2% | 46,5% |
| Gols pró / contra | 1,47 / 2,02 | 1,50 / 2,03 |
| Perfeito fácil / normal / difícil (vitórias) | 96 / 98 / 100% | 98 / 99 / 100% |
| Perfeito: gols sofridos | 0 | 0 |
| Intermediário normal (vitórias) | 41% | 56% |
| Intermediário difícil (vitórias) | 4% | 4% |
| Chance defensiva sinalizada / recuperada com PERFEITO | 54% / 47,9% | 53,1% / 46,6% |
| Defesa crítica PERFEITA que virou gol | 0 | 0 |

Vitórias por seleção do usuário: 44% a 48% (antes 44% a 49%). Nenhuma seleção ganhou vantagem.

O intermediário no normal subiu de 41% para 56% de vitórias. A causa não foi isolada. A hipótese é que defensores que se comprometem com a mesma função deixam menos espaços aleatórios para a CPU. Fica sob observação.

No modo clássico de 3 minutos (10 seeds), o jogador perfeito ficou em 2,5 gols de média com a primeira versão da coreografia; a causa foi a deriva do Brasil. Sem ela, o teste `v2-consequences` (mínimo de 3 gols) voltou a passar.

## Fase C: legibilidade (motor, sem UI nova)

- **`src/presentation/MatchSignals.ts`**: só escuta eventos. Não tem relógio próprio (usa o relógio musical da sessão) nem estado de jogo duplicado.
  - `matchSignal()` dá o estado principal com texto, ícone e cor (§10), e o especial como modificador.
  - `PlayAnnouncer` (em `MatchSession.plays`) produz a prévia, o progresso e as conclusões.
- **Confiabilidade (§15)**: uma jogada só é anunciada depois que o agendador publica a primeira nota (`PHRASE_NOTES`). Jogada cortada pelo lance sai sem mensagem. "COMBO BROKEN" só aparece para uma jogada jogada até o fim.
- **`PHRASE_STARTED`** ganhou o campo `steps` (ações de cada passo). A mudança é aditiva.
- **O clássico não tem Rhythm Playbook**: lá nada é anunciado. O teste confirma isso.
- **Testes de comunicação** (`tests/simulation/signals.test.ts`): 2 seeds × 3 dificuldades × 2 modos × perfeito/intermediário.
  - Retrato reverse: 100% das jogadas anunciadas ficaram visíveis ≥ 1 tempo antes da 1ª nota. A antecedência média é de cerca de 2 tempos, que é o teto do §11.
  - Nenhuma coluna diverge entre a prévia e a nota.
  - Nenhum progresso regride.
  - O rótulo de estado sempre concorda com o contexto das colunas.
  - O jogador perfeito nunca recebe COMBO BROKEN.
- **Testes unitários novos**: `tests/unit/match-signals.test.ts` (8) e `tests/unit/choreography.test.ts` (8).

## Fase D: três propostas (aguardando aprovação)

A comparação está em `docs/ui-proposals/PROPOSTAS_0.12.html`: capturas reais, nas duas orientações e nos três momentos, além da interface atual. Para ver ao vivo, use `?variant=reverse&ui=a|b|c`. As capturas são geradas por `tools/perf/ui-proposals.mjs`.

## Vídeos antes/depois (§28)

- `docs/videos/0.11-antes-{retrato,paisagem}.webm` e `docs/videos/0.12-movimento-{retrato,paisagem}.webm`.
- Mesma seed e mesmo bot: na primeira metade ele acerta tudo; na segunda metade entrega a bola, para mostrar a defesa.
- Gravados do canvas por MediaRecorder: o ffmpeg do Playwright não está instalado aqui. O retrato usa o reverse e a paisagem o clássico (os vídeos tratam do movimento, não da UI).

## Testes

- `npx tsc --noEmit`: limpo.
- Vitest: 36 arquivos e 291 testes passaram; 73 foram pulados (auditorias sob demanda).
- Playwright (e2e, build de produção): 29 de 29 passaram, em 16,9 min.

## Limitações conhecidas

- Não houve teste em aparelho físico nem avaliação humana.
- A identidade da Alemanha e a do Japão são fracas nas métricas de forma.
- Os pares aglomerados subiram 6%.
- As inversões bruscas não melhoraram.
- §8, receptores antecipando o passe: não foi feito nada novo além do que a v0.11 já tinha. Fica pendente.
- §22, câmera: não foi avaliada nesta parte. Fica pendente.
- §17, áudio de sinais: não foi feito (é opcional).
