import Phaser from "phaser"
import { services } from "../app/Services"
import { teamById } from "../data"
import type { MatchSummary } from "../match/MatchStatistics"
import { MenuBackdrop } from "./MenuBackdrop"
import type { MatchSceneData } from "./MatchScene"
import type { RecordEntry } from "../storage/StatisticsStorage"
import { feedbackOf } from "../ui/modern/adapters"
import { MA, metrics, reduced, type Metrics } from "../ui/modern/ModernTheme"
import { MAButton, MAFocus, fitText, header, maText } from "../ui/modern/ModernUI"

interface ResultsData {
  summary: MatchSummary
  home: string
  away: string
  replay: MatchSceneData
  record?: { record: boolean; previous?: RecordEntry }
  /** 0.10: the phrase with the most missed notes in this match (Treino preselects it). */
  practice?: string
  /** v0.5: cause messages shown during the match (text → times). */
  causes?: Record<string, number>
}

/** 123456 → "123.456" (Brazilian thousands). */
const pts = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")


/**
 * Final screen of a friendly (Modern Arcade UI): VITÓRIA! / EMPATE / FIM DE JOGO, the big score
 * with badges and names, the player's rhythm (accuracy, best combo, perfects, rank and points),
 * a short feedback from the recorded causes, the match figures as bars over their total, and
 * JOGAR NOVAMENTE / TROCAR EQUIPES / MENU PRINCIPAL. Cup matches never come here: they return to
 * the cup screen, which keeps its own progression.
 */
export class ResultsScene extends Phaser.Scene {
  private backdrop!: MenuBackdrop
  private res!: ResultsData

  constructor() {
    super("Results")
  }

  init(d: ResultsData): void {
    this.res = d
  }

