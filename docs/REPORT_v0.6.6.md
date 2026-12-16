# Perfect 90 v0.6.6 — Sound & Soul

Incremental sobre a v0.6.5. A referência sonora é o laboratório aprovado (`P90_Simulacao_Musical.html`): os timbres, padrões, níveis e respostas foram adaptados dele para o sistema de áudio do jogo, sem copiar o código.

Não mudaram:
- gameplay, IA, câmera, torcida, sprites, tipografia, HUD, pista, pênaltis, goleiro, HOLDs como mecânica e julgamento;
- tempo, densidade, `leadMs`, janelas, relógio de áudio, compensação de latência e notas comprometidas;
- o OutputBus único, a deduplicação de efeitos e os volumes independentes.

Nenhuma biblioteca ou asset novo. O build foi publicado no repositório crkgames (pasta perfect-90) a pedido, no fim da entrega.

A pasta não é um repositório Git, então não houve histórico a verificar. As alterações do Codex (v0.6.3–v0.6.5) estão preservadas: só os arquivos listados no fim mudaram.

## 1. Identidade musical

### O que vem do laboratório

As três identidades compartilham a harmonia do laboratório: Am9 · Fmaj9 · G9 · Em7, um acorde por compasso. O que muda entre elas é o groove:

| | Stadium Groove | Arcade Breaks | World Football |
|---|---|---|---|
| Estilo (BPM de referência) | jazz-funk (112) | breakbeat (138) | samba-house (124) |
| Bumbo (semicolcheias do compasso) | 0 6 8 11 | 0 3 7 10 14 | 0 4 8 12 (quatro no chão) |
| Pulso | chimbal nas colcheias | chimbal nas colcheias | ganzá em todas as semicolcheias + surdo em 3 7 11 15 |
| Baixo | sequência sincopada, triângulo | sequência quebrada, dente de serra | sequência dançante, triângulo |
| Batidas de acorde | 2 7 10 15, triângulo | 0 8 11, quadrada | 2 6 10 14, triângulo |
| Melodia | seno | quadrada (filtrada: sem agudo excessivo) | seno |
| Camada de teclas (ataque) | Rhodes: acorde segurado no 1 e resposta no "e" do 3 | arpejo chiptune | palhetada de cavaquinho |
| Percussão extra (área) | — | — | tamborim (telecoteco) |

### O que o sistema existente acrescenta

O laboratório tem um loop de 4 compassos. No jogo, cada identidade usa as camadas que o diretor musical já controlava:
- **Setor:** a defesa escurece o baixo (filtro a 440 Hz, como no modo Defesa do laboratório) e tira batidas e melodia.
- **Ataque:** traz batidas, caixa, teclas e melodia (compasso sim, compasso não).
- **Área:** chimbal em semicolcheias e metais.
- **Combo:** melodia em todo compasso (como o "Combo alto" do laboratório), ganzá, pad e palmas.
- **Erros:** tiram camadas, mas nunca a pulsação; com 2 seguidos, o baixo vira pedal na tônica.
- **Modos:** defesa crítica, bola parada, gol a favor (o arpejo de gol do laboratório) e gol contra.

Variação de frases: seções A/B/C a cada 8 compassos, com outra linha de baixo, outras batidas, outra melodia e caixa com ghost notes. No último compasso de cada seção há uma virada; na abertura da seção seguinte, um prato leve quando o time ataca. As transições caem em limites musicais, e a pulsação não para.

### Onde tocam

- **Menu:** Stadium Groove num arranjo próprio, mais leve (sem surdo, metais e palmas; caixa só nas seções B e C), a 112 BPM. É o mesmo sintetizador, no lugar da gravação `menu_theme.wav`, que fica só como alternativa para navegadores sem Web Audio. Uma instância serve todas as telas de menu; ela para ao entrar em partida, Treino, duelo da COPA ou tela de campeão.
- **Partida:** a trilha escolhida em Configurações › Áudio › Trilha da partida (padrão Stadium). É lida uma vez no início, e a escolha fica travada quando as configurações são abertas pela pausa.
- **Treino:** linha TRILHA com as três identidades, salva com as preferências do Treino.
- **Duelo da COPA:** a trilha das configurações.
- Jingles, motivos das seleções e das famílias de frases, dica sonora e apitos continuam com o mesmo desenho.

