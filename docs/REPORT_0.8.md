# Perfect 90 — 0.8.0 Arcade Rush: relatório

Base: 0.7.1. Tudo abaixo foi medido no código entregue; números de simulação vêm de partidas
headless com os agentes de `tests/simulation/agents.ts`; os de navegador, do Chrome headless
(renderização por software, sem GPU). Nenhum controle físico, celular real ou motor de vibração
estava disponível: o que depende disso foi testado com simulação e está marcado como tal.

## Decisões tomadas com o usuário antes de começar
- **Densidade × dois polegares:** Fácil e Normal mantêm a regra dos dois polegares da 0.7.1; o Difícil a afrouxa (mesmo polegar em outra coluna: 250 → 170 ms).
- **Controle:** a mesma regra de espaçamento vale para todos os dispositivos.
- **Botão especial:** na lateral direita do campo, na altura dos receptores (espelho do combo, que foi para a esquerda).
- **Entrega:** todo o P0 de uma vez.

## 1. Velocidade (seção 05)
O ritmo agora é um perfil por dificuldade em `src/config/tempo.config.ts` (`bpm`, `athletes`, `pace`):

| | BPM | Atletas | Bola | Aceleração | Condução | Reposições | Animações | Antecipação da pista |
|---|---|---|---|---|---|---|---|---|
| Fácil | 95 → 102 | 1,0 → 1,2× | 1,2× | 1,25× | 1,4× | 0,7× | 0,85× | 2000 → 1850 ms |
| Normal | 115 → 122 | 1,2 → 1,45× | 1,35× | 1,4× | 1,6× | 0,62× | 0,78× | 1500 → 1400 ms |
| Difícil | 135 → 142 | 1,4 → 1,7× | 1,5× | 1,55× | 1,8× | 0,55× | 0,72× | 1150 → 1080 ms |

Janelas de PERFEITO iguais às pedidas (±150 / ±120 / ±95 ms; já eram essas). A tabela do
prompt (1,2× / 1,4× / 1,6×) foi o ponto de partida; aplicada inteira à velocidade dos atletas
o Difícil passaria de 14 m/s, então ela vale inteira para a bola e em parte para os atletas.

**Medido (jogador "bom", 3 sementes × 3 min por nível, `docs/audit/pace-0.7.1.json` → `pace-0.8.0.json`):**

| Medida | Fácil 0.7.1 → 0.8 | Normal 0.7.1 → 0.8 | Difícil 0.7.1 → 0.8 |
|---|---|---|---|
| Notas por minuto (bola rolando) | 51 → **58** | 81 → **85** | 133 → **148** |
| Comandos por minuto (acorde = 1) | 51 → **58** | 78 → **81** | 129 → **144** |
| Duração do passe (ms) | 905 → **787** | 808 → **670** | 725 → **585** |
| Velocidade da bola em voo (m/s) | 14.8 → **17.9** | 14 → **19.8** | 14.3 → **20.2** |
| Velocidade média dos atletas (m/s) | 3.47 → **3.95** | 3.94 → **4.57** | 4.59 → **5.19** |
| Arrancada, 10% mais rápidos (m/s) | 6.39 → **7.42** | 7.6 → **8.86** | 8.82 → **10.23** |
| Condução com a bola (m/s) | 2.68 → **3.62** | 2.81 → **4.57** | 3.67 → **5.32** |
| Trocas de posse por minuto | 5.44 → **5.56** | 7.11 → **7.11** | 8.67 → **9.67** |
| Finalizações por minuto | 4.22 → **3.33** | 3.67 → **3.67** | 3.11 → **2.89** |
| Tempo ocioso da pista (%) | 30.8 → **22.2** | 28 → **21.1** | 23.1 → **21** |
| Bola rolando (%) | 78.5 → **86.7** | 83.7 → **83** | 82.9 → **85.6** |

Leitura: passes 13–19% mais curtos, bola 21–41% mais rápida, condução 35–63% mais rápida,
tempo ocioso da pista caiu de 23–31% para 21–22%. Comandos por minuto contra a tabela do prompt: Difícil 144 (meta 130–170, dentro); Normal 81
(meta 95–125, abaixo); Fácil 58 (meta 65–85, abaixo). Normal e Fácil ficam abaixo porque a regra
dos dois polegares foi mantida neles (decisão acima) e porque o próprio futebol limita quantas
ações principais cabem num lance.

