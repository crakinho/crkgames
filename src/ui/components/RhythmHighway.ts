import Phaser from "phaser"
import { BEAT_MS, MUSIC } from "../../config/music.config"
import type { RhythmEngine } from "../../rhythm/RhythmEngine"
import { JUDGEMENT_LABEL, isSuccess, type ActionId, type Judgement, type Lane, type RhythmCommand } from "../../types/commands"
import type { HighwayTrack } from "../layout/HudLayout"
import { THEME } from "../theme/Theme"
import { TOKENS } from "../theme/tokens"
import { FONT } from "../theme/Typography"

/** Perspective strength: notes are slow near the horizon and fast near the receivers. */
export const PERSPECTIVE = 1.6
export const persp = (t: number): number => (t * (1 + PERSPECTIVE)) / (1 + PERSPECTIVE * t)

interface Note {
  img: Phaser.GameObjects.Image
  endAt: number
}

/**
 * Rhythm Highway 2.0 (portrait): an opaque graphite stage below the football window. Four columns
 * converge to a horizon; horizontal pixel notes with their action icon come toward four fixed
 * receivers aligned with the buttons. A note crosses the receiver line exactly at its ideal time;
 * the perfect and acceptable bands drawn on the receivers match the real timing windows.
 */
export class RhythmHighway {
  private bg: Phaser.GameObjects.Graphics
  private fx: Phaser.GameObjects.Graphics
  private icons: Phaser.GameObjects.Image[] = []
  private notes = new Map<number, Note>()
  private pool: Phaser.GameObjects.Image[] = []
  private popup: Phaser.GameObjects.BitmapText
  private tag: Phaser.GameObjects.BitmapText
  private popupAt = -1e9
  private pulse: { color: number; at: number }[] = [0, 1, 2, 3].map(() => ({ color: THEME.white as number, at: -1e9 }))
  private press = [-1e9, -1e9, -1e9, -1e9]
  private t!: HighwayTrack
  private danger = false
  /** Tactical Groove: beat and bar lines travel down the highway with the music. */
  grid = false
  private bgAlpha = 1

  constructor(private readonly scene: Phaser.Scene, private readonly rhythm: RhythmEngine) {
    this.bg = scene.add.graphics().setDepth(5)
    this.fx = scene.add.graphics().setDepth(19)
    for (let i = 0; i < 4; i++) this.icons.push(scene.add.image(0, 0, "ui2", "ic9_pass").setDepth(19.5).setAlpha(0.45))
    this.popup = scene.add.bitmapText(0, 0, FONT.display, "", 11).setOrigin(0.5, 1).setDepth(50).setVisible(false)
    this.tag = scene.add.bitmapText(0, 0, FONT.label, "", 11).setOrigin(0.5, 0.5).setDepth(22)
  }

  private at(p: number, col: number): { x: number; y: number; r: number } {
    const t = this.t
    const half = t.bottomHalf + (t.topHalf - t.bottomHalf) * p
    const r = half / t.bottomHalf
    return { x: t.cx + (t.columns[col] - t.cx) * r, y: t.hitY - (t.hitY - t.topY) * p, r }
  }

  private edge(p: number, side: -1 | 1): Phaser.Geom.Point {
    const t = this.t
    const half = t.bottomHalf + (t.topHalf - t.bottomHalf) * p + 4
    return new Phaser.Geom.Point(t.cx + side * half, t.hitY - (t.hitY - t.topY) * p)
  }

  /** Vertical pixels covered by `ms` around the receiver line (for the window bands). */
  private msToPx(ms: number): number {
    return ((this.t.hitY - this.t.topY) * (1 + PERSPECTIVE) * ms) / this.rhythm.difficulty.leadMs
  }

