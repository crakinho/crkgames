import { BAND_LABEL, type ShotBand } from "../../match/ShotOpportunity"
import Phaser from "phaser"
import type { HudLayout, ReverseTrack } from "../layout/HudLayout"
import type { MatchSession } from "../../match/MatchSession"
import { SHOT, type ShotPrecision } from "../../config/shot.config"
import { windowsFor } from "../../rhythm/TimingEvaluator"
import { ACTION_LANE, JUDGEMENT_LABEL, type Judgement, type RhythmCommand } from "../../types/commands"
import { FONT } from "../theme/Typography"

const NAVY = 0x0d1430
const LABEL: Record<ShotPrecision | "cancelado", string> = { perfeito: "PERFEITO!", excelente: "EXCELENTE", bom: "BOM", regular: "REGULAR", impreciso: "IMPRECISO", cancelado: "" }
const COLOR: Record<ShotPrecision | "cancelado", number> = { perfeito: 0xffd23f, excelente: 0x7cf29a, bom: 0x5fc9ff, regular: 0xc9d3e6, impreciso: 0xff5a5a, cancelado: 0xffffff }
const J_COLOR: Record<Judgement, number> = { perfect: 0xffd23f, great: 0x7cf29a, good: 0x5fc9ff, miss: 0xff9a5a, wrong: 0xff5a5a, fail: 0xff5a5a }
const SAVE_RED = 0xff3b4f
/** How long the confirmed marker stays frozen on the bar before the grading fades. */
const FREEZE_MS = 260
const RESULT_MS = 950

interface Band {
  x: number
  y: number
  w: number
  h: number
}

/**
 * v0.4 precision bars, in their own band right above the receivers (never on the state chip):
 * - Perfect Shot: MIRA (outline) while the CHUTE note is on the way, then the bar; a marker crosses
 *   it on the music and meets the middle of the zone on a beat. The rules live in ShotBar /
 *   MatchDirector: this only draws them.
 * - Perfect Save: the goalkeeper's critical DEFESA note (a real CPU chance in open play) is drawn
 *   as the same bar. It is still that note: RhythmEngine judges the DEFESA press at its idealMs
 *   with its own windows; the bar's zones are those windows and the marker is the note's clock.
 *   When it would clash with other notes the classic note stays (no bar).
 */
/** v0.5: opportunity band colours (MIRA). */
const BAND_COLOR: Record<ShotBand, number> = { dificil: 0xff8a5c, favoravel: 0xffffff, clara: 0x7dff9a }

export class ShotBarView {
  private g: Phaser.GameObjects.Graphics
  private title: Phaser.GameObjects.BitmapText
  private hint: Phaser.GameObjects.BitmapText
  private word: Phaser.GameObjects.BitmapText
  private t!: ReverseTrack
  private L!: HudLayout
  private result: { tier: ShotPrecision | "cancelado"; at: number; frac: number } | null = null
  /** Last bar drawn (kept for the result flash). */
  private last: { openAt: number; centerMs: number; halfMs: number } | null = null
  /** Perfect Save: the critical note drawn as a bar (its id), and its result once judged. */
  private save: { id: number; idealMs: number; spanMs: number; scale: number } | null = null
  private saveResult: { j: Judgement; at: number; frac: number } | null = null
  private unsub: (() => void)[] = []
  /** Button name of each column for the device in use (A / ESQ / RT / TOQUE). */
  keys: string[] = ["A", "S", "ESQ", "DIR"]
  /** Id of the note the track must not draw (the bar stands in for it), -1 for none. */
  hideId = -1
  /** A bar or MIRA is on screen: the HUD keeps non-essential warnings off. */
  active = false

  constructor(scene: Phaser.Scene, private readonly s: MatchSession) {
    this.g = scene.add.graphics().setDepth(52)
    this.title = scene.add.bitmapText(0, 0, FONT.display, "", 11).setOrigin(0, 1).setDepth(53).setVisible(false)
    this.hint = scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(1, 1).setDepth(53).setVisible(false)
    this.word = scene.add.bitmapText(0, 0, FONT.display, "", 11).setOrigin(0.5, 1).setDepth(53).setVisible(false)
    this.unsub.push(
      s.bus.on("SHOT_BAR_RESOLVED", ({ tier, offsetMs }) => {
        const L = this.last
        const frac = L && offsetMs !== null ? this.frac(L.centerMs + offsetMs, L) : 1
        this.result = { tier, at: performance.now(), frac }
      }),
      s.bus.on("COMMAND_EVALUATED", ({ judgement, command }) => {
        const sv = this.save
        if (!sv || command.id !== sv.id) return
        // the real judgement of the DEFESA note: the marker freezes where the press fell
        const d = command.deltaMs ?? sv.spanMs
        this.saveResult = { j: judgement, at: performance.now(), frac: this.saveFrac(sv.idealMs + d, sv) }
      }),
    )
  }