## 2. Sincronização sem regressão

- O transporte continua na grade da dificuldade (`setTempo` do `MatchSession`: 102/122/142 BPM). Os BPM das identidades são só de composição; nenhuma partida usa o BPM nominal da música.
- O menu, que não tem partida, toca no BPM de referência por um tempo próprio do transporte (`bpm` opcional), sem tocar no tempo compartilhado.
- Testes (`tests/unit/v066-sound.test.ts`):
  - a partida agenda as três identidades no passo da dificuldade;
  - o menu não muda o `STEP_MS` compartilhado.
- Relógio, `leadMs`, janelas, densidade, notas comprometidas e latência não foram tocados. O transporte e o diretor só leem a partida.

## 3. A música responde ao jogador

### Pistas F/J

No laboratório, D F J K são as quatro pistas; no jogo, A, S e os botões esquerdo e direito do mouse. F e J são as duas pistas do meio:
- **F:** CONDUÇÃO / PRESSÃO;
- **J:** CHUTE / CARRINHO.

O que deixava F abafada na v0.6.5:
- **CONDUÇÃO:** baixo uma oitava abaixo da tônica (82–110 Hz), filtrado a 380 Hz em 120 ms;
- **PRESSÃO:** só o surdo (95→52 Hz, um seno).

As duas ficavam quase inteiras abaixo do que um alto-falante de celular reproduz, e no mesmo registro do baixo e do surdo da base. Em J, o CHUTE era um rufo de caixa com o mesmo timbre da caixa da base, e os metais só entravam 4 semicolcheias depois.

### Respostas novas

As respostas do laboratório são as mesmas nas três identidades (são a voz do jogador). Cada ação mantém o seu conjunto de instrumentos (testado):

| Ação | Resposta |
|---|---|
| PASSE | acorde em triângulo (2,4 kHz) |
| CONDUÇÃO | baixo uma oitava acima em dente de serra (1,45 kHz) com o triângulo do laboratório por baixo; nota longa ganha a quinta |
| CHUTE | caixa + impacto brilhante em duas oitavas (3,8 kHz) no mesmo instante + prato |
| DRIBLE | melodia em seno, com a segunda nota |
| MARCAÇÃO | chimbal + nota do acorde |
| PRESSÃO | surdo + nota de baixo em triângulo (1,9 kHz) |
| CARRINHO | caixa + tom brilhante (3,2 kHz) |
| DISPUTA | quinta aguda + corpo |
| DEFESA | inalterada |

- **HOLDs:** todas as pistas (menos a DEFESA do goleiro) sustentam e fazem a frase andar enquanto seguradas:
  - PASSE sobe pelas notas do acorde;
  - CONDUÇÃO alterna fundamental e quinta sobre o ganzá;
  - CHUTE faz um rufo crescente;
  - DRIBLE balança entre duas notas;
  - as defensivas mantêm o tambor.
  - Soltar para na hora: no máximo uma colcheia de cauda.
- **Acordes (duas pistas):** as duas respostas juntas, cada uma a 75% do próprio nível, para não saturar.

## 4. Segurança de áudio e desempenho

- **Limites:** 56 vozes no sintetizador e 22 eventos por passo, sem mudança.
- **Prioridade no limite por passo** (antes, a lista era cortada na ordem em que fora montada, e os HOLDs e as dicas vinham depois do groove):
  1. respostas e HOLDs do jogador;
  2. dicas sonoras;
  3. núcleo do groove (bumbo, caixa, baixo, melodia);
  4. textura.
- Testado com 30 dicas no mesmo passo: as 22 primeiras tocam, e o excedente vai para o contador `capped`.
- **Polifonia:** os timbres do laboratório usam um oscilador por nota (dois na resposta da CONDUÇÃO), sem LFO; as caudas ficam entre 0,13 e 0,45 s.
- **Ciclo de vida:**
  - pausa, rotação e perda de foco silenciam o que estava agendado e reancoram sem fila;
  - reinício, saída de cena e menu → partida liberam o transporte. O timer para, as fontes param e o barramento da cena se desconecta 120 ms depois de baixar o volume em 40 ms;
  - nenhum AudioContext novo, e só um timer por transporte.

## 5. Medições (executadas nesta máquina)

