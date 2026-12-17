# Changelog
## 0.8.0 — Voxel Integration

- Campo, estádio, bola e atletas do Voxel Football Lab nas partidas Reborn, com câmera ortográfica lateral mais elevada e campo mais aberto em retrato e paisagem.
- Animações dirigidas pelo estado da partida, com transições, apoios e giros interpolados. O Three.js desenha somente o campo. O Phaser mantém a pista, a interface e os comandos.
- Arena com torcida estática, sombras de contato em instâncias e resolução independente da interface. Dispositivos sem WebGL 2 usam a apresentação anterior.
- Inclui JOGAR.bat para abrir a prévia do build e informar o endereço para celular na mesma rede.
- Consulte [validação da v0.8.0](docs/REPORT_v0.8.0.md) para os testes e o comparativo.


## 0.7.1 — Clarity, Comfort & Football Readability
- Fechamento: filtro linear no atlas de comandos, divisão entre pista e botões e cancelamento por dedo, inclusive após recriar a HUD.
Relatório, medições e capturas em [REPORT_v0.7.1](docs/REPORT_v0.7.1.md).
- **Nitidez no celular:**
  - a escala de renderização segue a densidade real da tela (2× ou 3×, dentro de um orçamento de 1,6 milhão de pixels), em vez de 2× fixo; num celular 3× o canvas passa de 540×1168 para 810×1752;
  - o jogo deixou de usar as configurações de pixel art (`pixelArt`, filtro NEAREST, canvas `pixelated`); texturas pintadas em tempo de execução acompanham a escala;
  - o atlas dos botões, notas e alvos ganhou uma versão 4× (Scale2x), carregada com as mesmas coordenadas de quadro;
  - AUTO desce para 2× se o fps ficar baixo, e para 1× só se continuar baixo.
- **Toque na pista:** toda a área visível de cada uma das quatro colunas funciona como o botão dela, respeitando a perspectiva. Usa a mesma rota de entrada dos botões: um comando por toque, HOLD enquanto o dedo fica, vários dedos, cada dedo preso à coluna onde começou, `pointercancel` solta. Pausa, especial, desktop e controle não mudam.
- **Enquadramento:** campo visto de 44 m no retrato (antes 38) e 66 m na paisagem (antes 58); atletas cerca de 12% menores. Dimensões do campo inalteradas.
- **Saída de bola do goleiro:** com o goleiro de posse na área, o time dele abre (zagueiros nas quinas da área, o central em profundidade, linhas preservadas) e os adversários livres esperam fora da área. Duelos, disputas e alvos de ações planejadas não mudam.
## 0.7.0 — Reborn (renderização 2D nativa)
Relatório, medições e capturas em [REPORT_v0.7.0](docs/REPORT_v0.7.0.md).
- **Novo renderizador lateral 2D** (`src/rendering/side/`): perspectiva fixa, estilo cartum retrô, sem pixel art. Lê o estado do motor e só desenha; nenhuma regra, física ou julgamento mudou.
- **Atletas procedurais em cartum:** cabeça grande, contorno escuro, uniformes das seleções, três tipos físicos, pele e sete estilos de cabelo. As 21 poses são geradas uma vez no carregamento, em atlas por time.
- **Estádio e campo pintados uma vez:** céu, nuvens, arquibancada com torcida, refletores, placas, gramado listrado, linhas e gols. A câmera só desliza na horizontal. No gol, a torcida troca por uma imagem de braços erguidos.
- **Câmera:** segue a bola na horizontal com amortecimento crítico, sem saltos, limitada às extremidades do estádio.
- **Composição:** em retrato e paisagem o campo continua lateral, e a pista de ritmo, as quatro colunas e os botões ficam como estavam.
- **Um só renderizador por vez:** `?render=chase` volta ao renderizador anterior (comparação A/B). Os dois nunca rodam juntos.
- **Escala suave do canvas** durante a partida lateral (sem pixelização artificial). Os menus mantêm a escala nítida.
- **Correção (travada a cada toque no celular):** textos que animam a cada toque (combo, julgamento, rótulos dos botões, banners, nomes das frases) saíram da camada de texto em tela cheia, que era repintada inteira a cada mudança.
- **Revisão visual:** atletas menores. A câmera para a 3,5 m atrás das linhas de fundo.
- **Som dos botões (pedido do Sound & Soul que faltava):**
  - o acerto não toca mais os sons de julgamento da v0.4 (hit_perfect/great/good);
  - o som do botão é o instrumento do laboratório aprovado (acorde no passe, baixo na condução, caixa com nota aguda no chute, sino no drible; chimbal, surdo, caixa e corpo na defesa);
  - o primeiro som sai no instante do toque, como no laboratório (antes esperava a próxima semicolcheia);
  - erros mantêm um som curto e abafado, mais baixo, sem harmonia.
- **Volumes (revisão 3):**
  - o julgamento só muda o nível de leve (perfeito cerca de 1 dB acima do bom; antes 4 a 9 dB, o que fazia o bom sumir e o perfeito sobrar);
  - ajuste por ação para todas as respostas ficarem perto de −26 dB RMS (antes iam de −19,4 a −31,9 dB);
  - chuteira do domínio mais alta; chute, desarme e especial um pouco mais baixos.
- **Desempenho (revisão 3):**
  - o fundo da pista e a barra de momento são desenhados uma vez numa textura (BakedGraphics), em vez de reprocessados a cada quadro;
  - as setas de batida da pista viraram imagens de uma textura;
  - os comandos Graphics por quadro caíram de cerca de 2600 para 1430.
## 0.6.6 — Sound & Soul
Medições, comparação com a v0.6.5 e roteiro de escuta em [REPORT_v0.6.6](docs/REPORT_v0.6.6.md).
- **Três identidades musicais**, a partir do laboratório sonoro aprovado:
  - Stadium Groove (jazz-funk);
  - Arcade Breaks (breakbeat);
  - World Football (samba-house).
- **Como cada identidade se diferencia:** bumbo, linha de baixo, batidas de acorde, melodia, percussão e timbres. As três têm seções A/B/C a cada 8 compassos e uma virada no fim de cada seção.
- **Tempo:** tocam no tempo da dificuldade (102/122/142 BPM). Os BPM de referência (112/138/124) não mudam a grade do jogo.
- **Onde escolher:**
  - a partida usa a trilha de Configurações › Áudio, travada durante a pausa;
  - o Treino tem seletor próprio;
  - o menu toca o Stadium Groove num arranjo mais leve, sintetizado no lugar da gravação.
- **Resposta das pistas.**
  - Timbres e níveis do laboratório.
  - As pistas F e J do laboratório (no jogo, S e o botão esquerdo do mouse: CONDUÇÃO/PRESSÃO e CHUTE/CARRINHO) ganham ataque e brilho, e o tom principal de cada resposta soa acima de 165 Hz, região que o alto-falante do celular reproduz.
  - Todos os HOLDs sustentam e evoluem a frase.
  - Duas pistas juntas somam as respostas abaixo do nível de cada uma.
