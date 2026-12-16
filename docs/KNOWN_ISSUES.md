# Problemas conhecidos

## Sensação competitiva (0.14)
- **Sem teste humano:** a barra do CHUTE PERFEITO, os novos números das dificuldades e a pista horizontal mais longa foram medidos só com robôs (perfis simulados) e no Chrome headless. A aprovação final depende do teste do dono.
- **Sem aparelho físico:** celular só emulado (viewport 844×390 e 390×844). FPS, memória e latência não foram medidos nesta versão (etapa cortada a pedido).
- **CPU ainda ameaça pouco quem joga bem:** o perfil avançado (≈93% de precisão) quase não sofre gol em nenhuma dificuldade (0 a 0,13 por jogo). Na COPA, ganha 86% das copas no Normal e no Difícil.
- **Perfil "perfeito" (100%, teto teórico):** ainda faz um pouco mais de gols no Difícil (2,6) que no Fácil (1,8), porque o Difícil tem mais notas e mais chutes. Para o perfil avançado, a inversão acabou (1,4 / 1,8 / 1,6).
- **Iniciante perde sempre:** no Fácil, o perfil iniciante (≈28% de precisão) sofre 2,4 gols por jogo (antes 4,6) e não marca.
- **Amostras pequenas:** 8 partidas por célula na matriz competitiva e 768 copas. Os números servem de direção, não como medida fina.
- **Cortados a pedido nesta versão:** treino de finalização no Treino, layout horizontal B (60/40), vídeos comparativos e medições de desempenho.
- **Barra e banners:** a barra do chute pode aparecer sob avisos grandes como "PERFECT PLAY!" por um instante.

## COPA (0.13)
- **Sair no meio do duelo** recomeça o duelo da rodada 1 na volta. O placar do jogo e a prorrogação ficam salvos; só o duelo é refeito.
- **Força das seleções derivada:** o índice de ataque e defesa sai da velocidade dos atletas e dos traços das escolas, e não de partidas medidas. As seleções foram feitas equilibradas, então o efeito é pequeno (±18% no máximo) e a França é a mais forte no índice. Entre os campeões sem o jogador, a França teve 89 títulos em 552 (16%) e o Brasil 53 (10%).
- **Difícil com jogador intermediário:** nenhum título em 112 copas simuladas (101 eliminações nos grupos). O modelo usa a matriz 0.12, onde esse jogador marca 0,18 e sofre 1,12 gol por partida no Difícil. Isso reflete a dificuldade e não foi alterado.
- **Falha da CPU no duelo:** os valores (30%/20%/12% na rodada 1) vêm da simulação e não de teste com pessoas. Contra o jogador intermediário, o jogador venceu ~35% dos duelos.
- **E2E com resultados forçados:** os jogos 2 e 3 da fase de grupos chegam à tela da copa com o placar forçado (3–0), para o teste caber em ~1 min por orientação. O jogo 1, a semifinal e a final são jogados em campo pelo bot. O empate antes da prorrogação e o gol de ouro usam as teclas de debug.
- **Prints da prorrogação:** o aviso PRORROGAÇÃO: GOL DE OURO aparece em campo, mas não ganhou print próprio (a captura do teste sai com a sobreposição de debug).
- **E2E instável (anterior à COPA):** "Reverse Highway (landscape)" falhou por tempo na suíte completa (linha 476) e passou 2 de 2 quando rodado sozinho. Isso também aconteceu na 0.12, e a causa não foi isolada.
- **Duelo, rótulo repetido:** no duelo, a pista mostra o próprio rótulo de estado (SUA VEZ) no canto, além do aviso grande no topo.

## Team Identity (0.11, versão final)
- **Regra da defesa sem teste humano:** a bola no canto da nota (chance de roubar) foi conferida em prints e testes. Falta saber se o jogador a lê a tempo no celular.
- **Holanda:** a segunda escola (TRICK) não sobe no que se joga. BALANCE e TRICK puxam em sentidos opostos (`docs/REPORT_0.11.md` §4.2).
- **Japão e Holanda** vencem ~7 pontos menos na matriz que na Parte 1. A causa não foi isolada (§5).
- **Sem ouvido humano:** ninguém ouviu os motivos das seleções nem a prévia da tela de seleção.

## Team Identity (0.11, Parte 1) — resolvidos na versão final
- Identidade fraca em três escolas (pesos iniciais ×1,5 e ×1,25): calibrada.
- Defesa invulnerável (PRESSÃO, DISPUTA e CARRINHO perfeitos sempre recuperavam a bola): nova regra.