  create(): void {
    const svc = services(this)
    const { summary: s, home, away } = this.res
    this.backdrop = new MenuBackdrop(this, "full")
    const m = metrics(this)
    const ui = this.add.container(0, 0).setDepth(100)
    const top = header(this, ui, m, { left: "AMISTOSO", leftAccent: "· FIM DA PARTIDA" })
    const [a, b] = s.score
    const title = a > b ? "Vitória!" : a === b ? "Empate" : "Fim de jogo"
    const th = teamById(home)
    const ta = teamById(away)

    const cw = Math.min(m.w - m.pad * 2, m.px(m.portrait ? 520 : 1000))
    const x0 = Math.round((m.w - cw) / 2)
    const two = !m.portrait
    // landscape: the result on the left, the figures on the right; portrait: one column
    const leftW = two ? Math.round(cw * 0.46) : cw
    const rightX = two ? x0 + leftW + m.px(24) : x0
    const rightW = two ? cw - leftW - m.px(24) : cw
    let y = top + m.px(12)

    // ---- the result
    const t = maText(this, x0 + leftW / 2, y, "display", m.size.title, title, a > b ? MA.color.primary : MA.color.text).setOrigin(0.5, 0)
    ui.add(t)
    y += t.height + m.px(8)
    const scoreSize = m.size.score
    const cy = y + scoreSize * 0.55
    const score = maText(this, x0 + leftW / 2, cy, "display", scoreSize, `${a} – ${b}`).setOrigin(0.5, 0.5)
    ui.add(score)
    // the teams in the columns beside the score (badge over the name), as in the approved layout
    const side = (team: typeof th, dir: -1 | 1) => {
      const colW = (leftW - score.width) / 2 - m.px(10)
      const cx = dir < 0 ? x0 + colW / 2 : x0 + leftW - colW / 2
      const crest = this.add.image(cx, cy - m.size.body * 0.7, "ui", team.crest)
      crest.setScale((m.size.body * 1.5) / crest.height)
      const name = maText(this, cx, cy + m.size.body * 0.75, "label", m.size.label, team.name, MA.color.text).setOrigin(0.5, 0.5)
      if (name.width > colW) name.setText(team.short)
      fitText(name, colW)
      ui.add([crest, name])
    }
    side(th, -1)
    side(ta, 1)
    y += scoreSize * 1.15 + m.px(10)

    // ---- the player's rhythm
    // section titles of the approved layout, where the screen has the height for them
    const roomy = m.h >= m.px(m.portrait ? 720 : 600)
    const heading = (x: number, yy: number, text: string): number => {
      const h = maText(this, x, yy, "display", m.size.body * 1.45, text)
      ui.add(h)
      return h.height + m.px(6)
    }
    if (roomy) y += heading(x0, y + m.px(4), "Seu desempenho") + m.px(4)
    const perf = s.performance
    const r = s.rhythm
    const acc = perf ? `${perf.accuracy.toFixed(1).replace(".", ",")}%` : `${s.accuracy}%`
    y = this.trio(ui, m, x0, y, leftW, [[acc, "PRECISÃO"], [`${r.maxCombo}×`, "MELHOR COMBO"], [`${r.perfect}`, "PERFEITOS"]])
    if (perf) {
      const rec = this.res.record
      const line = `NOTA ${perf.rank} · ${pts(perf.score)} PONTOS${rec?.record && perf.score > 0 ? " · NOVO RECORDE!" : rec?.previous ? ` · RECORDE ${pts(rec.previous.score)}` : ""}`
      const l = maText(this, x0 + leftW / 2, y + m.px(4), "label", m.size.label, line, rec?.record && perf.score > 0 ? MA.color.primary : MA.color.muted).setOrigin(0.5, 0)
      fitText(l, leftW)
      ui.add(l)
      y += l.height + m.px(10)
    }

    // ---- feedback, the match figures
    // landscape: the feedback stays under the result, the right column holds the figures and the actions
    let ry = two ? top + m.px(14) : y + m.px(6)
    const figuresHeading = roomy
    const tip = feedbackOf(this.res.causes)
    if (tip) {
      const tx = two ? x0 : rightX
      const tw = two ? leftW : rightW
      const ty = two ? y + m.px(4) : ry
      const txt = maText(this, tx + m.px(12), ty + m.px(8), "body", m.size.body, tip).setMaxWidth(tw - m.px(20))
      const g = this.add.graphics()
      g.fillStyle(MA.color.surface, 0.92).fillRect(tx, ty, tw, txt.height + m.px(16))
      g.fillStyle(MA.color.primary, 1).fillRect(tx, ty, Math.max(2, m.px(3)), txt.height + m.px(16))
      ui.add([g, txt])
      if (!two) ry += txt.height + m.px(16) + m.px(10)
    }
    if (figuresHeading) ry += heading(rightX, ry, "A partida")
    const t0 = s.teams[0]
    const t1 = s.teams[1]
    const bars: [string, number, number, string?][] = [
      ["Finalizações", t0.shots, t1.shots],
      ["Posse de bola", s.possession[0], s.possession[1], "%"],
      ["Desarmes", t0.tacklesWon, t1.tacklesWon],
    ]
    const ctaH = Math.max(m.hit, m.px(50))
    const rowH = m.hit
    const extra = this.res.practice ? 1 : 0
    const actH = ctaH + m.px(6) + rowH * (2 + extra)
    // the bars give way to the actions on short screens
    const room = (m.h - m.px(12) - actH - m.px(8) - ry) / bars.length
    const barH = Math.max(m.size.body * 2.2, Math.min(Math.max(m.hit * 0.82, m.size.body * 2.6), room))
    for (const [label, va, vb, unit] of bars) {
      this.bar(ui, m, rightX, ry, rightW, barH, label, va, vb, unit ?? "")
      ry += barH
    }

    // ---- actions
    // portrait: the actions near the thumb; landscape: right under the figures, as in the approved layout
    const ay = two ? Math.min(ry + m.px(16), m.h - m.px(12) - actH) : Math.max(ry + m.px(12), m.h - m.px(12) - actH)
    const cta = new MAButton(this, rightX, ay, rightW, ctaH, m, {
      kind: "cta",
      label: "JOGAR NOVAMENTE",
      onClick: () => {
        svc.audio.play("ui_click")
        this.scene.start("Match", { ...this.res.replay, seed: undefined })
      },
    })
    let by = ay + ctaH + m.px(6)
    const rows: MAButton[] = [
      new MAButton(this, rightX, by, rightW, rowH, m, { kind: "row", label: "Trocar equipes", onClick: () => this.scene.start("TeamSelect") }),
    ]
    by += rowH
    if (this.res.practice) {
      // 0.10: practise the phrase that went worst in this match, then play again with the same settings
      rows.push(new MAButton(this, rightX, by, rightW, rowH, m, {
        kind: "row",
        label: "Treinar a jogada que mais falhou",
        onClick: () => this.scene.start("Training", { phrase: this.res.practice, difficulty: this.res.replay.difficulty, match: { ...this.res.replay, seed: undefined } }),
      }))
      by += rowH
    }
    rows.push(new MAButton(this, rightX, by, rightW, rowH, m, { kind: "row", label: "Menu principal", onClick: () => this.scene.start("MainMenu") }))
    ui.add([cta, ...rows])
    const nav = new MAFocus(this, () => this.scene.start("MainMenu"))
    nav.start(cta)
    // the title lands with a short pop (skipped with reduced motion)
    if (!reduced(this)) {
      t.setAlpha(0).setScale(1.15)
      this.tweens.add({ targets: t, alpha: 1, scale: 1, duration: 280, ease: "Quad.Out" })
    }
  }

