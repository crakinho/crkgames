import Phaser from "phaser"
import { MA, fillBox, metrics } from "../ui/modern/ModernTheme"
import { viewW, viewH } from "../app/RenderScale"
import { services } from "../app/Services"
import { DIFFICULTIES } from "../config/difficulty.config"
import { GROUP_NAMES, groupTable, nextPlayerMatch, recordPlayerResult, roundMatches } from "../cup/Cup"
import type { CupMatch, CupState } from "../cup/types"
import { teamById } from "../data"
import { PixelButton } from "../ui/components/PixelButton"
import { FocusNav } from "../ui/FocusNav"
import { THEME } from "../ui/theme/Theme"
import type { DuelOutcome, DuelSceneData } from "./DuelScene"
import type { CupMatchOutcome, MatchSceneData } from "./MatchScene"
import { MenuBackdrop } from "./MenuBackdrop"
import { FONT } from "../ui/theme/Typography"

export type CupView = "grupos" | "rodada" | "chave"

export interface CupSceneData {
  /** A COPA match just played (from the match scene). */
  outcome?: CupMatchOutcome
  /** A rhythm duel just decided (from the duel scene). */
  duel?: DuelOutcome
  view?: CupView
}

const STAGE_LABEL: Record<CupMatch["stage"], string> = { group: "GRUPOS", semi: "SEMIFINAL", final: "FINAL" }

/** Short label of a round for the results view. */
export function roundLabel(round: number): string {
  return round <= 3 ? `RODADA ${round}` : round === 4 ? "SEMIFINAIS" : "FINAL"
}

/** How a knockout match was decided, in a few letters (empty for a plain result). */
export function decisionTag(m: CupMatch): string {
  const d = m.decision
  if (!d?.extraTime) return ""
  if (d.goldenGoal) return "GOL DE OURO"
  if (d.duel) return `DUELO ${d.duel.hits[0]}-${d.duel.hits[1]}`
  return "PRORROGAÇÃO"
}

/**
 * COPA hub: group tables, the results of the last round, the bracket, and the way on (next match,
 * its rhythm duel, or the champion). Records the outcome of a match or duel that just ended and
 * saves the cup at once, so the player can leave at any point and come back.
 */
export class CupScene extends Phaser.Scene {
  private backdrop!: MenuBackdrop
  private d: CupSceneData = {}
  private view: CupView = "grupos"
  private content!: Phaser.GameObjects.Container
  private tabs: PixelButton[] = []
  private confirmAt = 0

  constructor() {
    super("Cup")
  }

  init(data: CupSceneData): void {
    this.d = data ?? {}
    this.tabs = []
    this.confirmAt = 0
  }

  create(): void {
    const svc = services(this)
    let cup = svc.cup.cup
    if (!cup) {
      this.scene.start("TeamSelect", { mode: "cup" })
      return
    }
    let fresh = false
    // a match just played: level knockout → its duel; otherwise the result goes in
    const o = this.d.outcome
    if (o && cup.matches.some((m) => m.id === o.matchId && !m.score)) {
      const m = cup.matches.find((x) => x.id === o.matchId)!
      if (m.stage !== "group" && o.score[0] === o.score[1]) {
        cup.pendingDuel = { matchId: m.id, score: o.score }
        svc.cup.save(cup)
        this.startDuel(cup)
        return
      }
      cup = recordPlayerResult(cup, m.id, { score: o.score, decision: m.stage !== "group" ? { extraTime: o.extraTime, goldenGoal: o.goldenGoal } : undefined })
      fresh = true
    }
    const du = this.d.duel
    if (du && cup.pendingDuel?.matchId === du.matchId) {
      const p = cup.pendingDuel
      cup.pendingDuel = undefined
      cup = recordPlayerResult(cup, p.matchId, { score: p.score, decision: { extraTime: true, goldenGoal: false, duel: { hits: du.hits, rounds: du.rounds, byPrecision: du.byPrecision } }, winnerSide: du.winnerSide })
      fresh = true
    }
    if (fresh) svc.cup.save(cup)
    this.view = this.d.view ?? (fresh ? "rodada" : cup.stage === "group" ? "grupos" : "chave")
    this.build(cup)
  }

  private get P(): boolean {
    return this.backdrop.portrait
  }