  layout(t: HighwayTrack, w: number, top: number, bottom: number): void {
    this.t = t
    const g = this.bg
    g.clear()
    // stage: opaque graphite band separating the highway from the football window
    g.fillStyle(TOKENS.color.graphite, 1).fillRect(0, top, w, bottom - top)
    g.fillStyle(TOKENS.color.ink, 1).fillRect(0, top, w, 2)
    g.fillStyle(TOKENS.color.yellow, 1).fillRect(0, top + 2, w, 1)
    // lane surface
    g.fillStyle(TOKENS.color.lane, 1)
    g.fillPoints([this.edge(0, -1), this.edge(0, 1), this.edge(1, 1), this.edge(1, -1)], true)
    // column tints, very subtle
    for (let i = 0; i < 4; i++) {
      const a0 = (t.columns[i] + (i > 0 ? t.columns[i - 1] : t.cx - t.bottomHalf - 4)) / 2
      const a1 = (t.columns[i] + (i < 3 ? t.columns[i + 1] : t.cx + t.bottomHalf + 4)) / 2
      const rTop = t.topHalf / t.bottomHalf
      g.fillStyle(TOKENS.lane[i], 0.07)
      g.fillPoints([new Phaser.Geom.Point(i === 0 ? t.cx - t.bottomHalf - 4 : a0, t.hitY), new Phaser.Geom.Point(i === 3 ? t.cx + t.bottomHalf + 4 : a1, t.hitY), new Phaser.Geom.Point(t.cx + ((i === 3 ? t.bottomHalf + 4 : a1 - t.cx)) * rTop, t.topY), new Phaser.Geom.Point(t.cx + ((i === 0 ? -t.bottomHalf - 4 : a0 - t.cx)) * rTop, t.topY)], true)
    }
    const line = (x0: number, y0: number, x1: number, y1: number, c: number, a: number, lw = 1) => {
      g.lineStyle(lw, c, a)
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.strokePath()
    }
    for (const s of [-1, 1] as const) {
      const a = this.edge(0, s)
      const b = this.edge(1, s)
      line(a.x, a.y, b.x, b.y, TOKENS.color.white, 0.55, 2)
    }
    for (let i = 0; i < 3; i++) {
      const mid = (t.columns[i] + t.columns[i + 1]) / 2
      const r = t.topHalf / t.bottomHalf
      line(mid, t.hitY + 10, t.cx + (mid - t.cx) * r, t.topY, TOKENS.color.white, 0.12)
    }
    for (const q of [0.25, 0.5, 0.75]) {
      const a = this.edge(persp(q), -1)
      const b = this.edge(persp(q), 1)
      line(a.x, a.y, b.x, b.y, TOKENS.color.white, 0.07)
    }
    // horizon
    line(t.cx - t.topHalf - 6, t.topY, t.cx + t.topHalf + 6, t.topY, TOKENS.color.yellow, 0.6, 1)
    this.tag.setPosition(t.cx, top + 9)
  }

  setActions(actions: readonly ActionId[]): void {
    actions.forEach((a, i) => this.icons[i].setFrame(`ic9_${a}`))
  }

  setTag(text: string, color: number, danger: boolean): void {
    if (this.tag.text !== text) this.tag.setText(text)
    this.tag.setTint(color)
    this.danger = danger
  }

  onPress(lane: Lane, now: number): void {
    this.press[lane] = now
  }

  /** Hold completion feedback (tracks without holds ignore it). */
  onHoldEnded(_c: RhythmCommand, _result: string, _now: number): void {}

  judge(j: Judgement, now: number, c?: RhythmCommand): void {
    this.popup.setText(JUDGEMENT_LABEL[j]).setTint(THEME.judgement[j]).setVisible(true)
    this.popupAt = now
    if (c) this.pulse[c.lane] = { color: THEME.judgement[j], at: now }
  }

  next(): RhythmCommand | undefined {
    let best: RhythmCommand | undefined
    for (const c of this.rhythm.queue.items) if (c.state === "pending" && (!best || c.idealMs < best.idealMs)) best = c
    return best
  }