  /** Three big figures side by side, separated by thin lines. Returns the y under them. */
  private trio(ui: Phaser.GameObjects.Container, m: Metrics, x: number, y: number, w: number, items: [string, string][]): number {
    const g = this.add.graphics()
    const h = m.size.title * 1.1 + m.size.small * 2.4
    g.fillStyle(MA.color.line, MA.alpha.line).fillRect(x, y, w, 1).fillRect(x, y + h, w, 1)
    const cw = w / items.length
    items.forEach(([v, l], i) => {
      if (i) g.fillRect(x + i * cw, y + m.px(8), 1, h - m.px(16))
      const big = maText(this, x + i * cw + cw / 2, y + m.px(6), "display", m.size.title * 0.85, v, i === 0 ? MA.color.primary : MA.color.text).setOrigin(0.5, 0)
      fitText(big, cw - m.px(8))
      const lab = maText(this, x + i * cw + cw / 2, y + h - m.px(6), "label", m.size.small, l, MA.color.muted).setOrigin(0.5, 1)
      fitText(lab, cw - m.px(6))
      ui.add([big, lab])
    })
    ui.add(g)
    return y + h + m.px(8)
  }

  /** One match figure: label, the two values, and a bar split over their total (empty at 0 – 0). */
  private bar(ui: Phaser.GameObjects.Container, m: Metrics, x: number, y: number, w: number, h: number, label: string, a: number, b: number, unit: string): void {
    const ty = y + h * 0.36
    ui.add(maText(this, x, ty, "label", m.size.body * 1.05, `${a}${unit}`).setOrigin(0, 0.5))
    ui.add(maText(this, x + w / 2, ty, "body", m.size.small * 1.1, label, MA.color.muted).setOrigin(0.5, 0.5))
    ui.add(maText(this, x + w, ty, "label", m.size.body * 1.05, `${b}${unit}`).setOrigin(1, 0.5))
    const g = this.add.graphics()
    const bh = Math.max(2, m.px(6))
    const by = y + h * 0.72
    g.fillStyle(MA.color.line, MA.alpha.track).fillRect(x, by, w, bh)
    const total = a + b
    if (total > 0) {
      const fa = a / total
      const gap = Math.max(1, m.px(2))
      g.fillStyle(MA.color.primary, 1).fillRect(x, by, Math.max(0, w * fa - gap / 2), bh)
      g.fillStyle(MA.color.muted, 0.75).fillRect(x + w * fa + gap / 2, by, Math.max(0, w * (1 - fa) - gap / 2), bh)
    }
    ui.add(g)
  }

  update(_t: number, delta: number): void {
    this.backdrop.update(delta)
  }
}