**Física (130 partidas, `docs/audit/0.8.0.json` × `final-0.7.0.json`):** saltos da bola em jogo
6 → 2; maior passo da bola 1,58 → 1,33 m; salvamentos na linha 26 → 25; NaN, bola fora em jogo
e goleiro fora de posição: 0. Única piora: "dono longe da bola" 20 → 74 amostras (de ~1,4
milhão), pela condução mais rápida.

**Acorde novo:** CONDUÇÃO + DRIBLE = ARRANCADA TÉCNICA (marcador à frente). Os exemplos
PRESSÃO + MARCAÇÃO e CARRINHO + DISPUTA do prompt usam o mesmo polegar (colunas 1+2 e 3+4):
num celular um polegar só registra um toque, então não foram criados.

## 2. Pista e feedback (seção 03)
- Notas: núcleo (gema), contorno, **símbolo por coluna** (losango, quadrado, círculo, cruz) e brilho que aparece ao se aproximar dos receptores e pulsa no beat. Bordas das pistas acendem no beat.
- Acerto: flash, anel e partículas de pixel (já existiam, distintos para PERFEITO / ÓTIMO / BOM / ERRO).
- Hold: cauda contínua com preenchimento, faísca no receptor **a cada beat** enquanto segura, fim com som (`hold_done`), anel e vibração; soltar cedo fica cinza.
- Notas especiais: contorno dourado, estrela no lugar do símbolo, pulso controlado; uma a cada 8–15 notas principais; acerto = carga grande do medidor e explosão dourada.
- Combo: ao lado dos receptores (esquerda). Marcos x5 ESQUENTANDO, x10 NO RITMO, x15 INCENDIADO, x20 LENDÁRIO (e a cada 10 depois), cada um com cor, escala e duração maiores, banner, som e vibração. A escala foi limitada para não cobrir o primeiro receptor.
- Botões: normal, pressionado, **sustentado** (brilho pulsando durante o hold), **acerto** (contorno claro; branco no PERFEITO) e **erro** (escurece com uma linha vermelha). Teclas/botões do controle escritos dinamicamente (A S D F ou LT LB RB RT / L2 L1 R1 R2).

## 3. Especiais (seção 06) — `src/match/SpecialSystem.ts`, `src/config/special.config.ts`
- Medidor carrega com PERFEITO (+1,3), ÓTIMO (+0,6), BOM (+0,2), nota especial (+7 a +16), hold completo (+4) e marco de combo (+5). Erro não descarrega.
- Cheio: botão dourado com estrela, pulsa no beat, som de pronto e três pulsos de vibração. O nome da jogada que o lance permite aparece embaixo **mesmo carregando** (antecipação).
- O toque é julgado contra o beat (PERFEITO / ÓTIMO / BOM) e a jogada começa na próxima colcheia. Energia só é gasta quando a jogada começa; se a posse mudou nesse meio tempo, nada é gasto. Se um passe nosso está a caminho, a jogada espera o recebedor (até 1,6 s). Recarga de 6 s.
- Seis especiais: **CHUTE POTENTE** (bola 1,3× mais rápida, pode virar espalmada/rebote), **CRUZAMENTO NA MEDIDA** (bola na área e a finalização de primeira vira a nota seguinte), **CORRIDA SUPER** (aceleração, marcadores à frente ficam; errar uma nota durante ela perde a bola), **PASSE VISIONÁRIO** (vertical que rompe uma linha, só com recebedor válido), **PRESSÃO TOTAL** (três na bola, bloco sobe, ações do adversário enfrentam pressão), **DEFESA MONSTRA** (pode tirar um gol: 85 / 70 / 50% por nível de acerto, vira espalmada ou defesa). Nenhum garante gol, roubo ou defesa.
- Assinatura de cada uma: banner com o nome, som `special_go`, resposta de metais na trilha com altura própria e 2 compassos de banda cheia, vibração própria.
- Frequência medida (agentes apertando assim que pronto, 3 min): 3–7 especiais por partida (~1 a cada 25–60 s).
- Carrinho decisivo e finalização de primeira (especial) **não** entraram (o prompt pedia seis na primeira entrega).