- **Proteção de vozes.**
  - No limite de eventos por passo, a resposta do jogador e as dicas sonoras vêm primeiro e a textura sai antes.
  - As camadas mudam no compasso seguinte; uma defesa crítica, uma bola parada ou um gol mudam o arranjo no tempo seguinte.
  - Ao sair de uma tela, a música baixa em 40 ms em vez de cortar seco.
- **Diagnóstico (`?diag=1`):** trilha, descartes de textura e descartes no limite por passo.
- **Correção (toques):** a resposta musical caía quase sempre num passo que o agendador já tinha enviado e se perdia. PASSE, MARCAÇÃO, PRESSÃO, CARRINHO, DISPUTA e DEFESA ficavam mudos, e as outras ações soavam 1 a 2 semicolcheias atrasadas, o que se ouvia como uma travada a cada toque. Agora a nota é tocada na hora, no tempo exato do passo. Quadro, julgamento e janelas não mudaram.

- Passes fracos de linha deixam a bola em disputa antes de o próprio passador poder recolhê-la.
- A CPU procura um receptor aberto e pode circular lateralmente quando a defesa contém o avanço.
- Comparativo no Normal e verificações em Fácil e Difícil no [relatório v0.6.5](docs/REPORT_v0.6.5.md).

## 0.6.4 — Visual Fidelity & Typography
- Camada tipográfica com escala própria para a interface e o HUD, com Jersey 25 e Barlow locais.
- Menu principal ampliado no desktop. Seleção de equipes com dois atletas, setas próximas dos escudos e opções adaptadas à orientação.
- Componentes Modern Arcade aplicados à Copa, ao Treinamento e ao Como jogar. Botões das telas Modern Arcade usam Barlow Condensed Bold.
- Câmera Reverse horizontal 20% mais distante, com o foco acima dos receptores e a bola visível nas capturas de ataque e defesa.
- Torcida da arquibancada redesenhada em uma textura pré-renderizada com fileiras e bandeiras de contraste moderado.
- Medições e limites em [REPORT_v0.6.4](docs/REPORT_v0.6.4.md).

## 0.6.3 — Performance & Rhythm Consistency
- Campo e placas reutilizam pontos projetados. A câmera parada preserva os comandos do campo e das traves.
- A pista Reverse reutiliza coleções e ordena apenas as notas que podem gerar ligações.
- Comparativo em Leve, Alta e Auto com perfis isolados e teste de julgamento estendido a 240 FPS simulados.
- Medições e limitações em [REPORT_v0.6.3](docs/REPORT_v0.6.3.md).

## 0.6.2 — Hotfix de posse + diagnóstico leve
Causa, testes, medições e pendências em `docs/REPORT_v0.6.2.md`.
- **Goleiro não retém mais a bola.**
  - Causa: o passe falhado dele saía fraco e ele mesmo o recolhia no passo seguinte. Sem toque, o ciclo se repetia com o relógio correndo (83 a 216 s seguidos nas partidas de teste).
  - Agora ele não recolhe o próprio passe por 500 ms.
  - Prazo de posse configurável (Fácil 5 s, Normal 4 s, Difícil 3,5 s de jogo ativo): não renova a cada erro, a pausa não conta, e a primeira nota de distribuição sempre tem sua chance.
  - Ao vencer o prazo: uma reposição longa que vira dividida, uma vez só.
- **Diagnóstico (`?diag=1`):** tempo de quadro (mediana, p95, p99), FPS, escala, resolução e a pista medida (lead, janelas, distância em px, proporção, tempo real de percurso).
- **Pendentes:**
  - medições no celular real e em 60/120/240 Hz;
  - recolhimento do próprio passe fraco pelos jogadores de linha (fica para o lote de balanceamento).
## 0.6.1 — Football First: Gameplay Completion
Números, conflitos, testes e pendências em `docs/REPORT_v0.6.1.md`; medições em `docs/audit/v0.6.1/`.
- **Mais gols no Normal:** de 3,11 para 4,14 por partida (meta 4–6), 4,00 deles com bola rolando. Goleiros e janela de pênalti (0,62) sem mudança; 81% das partidas sem pênalti.
- **A CPU joga futebol.**
  - O ataque dela é planejado passo a passo: passe, condução de até 20 m, último passe ou cruzamento, gente entrando na área.
  - Contra-ataque ao roubar a bola.
  - Uma defesa bem posicionada contém a jogada e a obriga a recomeçar.
  - Grandes chances da CPU no Normal: de 0,1 para 1,3. Chutes: 3,5 → 2,6, menos e melhores.
- **Marcação de verdade:** o defensor que ficou para trás não conta mais como marcando o chute. Vale para os dois lados e para a resolução, não só para a estatística.
- **HOLD+TAP.**
  - Cada pista sabe qual dedo, tecla ou botão a segura: soltar outra pista, um segundo dedo, pausa, perda de foco ou remapeamento do controle não quebram o HOLD.
  - Cada nota é julgada e conta combo por si.
  - Nunca mais de 2 pistas ao mesmo tempo (testado).
  - HOLD em 17–22% das notas elegíveis de cada pista no Normal.
- **Pares:**
  - HOLD+TAP (marca + desarme, mira + ajeita, pressão + carrinho, passe + finta, corpo + cobertura);
  - TAP+TAP (desarme + cobertura, toca e sai);
  - HOLD+HOLD (marca + corpo, só no Difícil).
  - Por partida: Fácil 1, Normal 5, Difícil 10. Cada um com efeito no campo.
- **Perfect Shot e defesa crítica só em CHANCE CLARA;** os outros chutes também fazem gol.
- **Identidade de time pela escola rítmica:** quem constrói mais, quem contra-ataca, quem cruza de longe, quem segura o resultado. Nenhum multiplicador escondido.
- **Mesma partida em qualquer taxa de quadros:** o fim do HOLD vale pelo tempo da soltura.
- **Conflitos documentados:**
  - chutes da CPU (2,6) e grandes chances (1,3 e 1,8) abaixo das metas no Normal, sem forçar resultado;
  - Difícil com 72% das partidas sem pênalti.
- **Pendentes:** teste humano dos pares, toque em celular real, controle físico e o teste de áudio de 30 min.
- Visual, menu, HUD, pista, personagens, progressão e preferências salvas sem mudança.
## 0.6 — Football First (pênaltis e áudio)
Números, causas, testes e pendências em `docs/REPORT_v0.6.md`; inventário de aleatoriedade em `docs/RNG_INVENTORY_v0.6.md`; medições em `docs/audit/v0.6/`.
- **Resultado sem sorteio.** Sucesso de ação, defesa, especial, recuperação e vencedor do duelo da COPA não usam mais o gerador. Exemplos:
  - CHUTE POTENTE com o mesmo juízo de qualquer chute;
  - PRESSÃO TOTAL pelo alcance contra a distância;
  - DEFESA MONSTRA pela qualidade da chance;
  - encaixe ou rebote pela trajetória;
  - rebotes saindo da própria jogada;
  - duelo da COPA por execução simulada e desempate pela precisão.