## Rhythm Mastery (0.10, Parte 2)
- **CPU contra o jogador perfeito:** continua sem chutar. Uma PRESSÃO, DISPUTA ou CARRINHO perfeito sempre recupera a bola, e mudar isso é decisão de design (`docs/REPORT_0.10.md` §9). A tática nova pesa para quem erra.
- **Pressão alta no Difícil:** abre espaço para o jogador perfeito (+0,55 gol por partida na ablação), compensado pelo goleiro que cobre o ângulo.
- **Celular emulado:** teve mais quadros longos que a 0.9 em média (42 contra 27, CPU 4× mais lenta). A diferença está dentro da variação entre rodadas e não piorou em relação à Parte 1. Falta medir num aparelho.
- **Áudio sem ouvido humano:** ninguém ouviu os motivos com as notas deslizadas para o acorde nem o groove cedendo o instrumento. Também não houve teste com fone Bluetooth real; a latência alta foi modelada.
- **Editor → catálogo:** o editor exporta um arquivo; levar a frase ao `catalog.ts` é colar o `PhraseSource` (`docs/PLAYBOOK.md` §3).

## Rhythm Mastery (0.10, Parte 1)
- Densidade subiu (Normal ~88 → 92–97 notas/min, Difícil ~136 → 142–147): frases menos cortadas terminam antes e a próxima vem mais cedo.
- Velocidade média dos atletas caiu no Fácil e no Difícil (menos corrida atrás de bola perdida).
- O Treino pratica a frase no motor de ritmo, sem o futebol em campo.

## Rhythm Playbook (0.9)
- Editor de frases (`?editor=1`) e modo Training ficam para a Parte 2.
- No Fácil o tempo ocioso da pista subiu (22 → 26,5%): as frases respiram entre si e as cartas Fácil são mais vazias.
- Com as frases há mais trocas de posse no Fácil e um pouco mais de bolas paradas; a bola rola 1–4 pontos percentuais menos tempo que na 0.8.
- Os motivos de família nunca foram ouvidos por uma pessoa neste ambiente.
- Pesos de escolha, antirrepetição e pontuação são valores iniciais; atributos dos perfis rítmicos ainda não afetam a simulação.

## Arcade Rush (0.8)
- Normal fica em ~85 notas/min (meta 95–125) e Fácil em ~58 comandos/min (meta 65–85): a regra dos dois polegares foi mantida nesses níveis por decisão de design.
- Controle físico, 8BitDo, remapeamento e vibração do controle só foram testados com um controle simulado no navegador. Vibração do controle depende do navegador; iPhone não vibra pela web.
- Os acordes PRESSÃO + MARCAÇÃO e CARRINHO + DISPUTA usariam o mesmo polegar e não existem.
- Carrinho decisivo e finalização de primeira (especiais) não foram feitos; a defesa monstra quase só aparece quando o adversário chega perto do gol.
- Com a condução mais rápida, a bola às vezes fica um pouco mais longe do pé do condutor (74 amostras em 130 partidas).

- Não há troca de lado no intervalo; o relógio corre direto de 0' a 90'.
- Impedimento não é simulado. Faltas não formam barreira.
- Travessão não tem colisão própria: chutes acima de 2,44 m contam como para fora.
- Cabeceios e voleios são simplificados (finalização de primeira após cruzamento).
- Em bolas paradas a bola "volta" ao ponto de cobrança quando o cobrador chega (como se um gandula a devolvesse); ela fica oculta durante a preparação.
- Comandos por minuto ficam abaixo da faixa alvo quando há muitas interrupções na partida (gols, bolas paradas).
- Ao girar o aparelho num menu, a tela reinicia (escolhas da seleção de partida ficam salvas).
- Notas no fundo da pista vertical usam o menor tamanho (18 px); o ícone fica pequeno até a nota se aproximar.
- Áudio em WAV mono (~3,6 MB). Ainda não há versão comprimida.
- Manifesto PWA presente, mas sem service worker (o jogo ainda não funciona offline após instalado).
- A calibração guiada usa o som do próprio jogo; em aparelhos com Bluetooth a latência de áudio pode exigir repetir o teste.
- Bundle de ~1,6 MB (Phaser incluso).
- Não testado em aparelhos reais, Safari ou Firefox (ver `docs/TESTING.md`).
- O robô perfeito (todo toque no centro da janela) marca ~4 gols em 3 min; o agente bom, ~2.
- O jogador ausente sofre gol em quase toda finalização (falha toda defesa crítica), agora limitado a ~8–10 por partida.
- Na perspectiva vertical, as janelas reais ficam altas perto dos receptores (as notas aceleram ali); o desenho é fiel ao tempo, mas ocupa bastante da pista no Fácil.
- Rebote da defesa crítica é decidido como bola solta/escanteio; não há segunda finalização imediata de propósito.
- Tactical Groove é experimental: a música nunca foi ouvida por uma pessoa neste ambiente; mixagem e timbres podem precisar de ajuste de ouvido.
- Escala por profundidade e zoom deixam pequenas irregularidades de pixel nos atletas do fundo e durante o zoom.
- No Normal, o intermediário ganha com folga no modo Groove (o adversário chega pouco).
- A pista horizontal tem marcas de tempo, mas não atenua quando está ociosa (só a vertical).
- A bola não é escalada pela profundidade.
- As linhas não fazem troca de slot (permuta) depois de uma exceção; o atleta sempre volta ao próprio slot.
- A dica sonora usa a mesma voz para as quatro colunas, diferenciadas só pela altura.

