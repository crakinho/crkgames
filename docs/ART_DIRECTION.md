# Direção de arte

Referência de época: futebol de 16 bits (câmera lateral elevada, atletas caricatos, placas, arquibancada viva), com identidade própria — nenhum sprite, interface ou marca das referências foi copiado.

## Paleta
Base: verde #91AE80 / #ABC394, amarelo pastel #E9CF83, azul pastel #A5BEDF, vermelho suave #E6A0A0, grafite #29343E, branco quente #F4EFDE, tinta #1C232B. Gramado dessaturado com listras de corte; sombras azuladas semitransparentes.

## Campo e câmera
Projeção oblíqua 2.5D (não isométrica): o lado de lá do campo é 16% mais estreito e a profundidade é comprimida, então as linhas convergem levemente. Sprites não são escalados (pixels sempre nítidos); a profundidade vem da posição, ordenação e linhas. Traves e redes são desenhadas com profundidade (rede e trave do fundo atrás dos atletas, trave da frente na frente).

Na vertical, a mesma projeção é girada: câmera atrás do seu gol, campo de baixo para cima, placas ao longo das laterais, traves vistas de frente com a rede atrás.

## Atletas
Sprites 24×26 com contorno, três biotipos (normal, alto, forte) e sete cabelos (curto, raspado, black power, longo, topete, cacheado, bigode). Tom de pele, cor de cabelo e uniformes são aplicados por jogador. Quadros: corrida em 3 direções (lado, frente, costas), passe/chute, carrinho e cabeceio de lado, de frente e de costas, domínio, carrinho, queda, cabeceio, ponte do goleiro, arremesso lateral, comemoração. O ritmo das pernas acompanha a velocidade real.

## Interface
- Tokens em `src/ui/theme/tokens.ts`: cores, cores das colunas, tipografia, espaçamento, sombras, estados (pressionado, destaque) e movimento. Nada de cor solta em componentes novos.
- Placar estilo TV no canto, relógio em caixa clara, pausa no canto oposto.
- Na vertical: proporções 10/55/25/10 (placar, campo, pista, botões). A pista é opaca e grafite (separa do gramado), as colunas têm tom muito leve, os receptores têm contorno na cor da coluna marcando a janela PERFEITO, com a janela aceitável em tom mais fraco. Notas horizontais com ícone em 4 tamanhos fixos (42, 34, 26 e 18 px) — sem escala fracionada.
- Na horizontal: faixa de comandos escura e baixa, notas coloridas com ícone, rótulo do contexto à direita.
- Quatro botões fixos na base, cor + ícone (2× quando há altura) + nome; o ícone e o nome trocam juntos com o contexto. Toque com área ≥ 46 px.
- Rótulo de contexto sobre a pista: ATAQUE (amarelo), DEFESA (azul), DEFESA CRÍTICA (vermelho, horizonte piscando; fixo com movimento reduzido).
- Ícones das 9 ações desenhados em pixel art (`tools/generate-assets/ui.px.js`): seta (passe), pé com bola (condução), gol (chute), finta (drible), olho (marcação), setas convergindo (pressão), chuteira deslizando (carrinho), X de choque (disputa), luva (defesa).
- Fonte bitmap própria, maiúscula, com hastes de 2 px (esportiva/editorial), versão com contorno e versão lisa para fundos claros.
- Painéis retos com cantos cortados em 1 px (sem cantos arredondados de brinquedo), sem gradientes nem neon.

## Mensagens
Banners curtos (LATERAL, ESCANTEIO, PÊNALTI!, NA TRAVE!), título de gol grande, nomes dos atletas só quando relevantes. Nada cobre a bola ou a faixa de notas.

## Decisões da V2
- **Logotipo**: arte provisória enviada pelo autor (bola, bandeira e as quatro cores das colunas), usada no menu (`logo.png`, 240×80) e em versão menor (`logo_small.png`).
- **Escala por profundidade (0.4): adotada a pedido do prompt Tactical Groove.** Atletas e sombras diminuem com a distância seguindo a projeção (até ~80% no fundo), com o fator arredondado a pixels inteiros do sprite de 26 px para limitar linhas duplicadas. Ainda há pequenas irregularidades de pixel nos atletas do fundo; `DEPTH_SCALE.strength = 0` desliga. A bola não é escalada (é pequena demais).
- **Zoom discreto (0.4): adotado.** 12% em defesa crítica, pênalti e chute do jogador (5% com movimento reduzido), com transição suave. Mesma ressalva de pixels durante a transição.
- **Animações novas**: finta (drible), disputa de ombro e guarda de marcação; pressão usa o quadro de desarme e carrinho o de carrinho. Pés ancorados na sombra.
- **Movimento reduzido** (Configurações): sem pulsos, sem escalas de nota ao acertar, sem tremor de rótulo e sem piscar do aviso crítico.
- **Pista compacta (0.4):** campo ocupa 60% da tela vertical; marcas de tempo (brancas) e de compasso (amarelas) descem pela pista; a pista atenua quando não há nota a caminho e volta antes da próxima entrar.
- **Antecipação no campo (0.4):** ícone da ação na cor da coluna sobre o atleta e anel pulsante sob o receptor/adversário alvo; só a ação iminente, para não poluir.
