# Perfect 90 v0.12 "Game Feel & Readability": relatório final

Estado: as Fases A–E estão concluídas. A interface escolhida pelo usuário foi a **proposta B (Rhythm Performance)**, que agora é a padrão.

Ambiente de medição:
- Windows 11, 16 CPUs lógicas, simulação headless determinística e Chrome via Playwright.
- **Não houve teste em aparelho físico.** O retrato e a paisagem foram emulados por viewport (390×844 e 844×390).
- **Não houve validação humana** do movimento nem dos sinais. A única decisão humana foi a escolha da proposta B, feita a partir das capturas e protótipos. O roteiro de avaliação está em `docs/AVALIACAO_HUMANA_0.12.md` e não foi aplicado.

As Fases A a C (auditoria, coreografia, legibilidade), com todas as tabelas, estão em `docs/REPORT_0.12_PARCIAL.md`. O resumo vem abaixo.

## Resumo das Fases A–C

- **Movimento (96 partidas, v0.11 → v0.12):**

  | Métrica (por atleta/min) | v0.11 | v0.12 |
  |---|---|---|
  | Saltos de destino | 22,6 | 3,8 |
  | Tremor | 16,95 | 9,42 |
  | Pressão abandonada | 5,74 | 1,51 |
  | Trocas de pressionador | 21,65 | 15,28 |
  | Metros/min | 267,5 | 248,5 |
  | Inversões bruscas | 1,96 | 1,92 (sem mudança) |
  | Pares aglomerados | 0,403 | 0,426 (+6%) |

- **Equilíbrio (matriz de 1.512 partidas):**
  - jogador perfeito: 98–100% de vitórias e 0 gol sofrido;
  - vitórias por seleção: 44–48%;
  - chance defensiva sinalizada: 53%;
  - nenhuma defesa crítica PERFEITA virou gol;
  - o intermediário no normal subiu de 41% para 56% de vitórias, com causa não isolada.
- **Sinais:**
  - 100% das jogadas anunciadas aparecem ≥ 1 tempo antes da 1ª nota;
  - nenhuma divergência de coluna entre prévia e nota;
  - o jogador perfeito nunca recebe COMBO BROKEN;
  - jogada cortada sai em silêncio;
  - no clássico, que não tem Rhythm Playbook, nada é anunciado.

## Fase D: escolha da UI

As três propostas, com capturas reais nas duas orientações, estão em `docs/ui-proposals/PROPOSTAS_0.12.html` e em `docs/screenshots/0.12-propostas/`. O usuário escolheu a **B**.

## Fase E: consolidação

### B como interface padrão

- `HUDScene.uiProposal()`:
  - sem parâmetro, a interface é a B;
  - `?ui=a` e `?ui=c` mantêm as outras propostas para comparação;
  - `?ui=off` mostra a interface da v0.11, usada como "atual" nas capturas de comparação.
- **Retrato reverse:**
  - o estado (ícone e texto) fica numa linha na cor do estado, logo acima dos receptores;
  - a jogada combinada aparece numa barra segmentada com a cor de cada coluna;
  - o nome da jogada e o anel de contagem ficam acima da barra.
- **Paisagem (reverse e clássico):**
  - faixa de estado na borda da pista;
  - nome e pips da jogada acima da zona de acerto;
  - rótulo de estado à direita.
  - **Correção:** na primeira versão da B, o rótulo ficava embaixo do botão especial. Agora termina 42 px antes dele (`SignalsView.rightInset`).
- **Pista "highway"** (clássico e groove em retrato): a B não foi desenhada para ela, então ali fica o rótulo de contexto antigo. As conclusões aparecem em todas as pistas.
- **Preservados:** degradê inferior, as 4 colunas e suas cores, notas, acordes, holds, botões, controles, BPM, densidade e janelas de acerto. Nenhum desses arquivos foi alterado nesta fase.
- **Verificação:** capturas do padrão em reverse retrato/paisagem, clássico retrato/paisagem e groove retrato, sem erros de página.

### Regressão

- `npx tsc --noEmit`: limpo.
- **Vitest:** 36 arquivos e 291 testes passaram; 73 foram pulados (auditorias sob demanda).
- **Playwright (e2e, build de produção):** 29 de 29 passaram, em 13,2 min.
  - Numa rodada anterior, o teste "Reverse Highway (landscape)" passou do limite de tempo esperando os tipos de nota. Repetido sozinho, passou várias vezes.
  - Naquela rodada havia um servidor de preview meu, que tinha sobrado, ocupando a porta 4173, e o Playwright o reaproveitou (`reuseExistingServer`). Com a porta livre, a suíte inteira passou.
  - A causa da falha não foi isolada com certeza. A instrumentação usada para investigá-la foi removida.

### Desempenho (mesmo ambiente, mesma sessão)

Método:
- `tools/perf/perf.mjs`, variante reverse, 40 s de jogo com bot.
- Três rodadas alternadas: build da v0.11 final e build da v0.12. Os arquivos estão em `docs/audit/perf-same-env-base-0.11.0-for012-r{1,2,3}.json` e `perf-same-env-0.12.0-r{1,2,3}.json`.
- O "celular" é o Chrome com CPU desacelerada 4×, não um aparelho.

| Média das 3 rodadas | v0.11 | v0.12 |
|---|---|---|
| Desktop 1280×720: fps / p99 de quadro | 164,9 / 6,2 ms | 165,0 / 6,2 ms |
| Desktop: quadros > 50 ms | 0 | 0 |
| Celular emulado (CPU 4×): fps | 161,8 | 162,9 |
| Celular: p99 de quadro | 12,1 ms | 6,3 ms |
| Celular: quadros > 50 ms em 40 s | 2,0 | 2,0 |
| Celular: entrada tratada (ms) | 1,04 | 0,90 |
| Objetos de exibição no início (desktop / celular) | 191 / 195 | 197 / 201 |
| Carregamento até o menu (celular) | 1,90 s | 1,83 s |

- O fps bate no teto da tela (≈165 Hz) nas duas versões. A medição não mostra folga, só ausência de piora.
- Os 6 objetos a mais vêm da camada de sinais da B.
- O heap no fim varia muito entre rodadas (de 14 a 44 MB na v0.12, por causa do momento da coleta de lixo), então não serve para comparar.
- Nenhum erro de página.

### Problema visto e não corrigido

No clássico em paisagem, o rótulo "COMBO 0" encosta na sigla do adversário na barra de momento. O defeito também aparece com `?ui=off`, ou seja, já existia antes da B. Não foi corrigido nesta versão.

## Limitações conhecidas

- Não houve teste em aparelho físico nem avaliação humana do movimento e dos sinais.
- A identidade da Alemanha e a do Japão são fracas nas métricas de forma.
- Os pares aglomerados subiram 6%, e as inversões bruscas não melhoraram.
- O aumento de vitórias do intermediário no normal (41% → 56%) não teve a causa isolada.
- Itens do documento sem trabalho nesta versão:
  - §8, receptores antecipando o passe;
  - §22, avaliação da câmera;
  - §17, áudio dos sinais (opcional).
