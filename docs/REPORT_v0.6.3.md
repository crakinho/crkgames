# Perfect 90 v0.6.3 — Performance & Rhythm Consistency

## Resultado

O teste curto não reproduziu os engasgos. Em Alta houve redução de 0,2 ms no P95 de processamento observado, sem melhora do intervalo P95 entre quadros. Uma amostra por condição não permite atribuir causalidade. O objetivo de 60 FPS sustentados e P95 ≤ 16,67 ms no desktop de 240 Hz continua em aberto.

### Chrome headless, desenvolvimento, 1280 × 720, DPR 1, Normal, semente 6

Cada célula mostra v0.6.2 → v0.6.3. Cada perfil é descartável. O teste usa Reverse, jogador automático do diagnóstico, aquecimento de 2,5 s após entrar em jogo e 12 amostras de um segundo. A frequência estimada foi 60 Hz. Alta ficou em RS2 e o Auto iniciou limpo e permaneceu em RS2. A resolução interna foi 480 × 270 em Leve e 960 × 540 nos demais.

| Modo | FPS médio | P95 entre quadros (ms) | P99 (ms) | P95 processamento (ms) | P95 mundo (ms) | Quadros >50 ms |
|---|---:|---:|---:|---:|---:|---:|
| Leve | 59,95 → 59,95 | 16,9 → 16,9 | 17,0 → 17,1 | 2,2 → 2,2 | 0,5 → 0,4 | 0 → 0 |
| Alta | 59,95 → 59,95 | 16,9 → 16,9 | 17,0 → 17,0 | 2,1 → 1,9 | 0,4 → 0,5 | 0 → 0 |
| Auto | 59,95 → 59,95 | 16,8 → 16,9 | 16,9 → 17,2 | 2,0 → 2,0 | 0,5 → 0,4 | 0 → 0 |

O intervalo usa os eventos prestep do Phaser. Processamento vai de prestep a postrender e inclui instrumentação e submissão WebGL, sem esperar a GPU. O diagnóstico próprio inclui a entrada na partida e usa faixas de 0,25 ms. Seu P95 foi 17,50 → 17,50 ms em Leve e Alta e 17,50 → 17,25 ms no Auto. Houve quadros lentos na carga, fora da janela comparativa. O P95 de chamadas drawArrays/drawElements foi 4 em todas as amostras.

## O que mudou e por quê

- No trecho em Alta o campo consumiu 70,5 ms acumulados em 730 reconstruções antes e 71,3 ms em 731 depois. A simulação fixa, incluindo IA, consumiu 69,8 ms em 730 passos e 66,7 ms em 732 passos. Os tempos se sobrepõem aos de processamento. Não houve evidência de saturação pela IA e seu custo isolado não foi medido.
- Os 31.263 quadriláteros de solo na referência em Alta criavam quatro pontos e um array por chamada, ou 156.315 criações no código, além das placas. O renderer agora reutiliza os mesmos quatro pontos e o array. Este cálculo não mede alocações físicas do V8. Campo, faixa da arquibancada e gols preservam comandos somente se ambas as coordenadas de câmera forem idênticas. O cenário deste teste manteve a câmera quase sempre em movimento. Bandeiras, torcida, bola e atletas continuam animados.
- A pista ativa usa ReverseHighway. Os buffers de notas vistas, próximas notas e ligações são reutilizados. Apenas acordes e notas de frase participam da ordenação de ligações. A fila da simulação permanece intacta.
- O relógio da partida alimenta a interpolação. A entrada usa o instante do evento. A função de perspectiva 1,45u/(1+0,45u) mantém os extremos e diminui o deslocamento perto do acerto. Com 291 px CSS em 1,4 s, a média é 208 px/s. Para a mesma trajetória são cerca de 84, 168 ou 336 intervalos a 60, 120 e 240 Hz. A distância entre notas depende da diferença entre seus tempos ideais e da perspectiva. Não houve mudança de espaçamento, geometria, BPM, latência, janelas, efeitos ou limite de FPS.
- Em todas as amostras curtas, a mediana foi 1.401 ms em 18 notas, com 120 ms para perfeito e pista de 40,4% da altura. Os 36,9% no celular emulado vieram do relatório anterior. Não há medição física no Flip7.

## Validação e reprodução