  private build(cup: CupState): void {
    const svc = services(this)
    this.backdrop = new MenuBackdrop(this)
    const P = this.P
    const w = viewW(this)
    const h = viewH(this)
    const cx = Math.round(w / 2)
    const ui = this.add.container(0, 0).setDepth(100)
    const hit = metrics(this).hit
    const panel = this.add.graphics()
    const panelW = Math.min(w - 8, P ? 262 : 560)
    fillBox(panel, cx - panelW / 2, 4, panelW, h - 8, MA.color.base, 0.94)
    ui.add(panel)
    ui.add(this.add.bitmapText(cx, P ? 22 : 16, FONT.display, "COPA", P ? 20 : 18).setOrigin(0.5, 0.5).setTint(MA.color.primary))
    const me = teamById(cup.team)
    const status = cup.stage === "done" ? "ENCERRADA" : cup.eliminated ? "ELIMINADO" : STAGE_LABEL[cup.stage]
    ui.add(this.add.bitmapText(cx, P ? 40 : 29, FONT.label, `${me.name}  ${DIFFICULTIES[cup.difficulty].label}  ${cup.duration / 60} MIN  ${status}`, 8).setOrigin(0.5, 0.5).setAlpha(0.85))
    // view tabs
    const tabY = P ? 60 : 52
    const tabW = P ? 78 : 90
    const views: [CupView, string][] = [
      ["grupos", "GRUPOS"],
      ["rodada", "RODADA"],
      ["chave", "CHAVE"],
    ]
    views.forEach(([v, label], i) => {
      const b = new PixelButton(this, cx + (i - 1) * (tabW + 6), tabY, { skin: "modern", width: tabW, height: Math.max(hit, 18), label, color: v === this.view ? THEME.panelLight : THEME.panel, fontSize: 11, onClick: () => this.show(v, cup) })
      this.tabs.push(b)
      ui.add(b)
    })
    this.content = this.add.container(0, 0)
    ui.add(this.content)
    this.paint(cup)
    // the way on
    const next = nextPlayerMatch(cup)
    const nextY = P ? h - 62 : 222
    let line = ""
    if (cup.pendingDuel) line = "EMPATE NA PRORROGAÇÃO: DUELO DE RITMO"
    else if (next) {
      const opp = teamById(next.home === cup.team ? next.away : next.home)
      line = `PRÓXIMO: ${me.short} X ${opp.short}  ${next.stage === "group" ? roundLabel(next.round) : STAGE_LABEL[next.stage]}`
    } else if (cup.stage === "done") line = cup.champion === cup.team ? "VOCÊ É CAMPEÃO!" : `CAMPEÃO: ${teamById(cup.champion).name}`
    ui.add(this.add.bitmapText(cx, nextY, FONT.label, line, 8).setOrigin(0.5, 0.5).setTint(MA.color.primary))
    const by = P ? h - 34 : 248
    const go = cup.pendingDuel ? "DUELO" : next ? "JOGAR" : "CAMPEÃO"
    ui.add(new PixelButton(this, P ? cx - 90 : cx - 150, by, { skin: "modern", width: P ? 70 : 90, height: Math.max(hit, 22), label: "MENU", color: THEME.panel, onClick: () => this.scene.start("MainMenu") }))
    const abandon = new PixelButton(this, P ? cx - 8 : cx - 30, by, {
      skin: "modern",
      width: P ? 86 : 110,
      height: Math.max(hit, 22),
      label: "ABANDONAR",
      color: THEME.panel,
      fontSize: 11,
      onClick: () => {
        const now = performance.now()
        if (now - this.confirmAt < 3000) {
          svc.cup.close("abandoned")
          this.scene.start("MainMenu")
          return
        }
        this.confirmAt = now
        abandon.setLabel("CONFIRMA?")
        this.time.delayedCall(3000, () => abandon.active && abandon.setLabel("ABANDONAR"))
      },
    })
    if (cup.stage !== "done") ui.add(abandon)
    else abandon.destroy()
    ui.add(new PixelButton(this, P ? cx + 82 : cx + 110, by, { skin: "modern", width: P ? 80 : 120, height: Math.max(hit, 24), label: go, color: THEME.yellow, textColor: THEME.ink, onClick: () => this.proceed(cup) }))
    new FocusNav(this, () => this.scene.start("MainMenu"))
  }

  private show(v: CupView, cup: CupState): void {
    services(this).audio.play("ui_click")
    this.view = v
    this.tabs.forEach((b, i) => b.setColor(["grupos", "rodada", "chave"][i] === v ? THEME.panelLight : THEME.panel))
    this.paint(cup)
  }

