# Perfect 90 v0.8.0 — Voxel Integration

## Instalação e acesso local

No Windows, extraia o ZIP inteiro e execute `JOGAR.bat` com Node.js 18 ou superior. O lançador abre o navegador e imprime o endereço para um celular na mesma rede. Mantenha a janela aberta enquanto joga. Execute Ctrl+C para encerrar a prévia.

O código-fonte usa `npm ci`, `npm run typecheck` e `npm run build`. Acesse a apresentação Reborn anterior com `?variant=reverse&render=side` e a câmera de perseguição com `?variant=reverse&render=chase`. A apresentação anterior também serve de fallback quando o WebGL 2 está indisponível.

## Integração

O Three.js recebe os jogadores e a bola interpolados do MatchScene. O campo usa as mesmas dimensões do motor. A câmera ortográfica acompanha a bola em uma faixa limitada do canvas. A composição da pista Reverse, o gradiente, os alvos e as zonas de toque mantêm o layout da partida. As ações leem os estados e os relógios de animação do motor. A apresentação usa o contato do motor para iniciar a parte de impacto do passe e do chute.

A revisão de enquadramento elevou a câmera lateral de aproximadamente 31° para 38°. A vista em retrato passou de 44 para 51 m de largura. Na janela móvel em paisagem de 844 × 390, a largura ortográfica passou de cerca de 87 para 108 m. A composição da pista segue o layout original.

O HTML sobrepõe o Phaser e a camada tipográfica ao Three.js. O canvas voxel respeita um teto de 2× e 900 mil pixels, sem reduzir a camada tipográfica. A arena tem arquibancada estática, geometria agrupada, sombras instanciadas e partes de atletas compartilhadas em cache. O Phaser chama o Three.js uma vez por quadro apresentado. Rotacionar mantém o mesmo canvas voxel e sair da partida libera a cena, as geometrias, as texturas e o contexto. O renderizador anterior não é construído em uma partida voxel.

## Comparativo

Chrome em Windows, mesma abertura Brasil × Argentina no modo Reverse em Alta, semente 6. Foram feitos 24 toques por cenário e versão, com a CPU limitada a 4× pelo DevTools durante a amostra. Os dois perfis de celular usaram DPR 3. Os números são amostras curtas e não representam o desempenho em um aparelho físico ou uma partida inteira.

| Cenário | Versão | FPS | P50 / P95 / P99 entre quadros (ms) | Quadros >25 / >50 ms | Phaser P95 (ms) | Futebol P95 (ms) | Envio Three.js P95 (ms) | Heap JS usado (MB) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: |
| Retrato 390 × 844 | 0.7.1 | 59,0 | 16,7 / 16,9 / 17,0 | 1 / 1 | 2,7 | 0,6 | — | 16,4 |
| Retrato 390 × 844 | 0.8.0 | 59,7 | 16,7 / 16,8 / 16,8 | 1 / 0 | 2,6 | 4,0 | 3,4 | 20,6 |
| Paisagem 844 × 390 | 0.7.1 | 60,0 | 16,7 / 16,8 / 16,9 | 0 / 0 | 3,0 | 0,6 | — | 17,3 |
| Paisagem 844 × 390 | 0.8.0 | 59,7 | 16,7 / 16,8 / 16,9 | 1 / 0 | 2,5 | 4,4 | 3,7 | 19,4 |
| Desktop 1280 × 720 | 0.7.1 | 60,0 | 16,7 / 16,8 / 16,9 | 0 / 0 | 2,9 | 0,5 | — | 14,4 |
| Desktop 1280 × 720 | 0.8.0 | 59,5 | 16,7 / 16,9 / 17,0 | 2 / 0 | 2,4 | 4,3 | 3,5 | 21,5 |

“Phaser” mede a passagem de renderização do Phaser. “Futebol” mede as chamadas da apresentação do futebol feitas pela cena. Na v0.8.0, já inclui o envio do Three.js, mostrado separadamente para identificar o custo dominante. O envio mede tempo de CPU, inclusive espera do navegador, e não mede o tempo de execução na GPU. O heap foi lido pelo Chrome no fim da amostra; pode variar com a coleta de lixo.

| Cenário | Área Three.js no framebuffer | Draw calls / triângulos Three.js no fim da amostra | Geometrias / texturas Three.js | Draw calls Phaser P50 base → voxel | Triângulos Phaser P50 base → voxel |
| --- | --- | --- | --- | --- | --- |
| Retrato 390 × 844 | 780 × 928 | 235 / 72.708 | 71 / 1 | 2 → 1 | 1.448 → 1.233 |
| Paisagem 844 × 390 | 1688 × 444 | 251 / 76.210 | 84 / 1 | 2 → 1 | 1.490 → 1.233 |
| Desktop 1280 × 720 | 1280 × 411 | 224 / 69.906 | 72 / 1 | 2 → 1 | 1.448 → 1.231 |

O Three.js acrescentou custo por quadro, concentrado no envio do renderizador. A v0.8.0 registrou entre 59,5 e 59,7 FPS e P95 de 16,9 ms no cenário mais lento. As amostras voxel somaram 4 quadros acima de 25 ms e 0 acima de 50 ms. O custo de VRAM não foi medido.

## Testes

- Typecheck e build de produção concluídos. O Vite emitiu o aviso de tamanho do bundle principal.
- 19 testes direcionados em quatro arquivos. Foram exercitados o mapeamento de poses voxel, a área das pistas, a lógica de HOLD/tap e o espaçamento na posse do goleiro.
- Chrome e CDP em partidas do build. Os 72 toques da v0.8.0 acionaram a pista esperada. Verificados a manutenção da pista durante o HOLD, o cancelamento de um único dedo em um acorde e o reaproveitamento do canvas Three.js após girar a orientação. O canvas foi removido ao sair.
- Prévia HTTP executada com o script chamado por JOGAR.bat. Abertura verificada nos modos Reverse, Groove e Classic. No Reverse, houve um press e um release por comando com teclado, mouse e gamepad simulado. Evidência em `verificacao-build.json`.

A validação física em iOS/Android, partidas completas de Copa e sessões longas permanecem fora destas amostras.
