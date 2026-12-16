import Phaser from "phaser"
import { THEME } from "../theme/Theme"
import { fillOval, fillPill } from "../draw/Shapes"
import { FONT } from "../theme/Typography"
import { BakedGraphics } from "../draw/BakedGraphics"

const hex = (s: string): number => parseInt(s.replace("#", ""), 16)

/** Shared tug-of-war bar: the user's color fills from the left, the opponent's from the right. */
export class MomentumBar {
  private g: Phaser.GameObjects.Graphics
  /** v0.7.0: the bar is baked into a texture when it changes (see BakedGraphics). */
  private baked: BakedGraphics
  private shown = 50
  private x = 0
  private y = 0
  private w = 0
  private left: number
  private right: number
  private lt: Phaser.GameObjects.BitmapText
  private rt: Phaser.GameObjects.BitmapText

  /** Arcade style (Reverse Highway): navy capsule, glossy team-color fills, glowing marker. */
  private glossy = false

  constructor(scene: Phaser.Scene, leftColor: string, rightColor: string, leftLabel: string, rightLabel: string, glossy = false) {
    this.glossy = glossy
    this.baked = new BakedGraphics(scene, glossy ? 30 : 0)
    this.g = this.baked.g
    this.left = hex(leftColor)
    this.right = hex(rightColor)
    this.lt = scene.add.bitmapText(0, 0, FONT.label, leftLabel, 8).setOrigin(1, 0.5)
    this.rt = scene.add.bitmapText(0, 0, FONT.label, rightLabel, 8).setOrigin(0, 0.5)
    if (glossy) {
      this.lt.setVisible(false)
      this.rt.setVisible(false)
    }
  }

  layout(x: number, y: number, w: number): void {
    this.x = x
    this.y = y
    this.w = w
    this.lt.setPosition(x - 3, y + 3)
    this.rt.setPosition(x + w + 3, y + 3)
  }

  private drawnKey = ""

  update(momentum: number, dt: number, now: number): void {
    this.shown += (momentum - this.shown) * Math.min(1, dt * 8)
    // redraw only when something visible changed (rounded shapes are re-triangulated on every redraw)
    const key = `${Math.round(this.shown * 4)}|${this.shown >= 80 && Math.floor(now / 160) % 2 === 0}|${this.x}|${this.y}|${this.w}`
    if (key === this.drawnKey) return
    this.drawnKey = key
    const g = this.g
    const { x, y, w } = this
    const h = 7
    if (this.glossy) {
      this.drawGlossy(now)
      this.baked.bake(x - 4, y - 5, w + 8, h + 12)
      return
    }
    const split = Math.round(x + 1 + ((w - 2) * this.shown) / 100)
    g.clear()
    g.fillStyle(THEME.ink, 1).fillRect(x, y, w, h)
    g.fillStyle(this.left, 1).fillRect(x + 1, y + 1, split - x - 1, h - 2)
    g.fillStyle(this.right, 1).fillRect(split, y + 1, x + w - 1 - split, h - 2)
    g.fillStyle(0x000000, 0.18).fillRect(x + 1, y + h - 3, w - 2, 2)
    // threshold tick for guaranteed goals (80) and center
    g.fillStyle(THEME.ink, 0.6).fillRect(Math.round(x + w * 0.5), y + 1, 1, h - 2)
    g.fillStyle(THEME.white, 0.9).fillRect(Math.round(x + w * 0.8), y - 1, 1, 2)
    const hot = this.shown >= 80
    g.fillStyle(hot && Math.floor(now / 160) % 2 === 0 ? THEME.yellow : THEME.white, 1).fillRect(split - 1, y - 2, 2, h + 4)
    this.baked.bake(x - 4, y - 5, w + 8, h + 12)
  }

  private drawGlossy(now: number): void {
    const g = this.g
    const { x, y, w } = this
    const h = 8
    const split = x + 2 + ((w - 4) * this.shown) / 100
    const lite = (c: number) => {
      const r = (c >> 16) & 255, gg = (c >> 8) & 255, b = c & 255
      return (Math.min(255, r + (255 - r) * 0.45) << 16) | (Math.min(255, gg + (255 - gg) * 0.45) << 8) | Math.min(255, b + (255 - b) * 0.45)
    }
    g.clear()
    fillPill(g.fillStyle(0x0d1430, 1), x - 1, y - 1, w + 2, h + 2)
    fillPill(g.fillStyle(0x18244d, 1), x, y, w, h)
    g.fillGradientStyle(lite(this.left), lite(this.left), this.left, this.left, 1).fillRect(x + 3, y + 1, split - x - 3, h - 2)
    g.fillGradientStyle(lite(this.right), lite(this.right), this.right, this.right, 1).fillRect(split, y + 1, x + w - 3 - split, h - 2)
    fillOval(g.fillStyle(this.left, 1), x + 4, y + h / 2, h - 2, h - 2)
    fillOval(g.fillStyle(this.right, 1), x + w - 4, y + h / 2, h - 2, h - 2)
    g.fillStyle(0xffffff, 0.35).fillRect(x + 4, y + 1.5, w - 8, 1)
    // guaranteed-goal threshold and the marker
    g.fillStyle(0xffffff, 0.9).fillRect(x + w * 0.8, y - 2, 1, 2)
    const hot = this.shown >= 80 && Math.floor(now / 160) % 2 === 0
    g.fillStyle(hot ? 0xffe36b : 0xffffff, 0.35).fillRect(split - 3, y - 2, 6, h + 4).fillRect(split - 2, y - 3, 4, h + 6)
    g.fillStyle(hot ? 0xffe36b : 0xffffff, 1).fillRect(split - 1.5, y - 2, 3, h + 4)
  }
}
