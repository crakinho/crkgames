# Guia de assets

Todos os assets são locais, originais e gerados a partir de arquivos de código em `tools/generate-assets/`. O resultado final (o que o jogo carrega) fica versionado em `public/assets/`, então o jogo não depende das ferramentas para rodar.

| Fonte | Ferramenta | Gera |
|---|---|---|
| `players.px.js` | pxl (pixel art em código) | 21 folhas de atletas (3 biotipos × 7 cabelos), 26 quadros cada |
| `ui.px.js` | pxl | fontes bitmap (com contorno, lisa, pequena), bola, sombras, ícones, notas, escudos, placas, torcida, bandeirinhas |
| `pitch.tx.js` + `pitch.px.js` | loom (texturas procedurais) → pxl | material de grama contínuo, quantizado para a paleta em pixel art |
| `logo.vx.js` + `logo.px.js` | vex (vetor) → pxl | logotipo provisório, pixelizado na paleta do jogo |
| `icon.px.js` | pxl | ícone do app (PWA) |
| `sounds.cx.js` | chirp (síntese de áudio) | todos os efeitos, torcida em loop e tema do menu (WAV mono) |

## Regenerar
`npm run assets` executa `tools/generate-assets/build-assets.mjs`, que roda cada ferramenta (quando o caminho dela está em `PXL_BIN`, `CHIRP_BIN`, `LOOM_BIN` ou `VEX_BIN`), copia os resultados para `public/assets/` e monta os arquivos BMFont (`.xml`) das fontes. Ferramentas ausentes são puladas.

## Sprites dos atletas
Os modelos usam cores-marcadoras que `src/rendering/SpriteFactory.ts` troca por jogador:

| Marcador | Significado |
|---|---|
| #F0C09A / #C98E6C | pele / sombra da pele |
| #EFBF99 | mãos (luvas no goleiro) |
| #6B4A32 / #4A3222 | cabelo / sombra |
| #E9CF83 / #C4A964 / #91AE80 | camisa / sombra / detalhe |
| #A5BEDF / #7F97BD | calção / sombra |
| #F4EFDE / #C9C3B0 | meião / sombra |

Para trocar o visual: gere uma nova folha com os mesmos nomes de quadro (`<qualquer_prefixo>__side_run0`, etc.) e as mesmas cores-marcadoras, ou edite `src/animation/AnimationRegistry.ts` para mapear novos nomes. A lógica de jogo não muda.

## Fontes
Glifos desenhados à mão (5×7, hastes de 2 px) com acentos do português. Cada fonte é um atlas + `.xml` no formato BMFont carregado por `this.load.bitmapFont`.

## Áudio
Todos os sons são sintetizados (nada gravado ou licenciado). Para trocar um som, mantenha o nome do arquivo em `public/assets/audio/` ou altere `src/config/audio.config.ts`.
