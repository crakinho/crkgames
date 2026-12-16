# Perfect 90 — 0.11.0 "Team Identity", versão final (Parte 2)

A Parte 1 (oito seleções, tela de seleção, ritmo por seleção, Treino e replay) está em `docs/REPORT_0.11_PARTE1.md`. Este relatório cobre a Parte 2:

- correção do mouse com dois botões ao mesmo tempo;
- nova regra da defesa, com a chance sinalizada antes da nota;
- calibragem das identidades rítmicas das oito seleções;
- matriz de 1.512 partidas;
- regressão e desempenho.

Todos os números foram medidos neste ambiente (Windows, 16 núcleos lógicos, Chrome do sistema). Os dados brutos estão em `docs/audit/`. Interface e movimentação coletiva previstas para a 0.12 não foram antecipadas.

## 1. Baseline

- A Parte 1 entregue (zip `perfect-90-v0.11.0-parte1`) ficou guardada sem mudanças e serviu de linha de base para matriz, desempenho e degradê.
- Na baseline: Vitest com 254 aprovados e tsc limpo, iguais ao relatório da Parte 1.

## 2. Correção: dois botões do mouse ao mesmo tempo

- **Problema (achado na revisão da Parte 1):** com os dois botões apertados juntos (acorde nas colunas 3 e 4), o segundo botão se perdia.
  - O navegador manda `pointerdown` só para o primeiro botão que desce e `pointerup` só para o último que sobe.
  - Os outros chegam como `pointermove` com a máscara `buttons` mudada, e o jogo não lia esses eventos.
- **Correção** (`src/input/KeyboardInput.ts`): um único leitor de `pointerdown`, `pointermove`, `pointerup` e `pointercancel` compara a máscara `buttons` com a anterior.
  - Cada bit que liga é um aperto; cada bit que desliga é uma soltura.
  - Valem as mesmas regras de antes: aperto só sobre o jogo, fora do pausa, do especial e dos menus.
  - `pointercancel` solta o que estava apertado.
- **Teste:** `tests/unit/mouse-chord.test.ts`.
  - Esquerdo, depois direito junto, solta o esquerdo, solta o direito: quatro eventos, na ordem e com os horários certos.
  - Movimento sem mudança de botão não aperta nada; o mesmo vale para clique fora do jogo e sobre o pausa.

## 3. Nova regra da defesa

### 3.1 O que um PERFEITO garante

O perfeito garante a execução correta do comando. Ele só recupera a posse quando há posicionamento e oportunidade.

| Ação | Com chance (bola no canto da nota) | Sem chance |
|---|---|---|
| **MARCAÇÃO** | Nunca leva a marca: a função é fechar linhas e dificultar a progressão. | Regra anterior mantida: fecha a linha do passe, e o resultado depende da distância do marcador à linha. |
| **PRESSÃO** | Reduz espaço e opções. Na condução, o perfeito tem 30% de soltar a bola (dividida). No passe, vale a regra anterior. | Força o portador para trás ou o freia. Um passe perfeito sob pressão sai fraco (30%) ou ruim, nunca interceptado. |
| **DISPUTA** | Perfeito rouba. Ótimo rouba em 65%. | Bola dividida, nunca roubo direto. |
| **CARRINHO** | De frente (do lado do gol): rouba. Por trás: afasta a bola (dividida). Acerto não perfeito desvia. | Contém o portador: carrinho animado, portador freado. Nunca falta, nunca drible sofrido. |
| **DEFESA CRÍTICA** | Sempre disponível (sem marca): defesa perfeita nunca sofre gol. | — |

- **Bola dividida após a jogada** (nota DIVIDIDA): leva a marca quando o atleta do jogador chega primeiro, ou até 2 m depois do da CPU. Sem a marca, o perfeito vale 60% em vez de 100%.
- **PRESSÃO TOTAL (especial) e dobra de marcação (DOBRA):** sempre com chance, porque o jogo põe o defensor em cima do portador.
- Um erro continua sendo erro, com as consequências de antes.

### 3.2 Como a chance é decidida e mostrada