- **Pênaltis só de infração.**
  - Acabou o pênalti automático por drible perfeito na área (era a origem de 100% deles). Agora: último homem, corredor central, contato e drible PERFEITO.
  - Nota não tocada não é falta.
  - Toda falta é registrada com causa.
  - A cobrança tem janela mais curta e resultado pela execução (PERFEITO é gol; ÓTIMO só no Fácil).
  - Partidas sem pênalti no Normal: de 11% para 81%.
- **A CPU ataca.**
  - Depois de alguns segundos com a bola, ela parte para o gol até chutar ou perder a bola. O tempo muda com o nível, o placar e o relógio.
  - Chutes da CPU: de 0,8 para 4,1 por partida.
  - Sem roubo de bola sem causa; toda recuperação é registrada com o motivo.
- **HOLD nas 4 pistas.**
  - Entre 18% e 23% das notas elegíveis em cada pista (antes: 3% / 48% / 4% / 5%), cada um com função de futebol.
  - Novo: carrinho segurado levanta rápido.
- **Áudio.**
  - Efeitos, torcida, narração e música agora passam por uma saída única com curva de segurança: nenhum corte seco quando a soma passa da escala cheia (com volumes em 100% chegava a 1,28).
  - O volume da música só é reagendado quando muda (antes, 120 vezes por segundo).
  - Limite de vozes por categoria: as texturas cedem; a resposta do jogador nunca.
  - Efeito igual repetido no mesmo instante toca uma vez.
- **Diagnóstico local** (`?diag=1`, só em `npm run dev`; fora do build público): vozes, picos, clipping, atrasos, quadros e memória, com jogador automático opcional e exportação JSON/CSV.
- **Pendente:**
  - metas de chances e gols da CPU (4,1 chutes, meta 5–10);
  - combinações HOLD+TAP;
  - identidade de time;
  - teste de 30 min no aparelho do relato de áudio.
- Visual, menu, HUD, pista, personagens, progressão e preferências salvas sem mudança.
## Modern Arcade UI 1.0 — Novas telas de navegação
Detalhes, arquivos, testes e limitações em `docs/REPORT_MODERN_ARCADE_1.0.md`.
- Visual novo (cores, tipos, CTA amarelo chanfrado, foco visível, alvos de 44 px) no menu, seleção de equipes, pausa, resultado e configurações.
- Menu com a foto do estádio ao pôr do sol e o logotipo animado em pixel art (brilho, barras em sequência, bola girando; parado com movimento reduzido).
- Nova tela de Estatísticas (Visão geral, Ritmo, Recordes), só com dados já salvos.
- Pausa com confirmação para reiniciar e sair, e Configurações por cima da pausa, voltando para ela.
- Resultado com barras de finalizações, posse e desarmes e um retorno tirado das causas da partida.
- A escolha de som saiu da seleção de equipes e foi para Configurações › Áudio.
- Corrigido: o Escape dentro das Configurações abertas pela pausa retomava a partida.
- Fidelity Pass: menu em bloco único à esquerda em todas as orientações, Como jogar no cabeçalho, rodapé sem resumo de carreira, opções da seleção em linhas, títulos de seção e nomes completos no resultado, aba Histórico nas estatísticas.
- HUD, pista, notas, controles, áudio, dificuldade, IA, regras e saves sem mudança.
## 0.14.0 — Sensação competitiva
Números, configurações antes/depois e limitações em `docs/REPORT_0.14.md`.
- **CHUTE PERFEITO:**
  - depois de um CHUTE certo, uma barra curta aparece acima do alvo do CHUTE;
  - um marcador cruza a barra no ritmo da música e chega ao meio da zona exatamente numa batida, sempre no mesmo lugar (dá para aprender);
  - para confirmar, solte o botão do CHUTE e aperte de novo (o mesmo botão no teclado, no mouse, no controle e no toque). A nota do chute, ainda apertada, não confirma;
  - uma tentativa só, com 5 níveis: IMPRECISO, REGULAR, BOM, EXCELENTE e PERFEITO. Sem confirmação, o chute sai IMPRECISO;
  - a zona é mais larga no Fácil e mais estreita no Difícil, e fica mais estreita no chute de primeira, no chute de longe e no chute marcado; numa jogada limpa ela alarga;
  - antes de a barra abrir, um contorno "MIRA" avisa que vem um CHUTE;
  - a precisão multiplica a chance do lance (posição, ângulo, marcação, goleiro, jogada) e nenhum chute passa de 70% de chance, nem o PERFEITO;
  - o tempo da barra fica livre de notas na pista;
  - no cruzamento especial, a barra fica mais larga em vez do bônus antigo, para o bônus não contar duas vezes;
  - o pênalti continua sem barra.
- **Pênalti PERFEITO** deixa de ser gol garantido: 90% no Fácil, 85% no Normal, 78% no Difícil.
- **Dificuldades:**
  - no Difícil, o goleiro e a defesa adversários são melhores (a chance de gol vale ×0,45; no Normal ×0,85; no Fácil ×1). Antes, um bom jogador fazia mais gols no Difícil do que no Fácil;
  - no Normal e no Difícil, um passe ÓTIMO ou BOM pode ser cortado; o PERFEITO nunca é cortado;
  - uma DEFESA ÓTIMA pode deixar a bola passar (8% no Normal, 20% no Difícil); a DEFESA PERFEITA continua segura;
  - no Fácil, errar a DEFESA numa chance clara nem sempre vira gol;
  - a CPU chuta com mais frequência no Normal e no Difícil e arrisca mais de longe no Difícil.
- **Horizontal (PC e celular deitado):** os alvos subiram para 40% da altura (antes 50%) e os botões ficaram mais baixos. As notas sobem um trecho 25% maior, mais espaçadas, no mesmo tempo. A câmera acompanha a mudança, e a degradê inferior é a mesma.
- **Replay:** versão 3. Um replay anterior à 0.14 abre com um aviso de que os chutes podem terminar de outro jeito.

## 0.13.1 — Mesma interface no PC e no celular
- **Computador e celular deitado** usam a mesma tela do celular em pé:
  - jogo ao fundo, em tela cheia, com a câmera atrás do time;
  - pista no centro, com as notas subindo dos 4 botões até os alvos no meio da tela;
  - no Treino e no Duelo da COPA, a pista também fica no centro.
- A faixa horizontal, com notas correndo de lado, fica só nos modos GROOVE e CLÁSSICO.
- **Correção:** no computador, clicar com o mouse nos botões da PAUSA (CONTINUAR, REINICIAR, MENU) não funcionava, porque o clique era lido como nota das colunas 3 e 4. Agora, com a pausa aberta, o clique vai para o menu.
- No duelo, o rótulo "SUA VEZ" repetido no canto da pista foi retirado (o aviso grande já mostra de quem é a vez).

