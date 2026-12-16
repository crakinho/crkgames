# Reverse Highway — portão visual (etapa 1 de 0.5.0)

Variante experimental, ativada por `?variant=reverse` ou Configurações → MODO: REVERSE. Groove (0.4) continua padrão; Clássico (0.3) continua disponível. Só retrato; ao girar para paisagem a partida usa o layout horizontal da 0.4.

## O que já roda (capturas reais, `docs/screenshots/reverse/`)
- Câmera em perspectiva atrás do time do jogador (pinhole): linhas convergem, atletas próximos maiores, distantes menores (escala arredondada a pixels inteiros).
- Campo completo de 105 × 68 m desenhado a cada quadro só onde a câmera vê; arquibancada atrás do gol adversário, placas nas laterais, traves e redes em perspectiva.
- Câmera acompanha a bola e mantém o portador logo acima da zona de acerto; na defesa sobe o enquadramento para mostrar a ameaça, sem inverter a tela.
- 22 atletas simulados (11 por seleção), as duas em 3-4-3 nesta variante; quem está fora do quadro continua jogando.
- Pista ascendente translúcida, fixa na tela: notas nascem junto aos botões e sobem até os receptores no meio da tela; marcas de tempo em forma de divisas; receptores com a janela real.
- Botões fixos na base, placar e momentum no topo sobre a arquibancada, logo omitido na partida.

## Diferenças em relação à Figura 1
1. Atletas ainda menores que na referência (≈ 7–9% da largura contra ≈ 10%) e campo mais aberto acima da zona.
2. Notas só do tipo toque; não há hold com cauda, chord, double tap nem burst (próxima etapa).
3. Visual mais pastel e chapado: sem brilhos/glow, botões sem relevo brilhante, receptores retangulares em vez de pílulas, sem rótulo "HIT ZONE".
4. A arquibancada aparece sempre no topo; o gol adversário fica pequeno lá longe e só cresce quando a jogada se aproxima da área (consequência física da perspectiva).
5. Notas e lanes cobrem parte dos atletas próprios na metade de baixo (translúcido).
6. Sem placa de música e sem chamas/indicador de momentum em %.

## Ainda não feito (aguarda validação desta etapa)
Tipos de input (hold, double tap, chord multitouch, burst), BPM/densidade por dificuldade da tabela, revisão musical, câmera fina, testes e2e da variante, balanceamento.

## Rodada de arte 2 (kiln + pxl)
- **Atletas**: modelo 3D low-poly em kiln (`tools/generate-assets/athletes/athlete.kx.js`, 3 biotipos × 7 cabelos, 11 partes articuladas), posado em 27 poses (`poses.mjs`) e renderizado de frente, costas e lado com câmera levemente de cima (`render.mjs`, three.js headless). Cada quadro sai em 2 tons por material nas cores-marcadoras e com contorno interno por profundidade; o pxl trava a paleta e põe o contorno (`players_hd.px.js`). Quadros 42×50, mesmos nomes da animação; o jogo recolore por atleta.
- **Arquibancada**: modelo kiln (`tools/generate-assets/stadium/stadium.kx.js`: degraus, ~800 torcedores em 8 camisas, braços para cima em parte, bandeiras, cobertura, refletores, placas), renderizado e finalizado no pxl com a paleta própria; dois quadros alternam com a empolgação.
- **Interface** (pxl, `tools/generate-assets/reverse/ui_reverse.px.js`): botões arredondados com bisel, brilho e lábio (9-slice, estado pressionado), notas em pílula brilhante com halo, receptores em anel, faísca no acerto, barra de acerto arredondada; textura de grama com folhas em dois tons.
- Placas laterais em perspectiva real; céu pastel; atletas ~20% maiores.

## Rodada de arte 3

- Placar central em pxl (painel de vidro, placa de placar clara, relógio escuro, faixas nas cores das seleções).
- Selo de combo inclinado laranja com número grande.
- Faixas da pista com gradiente saturado, bordas na cor da faixa e linha central clara.
- Números nas costas dos atletas (frames de costas, escala ≥ 0.7, exceto goleiros).
- Trave com tubos sombreados, rede em losango e sombra no gramado.

## Nova direção de arte (arcade neon)

- Canvas renderizado em 2x da resolução de layout (`src/app/RenderScale.ts`): cenas continuam em pixels lógicos (lado curto 270) e as câmeras usam zoom 2. Arte desenhada em 2x aparece com escala 0.5 e mantém todos os pixels.
- Atletas refeitos: modelo arcade (cabeça grande, ombros largos, mangas curtas, meias com faixa, chuteira com sola, rosto), render 80×96 com três tons por material e listras da camisa por shader (Argentina), recolor por time com kits saturados (`arcade` nos JSON das seleções).
- Paleta neon das faixas: azul, amarelo, verde e rosa (`REVERSE.lanes`).
- Pista: trilhos neon por faixa, setas duplas no tempo, feixe de luz da próxima nota, zona de acerto escura com bandeiras quadriculadas, receptores neon, faíscas de aproximação.
- Botões chanfrados em 2x com ícones novos e rótulo branco com sombra.
- HUD: placar com asas na cor dos times, barra de momento em cápsula, combo dourado com contorno, pausa no mesmo estilo.
- Estádio re-renderizado em 2x com torcida colorida, 9 fileiras, refletores e bandeiras; faixa com o logo atrás do gol; placas de publicidade com letreiro; gramado saturado; gol arcade 1.6× maior; câmera mais próxima.