- **Quando:** no instante em que a nota é criada, antes de o jogador vê-la (`src/match/DefenseOpportunity.ts`). Nada que acontece depois tira a marca.
- **O que se mede:**
  - distância do defensor ao portador;
  - menos o quanto ele aproxima até o tempo da nota (4 m/s, no máximo 1,5 s);
  - se ele está do lado do gol (tolerância de 1,5 m).
- **Limites** (`BALANCE.defenseChance`):
  - DISPUTA: 5 m e do lado do gol;
  - CARRINHO: 5,5 m (por trás afasta a bola em vez de roubar);
  - PRESSÃO: 4 m e do lado do gol;
  - passe: defensor a até 2,4 m da linha do passe, no meio do trajeto.
- **Por que a aproximação conta:** no momento do acerto, a distância mediana é metade da que havia quando a nota apareceu. Sem esse termo, a regra negava chances reais.
- **Sinal:** uma bola de pixel (20 × 20, contorno marinho) no canto superior da nota, nas duas pistas.
  - Aparece com a nota e acompanha a escala da Reverse Highway.
  - Some quando a nota é resolvida.
- **Tutorial:** um passo novo depois da defesa: "BOLA NO CANTO DA NOTA = CHANCE DE ROUBAR. SEM ELA, O ACERTO SEGURA O ATAQUE".
- **Prints:** `docs/screenshots/chance-retrato.png` e `chance-paisagem.png`, gerados pelo teste e2e novo.

### 3.3 Efeito medido (matriz de 1.512 partidas, seção 5)

| Medida | Parte 1 | Final |
|---|---|---|
| Notas defensivas com chance (fora defesa crítica; MARCAÇÃO conta no total) | — | 54% |
| Perfeito que recupera a bola em até 1,5 s | 39,6% | 34,6% |
| … com chance | — | 47,9% |
| … sem chance | — | 20,5% |
| Recuperações por partida | 8,3 | 7,9 |
| Defesas críticas perfeitas / gols nelas | 736 / 0 | 752 / 0 |
| Gols sofridos pelo jogador perfeito (3 dificuldades) | 0 | 0 |

- A diferença entre perfeito com e sem chance mostra que a marca diz algo que o jogador pode usar.
- Sem chance, os 20% de recuperação vêm do que a ação provoca: passe fraco interceptado, bola dividida ganha depois. Não vêm de roubo direto.

## 4. Identidades rítmicas das oito seleções

### 4.1 Uma correção antes de calibrar

- **Problema:** a WALL da Itália não mudava nada.
  - O quanto uma frase pertence a uma escola era medido contra a média do catálogo inteiro.
  - As frases de ataque têm WALL zero, então todas as frases de defesa ficavam com pertencimento máximo.
  - Peso igual para todas as candidatas não muda a escolha.
- **Correção** (`membership` em `src/rhythm/playbook/profiles.ts`): o pertencimento é medido entre frases do mesmo lado (ataque, defesa, crítica), que é como elas competem na escolha.
  - WALL nas frases de defesa: antes 6 cheias e 0 de fora; agora 3 cheias e 5 de fora.
  - Teste novo em `team-rhythm.test.ts`.

### 4.2 Calibragem

- **Medição** (`tests/simulation/identity.test.ts`):
  - cada seleção contra os sete adversários, agente perfeito, Reverse, Normal;
  - com o estilo e sem ele (pesos desligados);
  - WALL medida nas frases de defesa.
  - Duas séries de sementes independentes: A (11, 12) e B (21, 22, 23).
- **Grade:** escola principal ×1,5 a ×4 e segunda ×1,25 a ×2,5, sempre com o especial da seleção em ×1,5. Também mediu a variedade (frases distintas, repetição de família) e os gols.
- **Escolha: principal ×3, segunda ×2** (`PLAYBOOK.teamWeights`).
  - É o menor par em que todas as escolas principais sobem nas duas séries, sem perder variedade.
  - Com ×2,5 / ×2, a POWER da Alemanha caiu na série A.
  - Com ×3,5 / ×2 e ×4 / ×2,5 (só na série A), algumas escolas subiram mais, mas não todas: a segunda da Holanda caiu (−20% e −10%) e a POWER da Alemanha oscilou. A variedade também baixou para 93–95% das frases distintas.