  layout(t: ReverseTrack, L?: HudLayout): void {
    this.t = t
    if (L) this.L = L
  }

  destroy(): void {
    this.unsub.forEach((u) => u())
    this.unsub = []
  }

  /** The band: centred between the outer receivers, 76 % of their span, right above them. */
  private box(): Band {
    const t = this.t
    const w = Math.round(t.hitHalf * 2 * 0.76)
    const h = Math.max(9, Math.min(12, Math.round(t.hitHalf * 0.06)))
    const cy = this.L?.zones ? this.L.zones.barY : t.hitY - 44
    return { x: Math.round(t.cx - w / 2), y: Math.round(cy - h / 2), w, h }
  }

  /** Where on the bar (0..1) a match time falls: openAt on the left, the beat in the middle. */
  private frac(tMs: number, b: { openAt: number; centerMs: number }): number {
    const span = Math.max(1, b.centerMs - b.openAt)
    return Math.max(0, Math.min(1, 0.5 + ((tMs - b.centerMs) / span) * 0.5))
  }

  private saveFrac(tMs: number, sv: { idealMs: number; spanMs: number }): number {
    return Math.max(0, Math.min(1, 0.5 + ((tMs - sv.idealMs) / sv.spanMs) * 0.5))
  }

  private hide(): void {
    this.title.setVisible(false)
    this.hint.setVisible(false)
    this.word.setVisible(false)
  }

  /** v0.5: cached shot opportunity of the CHUTE note on the way (refreshed 5×/s). */
  private opp: { id: number; at: number; text: string; color: number } | null = null

  /** Title on the left above the bar, button hint on the right: never over the marker's path. */
  private heads(b: Band, title: string, color: number, hint: string, alpha = 1): void {
    this.title.setText(title).setTint(color).setScale(0.8).setAlpha(alpha).setPosition(b.x, b.y - 11).setVisible(true)
    this.hint.setText(hint).setTint(0xc9d3e6).setAlpha(alpha).setPosition(b.x + b.w, b.y - 12).setVisible(!!hint)
  }

  update(nowMs: number, real: number, reducedMotion: boolean): void {
    const g = this.g.clear()
    this.hide()
    this.hideId = -1
    this.active = false
    if (!this.t) return
    const b = this.box()
    if (SHOT.enabled && this.drawShot(g, b, nowMs, real, reducedMotion)) {
      this.active = true
      return
    }
    if (this.drawSave(g, b, nowMs, real, reducedMotion)) this.active = true
  }

