import { BEAT_MS, MUSIC } from "../../config/music.config"
import Phaser from "phaser"
import type { RhythmEngine } from "../../rhythm/RhythmEngine"
import { JUDGEMENT_LABEL, type Judgement, type RhythmCommand } from "../../types/commands"
import { THEME } from "../theme/Theme"
import { REVERSE } from "../../config/reverse.config"
import { HitParticles } from "./HitParticles"
import { RhythmNote } from "./RhythmNote"
import { TimingZone } from "./TimingZone"
import { FONT } from "../theme/Typography"

interface Popup {
  text: Phaser.GameObjects.BitmapText
  until: number
  start: number
}

/**
 * Horizontal anticipation lane: notes slide right-to-left toward the zone. Position comes from
 * the remaining time to the ideal moment (never from frame counts). Notes are pooled.
 */
export class RhythmTrack {
  private bg: Phaser.GameObjects.Graphics
  private zone: TimingZone
  private pool: RhythmNote[] = []
  private active = new Map<number, RhythmNote>()
  private popup: Popup
  private x = 0
  private y = 0
  private w = 0
  private h = 0
  zoneX = 0
  /** Tactical Groove: moving beat and bar ticks. */
  grid = false
  private beats: Phaser.GameObjects.Graphics
  /** Hold tails, chord bars and hit particles (redrawn every frame). */
  private fx: Phaser.GameObjects.Graphics
  private readonly hits = new HitParticles()
  private held = [false, false, false, false]
  private lastReal = 0
  private reduced = false
  /** Rhythm Playbook: a thin tick and the phrase name moving with the phrase's first beat. */
  private marks: { at: number; text: Phaser.GameObjects.BitmapText }[] = []

  constructor(private readonly scene: Phaser.Scene, private readonly rhythm: RhythmEngine, private readonly arcade = false) {
    this.bg = scene.add.graphics()
    this.beats = scene.add.graphics().setDepth(1)
    this.fx = scene.add.graphics().setDepth(19.5)
    this.zone = new TimingZone(scene)
    const text = scene.add.bitmapText(0, 0, FONT.display, "", 11).setOrigin(0.5, 1).setDepth(50).setVisible(false)
    this.popup = { text, until: 0, start: 0 }
  }

  layout(x: number, y: number, w: number, h: number, zoneX: number): void {
    this.x = x
    this.y = y
    this.w = w
    this.h = h
    this.zoneX = zoneX
    const g = this.bg
    g.clear()
    g.fillStyle(THEME.ink, 0.72)
    g.fillRect(x, y, w, h)
    g.fillStyle(THEME.white, 0.08)
    g.fillRect(x, y + 1, w, 1)
    g.fillRect(x, y + h - 2, w, 1)
    // faint static ticks (classic mode); the groove draws moving beat ticks instead
    g.fillStyle(THEME.white, this.grid ? 0 : 0.12)
    for (const k of [0.25, 0.5, 0.75]) g.fillRect(Math.round(zoneX + (x + w - 10 - zoneX) * k), y + 3, 1, h - 6)
    this.zone.layout(zoneX, y, h)
  }