  update(nowMs: number, realNow: number, reducedMotion: boolean): void {
    const t = this.t
    const lead = this.rhythm.difficulty.leadMs
    const seen = new Set<number>()
    let soon = -1
    this.fx.clear()
    for (const c of this.rhythm.queue.items) {
      seen.add(c.id)
      let n = this.notes.get(c.id)
      if (!n) {
        if (c.state !== "pending") continue
        const img = this.pool.pop() ?? this.scene.add.image(0, 0, "ui2", "hn_pass_s").setDepth(20)
        img.setVisible(true).setAlpha(1).clearTint().setScale(1)
        n = { img, endAt: 0 }
        this.notes.set(c.id, n)
      }
      const tt = (c.idealMs - nowMs) / lead
      if (c.state === "pending" && tt < 0.3 && tt > -0.1) soon = c.lane
      this.placeNote(n, c, tt, nowMs, reducedMotion)
      if (n.endAt && nowMs >= n.endAt) this.release(c.id, n)
    }
    for (const [id, n] of this.notes) if (!seen.has(id)) this.release(id, n)
    // receivers: outline in the column color, perfect band (bright) inside the acceptable band
    const g = this.fx
    // the stage dims while nothing is coming and is back to full well before the next note enters
    const busy = this.rhythm.queue.items.some((c) => c.state === "pending" && c.idealMs - nowMs < lead + 600)
    this.bgAlpha += ((busy ? 1 : 0.55) - this.bgAlpha) * 0.12
    this.bg.setAlpha(this.bgAlpha)
    let beatK = 0
    if (this.grid) {
      for (let k = Math.ceil(nowMs / BEAT_MS); k * BEAT_MS <= nowMs + lead; k++) {
        const p = persp((k * BEAT_MS - nowMs) / lead)
        const a = this.edge(p, -1)
        const b = this.edge(p, 1)
        const bar = k % MUSIC.beatsPerBar === 0
        g.lineStyle(bar ? 2 : 1, bar ? TOKENS.color.yellow : TOKENS.color.white, (bar ? 0.3 : 0.12) * this.bgAlpha)
        g.beginPath()
        g.moveTo(a.x + 3, a.y)
        g.lineTo(b.x - 3, b.y)
        g.strokePath()
      }
      const ph = (((nowMs % BEAT_MS) + BEAT_MS) % BEAT_MS) / BEAT_MS
      beatK = reducedMotion ? 0 : Math.max(0, 1 - ph / 0.18)
    }
    const d = this.rhythm.difficulty
    const okPx = Math.max(3, Math.round(this.msToPx(d.maxMs)))
    const perfPx = Math.max(2, Math.round(this.msToPx(d.perfectMs)))
    t.columns.forEach((x, i) => {
      const p = this.pulse[i]
      const k = Math.min(1, (realNow - p.at) / TOKENS.motion.pulseMs)
      const pressed = realNow - this.press[i] < 110
      const col: number = TOKENS.lane[i]
      const half = 26
      // late half of the windows ends at the button top (the buttons sit right under the line)
      const floor = t.hitY + 10
      const band = (px: number) => [t.hitY - px, Math.min(t.hitY + px, floor)] as const
      const [o0, o1] = band(okPx)
      const [p0, p1] = band(perfPx)
      g.fillStyle(col, pressed ? 0.3 : 0.1).fillRect(x - half, o0, half * 2, o1 - o0)
      g.fillStyle(col, pressed ? 0.6 : 0.26).fillRect(x - half, p0, half * 2, p1 - p0)
      g.lineStyle(2, k < 1 ? p.color : col, soon === i || pressed ? 1 : Math.min(1, 0.7 + beatK * 0.3))
      g.strokeRect(x - half, p0, half * 2, p1 - p0)
      if (k < 1 && !reducedMotion) g.fillStyle(p.color, 0.4 * (1 - k)).fillRect(x - half, t.hitY - 9, half * 2, 18)
      this.icons[i].setPosition(x, t.hitY).setTint(col)
    })
    if (this.danger) {
      const blink = reducedMotion || Math.floor(realNow / 220) % 2 === 0
      g.fillStyle(TOKENS.color.danger, blink ? 0.9 : 0.4).fillRect(t.cx - t.topHalf - 6, t.topY - 2, (t.topHalf + 6) * 2, 2)
    }
    const pk = (realNow - this.popupAt) / TOKENS.motion.popupMs
    if (pk >= 1) this.popup.setVisible(false)
    else this.popup.setPosition(t.cx, t.topY + 14 - (reducedMotion ? 0 : Math.round(Math.min(1, pk * 4) * 4))).setAlpha(pk > 0.7 ? 1 - (pk - 0.7) / 0.3 : 1)
  }

  private placeNote(n: Note, c: RhythmCommand, tt: number, now: number, reducedMotion: boolean): void {
    const img = n.img
    if (c.state === "pending") {
      if (tt > 1.02) {
        img.setVisible(false)
        return
      }
      const p = tt >= 0 ? persp(Math.min(1, tt)) : tt * (1 + PERSPECTIVE)
      const pos = this.at(p, c.lane)
      const size = pos.r > 0.82 ? "xl" : pos.r > 0.6 ? "l" : pos.r > 0.4 ? "m" : "s"
      const frame = `hn_${c.action}_${size}`
      if (img.frame.name !== frame) img.setFrame(frame)
      img.setVisible(true).setPosition(Math.round(pos.x), Math.round(pos.y)).setAlpha(tt > 0.88 ? (1.02 - tt) / 0.14 : 1)
      return
    }
    const resolved = c.resolvedMs ?? now
    if (!n.endAt) n.endAt = resolved + (c.state === "cancelled" ? 300 : 240)
    const k = Math.min(1, (now - resolved) / (n.endAt - resolved))
    if (c.state === "cancelled") {
      // neutral cancellation: grey, crossed out, no judgement
      img.setAlpha((1 - k) * 0.7).setTint(0x8a8f99)
      this.fx.lineStyle(1, TOKENS.color.white, (1 - k) * 0.8)
      this.fx.lineBetween(img.x - img.displayWidth / 2, img.y, img.x + img.displayWidth / 2, img.y)
    }
    else if (c.judgement && isSuccess(c.judgement)) img.setScale(reducedMotion ? 1 : 1 + k * 0.3).setAlpha(1 - k).setY(this.t.hitY)
    else img.setAlpha(1 - k).setTint(0x8a8f99)
  }

  private release(id: number, n: Note): void {
    n.img.setVisible(false).setScale(1)
    this.notes.delete(id)
    this.pool.push(n.img)
  }
}