## 0.13.0 — COPA
Detalhes e números medidos em `docs/REPORT_COPA.md`.
- **COPA**, um torneio de 8 seleções, abre pelo botão novo no menu (COPA, ou COPA: CONTINUAR quando há uma em andamento):
  - escolha da seleção e da dificuldade na tela de seleção; a duração é a das opções;
  - sorteio com semente em 2 grupos de 4, turno único, 3/1/0;
  - desempate: saldo, gols pró, confronto direto, sorteio com semente;
  - semifinais 1ºA×2ºB e 1ºB×2ºA, depois a final (sem terceiro lugar).
- **Jogos sem o jogador** são simulados fora do campo: placar por Poisson, com força de ataque e defesa tirada dos elencos e das escolas (±18% no máximo). O resultado depende só da semente e do jogo.
- **Empate no mata-mata:**
  - prorrogação curta (1/3 da duração) com GOL DE OURO;
  - depois, o DUELO DE RITMO em morte súbita: uma frase de 1 compasso para o jogador e outra para a CPU, alternadas;
  - o jogador falha com qualquer nota abaixo de BOM;
  - a carta sobe a cada 3 rodadas e o andamento sobe 6% por rodada depois da 10ª.
- **Telas novas:** GRUPOS, RODADA e CHAVE (na mesma tela, com abas), DUELO e CAMPEÃO, esta com o hino da seleção. Funcionam em retrato e paisagem, com toque, teclado e controle.
- **Progresso:**
  - a copa é salva a cada jogo, e sair e voltar continua de onde parou;
  - o save tem versão, e um save corrompido ou de versão desconhecida é descartado sem travar o jogo;
  - ABANDONAR pede confirmação (dois toques);
  - os títulos por seleção ficam registrados.
- **Partida:** prorrogação com gol de ouro no motor (`extraTimeSec`, desligada fora da COPA). Os avisos são "PRORROGAÇÃO: GOL DE OURO" e "GOL DE OURO!".
- **Correção:** o Phaser podia entregar ao menu o mesmo evento de tecla mais de uma vez. Com ↓ e Enter em sequência rápida, o foco andava duas casas a mais e outro botão era apertado. O menu principal e a navegação por foco agora tratam cada evento uma vez só.
- **Testes:**
  - `tests/unit/cup.test.ts` (30);
  - `tests/simulation/cup-sim.test.ts` (1.008 copas);
  - `tests/e2e/cup.spec.ts` (copa curta em retrato e paisagem).
  - O Treino virou o terceiro botão do menu, e os testes e2e de Treino e seleções foram ajustados a isso.

## 0.12.0 — Game Feel & Readability
Detalhes em `docs/REPORT_0.12.md`.
- **UI aprovada: proposta B (Rhythm Performance)**, agora padrão:
  - estado da partida e jogada combinada desenhados sobre os receptores (retrato) e na borda da pista (paisagem);
  - na paisagem, o rótulo de estado fica à esquerda do botão especial;
  - na pista "highway" (clássico/groove em retrato), que a B não cobre, fica o rótulo antigo.
  - `?ui=a` e `?ui=c` mantêm as outras propostas para comparação; `?ui=off` mostra a interface da v0.11.
- **Tactical Choreography** (`football/ai/Choreography.ts`):
  - funções fixas com histerese e compromisso mínimo;
  - referência deslizante;
  - parado perto do lugar;
  - marchas andar/trote/corrida;
  - rampas de transição;
  - intenções por atleta;
  - identidade das 8 seleções no movimento.
  - Resultado: saltos de destino −83%, tremor −44%, pressão abandonada −74%; equilíbrio da matriz de 1.512 partidas mantido.
- **Linhas**: sem oscilação senoidal no tempo; desvio fixo por atleta.
- **Diagnóstico** (`?debug=1`): intenção, destino, marcha e "parado" de cada atleta.
- **Legibilidade** (`presentation/MatchSignals.ts`):
  - estado da partida com texto, ícone e cor;
  - prévia da jogada combinada, só depois de confirmada pelo agendador;
  - progresso e conclusões; jogada cortada sai em silêncio.
  - `PHRASE_STARTED.steps` (aditivo).
- **Protótipos de UI A/B/C** (fase D), comparados em `docs/ui-proposals/PROPOSTAS_0.12.html`.
- **Ferramentas**: `tools/perf/video.mjs` (vídeos antes/depois), `tools/perf/ui-proposals.mjs` (capturas das propostas).
- **Testes novos**: choreography, match-signals, signals (comunicação), auditoria de movimento sob demanda.

## 0.11.0 — Team Identity (Parte 2 e versão final)
Detalhes, números e método em `docs/REPORT_0.11.md`.
- **Defesa: o perfeito garante a execução, não a posse.**
  - DISPUTA rouba e CARRINHO rouba ou afasta só com chance: defensor perto e, para roubar, do lado do gol.
  - PRESSÃO reduz espaço e opções; MARCAÇÃO fecha linhas.
  - Sem chance, o acerto segura o ataque (bola dividida, portador freado ou forçado para trás, passe fraco), nunca falta nem drible sofrido.
  - Defesa crítica perfeita continua sem sofrer gol.
- **Chance sinalizada antes:** uma bola de pixel no canto da nota, decidida quando a nota nasce, nas duas pistas. O tutorial ganhou um passo explicando a marca.
- **Mouse:** apertar os dois botões juntos (acorde nas colunas 3 e 4) não perde mais o segundo botão.
- **Identidade das seleções calibrada:**
  - escola principal ×3 e segunda ×2 (antes ×1,5 e ×1,25);
  - o pertencimento a uma escola é medido entre frases do mesmo lado, e a WALL da Itália passou a valer;
  - todas as escolas principais sobem no que se joga (+24% a +134%).
- **Matriz de 1.512 partidas** (8 × 7 × 3 × 3 × 3) e resumo por seleção, adversário, dificuldade e jogador: `tools/matrix-summary.mjs`.
- **Ferramentas de desempenho:** os robôs jogam as colunas 3 e 4 com o mouse (D e F saíram na Parte 1).

## 0.11.0 — Team Identity (Parte 1)
Detalhes e medições em `docs/REPORT_0.11_PARTE1.md`.
- **Oito seleções:** Brasil, Argentina, Alemanha, Itália, Espanha, França, Japão e Holanda.
  - Cada uma tem duas escolas, motivo, especial, estilo tático, 11 atletas fictícios, escudo original, uniformes normal e arcade, goleiro e reserva.
  - Migração: Brasil passou a TRICK + GROOVE (motivo ginga) e Argentina a PRECISION + RUSH. Esquema das seleções: versão 2.
- **Uniformes:**
  - o visitante veste a reserva quando as camisas se confundem (diferença de cor perceptível, 56 confrontos testados);
  - goleiros de Brasil, Argentina, Espanha e Holanda com cores novas.