Ganho da escola no que se joga (com estilo ÷ sem estilo − 1), séries A / B:

| Seleção | Principal: pesos iniciais (×1,5 / ×1,25) | Principal: final (×3 / ×2) | Segunda: iniciais | Segunda: final |
|---|---|---|---|---|
| Brasil | TRICK +21% / +15% | **+46% / +41%** | GROOVE +31% / +5% | **+58% / +33%** |
| Argentina | PRECISION +15% / +15% | **+48% / +25%** | RUSH −11% / +23% | **+19% / +59%** |
| Alemanha | POWER +7% / +30% | **+24% / +134%** | BALANCE +6% / −6% | **+27% / +15%** |
| Itália | WALL +25% / +38% | **+73% / +62%** | PRECISION +5% / +6% | **+33% / +35%** |
| Espanha | FLOW +21% / +10% | **+32% / +30%** | PRECISION −4% / +11% | **+16% / +16%** |
| França | POWER +7% / +32% | **+55% / +95%** | RUSH +19% / +5% | **+34% / +20%** |
| Japão | RUSH +25% / +38% | **+57% / +87%** | FLOW −2% / +10% | **+30% / +16%** |
| Holanda | BALANCE +10% / +6% | **+46% / +26%** | TRICK −16% / −8% | **−1% / −7%** |

- **Variedade:** frases de ataque distintas por seleção 40–42 de 42 (sem estilo: 41–42). Repetição de família igual à sem estilo (diferença ≤ 1,3 ponto).
- **Ressalva, Holanda:** a segunda escola (TRICK) não sobe.
  - BALANCE escolhe frases sem nenhum excesso; TRICK é excesso de fintas. As duas puxam em sentidos opostos.
  - Com o pareamento atual, nenhum peso faz as duas aparecerem juntas.
  - A principal (BALANCE) sobe 26–46%. Mudar as escolas da Holanda é decisão de design, que deixo para vocês.
- **Ressalva, Alemanha:** a POWER sobe pouco na série A (+24%). Os acordes dependem muito do lance, e a série tem 14 partidas.
- **Ruído:** as séries A e B divergem até ~60 pontos em casos isolados, com 14 a 21 partidas por seleção. A conclusão vale onde as duas concordam no sinal.
- **Traços da tela de seleção:** acompanham os pesos automaticamente. Os testes dos traços passam.
- **Dados:** `docs/audit/identidade-0.11.0.json`.

## 5. Matriz de 1.512 partidas

- **Formato:** 8 seleções do jogador × 7 adversários × 3 dificuldades × 3 jogadores (perfeito, intermediário, aleatório) × 3 sementes. Modo Reverse, 180 s por partida.
- **Como rodar:** `TEAM_MATRIX=<arquivo> [TEAM_MATRIX_HOME=<seleção>] npx vitest run tests/simulation/team-matrix.test.ts`. Para resumir: `node tools/matrix-summary.mjs`.
- **Tempo:** ~2 min com 8 processos em paralelo.
- **Dados:** `docs/audit/matrix-0.11.0.json` (final), `matrix-0.11.0-p1.json` (baseline) e `matrix-0.11.0-resumo.json`.

### 5.1 Por dificuldade e jogador