  // ------------------------------------------------------------------ Perfect Shot
  private drawShot(g: Phaser.GameObjects.Graphics, b: Band, nowMs: number, real: number, reducedMotion: boolean): boolean {
    const { x, y, w, h } = b
    const key = this.keys[ACTION_LANE.shot] ?? ""
    const bar = this.s.state.shotBar
    if (bar) {
      this.last = bar
      this.result = null
      this.drawZones(g, b, (k) => [this.frac(bar.centerMs - bar.halfMs * k, bar), this.frac(bar.centerMs + bar.halfMs * k, bar)], 1)
      this.marker(g, b, this.frac(nowMs, bar), 0xffffff)
      this.heads(b, "CHUTE PERFEITO", 0xffd23f, key)
      return true
    }
    // result: the marker stays frozen where the confirm fell, then the precision word
    if (this.result && this.last) {
      const age = real - this.result.at
      if (age > RESULT_MS) this.result = null
      else {
        if (this.result.tier === "cancelado") return false
        const L = this.last
        const a = reducedMotion ? 1 : Math.min(1, (RESULT_MS - age) / 300)
        this.drawZones(g, b, (k) => [this.frac(L.centerMs - L.halfMs * k, L), this.frac(L.centerMs + L.halfMs * k, L)], a * 0.85)
        const col = COLOR[this.result.tier]
        this.marker(g, b, this.result.frac, age < FREEZE_MS ? 0xffffff : col, a)
        if (age >= FREEZE_MS || reducedMotion) {
          const pop = reducedMotion ? 1 : 1 + Math.max(0, 1 - (age - FREEZE_MS) / 160) * 0.3
          this.word.setText(LABEL[this.result.tier]).setTint(col).setScale(pop).setAlpha(a).setPosition(x + w / 2, y - 11).setVisible(true)
        } else this.heads(b, "CHUTE PERFEITO", 0xffd23f, "", a)
        return true
      }
    }
    // MIRA: a CHUTE note of ours is on the way (open play): the band's outline and the button
    const lead = this.s.rhythm.difficulty.leadMs
    const shot = this.s.rhythm.queue.items.find((c) => c.state === "pending" && !c.voided && c.action === "shot" && c.context === "ATTACK" && c.idealMs - nowMs < lead)
    if (shot && this.s.state.phase === "play" && !this.s.state.setPiece) {
      // v0.5: the opportunity as it stands (the same evaluation decides the shot): band + one reason
      if (!this.opp || this.opp.id !== shot.id || real - this.opp.at > 200) {
        const o = this.s.director.shotPreview(shot.planId)
        this.opp = { id: shot.id, at: real, text: o ? BAND_LABEL[o.band] + (o.reason ? " · " + o.reason : "") : "MIRA", color: o ? BAND_COLOR[o.band] : 0xffffff }
      }
      const a = 0.35 + 0.4 * Math.max(0, 1 - (shot.idealMs - nowMs) / lead)
      g.fillStyle(NAVY, 0.55 * a).fillRect(x - 2, y - 2, w + 4, h + 4)
      g.lineStyle(1, 0xffffff, a).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
      // centre notch: where the marker will have to stop
      g.fillStyle(0xffd23f, a).fillTriangle(x + w / 2 - 4, y - 4, x + w / 2 + 4, y - 4, x + w / 2, y + 1)
      this.heads(b, this.opp.text, this.opp.color, key, Math.min(1, a + 0.2))
      return true
    }
    return false
  }

  // ------------------------------------------------------------------ Perfect Save
  /** The critical DEFESA note that may be drawn as a bar, or null (classic note). */
  private saveCandidate(nowMs: number): RhythmCommand | null {
    const st = this.s.state
    if (st.phase !== "play" || st.setPiece || st.shotBar) return null
    const lead = this.s.rhythm.difficulty.leadMs
    const items = this.s.rhythm.queue.items
    const c = items.find((x) => x.state === "pending" && x.context === "CRITICAL_SAVE" && x.action === "save" && (x.kind === undefined || x.kind === "tap") && x.idealMs - nowMs < lead * 1.05)
    if (!c) return null
    // any other note close to it keeps the classic critical save (no clash, no hidden note)
    const w = windowsFor(this.s.rhythm.difficulty, c.windowScale)
    const clash = items.some((x) => x !== c && x.state === "pending" && Math.abs(x.idealMs - c.idealMs) < Math.max(lead * 0.45, w.earlyMiss * 1.5))
    return clash ? null : c
  }

  private drawSave(g: Phaser.GameObjects.Graphics, b: Band, nowMs: number, real: number, reducedMotion: boolean): boolean {
    const { x, y, w, h } = b
    const lead = this.s.rhythm.difficulty.leadMs
    const key = this.keys[ACTION_LANE.save] ?? ""
    // the judged result first (freeze, then the real judgement in its colour)
    if (this.saveResult && this.save) {
      const age = real - this.saveResult.at
      if (age > RESULT_MS) {
        this.saveResult = null
        this.save = null
      } else {
        const sv = this.save
        const a = reducedMotion ? 1 : Math.min(1, (RESULT_MS - age) / 300)
        const W = windowsFor(this.s.rhythm.difficulty, sv.scale)
        this.drawSaveZones(g, b, sv, W, a * 0.85)
        const col = J_COLOR[this.saveResult.j]
        this.marker(g, b, this.saveResult.frac, age < FREEZE_MS ? 0xffffff : col, a)
        if (age >= FREEZE_MS || reducedMotion) this.word.setText(JUDGEMENT_LABEL[this.saveResult.j]).setTint(col).setScale(0.9).setAlpha(a).setPosition(x + w / 2, y - 11).setVisible(true)
        else this.heads(b, "DEFESA DE PRECISÃO", SAVE_RED, "", a)
        return true
      }
    }
    const c = this.saveCandidate(nowMs)
    if (!c) {
      // the plan was cancelled (or a clash appeared): the bar just goes, no penalty
      this.save = null
      return false
    }
    const W = windowsFor(this.s.rhythm.difficulty, c.windowScale)
    // the bar spans the note's last approach; its outer edges reach just past the BOM window
    const spanMs = Math.max(W.max * 2.2, lead * 0.7)
    if (!this.save || this.save.id !== c.id) this.save = { id: c.id, idealMs: c.idealMs, spanMs, scale: c.windowScale }
    const sv = this.save
    sv.idealMs = c.idealMs
    this.hideId = c.id
    const toGo = c.idealMs - nowMs
    if (toGo > spanMs) {
      // danger first: the empty bar blinks red before the marker enters (the chance is coming)
      const on = reducedMotion || Math.floor(real / 160) % 2 === 0
      g.fillStyle(NAVY, 0.7).fillRect(x - 2, y - 2, w + 4, h + 4)
      g.lineStyle(1, SAVE_RED, on ? 1 : 0.45).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
      g.fillStyle(0xffffff, 0.8).fillTriangle(x + w / 2 - 4, y - 4, x + w / 2 + 4, y - 4, x + w / 2, y + 1)
      this.heads(b, "PERIGO!", SAVE_RED, key, on ? 1 : 0.7)
      return true
    }
    this.drawSaveZones(g, b, sv, W, 1)
    this.marker(g, b, this.saveFrac(nowMs, sv), 0xffffff)
    this.heads(b, "DEFESA DE PRECISÃO", SAVE_RED, key)
    return true
  }