  private paint(cup: CupState): void {
    this.content.removeAll(true)
    if (this.view === "grupos") this.paintGroups(cup)
    else if (this.view === "rodada") this.paintRound(cup)
    else this.paintBracket(cup)
  }

  private crest(id: string, x: number, y: number, s = 0.6): Phaser.GameObjects.Image {
    return this.add.image(x, y, "ui", teamById(id).crest).setScale(s)
  }

  private paintGroups(cup: CupState): void {
    const P = this.P
    const cx = Math.round(viewW(this) / 2)
    const tw = P ? 244 : Math.min(262, Math.floor((viewW(this) - 36) / 2))
    const at = P
      ? [
          { x: cx - tw / 2, y: 80 },
          { x: cx - tw / 2, y: 80 + 122 },
        ]
      : [
          { x: cx - tw - 6, y: 73 },
          { x: cx + 6, y: 73 },
        ]
    cup.groups.forEach((_, g) => {
      const { x, y } = at[g]
      const c = this.content
      const bg = this.add.graphics()
      fillBox(bg, x, y, tw, 112, MA.color.surface, 0.85)
      c.add(bg)
      c.add(this.add.bitmapText(x + 8, y + 10, FONT.label, `GRUPO ${GROUP_NAMES[g]}`, 8).setOrigin(0, 0.5).setTint(MA.color.primary))
      const cols = [
        ["J", tw - 112],
        ["SG", tw - 80],
        ["GP", tw - 50],
        ["PTS", tw - 18],
      ] as const
      for (const [label, dx] of cols) c.add(this.add.bitmapText(x + dx, y + 10, FONT.label, label, 8).setOrigin(0.5, 0.5).setAlpha(0.7))
      groupTable(cup, g).forEach((r, i) => {
        const ry = y + 30 + i * 20
        const mine = r.team === cup.team
        const qualified = i < 2
        if (mine) {
          const hl = this.add.graphics()
          hl.fillStyle(THEME.yellow, 0.18).fillRect(x + 3, ry - 9, tw - 6, 18)
          c.add(hl)
        }
        const tint = mine ? THEME.yellow : THEME.white
        c.add(this.add.bitmapText(x + 10, ry, FONT.display, String(i + 1), 11).setOrigin(0.5, 0.5).setTint(qualified ? THEME.green : THEME.dim))
        c.add(this.crest(r.team, x + 26, ry))
        c.add(this.add.bitmapText(x + 38, ry, FONT.label, teamById(r.team).short, 11).setOrigin(0, 0.5).setTint(tint))
        const vals = [r.played, r.gd > 0 ? `+${r.gd}` : r.gd, r.gf, r.points]
        cols.forEach(([, dx], k) => c.add(this.add.bitmapText(x + dx, ry, FONT.display, String(vals[k]), 11).setOrigin(0.5, 0.5).setTint(k === 3 ? THEME.yellow : tint)))
      })
    })
  }

  private matchRow(m: CupMatch, cup: CupState, x: number, y: number, wRow: number): void {
    const c = this.content
    const mid = x + wRow / 2
    const mine = m.home === cup.team || m.away === cup.team
    const tint = mine ? THEME.yellow : THEME.white
    c.add(this.crest(m.home, x + 10, y))
    c.add(this.add.bitmapText(x + 22, y, FONT.label, teamById(m.home).short, 11).setOrigin(0, 0.5).setTint(m.winner === m.home ? THEME.yellow : tint))
    c.add(this.add.bitmapText(mid, y, FONT.display, m.score ? `${m.score[0]} - ${m.score[1]}` : "X", 11).setOrigin(0.5, 0.5).setTint(tint))
    c.add(this.add.bitmapText(x + wRow - 22, y, FONT.label, teamById(m.away).short, 11).setOrigin(1, 0.5).setTint(m.winner === m.away ? THEME.yellow : tint))
    c.add(this.crest(m.away, x + wRow - 10, y))
    const tag = decisionTag(m)
    if (tag) c.add(this.add.bitmapText(mid, y + 11, FONT.label, tag, 8).setOrigin(0.5, 0.5).setTint(MA.color.primary).setAlpha(0.9))
  }