## 4. Controle (seção 07) — `src/input/GamepadAdapter.ts`, `MenuPad.ts`, `InputManager.ts`
- Um funil só para toque, teclado e controle; cada toque leva o dispositivo de origem (latência calibrada por dispositivo).
- Gamepad API lido a cada 4 ms (quando há controle), timestamp do próprio controle quando confiável; LT/LB/RB/RT = pistas, Y = especial, Menu = pausa; gatilhos com histerese 0,55 / 0,35 (ajustável); eventos só nas bordas (sem repetição). Analógicos nunca movem atletas.
- Menus: direcional/analógico, A confirma, B volta (navegação por foco genérica em todos os menus, também pelo teclado).
- Desconexão: o que estava segurado é solto sem penalidade e a partida pausa.
- Ícones Xbox/PlayStation detectados pelo id (e escolhíveis); remapeamento para controles fora do padrão; tecla do especial configurável no teclado (Espaço por padrão).

## 5. Vibração (seção 08) — `src/haptics/`, `src/config/haptics.config.ts`
Serviço independente com detecção de recursos: `navigator.vibrate` no celular, `vibrationActuator` no controle (quando o navegador expõe). Padrões distintos para PERFEITO, BOM, ERRO (dois secos), acorde (duplo), início, beats e fim de hold, marco de combo, especial pronto (três crescentes), cada especial, trave, defesa crítica, gol a favor e contra. Prioridade (uma nota nunca corta o gol), intervalo mínimo, nada contínuo, para ao pausar / perder foco / desligar. Intensidade Leve/Normal/Forte (celular: duração dos pulsos; controle: magnitude). Sem suporte: nada quebra.

## 6. Opções (seção 09)
Três páginas (SOM / JOGO / CONTROLE), PADRÕES com dois toques (mantém seleção, adversário, dificuldade e progresso), migração segura do formato antigo (latência antiga vira a de cada dispositivo; valores inválidos são reparados), TESTAR vibração e aviso discreto quando indisponível, dispositivo em uso, leitura ao vivo do gatilho.

## 7. Música (seção 04)
A trilha adaptativa da 0.4 continua (grade musical única, eventos pré-agendados, calibração). Novo: camadas que entram com o combo nos mesmos marcos (x5 shaker, x10 pad, x15 palmas, x20 prato aberto) e a assinatura musical de cada especial. Erros seguidos seguem tirando camadas (sem cacofonia). Nada disso foi ouvido por uma pessoa aqui.

## Testes
- **Unitários e simulação:** 156 passando, 3 pulados (os relatórios sob demanda). Novos em `tests/unit/arcade-rush.test.ts` (16): carga do medidor, notas especiais, ativação inválida (sem energia, sem jogada, recarga), jogada por contexto, início na colcheia julgado no beat, posse mudando no meio (energia mantida), pressão total e defesa monstra, risco da corrida super, histerese dos gatilhos, mapa de botões e bordas, desconexão, família dos ícones, migração e PADRÕES, intensidade/prioridade/sem suporte da vibração. Acorde e hold interrompido já tinham testes (`input-types.test.ts`).
- **Navegador (Playwright, Chrome headless):** 17/17. Novos em `tests/e2e/arcade.spec.ts`: controle **simulado** (getGamepads substituído) — menus com A, partida tocada só com LT/LB/RB/RT, rótulos LT LB RB RT, especial no Y, pausa ao desconectar; opções persistem após recarregar e PADRÕES restaura.
- **Desempenho (Chrome headless, celular 390×844 com CPU 4× mais lenta, renderização por software):** 51–52 FPS médios (0.7.0: 50–52). A primeira versão do brilho das notas derrubou para 44–46; o brilho passou a aparecer só perto dos receptores e o botão especial deixou de se redesenhar parado. Desktop: 60 FPS.
- **Simulado × real:** nenhum teste em celular, controle ou motor de vibração reais.

## Pendências e limitações
- Normal: 85 notas/min contra 95–125; Fácil: 58 comandos/min contra 65–85. Subir mais exige afrouxar a regra dos polegares no Fácil/Normal (decisão do usuário) ou mais ações por lance.
- Vibração no controle depende do navegador (Chrome expõe `vibrationActuator` para Xbox/DualSense; Safari e Firefox, em geral, não). iPhone não tem `navigator.vibrate`.
- Controle físico, 8BitDo e modos não-padrão: só simulados. Remapeamento existe, mas não foi usado com hardware.
- Especiais: carrinho decisivo e finalização de primeira ficaram fora; a defesa monstra raramente fica disponível (precisa de chute do adversário perto).
- Trilha e sons novos não foram ouvidos por uma pessoa.
- Horizontal: o botão especial fica acima da ponta direita da faixa (o layout horizontal não tem a lateral do campo).
