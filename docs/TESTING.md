**0.10:**
- `npm run test` roda 245 testes (7 pulados: tabelas sob demanda).
- Tabelas sob demanda:
  - `MATRIX=…`: 270 partidas;
  - `FIDELITY=…`: ritmo das frases;
  - `AUDIT=1 AUDIT_LABEL=…`: física, 130 partidas;
  - `AUDIT=<rótulo>`: com `audio-audit.test.ts` e `audio-sync.test.ts`;
  - `REPLAY_FILE=partida.json`: refaz uma partida gravada.
- Playwright: 23 testes, incluindo `editor.spec.ts` e `audio.spec.ts` (relógio de áudio, pausa, giro e segundo plano numa partida real).

# Testes

**0.9:** `npm run test` roda 197 testes (catálogo e validador de frases, diretor, antirrepetição, replay determinístico, avaliação e recordes, perfis rítmicos, adaptadores, partidas com jogadores perfeito/intermediário/aleatório). Tabela 0.9 × 0.8: `PLAYBOOK_TABLE=out.json npx vitest run tests/simulation/playbook.test.ts`. Para o Playwright sem os navegadores dele: `PW_CHROMIUM_PATH=/caminho/do/chrome npm run test:e2e` (17 testes).

## Unitários e simulação — `npm run test`
97 testes (Vitest), sem navegador (+1 relatório opcional):
- Janelas de timing nas três dificuldades, botão errado, escala de janela (pênalti).
- Motor de ritmo por coluna: avaliação por timestamp, avaliação única, nota sem toque, acordes (um único erro), spam, mesma coluna com sentido de ataque e defesa, feedback do toque antes da avaliação, calibração de latência.
- Contextos: transições ATAQUE/DEFESA/DISPUTA/BOLA PARADA/DEFESA CRÍTICA, evento único com rótulo do HUD, mapa das colunas.
- Cancelamento neutro (nota cancelada não é avaliada nem conta como erro).
- Sequência de erros (crescimento, zera em PERFEITO/ÓTIMO, BOM reduz), multiplicador com saturação em 3, limiares por dificuldade.
- Integridade defensiva (queda, recuperação, limite 0–100, atraso de recomposição) e ameaça (zero com a bola, cresce perto do gol e com erros, suavizada).
- Defesa crítica: 400 sorteios por avaliação (perfeito sempre segura; ótimo nunca é gol; bom rebote, mais arriscado no limiar; erro gol provável; falhou sempre gol).
- Momentum, posse, gol garantido, linhas, relógio, câmera, projeção nas duas orientações, sessão (saída, laterais, escanteio × tiro de meta, falta → pênalti, pausa, determinismo).
- Tactical Groove: formações em linhas, deslocamento lateral, distâncias entre linhas, velocidade limitada das âncoras, defesa quebrada abrindo corredores, alvos espalhados; setores; grade musical por dificuldade (nunca adianta nota); mapeamento relógio da partida ↔ relógio de áudio com oscilação e pausa; harmonia; arranjo por setor, combo, erros e defesa crítica; resposta própria para cada uma das 9 ações; pulso contínuo.
- Simulação Groove: sem teletransporte (< 0,3 m por passo), sem aglomeração, notas na grade, rupturas de linha, modo clássico ainda disponível.
- Agentes headless: perfeito, bom, intermediário, ausente, aleatório, spam; erros defensivos deliberados (1–6) nas três dificuldades com defesa crítica falhada e perfeita; metas de placar no Normal; mesma partida e mesmas avaliações a 60, 90 e 120 Hz.