  /** The note's real windows on the bar: BOM, ÓTIMO, PERFEITO (centre). */
  private drawSaveZones(g: Phaser.GameObjects.Graphics, b: Band, sv: { idealMs: number; spanMs: number }, W: { perfect: number; great: number; max: number }, alpha: number): void {
    const f = (ms: number): [number, number] => [this.saveFrac(sv.idealMs - ms, sv), this.saveFrac(sv.idealMs + ms, sv)]
    this.drawBands(g, b, [
      [f(W.max), 0x2f8fd0, 0],
      [f(W.great), 0x3fbf6a, 1],
      [f(W.perfect), 0xffd23f, 2],
    ], alpha, SAVE_RED)
  }

  /** Perfect Shot zones from the ShotBar tiers. */
  private drawZones(g: Phaser.GameObjects.Graphics, b: Band, at: (k: number) => [number, number], alpha: number): void {
    const T = SHOT.tiers
    this.drawBands(g, b, [
      [at(T.regular), 0x51607f, 0],
      [at(T.bom), 0x2f8fd0, 0],
      [at(T.excelente), 0x3fbf6a, 1],
      [at(T.perfeito), 0xffd23f, 2],
    ], alpha, 0xffffff)
  }

  /**
   * Track + nested zones. Better zones are also taller (shape, not only colour) and the ideal
   * centre carries two notches above and below.
   */
  private drawBands(g: Phaser.GameObjects.Graphics, b: Band, bands: [[number, number], number, number][], alpha: number, frame: number): void {
    const { x, y, w, h } = b
    g.fillStyle(NAVY, 0.92 * alpha).fillRect(x - 3, y - 3, w + 6, h + 6)
    g.fillStyle(0x22336b, alpha).fillRect(x, y, w, h)
    for (const [[a, z], c, grow] of bands) g.fillStyle(c, alpha).fillRect(Math.round(x + a * w), y - grow, Math.max(2, Math.round((z - a) * w)), h + grow * 2)
    g.lineStyle(1, frame, 0.7 * alpha).strokeRect(x - 0.5, y - 0.5, w + 1, h + 1)
    const cx = Math.round(x + w / 2)
    g.fillStyle(0xffffff, alpha)
    g.fillTriangle(cx - 4, y - 7, cx + 4, y - 7, cx, y - 3)
    g.fillTriangle(cx - 4, y + h + 7, cx + 4, y + h + 7, cx, y + h + 3)
  }

  /** Contrasting marker: a navy-edged white post with a pointer on top. */
  private marker(g: Phaser.GameObjects.Graphics, b: Band, frac: number, color: number, alpha = 1): void {
    const mx = Math.round(b.x + frac * b.w)
    g.fillStyle(NAVY, alpha).fillRect(mx - 3, b.y - 5, 7, b.h + 10)
    g.fillStyle(color, alpha).fillRect(mx - 1, b.y - 4, 3, b.h + 8)
    g.fillStyle(NAVY, alpha).fillTriangle(mx - 5, b.y - 10, mx + 5, b.y - 10, mx, b.y - 4)
    g.fillStyle(color, alpha).fillTriangle(mx - 3, b.y - 9, mx + 3, b.y - 9, mx, b.y - 5)
  }
}
