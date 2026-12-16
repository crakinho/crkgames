import Phaser from "phaser"
import { BEAT_MS } from "../../config/music.config"
import { SPECIAL, type SpecialKind } from "../../config/special.config"
import { FONT } from "../theme/Typography"

const NAVY = 0x0d1430
const GOLD = 0xffc61f
const GOLD_LIGHT = 0xfff2a0

/**
 * The special button, outside the four columns: a round gold plate whose rim is the meter.
 * Charging: navy plate, the rim fills; the name of the move the play allows shows dim under it.
 * Ready: the plate turns gold, pulses with the beat and the name lights up. Cooldown: grey rim.
 */
export class SpecialButton {
  private g: Phaser.GameObjects.Graphics
  private label: Phaser.GameObjects.BitmapText
  private labelShadow: Phaser.GameObjects.BitmapText
  private key: Phaser.GameObjects.BitmapText
  readonly zone: Phaser.GameObjects.Zone
  private x = 0
  private y = 0
  private r = 16
  private flashAt = -1e9
  private rejectAt = -1e9
  private readyAt = -1e9
  private wasReady = false

  constructor(scene: Phaser.Scene, onPress: (ts: number) => void) {
    this.g = scene.add.graphics().setDepth(27)
    this.labelShadow = scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0.5, 0).setTint(NAVY).setDepth(27.5)
    this.label = scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0.5, 0).setDepth(28)
    this.key = scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0.5, 1).setAlpha(0.8).setDepth(28)
    this.zone = scene.add.zone(0, 0, 10, 10).setOrigin(0.5, 0.5).setInteractive()
    this.zone.on("pointerdown", (p: Phaser.Input.Pointer) => onPress(p.event?.timeStamp ?? performance.now()))
  }

  layout(x: number, y: number, r: number, keyLabel: string): void {
    this.x = x
    this.y = y
    this.r = r
    // a generous touch area: the thumb reaches up from the pink button
    const w = r * 2 + 14
    const h = r * 2 + 30
    this.zone.setPosition(x, y + 4).setSize(w, h)
    this.zone.input!.hitArea.setTo(0, 0, w, h)
    this.key.setPosition(x, y - r - 2)
    this.setKeyLabel(keyLabel)
  }

  /** "△" (PlayStation) is drawn as a shape: the pixel fonts have no such glyph. */
  private triangleKey = false

  setKeyLabel(k: string): void {
    this.triangleKey = k === "△"
    this.key.setText(this.triangleKey ? "" : k).setVisible(!!k && !this.triangleKey)
  }

  /** The move started (gold burst). */
  flash(now: number): void {
    this.flashAt = now
  }

  /** A press that did nothing (no energy / no move): a short grey shake. */
  reject(now: number): void {
    this.rejectAt = now
  }

  private sig = ""

  update(now: number, matchMs: number, fill: number, kind: SpecialKind | null, cooling: boolean, reduced: boolean): void {
    const g = this.g
    const ready = fill >= 1 && !cooling && kind !== null
    // static while charging: redraw only when something visible changed (the ready state pulses with the beat)
    const animating = ready || now - this.flashAt < 420 || now - this.rejectAt < 220 || now - this.readyAt < 360 || (ready !== this.wasReady)
    const sig = `${Math.round(fill * 200)}|${kind}|${cooling}|${this.x},${this.y},${this.r}|${this.triangleKey}`
    if (!animating && sig === this.sig) return
    this.sig = animating ? "" : sig
    g.clear()
    if (ready && !this.wasReady) this.readyAt = now
    this.wasReady = ready
    const ph = (((matchMs % BEAT_MS) + BEAT_MS) % BEAT_MS) / BEAT_MS
    const beat = reduced ? 0 : Math.max(0, 1 - ph / 0.2)
    const rj = now - this.rejectAt
    const shake = rj < 220 && !reduced ? Math.round(Math.sin(rj / 20) * 2 * (1 - rj / 220)) : 0
    const x = this.x + shake
    const y = this.y
    const r = this.r * (ready ? 1 + beat * 0.08 : 1)
    // glow when ready
    if (ready) {
      const k = reduced ? 0.25 : 0.18 + beat * 0.22
      g.fillStyle(GOLD, k * 0.5).fillCircle(x, y, r + 7)
      g.fillStyle(GOLD, k).fillCircle(x, y, r + 3.5)
    }
    // plate
    g.fillStyle(NAVY, 1).fillCircle(x, y, r + 1.5)
    g.fillStyle(ready ? 0xc79400 : 0x18244d, 1).fillCircle(x, y + 1, r - 1)
    g.fillStyle(ready ? GOLD : 0x22336b, 1).fillCircle(x, y - 0.5, r - 2.5)
    if (ready) g.fillStyle(0xffffff, 0.45).fillEllipse(x - r * 0.25, y - r * 0.45, r * 0.9, r * 0.35)
    // meter: the rim fills clockwise from the top
    const a0 = -Math.PI / 2
    g.lineStyle(3, NAVY, 1).strokeCircle(x, y, r)
    if (fill > 0 && !ready) {
      g.lineStyle(2.5, cooling ? 0x6d7cab : GOLD, 1).beginPath()
      g.arc(x, y, r, a0, a0 + Math.min(1, fill) * Math.PI * 2, false)
      g.strokePath()
    }
    if (ready) g.lineStyle(2, GOLD_LIGHT, 1).strokeCircle(x, y, r)
    // star
    const sr = r * 0.52
    const pts: { x: number; y: number }[] = []
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5
      const rr = k % 2 ? sr * 0.45 : sr
      pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr })
    }
    g.fillStyle(ready ? NAVY : 0x6d7cab, ready ? 1 : 0.8).fillPoints(pts as Phaser.Math.Vector2[], true)
    // the move just started: a gold ring opens out
    const fk = (now - this.flashAt) / 420
    if (fk < 1) {
      g.lineStyle(3, GOLD_LIGHT, 1 - fk).strokeCircle(x, y, r + 4 + fk * 22)
      g.lineStyle(1.5, 0xffffff, 1 - fk).strokeCircle(x, y, r + 2 + fk * 14)
    }
    // just became ready: one bright pop
    const rk = (now - this.readyAt) / 360
    if (rk < 1 && !reduced) g.lineStyle(2, 0xffffff, 1 - rk).strokeCircle(x, y, r + 2 + rk * 12)
    if (this.triangleKey) {
      const ty = this.y - this.r - 6
      g.lineStyle(1.5, 0xffffff, 0.8).strokeTriangle(this.x, ty - 4, this.x - 4, ty + 3, this.x + 4, ty + 3)
    }
    const txt = kind ? SPECIAL.label[kind] : ""
    if (this.label.text !== txt) {
      this.label.setText(txt)
      this.labelShadow.setText(txt)
    }
    this.label.setPosition(x, y + this.r + 4).setTint(ready ? GOLD_LIGHT : 0x8a95b8).setAlpha(kind ? 1 : 0)
    this.labelShadow.setPosition(x + 1, y + this.r + 5).setAlpha(kind ? 0.9 : 0)
  }
}