| Dificuldade / jogador | V / E / D (Parte 1 → final) | Gols pró | Gols contra | Recuperações |
|---|---|---|---|---|
| Fácil / perfeito | 99%/1%/0% → 96%/4%/0% | 3,21 → 2,77 | 0,00 → 0,00 | 9,4 → 8,9 |
| Fácil / intermediário | 71%/28%/1% → 67%/32%/1% | 1,10 → 1,02 | 0,04 → 0,05 | 8,6 → 7,7 |
| Fácil / aleatório | 0%/0%/100% → 0%/0%/100% | 0,00 → 0,00 | 5,23 → 4,98 | 3,8 → 4,0 |
| Normal / perfeito | 100%/0%/0% → 98%/2%/0% | 3,76 → 3,50 | 0,00 → 0,00 | 10,5 → 9,3 |
| Normal / intermediário | 40%/44%/17% → 41%/48%/11% | 0,66 → 0,66 | 0,28 → 0,26 | 8,6 → 7,8 |
| Normal / aleatório | 0%/0%/100% → 0%/0%/100% | 0,00 → 0,00 | 5,59 → 5,65 | 4,3 → 4,3 |
| Difícil / perfeito | 100%/0%/0% → 100%/0%/0% | 5,44 → 5,12 | 0,00 → 0,00 | 12,4 → 11,6 |
| Difícil / intermediário | 5%/24%/70% → 4%/20%/76% | 0,20 → 0,14 | 1,26 → 1,30 | 11,0 → 11,0 |
| Difícil / aleatório | 0%/0%/100% → 0%/0%/100% | 0,00 → 0,00 | 5,84 → 5,89 | 6,3 → 6,6 |

### 5.2 Por seleção do jogador e por adversário (todas as dificuldades e jogadores)

| Seleção | Como seleção do jogador: vitórias / gols pró / gols contra (Parte 1 → final) | Como adversário: vitórias do jogador / gols pró / gols contra (Parte 1 → final) |
|---|---|---|
| Brasil | 45% / 1,57 / 2,00 → 44% / 1,72 / 2,03 | 49% / 1,65 / 2,04 → 46% / 1,42 / 2,12 |
| Argentina | 44% / 1,57 / 2,03 → 49% / 1,35 / 1,97 | 47% / 1,63 / 2,07 → 45% / 1,54 / 2,01 |
| Alemanha | 44% / 1,47 / 2,05 → 49% / 1,58 / 2,05 | 46% / 1,62 / 1,92 → 47% / 1,51 / 1,95 |
| Itália | 43% / 1,52 / 2,05 → 44% / 1,41 / 2,05 | 45% / 1,75 / 2,01 → 44% / 1,46 / 1,98 |
| Espanha | 47% / 1,53 / 1,96 → 48% / 1,55 / 1,94 | 45% / 1,54 / 2,06 → 43% / 1,42 / 2,11 |
| França | 49% / 1,81 / 2,00 → 45% / 1,55 / 1,96 | 47% / 1,52 / 1,97 → 43% / 1,34 / 1,97 |
| Japão | 49% / 1,69 / 2,02 → 42% / 1,25 / 2,13 | 46% / 1,60 / 2,05 → 44% / 1,48 / 2,02 |
| Holanda | 47% / 1,63 / 2,10 → 40% / 1,32 / 1,99 | 45% / 1,47 / 2,09 → 50% / 1,57 / 1,98 |

Jogador perfeito no Normal, por seleção (21 partidas cada), gols pró, Parte 1 → final:

| Brasil | Argentina | Alemanha | Itália | Espanha | França | Japão | Holanda |
|---|---|---|---|---|---|---|---|
| 3,33 → 3,95 | 3,76 → 2,71 | 3,33 → 3,67 | 3,67 → 3,76 | 3,62 → 3,62 | 4,57 → 3,71 | 3,81 → 3,43 | 4,00 → 3,14 |

**Leitura:**

- **A dispersão entre seleções é a mesma de antes, mas a ordem mudou.**
  - Vitórias do jogador entre 40% e 49% por seleção (Parte 1: 43% a 49%).
  - Gols pró entre 1,25 e 1,72 (Parte 1: 1,47 a 1,81).
  - Jogador perfeito no Normal: de 2,71 a 3,95 gols, contra 3,33 a 4,57 na Parte 1. A faixa tem a mesma largura (1,24 gol).
- **Japão e Holanda** caíram 7 pontos em vitórias. É cerca de 2 desvios-padrão para 189 partidas por seleção, mais que ruído puro.
  - Não isolei se a causa é a defesa nova ou os pesos de estilo. Não houve retoque por seleção, para não esconder o efeito.
  - Fica para o teste humano e para a 0.12 decidir se vale compensar.