- **Tela de seleção:**
  - escudo, uniforme do confronto, escolas, estilo e sete traços tirados do que o time joga;
  - qualquer seleção contra qualquer outra;
  - toque, teclado e controle;
  - o motivo da seleção toca ao escolher;
  - IDs antigos caem num time válido.
- **Ritmo por seleção:**
  - a escola principal pesa ×1,5 e a segunda ×1,25, depois dos filtros de contexto;
  - o especial do time é preferido quando o lance permite;
  - o motivo da seleção toca nos pontapés iniciais e nos gols.
- **Treino:** filtro por seleção ou escola; o domínio continua sendo da frase.
- **Replay** versão 2: grava o esquema e os perfis das seleções e avisa quando um replay é anterior à 0.11.
- **Controles no computador:** A e S nas duas primeiras colunas, botões esquerdo e direito do mouse nas duas últimas (D e F saíram).
  - Os botões da tela mostram um mouse pequeno com o lado certo preenchido.
  - Clique sobre o pausa, o especial ou os menus do Treino não aperta coluna; o menu do botão direito não abre no jogo.
  - A calibração conta o mouse como controle de computador.

## 0.10.0 — Rhythm Mastery (Parte 2 e versão final)
Detalhes, números e método em `docs/REPORT_0.10.md`; formato de dados, criação de frases e replay em `docs/PLAYBOOK.md`.
- **Editor interno de frases** (`?editor=1`, nunca ligado ao jogo, carregado à parte):
  - timeline por dificuldade e variação A/B;
  - grade de colcheias ou semicolcheias, BPM da prévia;
  - notas, acordes, holds por arraste, douradas e pontos seguros;
  - notação editável;
  - validação com as regras do catálogo;
  - painel "No jogo";
  - prévia sonora e **Testar no Treino**;
  - rascunhos no aparelho, importar/exportar no formato do catálogo, IDs estáveis e versões por frase.
- **Semicolcheias no catálogo** (`sub: 4`): compilador e validador escalam com a grade.
- **Relógio de áudio como referência:**
  - partida, inputs, Treino e música no mesmo tempo mestre;
  - o agendador lê o tempo do instante, não o do último quadro;
  - clique da calibração e contagem do Treino agendados no áudio.
  - No modelo: batidas a 0,1 ms (antes 8–16 ms) e nenhuma re-ancoragem (antes 132 em 90 s no celular).
- **Correção:** com latência de saída alta (fone Bluetooth, ≥ ~170 ms informados) a 0.9 descartava toda a música. Agora a janela de agendamento começa depois da latência.
- **Auditoria das 27 famílias e 8 escolas:**
  - motivos gêmeos separados (RECOMPOR, ÚLTIMA LINHA);
  - notas em tempo forte não esbarram mais no acorde;
  - o groove cede o instrumento ao motivo;
  - BALANCE ganhou frases no Treino;
  - nenhuma nota acrescentada, pausas preservadas.
- **Tática da CPU por dificuldade** (Fácil = 0.9): chute de média distância com linha aberta, transição vertical, goleiro cobrindo o ângulo, linhas de passe e pressão com dois mais cedo. Defesa perfeita preservada: 0 gols sofridos pelo jogador perfeito em 90 partidas.
- **Acertos sem efeito:** 0,03% (meta < 1,3%; 0.9: 2,23%).
- **Replay:** a última partida fica no aparelho e pode ser refeita por linha de comando. O hash de ajustes inclui a tática.
- `?seed=N` fixa a partida (testes e relatos de bug).
- **Testes:**
  - 245 no Vitest: editor, relógio, auditoria de áudio, táticas e as tabelas sob demanda;
  - 23 no Playwright: editor, áudio e calibração, Treino, fluxo, Reverse e controle, em retrato e paisagem.

## 0.10.0 — Rhythm Mastery (Parte 1)
Detalhes, números e método em `docs/REPORT_0.10_PARTE1.md`.
- **Acertos sem efeito 2,23% → 0,02%** (270 partidas, mesmo critério). Correções:
  - passe jogado na corrida do receptor;
  - goleiro não rouba o passe colado nele;
  - notas de um passe que não vai chegar somem antes do toque (neutro);
  - nota acertada espera a bola que ainda vem;
  - especial não cancela nota já acertada.
- **Identidade das frases:**
  - até um passo de atraso a nota fica no tempo dela;
  - MARCAÇÕES coladas viram o mesmo defensor acompanhando;
  - frases com o ritmo intacto: Fácil 91%, Normal 83%, Difícil 75%.
- **15 variações B autorais e versionadas** com a mesma assinatura da frase (checada pelo validador). Aparecem uma vez sim, outra não, nas frases que o jogador já domina.
- **Domínio por frase:** exposição, tentativas, conclusões, precisão e erros guardados no aparelho. DOMINADA exige consistência em várias tentativas. Selo dourado curto na pista.
- **Treino:**
  - no menu e no resultado (abre na frase com mais erros; JOGAR volta com as mesmas configurações);
  - escolha de escola, frase, dificuldade, velocidade 50/75/100% e variação;
  - demonstração, loop sem adversário, NO TEMPO / CEDO / TARDE em ms.
- **Matriz de simulação** de 270 partidas (30 sementes × 3 dificuldades × 3 jogadores), com dados brutos em `docs/audit/`.
- Catálogo `0.10.0`. Testes: 214 unitários/simulação mais Treino no Playwright (retrato e paisagem).

## 0.9.0 — Rhythm Playbook (Parte 1)
Detalhes, números e método em `docs/REPORT_0.9.md`.
- **60 frases autorais** (construção, dribles, contra-ataque, finalização, recuperação, crítica, especial, bola parada) com cartas Fácil/Normal/Difícil, versionadas como dados em `src/rhythm/playbook/catalog.ts`, notação própria, validador (0 erros) e relatório de cobertura.
- **Frase primeiro:** o diretor escolhe a frase pelo contexto (filtro → pesos → sorteio determinístico), os atletas executam nota a nota, cada nota é revalidada; troca de posse ou lance desfeito encerra a frase sem penalidade. Antirrepetição por frase e por família, fallback seguro, bola parada ensaiada.
- **Nota dourada `!`:** com o medidor cheio, a jogada especial da frase acontece naquela nota.
- **Assinatura sonora por família** (motivo de um compasso na trilha) e **nome da frase** subindo na pista (vertical e horizontal).
- **Replay determinístico:** semente, versão do catálogo, ajustes e inputs no relógio musical; a partida volta idêntica.
- **Pós-partida:** precisão ponderada (notas canceladas não contam), ranks D/C/B/A/S/S+, pontuação com combo, recordes por modo/dificuldade/versão das cartas, migração do save de estatísticas (v1 → v2).
- **Perfis rítmicos:** 8 escolas (Groove, Power, Flow, Precision, Rush, Wall, Trick, Balance); Brasil Flow + Rush, Argentina Precision + Power; mudam quais frases aparecem, nunca o significado dos botões.
- **Adaptadores de plataforma:** armazenamento, vibração e ciclo de vida.
- Correção: disputa vencida perto da bola não faz mais a bola saltar até o pé (saltos em 130 partidas: 2 → 0).
- Velocidade e densidade da 0.8 mantidas (notas/min 58/85/148 → 66/87/145).
- Testes: 197 unitários/simulação, 17 de navegador.

