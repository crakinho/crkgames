import Phaser from "phaser"
import { MA, fillBox, metrics } from "../ui/modern/ModernTheme"
import { viewW, viewH } from "../app/RenderScale"
import { services } from "../app/Services"
import { ACTION_LABEL, LANES, LANE_ACTIONS, LANE_KEY_HINT } from "../types/commands"
import { TOKENS } from "../ui/theme/tokens"
import { PixelButton } from "../ui/components/PixelButton"
import { THEME, darken, drawPanel } from "../ui/theme/Theme"
import { FocusNav } from "../ui/FocusNav"
import { MenuBackdrop } from "./MenuBackdrop"
import type { MatchSceneData } from "./MatchScene"
import { FONT, sentence } from "../ui/theme/Typography"


/** One card with the four commands, then an interactive practice match with live tips. */
export class TutorialScene extends Phaser.Scene {
  private backdrop!: MenuBackdrop

  constructor() {
    super("Tutorial")
  }

  create(): void {
    const svc = services(this)
    this.backdrop = new MenuBackdrop(this)
    new FocusNav(this, () => this.scene.start("MainMenu"))
    const ui = this.add.container(0, 0).setDepth(100)
    const P = this.backdrop.portrait
    const cx = Math.round(viewW(this) / 2)
    const h = viewH(this)
    const hit = metrics(this).hit
    const g = this.add.graphics()
    fillBox(g, cx - (P ? 130 : 190), 14, P ? 260 : 380, h - 28, MA.color.base, 0.94)
    ui.add(g)
    ui.add(this.add.bitmapText(cx, 36, FONT.display, P ? "Como jogar" : "Como jogar no Perfect 90", 19).setOrigin(0.5, 0.5).setTint(MA.color.primary))
    // one card per column: attack meaning on top, defense meaning below, same key and color
    LANES.forEach((lane, i) => {
      const x = P ? cx - 58 + (i % 2) * 116 : cx - 135 + i * 90
      const y0 = P ? 56 + Math.floor(i / 2) * 78 : 56
      const c: number = TOKENS.lane[lane]
      const atk = LANE_ACTIONS.attack[lane]
      const dfn = LANE_ACTIONS.defense[lane]
      drawPanel(g, x - 40, y0, 80, 70, c, darken(c, 0.72))
      ui.add(this.add.image(x - 18, y0 + 14, "ui2", `ic9_${atk}`).setTint(THEME.ink).setScale(2))
      ui.add(this.add.image(x + 18, y0 + 14, "ui2", `ic9_${dfn}`).setTint(THEME.ink).setScale(2).setAlpha(0.75))
      ui.add(this.add.bitmapText(x, y0 + 32, FONT.display, ACTION_LABEL[atk], 11).setOrigin(0.5, 0.5).setTint(THEME.ink))
      ui.add(this.add.bitmapText(x, y0 + 45, FONT.display, ACTION_LABEL[dfn], 11).setOrigin(0.5, 0.5).setTint(THEME.ink).setAlpha(0.7))
      ui.add(this.add.bitmapText(x, y0 + 60, FONT.label, LANE_KEY_HINT[lane], 8).setOrigin(0.5, 0.5).setAlpha(0.8))
    })
    const lines = [P ? "AS NOTAS DESCEM PELA PISTA. TOQUE QUANDO CHEGAREM NOS RECEPTORES." : "AS NOTAS CORREM PARA A ESQUERDA. TOQUE QUANDO ENTRAREM NA ZONA.", "COM A BOLA, OS BOTÕES ATACAM. SEM A BOLA, DEFENDEM. ERROS SEGUIDOS ABREM A SUA DEFESA.", "NA DEFESA CRÍTICA, O 4º BOTÃO VIRA DEFESA DO GOLEIRO.", "UM SOM CURTO AVISA 1 TEMPO ANTES DE CADA NOTA (DICA SONORA)."]
    let ty = P ? 222 : 140
    for (const l of lines) {
      const t = this.add.bitmapText(cx, ty, FONT.body, sentence(l, Object.values(ACTION_LABEL)), 8).setOrigin(0.5, 0).setCenterAlign().setMaxWidth(P ? 236 : 356)
      ui.add(t)
      ty += t.height + (P ? 8 : 4)
    }
    const by = P ? h - 44 : 222
    ui.add(new PixelButton(this, cx - (P ? 66 : 80), by, { skin: "modern", width: 110, height: Math.max(hit, 22), label: "VOLTAR", color: THEME.panel, onClick: () => this.scene.start("MainMenu") }))
    ui.add(new PixelButton(this, cx + (P ? 62 : 70), by, {
      skin: "modern",
      width: P ? 118 : 150,
      height: Math.max(hit, 24),
      label: "TREINAR",
      color: THEME.yellow,
      textColor: THEME.ink,
      onClick: () => {
        svc.audio.play("ui_click")
        const data: MatchSceneData = { home: svc.settings.data.team, away: svc.settings.data.opponent, difficulty: "easy", duration: 120, tutorial: true }
        this.scene.start("Match", data)
      },
    }))
  }

  update(_t: number, delta: number): void {
    this.backdrop.update(delta)
  }
}