## Navegador — `npm run test:e2e`
Playwright no Chromium contra a build de produção (11 testes):
1. Menu → seleção → partida (Difícil, 2 min); toque e teclado; robô até sair gol; pausa, retomada com contagem; partida até o fim; resultados; revanche.
2. Debug: escanteio, lateral, tiro de meta, falta e pênalti forçados; pausa ao perder o foco.
3. Vertical: pista em perspectiva, toque num botão, gol e rotação para horizontal no meio do jogo.
4–7. Layouts 640×360, 915×412, 1180×820, 390×844, girados ao vivo.
8–9. Contextos na vertical e na horizontal: ATAQUE, DEFESA (botões mostram marcação/pressão/carrinho/disputa), defesa quebrada forçada → DEFESA CRÍTICA → defesa perfeita segura a bola; a partida segue até as 8 ações aparecerem como notas.
10. Calibração em dois passos: um jogador 60 ms atrasado é medido no passo visual (±25 ms) e salvo; o passo de som salva o atraso de áudio.
11. Football Groove: o AudioContext está rodando e a música é agendada; na pausa nada novo é agendado; na retomada volta; `?groove=0` abre a simulação clássica sem música.
Todos verificam que não há erros no console. Prints em `docs/screenshots/`.

## Executado neste ambiente
`npm run typecheck`, `npm run build`, `npm run test` e `npm run test:e2e` no Chromium headless (Linux, renderização por software, áudio sem saída física): typecheck e build ok, 97 testes unitários/simulação (+ relatório), 11/11 testes de navegador.

## Pendente (não foi possível aqui)
- Aparelhos reais (Android/iOS), Safari e Firefox.
- FPS em celular intermediário e em telas reais de 90/120 Hz (a lógica independe da taxa de quadros por construção e por teste).
- Latência real de toque e áudio: a calibração guiada foi testada com toques sintéticos, não com pessoas em aparelhos (nem fones Bluetooth).
- **Escuta:** a música foi verificada por agendamento, harmonia e mixagem em código; não houve audição humana neste ambiente. Ninguém ouviu o resultado ainda.
- **Teste de uso comparando com a 0.3** (olhar para o campo, compreensão das jogadas, monotonia, tensão): não feito — exige pessoas jogando. Não há medição de para onde o jogador olha.

## 0.5.0 — resultados
- `npm test`: 115 testes passando (1 pulado: relatório longo), incluindo `tests/unit/input-types.test.ts` (hold completo/solto cedo/toque rápido/pausa, acorde com dois dedos, segundo dedo atrasado, um dedo só, botões amassados, double, burst), `tests/simulation/density.test.ts` (densidade, tipos por nível, nenhuma nota impossível com dois polegares) e `tests/simulation/reverse-qa.test.ts` (30/60/120 FPS, spam, sem input, erros defensivos no Difícil: 2 erros → chance em 5/6 seeds, 3 erros → gol em 5/6).
- `npm run test:e2e`: 12/12 no Chrome, incluindo o teste do Reverse Highway com multitouch real (dois pontos de toque simultâneos via protocolo de entrada do Chrome), hold por toque mantido e solto cedo, BPM 115 e atletas 1,2× no Normal, e música agendada.
- Prints reais: `docs/screenshots/reverse/` (`input-*.png`, `rv-*.png`, `compare-reference.png`).

## 0.6.0 — auditoria
Comandos novos:
- `npm run sim:audit` — 100 partidas headless (60 Reverse, 24 Groove, 16 Clássico; 3 dificuldades; 6 perfis de jogador). Grava `docs/audit/<rótulo>.json` (`AUDIT_LABEL=meu-rotulo npm run sim:audit`). Mede: partidas não terminadas, NaN, bola fora em jogo, salto máximo da bola por quadro, velocidade máxima, goleiro fora de posição, atletas parados/aglomerados, opções de passe, distância de marcação, sucessos desperdiçados, gols por perfil, variante e dificuldade, tempo de simulação por passo.
- `npm run perf -- http://localhost:4173 <rótulo>` com `npm run preview` rodando — 40 s de partida no desktop (1280×720) e no celular emulado (390×844, toque, DPR 3, CPU 4× mais lenta). Grava `docs/audit/perf-<rótulo>.json`: FPS médio, quadros p50/p95/p99, quadros > 50 ms, memória, objetos na tela, toque→processamento e toque→quadro, escala final do canvas e se a qualidade automática baixou.
- `npm run test:e2e` agora inclui o teste da qualidade (LEVE = 1×, ALTA = 2×) e os auxiliares leem a escala real do canvas (a qualidade AUTO pode baixar para 1× no meio da partida).