## 0.8.0 — Arcade Rush
Detalhes, números e método em `docs/REPORT_0.8.md`.
- **Mais rápido em todos os níveis:** BPM 102 / 122 / 142; atletas, bola, aceleração, condução, reposições e animações aceleradas por dificuldade (`pace` em `tempo.config.ts`). Passes 13–19% mais curtos, condução 35–63% mais rápida, tempo ocioso da pista 23–31% → 21–22%. Difícil afrouxa a regra dos polegares (mesmo polegar 250 → 170 ms); Fácil e Normal mantêm.
- **Pista:** símbolo por coluna nas notas, brilho que cresce perto dos receptores e pulsa no beat, bordas que acendem no beat, faísca a cada beat durante o hold e som ao completá-lo.
- **Notas especiais** (dourado + estrela) e **combo** ao lado dos receptores com marcos ESQUENTANDO / NO RITMO / INCENDIADO / LENDÁRIO.
- **Botões** com estados de sustentado, acerto e erro; teclas e botões do controle escritos neles.
- **Especial:** medidor (Groove) no botão ao lado da pista rosa; seis jogadas pelo contexto — chute potente, cruzamento na medida, corrida super, passe visionário, pressão total, defesa monstra — julgadas no beat, com som, trilha, banner e vibração próprios. Energia só é gasta quando a jogada começa.
- **Acorde novo:** CONDUÇÃO + DRIBLE = ARRANCADA TÉCNICA.
- **Controle físico:** LT/LB/RB/RT (L2/L1/R1/R2) nas pistas, Y especial, Menu pausa, gatilhos com histerese, menus com direcional/A/B, pausa ao desconectar, ícones Xbox/PlayStation, remapeamento; teclado: Espaço = especial (configurável).
- **Vibração:** serviço independente (celular e controle), padrões por evento, intensidade, prioridade, para ao pausar.
- **Configurações** em três páginas (SOM / JOGO / CONTROLE), latência por dispositivo, PADRÕES, migração das opções antigas.
- **Trilha:** camadas nos marcos de combo e assinatura musical de cada especial.
- Testes novos: 16 unitários e 2 de navegador (controle simulado, opções); medição de ritmo (`tests/simulation/pace.ts`).

## 0.7.1 — Dois polegares, menus arcade, torcida estática e narrador
- **Regra dos dois polegares** (`src/rhythm/ThumbRules.ts`): PASSE e CONDUÇÃO são o polegar esquerdo, CHUTE e DRIBLE o direito. Notas em polegares diferentes podem vir juntas; na mesma coluna pedem um intervalo maior; no mesmo polegar em colunas diferentes, o maior (Normal: 140 / 220 / 320 ms). Um hold ocupa o polegar até soltar; um acorde ocupa os dois. O planejador já espaça as frases por essa regra e o diretor confere cada nota antes de ela entrar na pista: a principal é adiada até caber, uma etapa de frase que não cabe sai sem penalidade. Normal, 120 s: 14 → 0 pares no mesmo polegar a menos de 320 ms. Densidade: 59 / 83 / 147 → 55 / 77 / 131 notas por minuto (Fácil / Normal / Difícil).
- **Menus com a direção de arte da partida:** fundo novo (céu noturno, refletores, torcida, gramado listrado em perspectiva e as quatro colunas neon com setas lentas, degradê azul-marinho embaixo); paleta, painéis com borda neon, botões e seletores no mesmo estilo arcade. Vale para menu inicial, seleção de partida, configurações, como jogar, calibração e resultado, nas duas orientações. Configurações na horizontal: QUALIDADE não encosta mais no VOLTAR.
- **Torcida estática:** a arquibancada da vertical virou uma faixa contínua de ponta a ponta com escala suave; não encolhe mais até virar um quadradinho no céu nem troca de quadro/pula com a câmera. Sem confete sobre a arquibancada.
- **Narrador** no estilo dos jogos de futebol dos anos 90: "Pérféquiti Noventa!" na abertura, "Bola rolando!", "Gol!" longo, "Saque do goleiro!", "Escanteio!", "Lateral!", "Falta!", "Pênalti!", "Defendeu!", "Na trave!", "Pra fora!", "Fim de jogo!". Uma fala por vez, o gol corta as outras, falas repetitivas têm intervalo mínimo. Liga/desliga em Configurações (NARRADOR). Voz sintetizada (espeak-ng + MBROLA br3) com tratamento lo-fi; gerador em `tools/generate-assets/announcer.sh`.
- Testes novos: regra dos polegares em partidas inteiras (falha no código 0.7.0, passa agora) e narrador.

## 0.7.0 — Frases, pressão e paridade
Detalhes, números e método em `docs/AUDIT_REPORT_0.7.md`.
- **Frases rítmicas** com catálogo explícito (`src/rhythm/phrases/PhraseCatalog.ts`): contexto, pré-condição, etapas, prazo, efeitos e cancelamento silencioso. Novas: AJEITA E PASSA (preparo → passe → domínio), AJEITA E CHUTA, ARRANCADA + FINTA (hold com toque na outra mão). Cada etapa tem efeito no lance: precisão do passe, chance do chute, prontidão do receptor, marcador batido ou perto. A posse e o lance são revalidados antes de cada etapa; notas que perderam o sentido saem sem penalidade.
- **ARRANCADA contínua:** o atleta acelera enquanto a coluna fica pressionada; soltar cedo encurta a corrida sem travar.
- **Densidade** (métrica documentada): Fácil 44 → 59, Normal 75 → 83, Difícil 123 → 147 notas por minuto de bola rolando. A meta do Normal (90–120) não foi atingida (ver relatório).
- **Física:** a bola desliza até o pé ou a mão em vez de saltar (3.579 → 6 saltos acima de 1,2 m por passo em 130 partidas). Defesas e bloqueios impossíveis viram chute para fora coerente (salvamentos artificiais na linha: 89 → 26). A pegada fora do alcance vira espalmada.
- **Goleiro:** defende do gol (não corre até o chutador), distribui da área e volta em velocidade máxima. Fora de posição: 1.293 → 0 amostras.
- **IA:** cobertura entre o portador e o gol, linhas de passe fechadas, transições depois de recuperar a bola. A ousadia do adversário não despenca mais com o momentum do usuário (antes, contra um jogador perfeito, ele nunca passava do meio-campo). A ousadia do usuário tem teto.
- **Ritmo ≠ vantagem tática:** chute com marcador colado ou corpos na linha vale menos, perfeito ou não. A eficácia de uma MARCAÇÃO, PRESSÃO ou DISPUTA perfeita depende da distância do defensor.
- **Game feel:** partículas de pixel e marcas distintas para PERFEITO, ÓTIMO, BOM, RUIM, ERRO, hold completo e acorde; destaques curtos no campo (gol, defesa, linha quebrada, desarme); torcida que pula; confete no gol. Pose de preparação antes de chute e passe; ciclo de corrida pela distância percorrida (sem pés deslizando). Tudo respeita "reduzir efeitos".
- **Horizontal com a mesma semântica da vertical:** caudas de hold, acordes empilhados, receptor aceso na cor da coluna, mesmo feedback; o combo saiu de baixo da palavra do resultado.
- **Degradê vertical preservado:** código idêntico, conferido pixel a pixel no pontapé inicial.
- **Testes e medições novos:** 13 testes unitários de frases; multitouch real nas duas orientações; teste de hold preso (foco, rotação); auditoria com orientação e métricas novas; `npm run sync` (relógios de áudio, render e toque).
- **Correção do harness de 0.5/0.6:** a auditoria anterior não ativava o Reverse (errata no relatório 0.6.0).