  /** A phrase starts at match time atMs: its name travels toward the timing zone on that beat. */
  phrase(name: string, atMs: number): void {
    const free = this.marks.find((m) => !m.text.visible)
    const text = free?.text ?? this.scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0, 0).setDepth(19.6)
    text.setText(name).setVisible(false)
    if (free) free.at = atMs
    else this.marks.push({ at: atMs, text })
  }

  private drawMarks(nowMs: number, lead: number, span: number): void {
    for (const m of this.marks) {
      const tt = (m.at - nowMs) / lead
      if (tt < 0 || tt > 1) {
        if (tt < 0) m.text.setVisible(false)
        continue
      }
      // fades before the timing zone: the targets stay clean
      const a = Math.min(1, tt / 0.2) * Math.min(1, (1 - tt) / 0.08)
      const x = Math.round(this.zoneX + tt * span)
      this.fx.fillStyle(THEME.white, 0.25 * a).fillRect(x, this.y + 2, 1, this.h - 4)
      // past the note head that sits on the tick
      m.text.setVisible(a > 0.05).setAlpha(0.75 * a).setPosition(x + 15, this.y + 2)
    }
  }

  /** 0.10: a phrase was played clean: its name flashes gold by the timing zone. */
  seal(name: string, mastered: boolean): void {
    const txt = (this.sealText ??= this.scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0, 1).setDepth(19.7))
    this.scene.tweens.killTweensOf(txt)
    txt.setText(mastered ? `DOMINADA: ${name}` : name).setTint(THEME.yellow).setPosition(this.zoneX + 18, this.y - 1).setAlpha(1).setScale(mastered ? 1.2 : 1).setVisible(true)
    this.scene.tweens.add({ targets: txt, alpha: 0, delay: mastered ? 1100 : 380, duration: 420, onComplete: () => txt.setVisible(false) })
  }
  private sealText?: Phaser.GameObjects.BitmapText

  private take(): RhythmNote {
    return this.pool.pop() ?? new RhythmNote(this.scene, this.arcade)
  }

  private laneColor(l: number): number {
    return REVERSE.lanes[l] ?? THEME.white
  }

  /** A hold finished: sparks when kept to the end, a dull puff when released early (same as the vertical track). */
  onHoldEnded(c: RhythmCommand, result: string, now: number): void {
    if (result === "system") return
    this.hits.spawn(result === "complete" ? "holdDone" : "holdBroken", now, this.zoneX, this.y + this.h / 2, this.h * 0.55, this.laneColor(c.lane), REVERSE.laneLight[c.lane], this.zoneX, this.reduced)
  }

  /** Receptor state: the zone lights in the color of the pressed column. */
  onPress(lane: number, now: number): void {
    this.held[lane] = true
    this.zone.pulse(this.laneColor(lane), now)
  }

  onRelease(lane: number): void {
    this.held[lane] = false
  }

  /** Shows the judgement word over the zone, with the same per-result effect as the vertical track. */
  judge(j: Judgement, now: number, c?: RhythmCommand): void {
    const p = this.popup
    p.text.setText(JUDGEMENT_LABEL[j]).setTint(THEME.judgement[j]).setVisible(true)
    p.start = now
    p.until = now + 520
    this.zone.pulse(THEME.judgement[j], now)
    if (!c) return
    const kind = j === "perfect" || j === "great" || j === "good" ? j : j === "miss" ? "miss" : "error"
    const cy = this.y + this.h / 2
    const chord = c.kind === "chord" && c.lane2 !== undefined
    const dy = chord ? RhythmNote.CHORD_DY : 0
    this.hits.spawn(kind, now, this.zoneX, cy - dy, this.h * 0.55, this.laneColor(c.lane), REVERSE.laneLight[c.lane], this.zoneX, this.reduced)
    if (chord && (kind === "perfect" || kind === "great" || kind === "good")) {
      this.hits.spawn(kind, now, this.zoneX, cy + dy, this.h * 0.55, this.laneColor(c.lane2!), REVERSE.laneLight[c.lane2!], this.zoneX, this.reduced)
      this.hits.spawn("chord", now, this.zoneX - 1, cy - dy, 2, 0xffffff, 0xffffff, this.zoneX + 1, this.reduced)
    }
  }

  update(nowMs: number, realNow: number, reducedMotion = false): void {
    const lead = this.rhythm.difficulty.leadMs
    const span = this.x + this.w - 10 - this.zoneX
    const seen = new Set<number>()
    this.reduced = reducedMotion
    const fx = this.fx
    fx.clear()
    const cy = this.y + this.h / 2
    const xAt = (t: number) => this.zoneX + ((t - nowMs) / lead) * span
    const right = this.x + this.w - 2
    this.drawMarks(nowMs, lead, span)
    // hold tails first (under the gems): a neon bar from the head to the tail that drains while held
    for (const c of this.rhythm.queue.items) {
      if (c.kind !== "hold" || !c.holdMs || c.state === "cancelled") continue
      const tailT = c.idealMs + c.holdMs
      if (nowMs > tailT + 120) continue
      if (c.state === "judged" && !c.holding && c.holdResult !== undefined) continue
      const head = c.holding ? this.zoneX : Math.max(this.zoneX, xAt(c.idealMs))
      const tail = Math.min(right, xAt(tailT))
      if (tail <= head + 1 || head > right) continue
      const col = this.laneColor(c.lane)
      const lit = !!c.holding
      fx.fillStyle(col, lit ? 0.45 : 0.3).fillRect(head, cy - 5, tail - head, 10)
      fx.fillStyle(col, 1).fillRect(head, cy - 3, tail - head, 6)
      fx.fillStyle(0xffffff, lit ? 0.9 : 0.45).fillRect(head, cy - 1, tail - head, 2)
      fx.fillStyle(REVERSE.laneLight[c.lane], 1).fillRect(Math.round(tail) - 2, cy - 5, 2, 10)
    }
    // receptor: the zone glows in the color of a held column (hold being kept or finger down)
    for (let l = 0; l < 4; l++) if (this.held[l]) fx.fillStyle(this.laneColor(l), 0.22).fillRect(this.zoneX - 18, this.y + 2, 36, this.h - 4)
    for (const c of this.rhythm.queue.items) {
      seen.add(c.id)
      let n = this.active.get(c.id)
      if (!n) {
        if (c.state !== "pending") continue
        n = this.take()
        n.bind(c)
        this.active.set(c.id, n)
      }
      const x = c.holding ? this.zoneX : this.zoneX + ((c.idealMs - nowMs) / lead) * span
      n.place(Math.round(Math.max(this.x + 2, Math.min(this.x + this.w + 10, x))), cy, c, nowMs, x > this.x + this.w - 2)
      // chord: a white bar joins the two gems (one press of each thumb)
      if (c.kind === "chord" && c.state === "pending" && x <= right) fx.fillStyle(0xffffff, 0.9).fillRect(Math.round(x) - 1, cy - RhythmNote.CHORD_DY, 2, RhythmNote.CHORD_DY * 2)
      if (n.done(nowMs)) this.release(c.id, n)
    }
    for (const [id, n] of this.active) if (!seen.has(id)) this.release(id, n)
    const bg = this.beats
    bg.clear()
    if (this.grid) {
      for (let k = Math.ceil(nowMs / BEAT_MS); k * BEAT_MS <= nowMs + lead * 1.05; k++) {
        const bx = Math.round(this.zoneX + ((k * BEAT_MS - nowMs) / lead) * span)
        const bar = k % MUSIC.beatsPerBar === 0
        bg.fillStyle(bar ? THEME.yellow : THEME.white, bar ? 0.35 : 0.14).fillRect(bx, this.y + 3, bar ? 2 : 1, this.h - 6)
      }
    }
    this.zone.update(realNow)
    this.hits.draw(fx, realNow, this.lastReal ? realNow - this.lastReal : 16)
    this.lastReal = realNow
    const p = this.popup
    if (p.text.visible) {
      const t = (realNow - p.start) / (p.until - p.start)
      if (t >= 1) p.text.setVisible(false)
      else p.text.setPosition(this.zoneX, this.y - 2 - Math.round(Math.min(1, t * 4) * 4)).setAlpha(t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1)
    }
  }

  /** Command closest to the zone (for button highlight / marker). */
  next(): RhythmCommand | undefined {
    let best: RhythmCommand | undefined
    for (const c of this.rhythm.queue.items) if (c.state === "pending" && (!best || c.idealMs < best.idealMs)) best = c
    return best
  }

  private release(id: number, n: RhythmNote): void {
    n.hide()
    this.active.delete(id)
    this.pool.push(n)
  }
}