## Reverse Highway (0.5)
- Densidade (0.7.1): 55 / 77 / 131 notas por minuto de bola rolando (Fácil / Normal / Difícil) contra metas de 50–70 / 90–120 / 130–180. O Normal fica abaixo: as chances das frases estão no máximo, o ritmo do futebol limita as ações principais e a regra dos dois polegares (0.7.1) tirou mais ~7%. Troca consciente: tocável com dois dedos vale mais que a meta.
- O narrador é voz sintetizada (difone MBROLA), não gravação de locutor: soa robótico de propósito "anos 90", mas não tem a emoção de um narrador humano. Para trocar por gravações, basta substituir os `vox_*.wav` (mesmos nomes).
- As cores das faixas seguem a imagem conceito (azul, amarelo, verde, rosa), não o mapeamento da seção 03 do prompt (verde, amarelo, vermelho, azul). Os modos Groove e Clássico mantêm o mapeamento antigo.
- Na horizontal o modo Reverse usa a pista antiga: mantém o andamento da dificuldade, mas só gera taps e holds viram taps (a pista horizontal não desenha cauda nem acorde).
- Os jogadores não são desenhados à mão: vêm de um modelo 3D estilizado convertido em pixel art. Rosto e pose são mais simples que os da imagem conceito.
- O gol só fica grande quando a jogada chega perto da área; a imagem conceito mostra o gol sempre em destaque.
- A música foi verificada por agendamento (eventos tocados no AudioContext) e testes, não ouvida por uma pessoa neste ambiente.

## Auditoria (0.6)
- Salvamento em cima da linha: quando um chute decidido como defesa/bloqueio/trave chega ao gol por física, ele volta da linha com mergulho do goleiro, mesmo que o goleiro esteja um pouco longe (acontece ~1 vez a cada 1–2 partidas).
- Maior salto da bola entre dois quadros: 3,7 m (reposição em bola parada ou salvamento na linha), contra 23 m na 0.5.0.
- Goleiro fora de posição: 821 amostras em 100 partidas (1.099 na 0.5.0); ainda aparece quando ele sai para uma bola e o lance muda.
- Sucessos desperdiçados (nota certa sem efeito visível): 1,1 por partida (1,5% das notas).
- Desempenho medido com WebGL por software (SwiftShader), sem GPU: os FPS absolutos do celular emulado não representam um aparelho real. Não houve teste em aparelho físico, Safari ou Firefox.

## 0.7.0
- Contra defesa perfeita, o adversário mantém a bola por mais tempo, mas não chega à zona de chute (desarmes perfeitos sempre vencem, por regra).
- Restos de física em 130 partidas: 26 salvamentos na linha (com mergulho), 6 saltos de bola entre 1,2 e 1,6 m, 20 quadros de bola deslizando até um novo dono.
- As etapas de frase (AJEITA, DOMÍNIO, fintas) usam a mesma gema da nota principal; aparecem com rótulo e com a linha que liga as notas da frase.
- `npx playwright install chromium` não roda neste ambiente (rede); os testes usam o Chrome instalado.
- Amostras pequenas por célula (modo × agente): diferenças entre modos na auditoria são ruidosas.