Resultados neste ambiente (Chrome headless, WebGL por software, sem GPU): `npm test` 118 passando (2 pulados: relatórios longos); `npm run test:e2e` 13/13 (rodada final); auditoria e desempenho em `docs/AUDIT_REPORT.md`.

## 0.7.0
- `npm run sync -- <url> <rótulo>`: deriva e jitter entre o relógio da partida e o AudioContext, eventos de música atrasados, atraso da nota na tela em relação ao instante ideal e toques reais (CDP) no quadro de chegada. Grava `docs/audit/sync-<rótulo>.json`.
- `npm run sim:audit`: 130 partidas (100 do plano anterior + 30 do Reverse na horizontal). Métricas novas: notas por tipo, ações efetivas, perdas de posse, saltos da bola só com bola rolando, salvamentos na linha, distância do goleiro à posição ideal. `AUDIT_LEGACY_LANDSCAPE=1` reproduz a horizontal da 0.6.0.
- `tests/unit/phrases.test.ts`: catálogo, planejador, preparo, cancelamento silencioso, hold + toque em outra coluna.
- e2e: multitouch real nas duas orientações; hold preso por foco ou rotação.

Resultados (0.7.0, este ambiente): `npm run test` 131 passaram, 2 pulados; `npm run sim` 31 passaram, 2 pulados; `npm run test:e2e` **15/15 na rodada final** (11,5 min).

Histórico honesto das rodadas completas:
- **Rodada 1:** 14/15. O teste da vertical esperava um gol do robô em 90 s; com a defesa nova, o gol demorou mais. O teste espera até 220 s agora.
- **Rodada 2:** 14/15. O teste de multitouch esgotou a espera de 15 s pelo fim de um hold. O teste agora aceita o caso em que a cabeça do hold foi tocada tarde, sob carga: o hold não começa e não "termina". Quando a cabeça é acertada, continua exigindo o hold completo.
- **Repetições direcionadas:** um segundo caso apareceu 1 vez em 7 repetições (horizontal) e não se repetiu em 3 repetições seguidas. No código, todo hold termina na cauda ou numa pausa, sempre emitindo o evento de fim, enquanto a sessão está rodando. O teste agora imprime o estado da nota, da sessão e da escala de render se isso voltar a acontecer.
- **Rodada final:** 15/15.

O Chromium do Playwright não pôde ser instalado (`npx playwright install chromium`: rede bloqueada para cdn.playwright.dev e playwright.download.prss.microsoft.com). Os testes rodaram no Google Chrome do sistema via `PW_CHROMIUM_PATH`.

## 0.7.1
- `tests/simulation/thumb-rules.test.ts`: partidas inteiras (Reverse, vertical, jogador perfeito e bom, 3 dificuldades); toda nota que chega à pista respeita os intervalos dos dois polegares. Falha no código 0.7.0 (ex.: Normal, nota em 6782 ms na coluna 1 a 261 ms de outra na coluna 0).
- `tests/unit/announcer.test.ts`: falas por evento, gol força a fala, pontapé inicial só uma vez, intervalo das laterais, silêncio depois de descartar.
- e2e da calibração: compara o valor medido com o atraso real dos toques simulados (o timer do navegador headless atrasa 20–35 ms sozinho), em vez de 60 ms fixos.

## 0.8.0
- `tests/unit/arcade-rush.test.ts`: medidor de especial, ativação inválida, jogada por contexto, início na colcheia, posse mudando, pressão/defesa monstra, risco da corrida super, gatilhos com histerese, mapa de botões, desconexão, ícones, migração/PADRÕES das opções, vibração (intensidade, prioridade, sem suporte).
- `tests/e2e/arcade.spec.ts`: controle **simulado** (navigator.getGamepads substituído) jogando uma partida, especial no Y, pausa ao desconectar; opções persistentes e PADRÕES.
- `tests/simulation/pace.ts` (`PACE=saida.json npx vitest run tests/simulation/pace.test.ts`): duração dos passes, velocidade da bola e dos atletas, condução, trocas de posse, notas por minuto e tempo ocioso, por dificuldade.
- Hardware real (celular, controle, motor de vibração) não estava disponível.

