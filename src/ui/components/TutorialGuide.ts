import Phaser from "phaser"
import type { EventBus } from "../../core/EventBus"
import type { MatchState } from "../../match/MatchState"
import type { RhythmEngine } from "../../rhythm/RhythmEngine"
import type { GameEvents } from "../../types/events"
import { ACTION_LABEL, isDefensiveAction } from "../../types/commands"
import { THEME, drawPanel } from "../theme/Theme"
import { FONT, sentence } from "../theme/Typography"

interface Step {
  text: string
  done: (f: Flags, state: MatchState, rhythm: RhythmEngine) => boolean
}

interface Flags {
  judged: number
  good: number
  tackleOk: boolean
  /** A defensive note shown with the chance mark was hit. */
  chanceOk: boolean
  shot: boolean
  since: number
}

/** Words kept in capitals inside the guide's sentences (action names and feedbacks). */
const KEEP_CAPS = [...Object.values(ACTION_LABEL), "PERFEITO", "ÓTIMO", "BOM", "COMBO", "MOMENTUM", "GOL"]

const STEPS: Step[] = [
  { text: "TOQUE O BOTÃO DA MESMA COR QUANDO A NOTA CHEGAR NA ZONA", done: (f) => f.judged >= 2 },
  { text: "NO CENTRO DA ZONA = PERFEITO. ANTES OU DEPOIS = ÓTIMO / BOM", done: (f) => f.good >= 3 },
  { text: "ACERTOS SEGUIDOS FORMAM COMBO", done: (_f, _s, r) => r.combo.combo >= 4 },
  { text: "O COMBO EMPURRA A BARRA DE MOMENTUM PARA O SEU LADO", done: (_f, s) => s.momentum >= 66 },
  { text: "SEM A BOLA OS BOTÕES VIRAM DEFESA: MARCAÇÃO, PRESSÃO, CARRINHO, DISPUTA", done: (f) => f.tackleOk },
  // 0.11 P2: the chance mark (a ball on the note)
  { text: "BOLA NO CANTO DA NOTA = CHANCE DE ROUBAR. SEM ELA, O ACERTO SEGURA O ATAQUE", done: (f, s) => f.chanceOk || s.timeMs - f.since > 9000 },
  { text: "PERTO DO GOL: CHUTE. MOMENTUM ALTO + CHUTE PERFEITO = GOL", done: (f) => f.shot },
  { text: "PRONTO! A PERFEIÇÃO CONSTRÓI A JOGADA", done: (f, s) => s.timeMs - f.since > 3500 },
]

/** Short interactive tutorial: one line at a time, advancing when the player does the thing. */
export class TutorialGuide {
  private g: Phaser.GameObjects.Graphics
  private text: Phaser.GameObjects.BitmapText
  private step = 0
  private flags: Flags = { judged: 0, good: 0, tackleOk: false, chanceOk: false, shot: false, since: 0 }
  private unsub: (() => void)[] = []
  finished = false

  constructor(scene: Phaser.Scene, bus: EventBus<GameEvents>, private readonly rhythm: RhythmEngine) {
    this.g = scene.add.graphics().setDepth(60)
    this.text = scene.add.bitmapText(0, 0, FONT.body, "", 8).setOrigin(0.5, 0.5).setDepth(61).setCenterAlign()
    this.unsub.push(
      bus.on("COMMAND_EVALUATED", ({ judgement, command }) => {
        this.flags.judged++
        if (judgement === "perfect" || judgement === "great") this.flags.good++
        if (isDefensiveAction(command.action) && (judgement === "perfect" || judgement === "great" || judgement === "good")) {
          this.flags.tackleOk = true
          if (command.chance && this.step >= 5) this.flags.chanceOk = true
        }
        if (command.action === "shot") this.flags.shot = true
      }),
    )
  }

  update(state: MatchState, w: number, y: number): void {
    if (this.finished) return
    const s = STEPS[this.step]
    if (s.done(this.flags, state, this.rhythm)) {
      this.step++
      this.flags.since = state.timeMs
      if (this.step >= STEPS.length) {
        this.finished = true
        this.g.clear()
        this.text.setVisible(false)
        return
      }
    }
    const t = STEPS[this.step].text
    const body = sentence(t, KEEP_CAPS)
    if (this.text.text !== body) this.text.setMaxWidth(w - 24).setText(body)
    const bw = Math.min(w - 8, this.text.width + 14)
    const bh = this.text.height + 7
    this.g.clear()
    drawPanel(this.g, Math.round(w / 2 - bw / 2), y, bw, bh, THEME.graphite, undefined, THEME.yellow)
    this.text.setPosition(Math.round(w / 2), y + Math.round(bh / 2)).setTint(THEME.white)
  }

  dispose(): void {
    this.unsub.forEach((u) => u())
  }
}