- npm run typecheck e npm run build passaram. O Vite avisou sobre o JS principal de 2.032,61 kB minificado.
- 30 testes passaram nos arquivos rhythm-engine, session, v06-audio, audio-clock-sync e reverse-qa. O jogador perfeito foi verificado a 30, 60, 120 e 240 FPS simulados. As expectativas foram mantidas.
- Conferência local de 126 quadros em dois layouts, com 21 posições e três instantes por posição. Os comandos gráficos de campo, céu, fundo do banner, gols e bandeiras coincidiram com a base em objetos de desenho simulados. Não é comparação de pixels na GPU.
- Para repetir a comparação, execute `node tools/perf/compare.mjs amostra` com Chrome instalado e porta 5297 livre. O script inicia e encerra o Vite. Para medir só Alta acrescente `alta`. Use `$env:SECONDS_RUN="240"` no PowerShell para a sequência longa. Os vetores frame, cpu, world e draw guardam mediana, P95 e P99. stats registra por segundo largura, fila, timers, listeners da cena Match, tweens, sons Phaser, heap em bytes, objetos e cenas. totals contém contagens e ms acumulados da primeira partida. Os contadores gerais incluem transições.
- Para jogar o build, rode `npm run preview -- --host 127.0.0.1` na raiz e abra o endereço exibido. O diagnóstico só existe em desenvolvimento.
- No Chrome com perfil temporário, selecione 240 Hz no Windows e Alta no jogo. Rode `npm run dev` e abra `http://localhost:5173/?variant=reverse&diag=1&auto=1&seed=6`. Clique para liberar áudio, use tela cheia, espere a segunda partida e exporte JSON. Confira RS2, frequência estimada, P95, anomalias e percurso. Repita a 120 e 60 Hz. Remova auto=1 para testar o toque manual.
- No Flip7 na mesma rede, substitua localhost pelo IP do PC mostrado pelo Vite, toque para liberar áudio e repita em cada orientação. Compare a mesma dificuldade, o percurso, os atrasos e a proporção da pista. Registre se o áudio falhar. Não houve teste auditivo humano, matriz de 108 jogos ou execução de 30 minutos.

## Arquivos

A pasta local não possui Git. A fonte do ZIP football-first-v0.6.2 e a pasta ativa coincidiram em src e no relatório. O changelog identificava 0.6.2, enquanto package.json e package-lock.json indicavam 0.14.0 e 0.7.0. Ambos foram alinhados à entrega, sem mudar dependências.

- src/rendering/chase/ChaseWorldRenderer.ts
- src/ui/components/ReverseHighway.ts
- src/debug/AudioDiagnostics.ts
- tests/simulation/reverse-qa.test.ts
- tools/perf/compare.mjs (novo)
- package.json e package-lock.json
- CHANGELOG.md e docs/REPORT_v0.6.3.md (novo relatório)

## Partida completa e reinício em Alta

Em 240 amostras de um segundo, a partida de 180 s de jogo terminou e a seguinte chegou ao minuto 11, sem recarregar. O Auto do diagnóstico controla o jogador, com qualidade fixa Alta. O Chrome registrou 59,93 FPS médios, intervalo P95 de 16,9 ms e P99 de 17,0 ms. O diagnóstico contabilizou 14.590 quadros de partida, P95 de 17,5 ms e mediana de 1.401 ms em 261 notas. Os testes unitários, o build e a abertura da prévia também ocorreram durante essa rodada, que serve para verificar o ciclo de vida.

- Houve um intervalo acima de 50 ms após o aquecimento. O diagnóstico marcou 116 ms na entrada da segunda partida, junto de uma tarefa de 108 ms. A carga inicial chegou a 338 ms. A criação da cena merece investigação separada. O teste não isolou a função responsável.
- Nos retratos por segundo, Match manteve 49 listeners e 88 objetos, com 0–1 timer, zero tweens ativos, fila de 0–13 comandos e 2–6 sons Phaser. Heap do diagnóstico de 89,7 para 86,5 MB. Uma troca não descarta vazamentos lentos.
- Num rastreamento CDP separado de 12 s em Alta, 75 eventos MinorGC, máximo de 0,646 ms e nenhum MajorGC. Não há comparação de GC antes/depois. Para repetir, defina TRACE_GC=1. O rastreamento inclui eventos do navegador.
- Sem clipping ou passos musicais atrasados. Pico de 60 vozes, 150 cortes pelo limite de polifonia e um efeito duplicado suprimido. Sem sequência equivalente na base ou escuta humana, a ausência de regressão sonora continua sem confirmação.
- O Chrome abriu a prévia do build, entrou em Match e HUD pelo menu e avançou o relógio da partida.