- **Como adversário:** a vitória do jogador vai de 43% a 50% e os gols sofridos de 1,95 a 2,12.
- **Gols:** o total caiu de 1,60 para 1,47 por partida, efeito esperado da nova defesa (menos roubos gratuitos).
- **Jogador perfeito:** nunca sofreu gol (0,00 nas três dificuldades). Empatou 4% no Fácil e 2% no Normal, contra 1% e 0% antes, porque marca menos (2,77 e 3,50 gols, antes 3,21 e 3,76).
- **Intermediário no Normal:** perde menos (11% contra 17%) e empata mais. No Difícil, perde um pouco mais (76% contra 70%). Não isolei a causa; as duas diferenças são de 6 pontos em 168 partidas cada.
- **Integridade:** 0 partidas inacabadas, 0 eventos inválidos e 0 acertos sem efeito.

## 6. Regressão

- **TypeScript:** `tsc --noEmit` limpo.
- **Vitest:** 33 arquivos aprovados e 9 pulados; **269 testes aprovados e 65 pulados.** Os pulados são as tabelas sob demanda, como a matriz (56 confrontos) e as auditorias.
  - Novos: `mouse-chord.test.ts`, `defense-opportunity.test.ts` (11 testes) e o teste de pertencimento por lado em `team-rhythm.test.ts`.
  - Mudado: a fórmula dos pesos em `team-rhythm.test.ts`, agora ×3 e ×2.
  - Tabelas sob demanda novas: `team-matrix.test.ts` (matriz) e `defense-chance.test.ts` (auditoria da defesa).
- **Playwright: 29 de 29 aprovados com o código final**, em duas rodadas: `flow.spec.ts` (15, 12,7 min) e os outros cinco arquivos mais o novo (14, 2,5 min).
  - **Novo:** `defense.spec.ts`, em retrato (Reverse) e paisagem (clássico). Espera uma nota com chance e congela a partida. Confere que a bola aparece na tela antes do acerto e que nenhuma nota sem chance a mostra. Gera os prints.
  - **Rodada anterior, com o código intermediário:** 25 aprovados e 4 reprovados, todos em `flow.spec.ts`.
    - Causa: o robô desses testes manda `pointerdown` e `pointerup` sem a máscara `buttons`, que um mouse real sempre manda.
    - O leitor novo do mouse (seção 2) dependia só da máscara e ignorava esses cliques: as colunas 3 e 4 nunca eram apertadas.
    - **Correção no jogo, não no teste:** o leitor também usa o botão que o `pointerdown` ou o `pointerup` nomeia. Um `pointerup` solta só o próprio botão.
    - Teste unitário novo para eventos sem máscara.
  - Não foi feita uma rodada única dos 29 com o código final; as duas rodadas somam a suíte inteira.
- **Ferramentas de desempenho** (`tools/perf/perf.mjs` e `sync.mjs`): os robôs ainda apertavam D e F, que deixaram de jogar na Parte 1. Agora jogam as colunas 3 e 4 com o mouse, com a máscara de botões de um mouse real.

## 7. Desempenho

- **Método:** `tools/perf/perf.mjs`, 3 rodadas de cada build, alternadas, no mesmo ambiente: Chrome do sistema, builds de produção servidos lado a lado.
  - Paisagem 1280 × 720.
  - Retrato 390 × 844, toque, CPU 4× mais lenta.
  - 40 s de partida com um robô que acerta todas as notas.
- **Dados:** `docs/audit/perf-same-env-0.11.0-p1-r*.json` (Parte 1) e `perf-same-env-0.11.0-r*.json` (final).

