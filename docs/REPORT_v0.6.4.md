# Perfect 90 v0.6.4 — Visual Fidelity & Typography

## O que mudou

- As três fontes locais são compostas numa camada 2D própria, acima do canvas Phaser. A camada usa o layout dos glifos e as transformações do Phaser. Respeita máscara, ordem da pausa e avisos temporários. Reutiliza a rasterização de cada texto e só repinta quando o quadro de texto muda. Limita o DPR a 2 e o buffer a 3,69 milhões de pixels. O campo continua em RS1 ou RS2 conforme a qualidade.
- Jersey 25 em títulos, placares e destaques, Barlow Medium 500 em texto informativo e Barlow Condensed Bold 700 em botões e categorias. As texturas originais da fonte continuam disponíveis para o texto integrado ao mundo e para casos que exigem a composição do Phaser.
- Menu principal mais largo no desktop, com o logotipo animado e a foto do estádio existentes. Seleção com dois atletas, VS, setas junto aos escudos e três arranjos de controles. Desktop usa faixa inferior, retrato usa linhas empilhadas e paisagem estreita usa coluna lateral.
- Copa, Treinamento e Como jogar receberam os componentes e cores Modern Arcade. Configurações, Estatísticas, Pausa e Resultados usam a tipografia e os botões compartilhados. A pausa conserva o fundo congelado e Resultados conserva placar e métricas em primeiro plano.
- O Phaser atualiza as dimensões efetivas do contêiner antes de calcular o encaixe da tela. Esse ajuste corrige a defasagem observada ao alternar entre retrato e paisagem.

## Futebol e referência horizontal

A primeira imagem anexada registra a apresentação anterior. A segunda orienta a leitura de conjunto. O ajuste mantém a geometria e os quatro canais da pista, o azul-escuro do fundo e a transição sobre o gramado. A câmera Reverse tem distância de foco 20% maior no horizontal, com a mesma linha de enquadramento em ataque e defesa. A câmera, textura da torcida e opacidade do gramado em retrato seguem a v0.6.3.

- Nos lances de semente 6, a altura do atleta com a bola caiu de cerca de 39,7 para 33,5 px lógicos no ataque e de 34,4 para 30,4 px na defesa. Em ambos os tamanhos horizontais, 16 atletas estavam dentro da tela no ataque e a defesa passou de 14 para 15. Esses números descrevem os lances capturados.
- A bola ficou dentro do quadro nos dois lances. O sprite respeita o limite mínimo de escala existente. Na tela FHD, os receptores continuam em x central 241 e y 108, com base em y 217. O horizontal móvel preserva y 108 e 217, com x central 293.
- A opacidade do grão do gramado em paisagem passa de 0,50 para 0,28. Gramado, marcações, perspectiva e gradiente ficam nas camadas existentes.
- A arquibancada horizontal usa uma única textura de 800 × 300 pixels composta ao carregar. Setores, fileiras, corredores, silhuetas e pequenos estandartes usam paleta de contraste moderado. A animação reaproveita as bandeiras e o deslocamento breve e coletivo da faixa em gols. A composição não cria objetos ou animações por espectador.
- No horizontal Reverse, a faixa de gol assume prioridade sobre avisos comuns e os indicadores centrais que cruzavam a mesma região. Avisos breves também cedem o lugar do indicador de situação enquanto estão visíveis. Notas, receptores, controles, contagem de combo, física e relógios seguem seus sistemas de origem.

## Validação

- Capturas em Chrome em 1920 × 1080, 2560 × 1440, 1366 × 768, 390 × 844 e 844 × 390, incluindo Leve e Alta. A proporção das imagens de referência também foi conferida com janela de 1430 × 970.
- Cenas legadas, toque e teclado testados no Chrome. Gamepad A e B simulados via API Gamepad. O redimensionamento foi conferido de 1920 × 1080 para 390 × 844 e de volta. Sem uso de um controlador físico.
- 41 testes unitários de projeção, Copa e treinamento. 8 testes Playwright de pista horizontal, escolha por toque, persistência e filtro do treino.
- Typecheck e build de produção passaram. O Vite manteve o aviso sobre o arquivo JavaScript principal, acima de 1.600 kB minificados.
- O jogo foi testado no Chrome headless. Validação visual e de desempenho em celular físico e no monitor de 240 Hz ficam pendentes. As capturas móveis são de navegador emulado.
- O build usa módulos ES. Na pasta do projeto, execute npm run preview -- --host 127.0.0.1 e abra o endereço exibido. O ZIP de build contém os arquivos para servir por HTTP.

## Arquivos modificados

- Aplicação e inicialização: app/GameApp.ts, scenes/PreloadScene.ts.
- Estádio e câmera: config/reverse.config.ts, rendering/chase/ChaseProjection.ts, ChaseWorldRenderer.ts, CrowdTexture.ts.
- Cenas: scenes/MainMenuScene.ts, TeamSelectScene.ts, CupScene.ts, TrainingScene.ts, TutorialScene.ts, HUDScene.ts.
- Interface: ui/theme/Typography.ts, TextLayer.ts, ui/FocusNav.ts, ui/components/Chooser.ts, PixelButton.ts, MatchFeedback.ts, ui/modern/ModernUI.ts, PauseMenu.ts, ui/signals/SignalsView.ts.
- Testes: tests/e2e/teams.spec.ts, tests/unit/chase-projection.test.ts.
- Metadados: package.json, package-lock.json, CHANGELOG.md e este relatório.

## Benchmark curto

Chrome headless, 1920 × 1080, DPR 1, taxa estimada de 60 Hz. Reverse, Normal, semente 6, jogador automático, perfis isolados, 2,5 s de aquecimento e 12 s de amostragem por condição. Processamento medido entre prestep e postrender, incluindo a composição dos textos, sem sincronização explícita da GPU.

| Qualidade | FPS médio (0.6.3 → 0.6.4) | P95 entre quadros (ms) | P95 de processamento (ms) | Chamadas WebGL P95 | Quadros > 50 ms |
|---|---:|---:|---:|---:|---:|
| Leve | 59,868 → 59,868 | 16,9 → 16,8 | 1,8 → 2,4 | 4 → 4 | 0 → 0 |
| Alta | 59,950 → 59,951 | 16,8 → 16,8 | 1,7 → 2,6 | 4 → 4 | 0 → 0 |

A camada adicionou 0,6 a 0,9 ms ao P95 de processamento observado. O intervalo P95 do próprio diagnóstico, que também inclui a entrada na partida e agrupa em faixas de 0,25 ms, passou de 17,25 para 17,50 ms nos dois modos. O percurso mediano continuou em 1.401 ms nas quatro amostras. O teste cobre o cenário de curta duração e não estima resistência ou estabilidade a 240 Hz.

Em 1920 × 1080, a camada de texto do menu produziu o mesmo PNG em Leve e Alta, com SHA-256 idêntico. O canvas de jogo continuou em 480 × 270 e 960 × 540, respectivamente. Nas amostras de ataque de uma região da arquibancada FHD, a saturação média HSV passou de 0,481 a 0,348 e o desvio de luminância, de 51,5 a 22,9. A medição descreve os recortes, que também refletem o reenquadramento.

## Capturas

Os 45 pares incluem telas da interface, ataque e defesa no desktop, mobile horizontal e proporção da referência, recortes da torcida e a situação reproduzida de avisos concorrendo com a faixa de gol. A execução desse caso confirmou aviso comum e indicador central visíveis na base e ocultos durante a faixa de gol na v0.6.4.