## 0.6.0 — Auditoria
Correções e melhorias guiadas por testes reais (detalhes e números em `docs/AUDIT_REPORT.md`).
- **Crítico — avaliação dos toques:** janelas ÓTIMO/BOM mais largas no Reverse (PERFEITO igual); novo nível **RUIM** (botão certo, tempo ruim: a jogada sai fraca, não entra na sequência de erros); ERRO só para botão errado; CEDO/TARDE embaixo do resultado; horário dos toques validado (navegadores que marcam o toque em outro relógio caem no relógio do jogo); área de toque de cada botão inclui uma faixa acima dele.
- **Crítico — bola teletransportada:** a defesa planejada do goleiro "puxava" a bola para as mãos dele de até 23 m quando ele estava fora do gol; agora ele sai ao encontro do chute na trajetória e só defende na linha a até 3,6 m. A DISPUTA vencida a distância rola a bola até o vencedor em vez de colocá-la nos pés dele (saltos de até 10 m).
- **Alto — desempenho do Reverse:** o campo era redesenhado com sobreposição de camadas (preenchimento de tela inteira, gramado pintado duas vezes, ~130 segmentos de linha trocando estilo, placas com 6 formas); agora uma camada por região, linhas agrupadas, arcos com segmentos pelo tamanho na tela, placas com 2 formas, textura do gramado só sobre o campo. Qualidade **AUTO/ALTA/LEVE** (Configurações): no AUTO o jogo mede o FPS e, se ficar abaixo de 42 por 6 s, passa sozinho para 1× (um quarto dos pixels) e retoma com contagem.
- **Alto — gol fácil demais / balanço pela perfeição:** o gol agora é decidido pela construção da jogada, não só pelo chute: as últimas 3 notas principais (o chute incluído) formam a "forma". Três PERFEITOS seguidos em chance clara são a melhor chance (40–62%, nunca certeza); um chute perfeito depois de duas notas BOM vira chute difícil (~10%). Na defesa, sem nenhum PERFEITO nas últimas 3 notas (a resposta defensiva incluída) o adversário converte mais (×1,4 no Fácil, ×1,8 no Normal, ×2,35 no Difícil) e até uma defesa ÓTIMO do goleiro pode tomar gol; com dois ou mais PERFEITOS, a chance cai pela metade. Antes, 3 notas boas e 1 chute perfeito com momentum alto eram gol garantido.
- **Alto — gols "fantasmas":** chutes decididos como defesa, bloqueio ou trave às vezes entravam por física (até 1 em 4 gols do jogador bom). Agora só entra o chute decidido como gol; o resto é salvo em cima da linha com mergulho do goleiro.
- **Alto — tensão contra quem joga bem:** no Normal e no Difícil (Reverse), todo chute do adversário de dentro da área vira nota DEFESA do goleiro, mesmo sem erros anteriores.
- **Alto — horizontal e menus sem a identidade aprovada:** o Reverse na horizontal usa os atletas novos com uniformes arcade, notas redondas, botões, placar, combo e barra de momento arcade e gramado saturado; botões dos menus no mesmo estilo.
- Interface vertical: sem o retângulo atrás dos alvos (perigo agora é um brilho vermelho suave, sem bordas); degradê da parte de baixo bem mais escuro e começando logo abaixo dos alvos; faixas e feixes das colunas mais suaves.
- Interface vertical: alvos redondos estilo Guitar Hero que ficam esmaecidos e acendem na cor ao apertar; notas redondas; degradê escuro na parte de baixo do campo; resultado abaixo da faixa de acerto; aproximação das notas com velocidade mais constante.
- Uma nota certa que esperava o atleta chegar numa bola solta próxima não expira mais antes da hora.
- Testes novos: auditoria de 100 partidas (`AUDIT=1 npm run sim:audit`), sonda de desempenho no navegador (`npm run perf -- <url> <rótulo>`), teste de navegador da qualidade.

## 0.5.0 — Reverse Highway
- Novo modo padrão na vertical: câmera atrás do time que ataca para cima, campo contínuo ocupando a tela toda, 22 atletas em 3-4-3 e pista ascendente translúcida sobre o gramado. As notas nascem nos botões e sobem até os receptores no terço central, perto da ação. Groove (0.4) e Clássico (0.3) continuam em Configurações → MODO e por `?variant=groove|classic`.
- Direção de arte arcade: jogo renderizado no dobro da resolução interna; atletas refeitos (modelo 3D estilizado → pixel art 80×96, três tons, listras da Argentina, números nas costas e no peito); estádio colorido com refletores e faixa do logo; placas de publicidade; gol arcade maior; câmera mais próxima.
- HUD arcade: botões chanfrados com ícones novos, placar com as cores dos times, barra de momento em cápsula, combo dourado, zona de acerto com bandeiras quadriculadas e receptores neon.
- Cinco tipos de input: **tap**; **hold** (pressionar na cabeça e manter até a cauda, com progresso; soltar cedo prejudica a ação); **double tap** (finta dupla: dois toques na mesma coluna, julgados separadamente); **chord** (duas colunas ligadas, uma de cada polegar, multitouch real; o toque responde na hora e a avaliação espera o segundo dedo até 140 ms); **burst** (frase de 3–6 notas alternando polegares, cada acerto é um toque na bola).
- Cada tipo tem sentido no futebol: CONDUÇÃO sustentada = arrancada; PRESSÃO sustentada = pressão coletiva; PASSE + CHUTE = finalização de primeira; PRESSÃO + DISPUTA = dobra de marcação; MARCAÇÃO antes da DISPUTA = recuperação organizada; toque de domínio do receptor quando a bola chega.
- Entrada por ponteiro: pointerdown/pointerup/pointercancel por ID, teclado A/S/D/F com keyup; pausa, foco perdido e cancelamento do sistema encerram holds sem penalidade; acordes válidos nunca contam como spam.
- Tempo por dificuldade (só no Reverse): 95 / 115 / 135 BPM, grade de colcheias/semicolcheias, atletas 1× / 1,2× / 1,4×, janela perfeita ±150 / ±120 / ±95 ms (`src/config/tempo.config.ts`).
- Música: o arranjo segue o BPM da dificuldade; holds soam enquanto mantidos (baixo na arrancada, surdo na pressão), acordes respondem com as duas ações, toques de frase tocam uma resposta curta, uma dica sonora por frase (duas no acorde).
- Notas de frase (toques, domínio, aproximação) têm efeito próprio no lance, combo e momentum, mas não mexem na sequência de erros: as consequências seguem as ações principais.
- Testes: tipos de input (unidade), densidade e notas impossíveis com dois polegares (simulação), 30/60/120 FPS, spam, ausência de input e erros defensivos no Difícil, e um teste de navegador com multitouch real (dois pontos de toque simultâneos) e holds por toque.