Executado com `tools/audio-diag-run.mjs` (Chrome automatizado, `?diag=1`, qualidade Alta, autoLite desligado, partidas automáticas Normal de 3 min). A base de comparação é a v0.6.5 do Codex (zip fonte), servida em outra porta com as mesmas condições. Os JSON estão em `docs/audit/v0.6.6/`.

### Uma sessão curta por trilha (75 s, v0.6.6) e a base

| Sessão | Vozes (média / máx) | Inícios de voz/s | Descartes de textura | Descartes por passo | Passos atrasados | Pico | Clipping | FPS mediano / mín | Erros |
|---|---|---|---|---|---|---|---|---|---|
| Stadium | 13,5 / 32 | 34 | 0 | 0 | 0 | 0,578 | 0 s | 60 / 54 | 0 |
| Arcade | 18,2 / 38 | 37 | 0 | 0 | 0 | 0,675 | 0 s | 60 / 50 | 0 |
| World | 20,1 / 43 | 37 | 0 | 0 | 0 | 0,593 | 0 s | 60 / 49 | 0 |
| v0.6.5 (base) | 29,6 / 56 | 64 | 28 | — | 0 | 0,735 | 0 s | 60 / 50 | 0 |

### Duas partidas consecutivas em Alta (430 s)

| | Vozes (média / máx) | Inícios de voz/s | Descartes de textura | Descartes por passo | Passos atrasados | Pico | Clipping | Quadro p50 / p95 / p99 | FPS mediano / mín | Heap início → fim | Erros |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v0.6.6 (Stadium) | 20,9 / 44 | 40 | **0** | 0 | 0 | 0,673 | 0 s | 16,75 / 17,25 / 17,75 ms | 60 / 52 | 92,6 → 89,9 MB | 0 |
| v0.6.5 | 31,5 / 63 | 63 | 285 | — | 0 | 0,847 | 0 s | 16,75 / 17,25 / 17,75 ms | 60 / 52 | 89,2 → 95,9 MB | 0 |

- A v0.6.6 usa cerca de um terço a menos de vozes e não chegou ao limite de 56 (a v0.6.5 chegou e descartou 285 vozes de textura em duas partidas).
- Sem passos atrasados, sem clipping, quadros e FPS iguais à base. O heap não cresceu entre as duas partidas.
- O FPS é do Chrome deste PC; não substitui a medição no Flip7.

### Pistas F/J e as demais respostas (render offline)

Cada resposta "perfeito" foi renderizada com o próprio `Synth` do jogo (OfflineAudioContext, 48 kHz) e comparada com 2 compassos da base musical (meio-campo de ataque, combo 5), ambos depois de um passa-altas de 300 Hz (a faixa que um alto-falante de celular reproduz). Valor = quanto a resposta fica acima (+) ou abaixo (−) da base, em dB:

| Resposta | v0.6.5 | v0.6.6 Stadium | v0.6.6 Arcade | v0.6.6 World |
|---|---|---|---|---|
| PASSE | −3,9 | +1,6 | −1,3 | +1,5 |
| **CONDUÇÃO (F)** | +2,6 | +3,1 | +0,2 | +3,0 |
| **CHUTE (J)** | −8,6 | **+5,5** | +2,7 | +5,5 |
| DRIBLE | +1,8 | +2,1 | −0,8 | +2,0 |
| MARCAÇÃO | −21,1 | −2,8 | −5,7 | −2,9 |
| **PRESSÃO (F)** | −15,1 | **−4,6** | −7,5 | −4,7 |
| **CARRINHO (J)** | −12,1 | **+1,5** | −1,6 | +1,4 |
| DISPUTA | +5,0 | +1,8 | −1,1 | +1,7 |

Outros números da mesma medição (resposta isolada):
- **CONDUÇÃO:** a fração da energia acima de 300 Hz subiu de 2,4% para 62% (centroide de 128 → 434 Hz).
- **CHUTE:** pico de envelope em 8 ms (antes, 520 ms: os metais entravam depois do rufo).
- **PRESSÃO:** pico em 10 ms (antes, 248 ms).

Leitura:
- Todas as respostas ganharam destaque sobre a base na faixa do celular, menos a DISPUTA, que perdeu 3 dB e continua acima dela.
- A PRESSÃO segue abaixo da base, porque o corpo dela ainda é o surdo grave do laboratório; o tom de 1,9 kHz é o que deve ser ouvido no celular. É o primeiro ponto a conferir na escuta.
- No Arcade, a base tem mais agudos (dente de serra e quadradas), então as respostas sobressaem uns 3 dB menos que nas outras trilhas.
- Isto é medição de sinal, não aprovação de escuta.

