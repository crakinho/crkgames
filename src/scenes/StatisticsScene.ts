import Phaser from "phaser"
import { services } from "../app/Services"
import { DIFFICULTIES, type DifficultyId } from "../config/difficulty.config"
import { teamById } from "../data"
import { masteryOf } from "../rhythm/playbook/Mastery"
import { MenuBackdrop } from "./MenuBackdrop"
import { winRate } from "../ui/modern/adapters"
import { MA, drawSignature, metrics, type Metrics } from "../ui/modern/ModernTheme"
import { MAButton, MAFocus, MATabs, fitText, header, infoRow, maText } from "../ui/modern/ModernUI"

type Tab = "geral" | "ritmo" | "historico"
const TABS: { id: Tab; label: string }[] = [
  { id: "geral", label: "Visão geral" },
  { id: "ritmo", label: "Ritmo" },
  { id: "historico", label: "Histórico" },
]
const MODE_NAME: Record<string, string> = { reverse: "Reverse", groove: "Groove", classic: "Clássica" }


/**
 * Player profile (Modern Arcade UI), read only from what the game already saves on the device:
 * the career totals (matches, wins, draws, losses, best combo, best accuracy), the best
 * performance per mode and difficulty, phrase mastery and the cup titles. Nothing is computed that
 * the saves do not hold (no per-match history, goals or per-action figures are recorded). With no
 * match played the screen shows an empty state that leads to a match.
 */
export class StatisticsScene extends Phaser.Scene {
  private backdrop!: MenuBackdrop
  private tab: Tab = "geral"
  private focusTabs = false

  constructor() {
    super("Statistics")
  }

  init(data: { tab?: Tab; focusTabs?: boolean }): void {
    this.tab = TABS.some((t) => t.id === data?.tab) ? data.tab! : "geral"
    this.focusTabs = !!data?.focusTabs
  }