| Medida (3 rodadas) | Paisagem, Parte 1 | Paisagem, final | Retrato, Parte 1 | Retrato, final |
|---|---|---|---|---|
| FPS médio | 165 / 164,9 / 164,9 | 165 / 164,9 / 164,9 | 164 / 163 / 163,6 | 163,4 / 163,1 / 163,9 |
| Quadro p50 / p95 / p99 (ms) | 6,1 / 6,2 / 6,3 | 6,1 / 6,2 / 6,3 | 6,1 / 6,2 / 6,3 | 6,1 / 6,2 / 6,3 |
| Quadros > 50 ms | 0 / 0 / 0 | 0 / 0 / 0 | 1 / 2 / 1 | 1 / 2 / 1 |
| Memória JS ao fim (MB) | 15,7 / 13,3 / 13,5 | 15,1 / 15,8 / 17,4 | 18,9 / 26,6 / 15,5 | 31,2 / 18,5 / 25,3 |
| Objetos na tela ao fim | 203 / 202 / 209 | 244 / 214 / 220 | 312 / 267 / 320 | 357 / 307 / 256 |
| Entrada → tratada (ms) | 0,15 / 0,17 / 0,16 | 0,18 / 0,16 / 0,16 | 0,89 / 0,85 / 0,89 | 0,86 / 0,90 / 0,94 |
| Entrada → quadro (ms) | 10,4 / 9,9 / 11,1 | 10,6 / 10,9 / 10,8 | 7,4 / 9,6 / 6,4 | 7,3 / 7,2 / 6,7 |
| Carregamento (ms) | 1073 / 1087 / 1101 | 1134 / 1113 / 1102 | 1866 / 1885 / 1868 | 1935 / 1876 / 1874 |
| Erros na página | 0 | 0 | 0 | 0 |

- **Leitura:** quadros, entrada e carregamento iguais dentro da variação entre rodadas.
- **Objetos na tela:** sobem um pouco. Cada nota reaproveitada carrega a própria bola de chance, escondida quando não há chance.
- **Memória:** oscila entre rodadas nas duas versões (15,5 a 26,6 MB no retrato da Parte 1), sem tendência clara.
- **Ressalva:** este Chrome desenha a ~165 quadros por segundo (monitor e GPU desta máquina). Os números absolutos não se comparam com os relatórios anteriores (~60), só entre si.
- Um aparelho real continua necessário.

## 8. Degradê, controles e jogabilidade preservados

- **Degradê:** prints com a mesma semente (Brasil × Argentina, `?seed=3`), partida congelada no mesmo instante (2,5 s), Parte 1 contra a versão final.

| Orientação | Faixa medida | Luminância média, Parte 1 | Final | Pixels diferentes |
|---|---|---|---|---|
| retrato (Reverse) | 55–86% da altura (pista) | 48,80 | 48,81 | 65 de 329.160 |
| paisagem (clássico) | 72–84% da altura (pista) | 41,58 | 41,58 | 0 de 329.160 |

- Os 65 pixels do retrato:
  - 34 no marcador do atleta com a bola;
  - cerca de 15 na linha-guia do passe, que cruza a pista num traçado levemente diferente;
  - o resto com diferença de 1 nível de cor (arredondamento).
  - Nenhum padrão do degradê mudou.
- Imagens: `docs/screenshots/0.11-final-degrade-*.png`.
- **Placar, botões, pista e cores:** não foram tocados. O único elemento visual novo é a bola de chance nas notas defensivas.

- **Controles:** A, S e os dois botões do mouse continuam iguais. A única mudança é a correção de dois botões juntos (seção 2).
- **Jogabilidade:** só a defesa mudou, como pedido.
  - Ataque, frases, tempos, janelas de acerto, pista e câmera ficaram iguais.
  - A frequência das frases muda com os pesos das seleções, dentro do mesmo catálogo e dos mesmos filtros.

## 9. Pendências e riscos

- **Sem teste humano da regra nova:** a marca de chance foi conferida em prints e por teste, não por um jogador.
  - A pergunta a responder: a bola no canto é lida a tempo no celular?
  - No retrato ela nasce pequena, no fundo da pista, e cresce com a nota (veja `docs/screenshots/chance-retrato.png`).
- **Holanda:** a segunda escola (TRICK) não aparece (seção 4.2).
- **Replays anteriores** a esta versão rodam com aviso: o hash de ajustes mudou (pesos e defesa).
- **Continuam da Parte 1:** ninguém ouviu os motivos das seleções; aparelho físico e áudio real seguem obrigatórios antes de lançar.