### Pausa, retomada e ciclo de vida (partida Difícil, navegador)

- Pausa: nenhum passo agendado durante 2 s de pausa.
- Retomada: o agendamento volta depois da contagem (60 passos em 5 s), sem passos atrasados. Testado em duas pausas seguidas.
- Reinício: o transporte anterior para de agendar e um novo assume.
- Saída para o menu: o transporte da partida para e o menu volta a tocar.

### Testes

- `tsc --noEmit` sem erros.
- 13 arquivos de teste com 77 testes passaram, e 1 foi pulado:
  - `v066-sound` (13 testes novos);
  - `audio-clock-sync`, `groove`, `mouse-chord`, `v06-audio`, `match-signals`, `training`;
  - `simulation/audio-audit`, `audio-sync`, `signals`, `replay`.
  - O pulado é `replay-file`, que só roda com um arquivo de replay externo.
- O teste de replay confirma que a simulação continua determinística: tempo, notas e julgamento não mudam com o áudio.
- A matriz de 108 partidas e as suítes completas não foram rodadas, como pedido.

## 6. Roteiro de escuta (manual: PC e Flip7)

1. **Menu:** a trilha deve soar mais leve que a de partida: sem surdo nem metais, com caixa só a partir do 9º compasso. Deve continuar ao passar por Configurações e pelo Treino, sem reiniciar.
2. **Treino, linha TRILHA:** escolha cada identidade, Normal 100%, frase longa. Confira:
   - se as três se distinguem pelo bumbo, pelo baixo e pela percussão;
   - se a cada 8 compassos a frase muda (seção B/C) e há uma virada antes.
3. **F e J** (S e botão esquerdo do mouse no PC, as duas pistas do meio no celular):
   - CONDUÇÃO tem que soar como um baixo brilhante;
   - CHUTE, como uma pancada com brilho e prato;
   - PRESSÃO: verificar se o tom agudo aparece sobre o surdo no alto-falante do Flip7;
   - CARRINHO: verificar se não some na caixa.
4. **HOLDs:** segurar cada pista e conferir se a frase anda (sobe, alterna, rufa) e para ao soltar.
5. **Acordes:** duas pistas juntas não devem estourar nem embolar.
6. **Partida em Alta** (Configurações › Áudio › Trilha da partida), uma por trilha:
   - defesa crítica muda o arranjo no tempo seguinte;
   - gol a favor toca o arpejo do laboratório;
   - pausar e retomar não pode deixar som pendurado.
7. **Teste de 30 minutos no Flip7:** fadiga, repetição e calor. **Pendente.**

## 7. Pendências reais

- Aprovação auditiva no PC e no Flip7, e o teste de 30 minutos: não executados (exigem escuta humana e o aparelho).
- FPS e vozes no Flip7: medidos só no Chrome do PC.
- PRESSÃO e MARCAÇÃO seguem abaixo da base na faixa do celular (−4,6 e −2,8 dB no Stadium; −7,5 e −5,7 no Arcade). Se a escuta confirmar, o ajuste é de nível do tom dessas duas respostas, sem mexer na mecânica.

## Arquivos alterados

- **Novos:**
  - `src/audio/music/MusicIdentity.ts`
  - `src/audio/music/MenuMusic.ts`
  - `tests/unit/v066-sound.test.ts`
  - `docs/audit/v0.6.6/*.json`
- **Áudio:** `src/config/music.config.ts`, `src/audio/music/{MusicDirector,Synth,ActionSonification,MusicTransport,MatchMusic}.ts`
- **Cenas e serviços:** `src/app/{Services,GameBootstrap}.ts`, `src/scenes/{MainMenu,Match,Training,Duel,Champion,Settings}Scene.ts`
- **Configurações e diagnóstico:** `src/storage/SettingsStorage.ts`, `src/debug/AudioDiagnostics.ts`
- **Ferramenta de medição:** `tools/audio-diag-run.mjs` (variável `P90_SETTINGS`)
- **Versão e documentação:** `package.json`, `package-lock.json`, `CHANGELOG.md`, este relatório