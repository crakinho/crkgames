import Phaser from "phaser"
import { textAboveDimmer } from "../theme/TextLayer"
import type { MatchSession } from "../../match/MatchSession"
import { MA, metrics } from "./ModernTheme"
import { MAButton, MAFocus, MAModal, maText } from "./ModernUI"

export interface PauseActions {
  resume: () => void
  restart: () => void
  quit: () => void
  /** Opens the settings over the paused match; `done` is called when they close. */
  settings: (done: () => void) => void
  /** COPA match: leaving does not count it (it is played again from the cup screen). */
  cup: boolean
}

/**
 * Pause menu of the match (Modern Arcade UI), over the frozen frame: the real minute and score,
 * PAUSADO, CONTINUAR PARTIDA, settings, and restart / leave behind a confirmation whose safe option
 * is CANCELAR. It only shows while the match lifecycle is paused (the clock, the audio and the
 * columns are stopped by the existing pause); its dim layer takes every tap, so nothing reaches
 * the notes. The match resumes only on an explicit action.
 */
export class PauseMenu {
  readonly root: Phaser.GameObjects.Container
  private readonly nav: MAFocus
  private settingsOpen = false
  private settingsRow: MAButton | null = null
  private shown = false

  constructor(private readonly scene: Phaser.Scene, private readonly session: MatchSession, private readonly actions: PauseActions) {
    // above every HUD element (the action buttons included); the confirmations sit above it
    this.root = scene.add.container(0, 0).setDepth(900).setVisible(false)
    textAboveDimmer(this.root)
    // Escape / Back resume, as the pause key always did (an open confirmation closes first)
    this.nav = new MAFocus(scene, () => this.actions.resume(), () => this.root.list)
    this.nav.enabled = false
  }

  get visible(): boolean {
    return this.shown
  }

  /** Called every frame by the HUD with the lifecycle state. */
  update(paused: boolean): void {
    if (paused && !this.shown) this.show()
    else if (!paused && this.shown) this.hide()
  }

  /**
   * Escape / Back / the controller's pause while paused: closes the confirmation if one is open,
   * leaves the settings to close themselves. True when the key was used here (the match must not
   * resume).
   */
  back(): boolean {
    if (this.settingsOpen) return true
    const modal = this.root.scene.children.list.find((o) => o instanceof MAModal) as MAModal | undefined
    if (modal) {
      modal.cancel()
      return true
    }
    return false
  }

  private show(): void {
    this.shown = true
    this.build()
    this.root.setVisible(true)
    this.nav.enabled = !this.settingsOpen
  }

  private hide(): void {
    this.shown = false
    this.root.setVisible(false)
    this.nav.enabled = false
    // a confirmation left open closes with the menu
    for (const o of [...this.scene.children.list]) if (o instanceof MAModal) o.close()
  }

  /** Lays the menu out again (the minute, the score and the screen size change between pauses). */
  private build(): void {
    const sc = this.scene
    const m = metrics(sc)
    this.root.removeAll(true)
    const dim = sc.add.rectangle(0, 0, m.w, m.h, MA.color.base, 0.82).setOrigin(0, 0).setInteractive()
    this.root.add(dim)
    const st = this.session.state
    const [a, b] = st.teams
    const colW = Math.min(m.w - m.pad * 2, m.px(360))
    const x = Math.round((m.w - colW) / 2)
    const ctaH = Math.max(m.hit, m.px(52))
    const rowH = m.hit
    const gap = m.px(12)
    const scoreSize = m.size.title * 0.9
    const blockH = m.size.label * 1.8 + m.size.title * 1.15 + m.px(8) + scoreSize * 1.2 + m.px(20) + ctaH + gap + rowH * 3
    let y = Math.max(m.px(12), Math.round((m.h - blockH) / 2))
    const minute = Math.max(1, Math.ceil(st.minute))
    this.root.add(maText(sc, x, y, "label", m.size.label, `MINUTO ${minute}'`, MA.color.primary))
    y += m.size.label * 1.8
    this.root.add(maText(sc, x, y, "display", m.size.title, "Pausado"))
    y += m.size.title * 1.15 + m.px(8)
    // real score: badge, short name, goals
    const cy = y + scoreSize * 0.6
    const crest = (team: typeof a, cx: number) => {
      const im = sc.add.image(cx, cy, "ui", team.data.crest)
      im.setScale((scoreSize * 0.8) / im.height)
      return im
    }
    const c0 = crest(a, x + scoreSize * 0.4)
    const n0 = maText(sc, c0.x + c0.displayWidth / 2 + m.px(6), cy, "label", m.size.body, a.data.short).setOrigin(0, 0.5)
    const score = maText(sc, n0.x + n0.width + m.px(10), cy, "display", scoreSize, `${st.score[0]} – ${st.score[1]}`).setOrigin(0, 0.5)
    const n1 = maText(sc, score.x + score.width + m.px(10), cy, "label", m.size.body, b.data.short).setOrigin(0, 0.5)
    const c1 = crest(b, n1.x + n1.width + m.px(6) + scoreSize * 0.4)
    this.root.add([c0, n0, score, n1, c1])
    y += scoreSize * 1.2 + m.px(20)
    const cta = new MAButton(sc, x, y, colW, ctaH, m, { kind: "cta", label: "CONTINUAR PARTIDA", onClick: () => this.actions.resume() })
    y += ctaH + gap
    this.settingsRow = new MAButton(sc, x, y, colW, rowH, m, {
      kind: "row",
      label: "Configurações",
      icon: "sliders",
      onClick: () => {
        this.settingsOpen = true
        this.nav.enabled = false
        // the settings cover the screen: the menu waits hidden under them
        this.root.setVisible(false)
        this.actions.settings(() => {
          this.settingsOpen = false
          if (!this.shown) return
          this.root.setVisible(true)
          this.nav.enabled = true
          this.nav.start(this.settingsRow)
        })
      },
    })
    y += rowH
    const restart = new MAButton(sc, x, y, colW, rowH, m, {
      kind: "row",
      label: "Reiniciar partida",
      icon: "restart",
      onClick: () =>
        new MAModal(sc, m, this.nav, {
          title: "Reiniciar partida?",
          body: "A partida começa de novo do zero e o placar atual é descartado.",
          confirm: "Reiniciar partida",
          danger: true,
          onConfirm: () => this.actions.restart(),
        }),
    })
    y += rowH
    const quit = new MAButton(sc, x, y, colW, rowH, m, {
      kind: "danger",
      label: "Sair da partida",
      icon: "exit",
      onClick: () =>
        new MAModal(sc, m, this.nav, {
          title: "Sair da partida?",
          body: this.actions.cup ? "Esta partida não conta: você a joga de novo pela Copa." : "A partida termina aqui e não entra nas estatísticas.",
          confirm: "Sair da partida",
          danger: true,
          onConfirm: () => this.actions.quit(),
        }),
    })
    this.root.add([cta, this.settingsRow, restart, quit])
    this.nav.start(cta)
  }

  destroy(): void {
    this.hide()
    this.root.destroy()
  }
}