## 0.4.0 — Tactical Groove (experimental)
- Linhas elásticas estilo pebolim: cada time tem linhas invisíveis com âncora, largura, centro e velocidade limitada; os atletas ocupam slots e voltam a eles depois de exceções (portador, receptor, marcador, pressão, disputa, carrinho, ultrapassagem pelo lado). 3-4-3 (Brasil) e 4-4-2 (Argentina), configurável no JSON.
- Defesa quebrada (integridade baixa) abre distâncias e corredores; a defesa perto da área se fecha no centro e o mais próximo sobe no chutador.
- Cinco setores e ruptura de linha confirmada pela recepção (`LINE_BROKEN`, `SECTOR_CHANGED`); a chance da defesa quebrada usa espaço real (lançamento para quem está à frente ou arrancada) e só chuta em distância plausível.
- Sem teletransportes: desarmes e bloqueios viraram arrancadas físicas; se o defensor está longe, a bola é cutucada e rola até ele. Maior deslocamento por passo medido: < 0,2 m.
- Frequência de chances do adversário limitada (9 s entre finalizações, 24 s depois de um gol): ausente sofre ~8–10 gols em 3 min em vez de ~18.
- Football Groove: trilha original sintetizada (110 BPM, progressão própria), arranjo por setor, camadas por combo, erros tiram camadas, gol resolve, defesa crítica reduz ao pulso. Cada ação correta toca uma frase própria no acorde do compasso. Dica sonora opcional um tempo antes de cada nota.
- Notas encaixadas na grade musical (tempos/colcheias/semicolcheias por dificuldade); transporte com lookahead no relógio de áudio; pausa e retomada coordenadas.
- Frases de jogo: respiro depois de finalização e de troca de posse, aceleração depois de romper linha.
- Pista vertical mais compacta (campo 60%), marcas de tempo e compasso nas duas orientações, receptores pulsando na batida, pista atenua quando não há nota a caminho, nota cancelada fica cinza e riscada.
- Antecipação no campo: ícone da ação sobre o atleta e anel no receptor/adversário alvo, só para a próxima nota.
- Câmera: inclina para o receptor de um passe iminente; zoom discreto em defesa crítica, pênalti e chute do jogador.
- Atletas com escala pela profundidade (arredondada a pixels inteiros).
- Configurações: volume geral, dica sonora, MODO GROOVE/CLÁSSICO; calibração em dois passos (visual e som).
- Debug mostra âncoras das linhas, slots e exceções.
- Relatório de simulação (`npm run sim:report`).

## 0.3.0 — defesa ativa e consequências
- Oito ações em quatro botões fixos: ataque (passe, condução, chute, drible), defesa (marcação, pressão, carrinho, disputa) e DEFESA do goleiro em momentos críticos. Ícone e nome trocam juntos com o contexto; posição, tecla e cor nunca mudam.
- Contextos explícitos (ATAQUE, DEFESA, CONTRA-ATAQUE, DISPUTA, BOLA PARADA, DEFESA CRÍTICA) mostrados no HUD; nota comprometida nunca muda de sentido; cancelamento neutro.
- Cadeia de erros por dificuldade: sequência de erros, integridade defensiva (0–100), ameaça (0–100) e multiplicador de penalidade com teto 3. Erros defensivos seguidos abrem chance clara (Fácil 5, Normal 3, Difícil 2) e terminam em defesa crítica do goleiro.
- Defesa crítica com cinco resultados (perfeito segura, ótimo espalma/rebote, bom rebote disputável, erro gol provável, falhou gol). Toda chance criada pela defesa quebrada passa por essa nota.
- Bola dividida vira nota DISPUTA; contra-ataque acelera o ritmo; diretor de intensidade e telemetria (intervalos, distribuição de ações, posses, chances).
- Vertical reorganizada: placar 10%, campo 55% em viewport própria (a pista nunca cobre o jogo), pista opaca 25%, botões 10% com ícone e nome. Receptores mostram a janela PERFEITO real.
- Notas com ícone em quatro tamanhos de pixel art; tokens de design (cores, tipo, espaço, sombras, estados).
- Calibração de latência guiada; opção de movimento reduzido.
- Câmera enquadra atacante e gol em perigo na defesa crítica.
- Goleiro sai do gol para passes adversários dentro da área.
- Novos quadros: drible (finta), disputa de ombro, guarda de marcação.
- Logotipo novo no menu.
- Testes: 74 unitários/simulação e 10 de navegador.

## 0.2.0 — modo vertical
- Modo vertical como principal: câmera atrás do seu gol, ataque para cima, estádio e traves adaptados.
- Pista de notas em perspectiva no estilo Guitar Hero, com 4 colunas alinhadas aos botões e notas em tamanhos fixos de pixel art.
- Troca automática entre vertical e horizontal ao girar o aparelho, inclusive no meio da partida (pausa + contagem).
- Novos quadros de atleta: chute, cabeceio, carrinho e arremesso de frente e de costas.
- Menus com layout vertical.
- Testes: 46 unitários/simulação e 7 de navegador (incluindo vertical e rotação).

## 0.1.0 — protótipo jogável
- Partida completa com 22 atletas simulados, bola com física simples e determinística, IA tática.
- Campo 2.5D oblíquo com perspectiva, traves e redes com profundidade, estádio com torcida animada e placas.
- Câmera com zona morta, antecipação, mola amortecida e enquadramentos de bola parada, pênalti e gol.
- Quatro comandos (toque e teclado), faixa de antecipação, avaliação por timestamp, proteção contra spam e acordes.
- MatchDirector com planejamento contextual e revalidação sem penalidade.
- Combo, momentum, posse, gols (gol garantido com chute perfeito em chance clara e momentum ≥ 80).
- Laterais, escanteios, tiros de meta, faltas, pênaltis, saídas de bola e comemoração.
- Brasil e Argentina com elencos fictícios, uniformes e escudos originais, 22 aparências diferentes.
- Menus, seleção de partida (seleções, dificuldade, duração, som), configurações, tutorial interativo, resultados com estatísticas, revanche.
- Áudio sintetizado original; torcida reage ao momentum e aos lances.
- Modo debug com painel e eventos forçados.
- 44 testes unitários/simulação e 5 testes de navegador com prints reais.
