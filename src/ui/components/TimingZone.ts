import Phaser from "phaser"
import { THEME } from "../theme/Theme"

/** The execution zone: two brackets and a center line, pulsing with the last judgement color. */
export class TimingZone {
  private g: Phaser.GameObjects.Graphics
  private pulseColor: number = THEME.white
  private pulseAt = -1e9
  private x = 0
  private y = 0
  private h = 0

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(19)
  }

  layout(x: number, y: number, h: number): void {
    this.x = x
    this.y = y
    this.h = h
  }

  pulse(color: number, now: number): void {
    this.pulseColor = color
    this.pulseAt = now
  }

  update(now: number): void {
    const t = Math.min(1, (now - this.pulseAt) / 220)
    const c = t < 1 ? this.pulseColor : THEME.white
    const g = this.g
    const half = 19 + (t < 1 ? Math.round((1 - t) * 2) : 0)
    g.clear()
    g.fillStyle(THEME.white, 0.1)
    g.fillRect(this.x - half, this.y + 2, half * 2, this.h - 4)
    g.fillStyle(c, 1)
    const l = this.x - half
    const r = this.x + half - 2
    g.fillRect(l, this.y + 1, 2, this.h - 2)
    g.fillRect(r, this.y + 1, 2, this.h - 2)
    g.fillRect(l, this.y + 1, 4, 2)
    g.fillRect(r - 2, this.y + 1, 4, 2)
    g.fillRect(l, this.y + this.h - 3, 4, 2)
    g.fillRect(r - 2, this.y + this.h - 3, 4, 2)
    g.fillStyle(c, 0.5)
    g.fillRect(this.x - 1, this.y + 3, 1, this.h - 6)
  }
}