  private paintRound(cup: CupState): void {
    const P = this.P
    const cx = Math.round(viewW(this) / 2)
    const round = cup.lastRound || 1
    const list = roundMatches(cup, round)
    const y0 = P ? 86 : 77
    const c = this.content
    c.add(this.add.bitmapText(cx, y0, FONT.display, roundLabel(round), 11).setOrigin(0.5, 0.5).setTint(MA.color.primary))
    if (!cup.lastRound) {
      c.add(this.add.bitmapText(cx, y0 + 30, FONT.label, "NENHUM JOGO AINDA", 8).setOrigin(0.5, 0.5).setAlpha(0.7))
      return
    }
    const rw = P ? 230 : 300
    let y = y0 + 12
    list.forEach((m, i) => {
      if (round <= 3 && m.group !== undefined && (i === 0 || list[i - 1].group !== m.group)) {
        y += P ? 14 : 12
        c.add(this.add.bitmapText(cx, y, FONT.label, `GRUPO ${GROUP_NAMES[m.group]}`, 8).setOrigin(0.5, 0.5).setAlpha(0.6))
      }
      y += P ? 24 : 20
      this.matchRow(m, cup, cx - rw / 2, y, rw)
      if (round > 3) y += 6
    })
  }

  private paintBracket(cup: CupState): void {
    const P = this.P
    const cx = Math.round(viewW(this) / 2)
    const c = this.content
    const semis = cup.matches.filter((m) => m.stage === "semi")
    const fin = cup.matches.find((m) => m.stage === "final")
    const bw = P ? 230 : Math.min(250, Math.floor(viewW(this) / 2 - 24))
    const box = (x: number, y: number, title: string, m: CupMatch | undefined, slots: [string, string]) => {
      const g = this.add.graphics()
      fillBox(g, x, y, bw, 40, MA.color.surface, 0.85)
      c.add(g)
      c.add(this.add.bitmapText(x + 6, y + 7, FONT.label, title, 8).setOrigin(0, 0.5).setTint(MA.color.primary).setAlpha(0.85))
      if (m) this.matchRow(m, cup, x + 4, y + 22, bw - 8)
      else c.add(this.add.bitmapText(x + bw / 2, y + 22, FONT.display, `${slots[0]}  X  ${slots[1]}`, 11).setOrigin(0.5, 0.5).setAlpha(0.6))
    }
    if (P) {
      box(cx - bw / 2, 84, "SEMIFINAL 1", semis[0], ["1A", "2B"])
      box(cx - bw / 2, 134, "SEMIFINAL 2", semis[1], ["1B", "2A"])
      box(cx - bw / 2, 196, "FINAL", fin, ["S1", "S2"])
    } else {
      box(cx - bw - 14, 75, "SEMIFINAL 1", semis[0], ["1A", "2B"])
      box(cx - bw - 14, 130, "SEMIFINAL 2", semis[1], ["1B", "2A"])
      box(cx + 14, 100, "FINAL", fin, ["S1", "S2"])
      const g = this.add.graphics().lineStyle(2, THEME.edge, 0.8)
      g.lineBetween(cx - 14, 90, cx, 90).lineBetween(cx - 14, 150, cx, 150).lineBetween(cx, 90, cx, 150).lineBetween(cx, 120, cx + 14, 120)
      c.add(g)
    }
    if (cup.stage === "done" && cup.champion) {
      const y = P ? 262 : 184
      c.add(this.crest(cup.champion, cx - 40, y, 1))
      c.add(this.add.bitmapText(cx - 26, y, FONT.display, `CAMPEÃO: ${teamById(cup.champion).short}`, 11).setOrigin(0, 0.5).setTint(MA.color.primary))
    }
  }

  private startDuel(cup: CupState): void {
    const p = cup.pendingDuel!
    const m = cup.matches.find((x) => x.id === p.matchId)!
    const data: DuelSceneData = { matchId: m.id, opponent: m.home === cup.team ? m.away : m.home }
    this.scene.start("Duel", data)
  }

  private proceed(cup: CupState): void {
    const svc = services(this)
    svc.audio.play("ui_click")
    if (cup.pendingDuel) return this.startDuel(cup)
    const next = nextPlayerMatch(cup)
    if (next) {
      const data: MatchSceneData = {
        home: cup.team,
        away: next.home === cup.team ? next.away : next.home,
        difficulty: cup.difficulty,
        duration: cup.duration,
        cup: { matchId: next.id, knockout: next.stage !== "group" },
      }
      this.scene.start("Match", data)
      return
    }
    // the cup is over: count it (title included) and show the champion
    const snapshot: CupState = JSON.parse(JSON.stringify(cup))
    svc.cup.close("finished")
    this.scene.start("Champion", { cup: snapshot })
  }

  update(_t: number, delta: number): void {
    this.backdrop?.update(delta)
  }
}