  create(): void {
    const svc = services(this)
    this.backdrop = new MenuBackdrop(this, "full")
    const m = metrics(this)
    const ui = this.add.container(0, 0).setDepth(100)
    const back = () => this.scene.start("MainMenu")
    const top = header(this, ui, m, { back, right: "PERFIL DO JOGADOR" })
    const c = svc.stats.data
    const cw = Math.min(m.w - m.pad * 2, m.px(m.portrait ? 520 : 900))
    const x0 = Math.round((m.w - cw) / 2)
    let y = top + m.px(12)
    const title = maText(this, x0, y, "display", m.size.title, "Sua evolução")
    ui.add(title)
    const sub = maText(this, x0 + title.width + m.px(12), y + title.height * 0.62, "label", m.size.label, c.played === 1 ? "1 PARTIDA DISPUTADA" : `${c.played} PARTIDAS DISPUTADAS`, MA.color.muted).setOrigin(0, 0.5)
    if (sub.x + sub.width > x0 + cw || m.portrait) {
      sub.setPosition(x0, y + title.height + m.px(4)).setOrigin(0, 0)
      y += sub.height + m.px(4)
    }
    ui.add(sub)
    y += title.height + m.px(8)
    const sig = this.add.graphics()
    drawSignature(sig, x0, y, Math.max(8, m.px(26)), Math.max(2, m.px(5)), Math.max(2, m.px(4)))
    ui.add(sig)
    y += m.px(16)
    const nav = new MAFocus(this, back)

    if (!c.played) {
      // empty state: nothing to show yet, one way forward
      const msg = maText(this, x0, y + m.px(12), "display", m.size.title * 0.7, "Nenhuma partida ainda")
      const txt = maText(this, x0, msg.y + msg.height + m.px(6), "body", m.size.body, "Suas vitórias, combos e recordes aparecem aqui depois da primeira partida.", MA.color.muted).setMaxWidth(cw)
      const cta = new MAButton(this, x0, txt.y + txt.height + m.px(20), Math.min(cw, m.px(380)), Math.max(m.hit, m.px(52)), m, { kind: "cta", label: "JOGAR UMA PARTIDA", onClick: () => this.scene.start("TeamSelect") })
      ui.add([msg, txt, cta])
      nav.start(cta)
      return
    }

    const tabs = new MATabs(this, x0, y, cw, m.hit, m, TABS.map((t) => t.label), TABS.findIndex((t) => t.id === this.tab), (i) => {
      svc.audio.play("ui_click")
      this.time.delayedCall(10, () => this.scene.restart({ tab: TABS[i].id, focusTabs: true }))
    })
    ui.add(tabs)
    y += m.hit + m.px(10)
    const ctaH = Math.max(m.hit, m.px(50))
    const bottom = m.h - m.px(12) - ctaH - m.px(10)
    const cta = new MAButton(this, x0, m.h - m.px(12) - ctaH, Math.min(cw, m.px(380)), ctaH, m, { kind: "cta", label: "JOGAR UMA PARTIDA", onClick: () => this.scene.start("TeamSelect") })
    ui.add(cta)

    const two = !m.portrait
    const colW = two ? (cw - m.px(24)) / 2 : cw
    const col2 = x0 + colW + m.px(24)
    const rowH = Math.max(m.hit * 0.8, m.size.body * 2.4)
    if (this.tab === "geral") {
      let ly = this.trio(ui, m, x0, y, colW, [[`${c.wins}`, "VITÓRIAS"], [`${c.draws}`, "EMPATES"], [`${c.losses}`, "DERROTAS"]])
      const rate = winRate(c.wins, c.played)
      const g = this.add.graphics()
      const bh = Math.max(2, m.px(6))
      g.fillStyle(MA.color.line, MA.alpha.track).fillRect(x0, ly, colW, bh)
      g.fillStyle(MA.color.primary, 1).fillRect(x0, ly, (colW * rate) / 100, bh)
      ui.add(g)
      ly += bh + m.px(4)
      infoRow(this, ui, x0, ly, colW, rowH, m, "Taxa de vitórias", `${rate}%`, MA.color.primary)
      ly += rowH
      // the cup (titles of every team the player won with, cups played to the end)
      const cr = svc.cup.records
      const titles = Object.values(cr.titles).reduce((a, n) => a + n, 0)
      let cy = two ? y : ly + m.px(12)
      ui.add(maText(this, two ? col2 : x0, cy, "label", m.size.label, "COPA DO MUNDO", MA.color.muted))
      cy += m.size.label * 1.8
      const cx = two ? col2 : x0
      infoRow(this, ui, cx, cy, colW, rowH, m, "Títulos", `${titles}`, titles ? MA.color.primary : MA.color.text)
      cy += rowH
      infoRow(this, ui, cx, cy, colW, rowH, m, "Copas concluídas", `${cr.finished}`)
      cy += rowH
      const best = Object.entries(cr.titles).sort((a, b) => b[1] - a[1])[0]
      if (best && best[1] > 0) infoRow(this, ui, cx, cy, colW, rowH, m, "Seleção com mais títulos", `${teamById(best[0]).name} (${best[1]})`)
    } else if (this.tab === "ritmo") {
      const masteredAll = Object.values(svc.mastery.data).filter((p) => p.mastered).length
      let ly = this.trio(ui, m, x0, y, colW, [[`${c.bestAccuracy}%`, "MELHOR PRECISÃO"], [`${c.bestCombo}×`, "MAIOR COMBO"], [`${masteredAll}`, "FRASES DOMINADAS"]])
      // phrase mastery per difficulty (Treino and the matches feed it)
      let my = two ? y : ly + m.px(6)
      const mx = two ? col2 : x0
      ui.add(maText(this, mx, my, "label", m.size.label, "DOMÍNIO DAS JOGADAS", MA.color.muted))
      my += m.size.label * 1.8
      for (const id of Object.keys(DIFFICULTIES) as DifficultyId[]) {
        const list = Object.entries(svc.mastery.data).filter(([k]) => k.startsWith(id + "/")).map(([, v]) => masteryOf(v).level)
        if (!list.length) continue
        const dom = list.filter((l) => l === "dominada").length
        const cons = list.filter((l) => l === "consistente").length
        infoRow(this, ui, mx, my, colW, rowH, m, DIFFICULTIES[id].label.charAt(0) + DIFFICULTIES[id].label.slice(1).toLowerCase(), `${dom} DOMINADAS · ${cons} CONSISTENTES`)
        my += rowH
      }
      if (my === (two ? y : ly + m.px(6)) + m.size.label * 1.8) {
        ui.add(maText(this, mx + m.px(6), my + m.px(4), "body", m.size.body, "Jogue frases no Treino ou nas partidas para medir o domínio.", MA.color.muted).setMaxWidth(colW - m.px(12)))
      }
      ly = Math.max(ly, my)
    } else {
      // the saved history: the best performance per mode and difficulty, newest first (no
      // match-by-match log is kept on the device)
      const recs = Object.entries(svc.stats.save.records)
        .map(([k, r]) => ({ k: k.split("/"), r }))
        .sort((a, b) => (b.r.at > a.r.at ? 1 : -1))
      if (!recs.length) {
        ui.add(maText(this, x0 + m.px(6), y + m.px(6), "body", m.size.body, "O histórico mostra o melhor resultado de cada modo e dificuldade quando uma partida termina com nota.", MA.color.muted).setMaxWidth(cw - m.px(12)))
      } else {
        const per = two ? Math.max(1, Math.floor((bottom - y) / rowH)) : recs.length
        recs.forEach(({ k, r }, i) => {
          const col = two && i >= per ? 1 : 0
          const ry = y + (i % per) * rowH
          if (col > 1 || ry + rowH > bottom) return
          const [mode, diff] = k
          const date = r.at ? new Date(r.at) : null
          const when = date && !isNaN(date.getTime()) ? ` · ${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}` : ""
          const dl = DIFFICULTIES[diff as DifficultyId]?.label ?? diff.toUpperCase()
          const label = `${MODE_NAME[mode] ?? mode} · ${dl.charAt(0) + dl.slice(1).toLowerCase()}${when}`
          const value = `NOTA ${r.rank} · ${String(Math.round(r.score)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} PTS · ${r.accuracy.toFixed(1).replace(".", ",")}%`
          infoRow(this, ui, col ? col2 : x0, ry, colW, rowH, m, label, value)
        })
      }
    }
    nav.start(this.focusTabs ? tabs : cta)
  }

  /** Three big figures side by side. Returns the y under them. */
  private trio(ui: Phaser.GameObjects.Container, m: Metrics, x: number, y: number, w: number, items: [string, string][]): number {
    const g = this.add.graphics()
    const h = m.size.title * 1.1 + m.size.small * 2.4
    g.fillStyle(MA.color.line, MA.alpha.line).fillRect(x, y + h, w, 1)
    const cw = w / items.length
    items.forEach(([v, l], i) => {
      if (i) g.fillRect(x + i * cw, y + m.px(8), 1, h - m.px(16))
      const big = maText(this, x + i * cw + cw / 2, y + m.px(4), "display", m.size.title * 0.9, v, i === 0 ? MA.color.primary : MA.color.text).setOrigin(0.5, 0)
      fitText(big, cw - m.px(8))
      const lab = maText(this, x + i * cw + cw / 2, y + h - m.px(6), "label", m.size.small, l, MA.color.muted).setOrigin(0.5, 1)
      fitText(lab, cw - m.px(6))
      ui.add([big, lab])
    })
    ui.add(g)
    return y + h + m.px(10)
  }

  update(_t: number, delta: number): void {
    this.backdrop.update(delta)
  }
}
