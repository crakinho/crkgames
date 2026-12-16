import Phaser from "phaser"
import { THEME } from "../theme/Theme"
import { FONT } from "../theme/Typography"
import { keepNativeText } from "../theme/TextLayer"

/** Combo milestones (Arcade Rush): growing celebrations at x5, x10, x15 and x20 (and every 10 after). */
export const COMBO_MILESTONES: { at: number; label: string; color: number; grow: number }[] = [
  { at: 5, label: "ESQUENTANDO", color: 0xffe36b, grow: 0.7 },
  { at: 10, label: "NO RITMO", color: 0xffb020, grow: 0.9 },
  { at: 15, label: "INCENDIADO", color: 0xff6a3d, grow: 1.1 },
  { at: 20, label: "LENDÁRIO", color: 0xff3f8f, grow: 1.3 },
]

export function milestoneFor(combo: number): (typeof COMBO_MILESTONES)[number] | null {
  const m = COMBO_MILESTONES.find((x) => x.at === combo)
  if (m) return m
  return combo > 20 && combo % 10 === 0 ? COMBO_MILESTONES[3] : null
}

/** "COMBO 12" with a punch scale on every increase. */
export class ComboCounter {
  /** Called once per milestone (the HUD shows the word). */
  onMilestone: ((m: (typeof COMBO_MILESTONES)[number], combo: number) => void) | null = null
  private grow = 0.5
  private label: Phaser.GameObjects.BitmapText
  private value: Phaser.GameObjects.BitmapText
  private shown = -1
  private bumpAt = -1e9

  /** Arcade style (Reverse Highway): "COMBO" over a big gold "x12" with a navy outline. */
  private outline: Phaser.GameObjects.BitmapText[] = []
  private glossy = false
  private compact = false

  constructor(scene: Phaser.Scene, glossy = false, compact = false) {
    this.glossy = glossy
    this.label = scene.add.bitmapText(0, 0, glossy ? FONT.display : FONT.label, "COMBO", glossy ? 11 : 8).setOrigin(0, 0.5).setTint(THEME.white)
    this.value = scene.add.bitmapText(0, 0, FONT.display, "0", glossy && !compact ? 22 : 11).setOrigin(0, 0.5)
    if (glossy) {
      this.label.setTint(0xfff2a0, 0xfff2a0, 0xffb020, 0xffb020).setDepth(31)
      for (let i = 0; i < 4; i++) this.outline.push(scene.add.bitmapText(0, 0, FONT.display, "0", compact ? 11 : 22).setOrigin(0, 0.5).setTint(0x0d1430).setDepth(30))
      this.compact = compact
      this.value.setTint(0xfff6b0, 0xfff6b0, 0xff9a1f, 0xff9a1f).setDepth(31)
    }
    keepNativeText(this.label, this.value, ...this.outline)
  }

  layout(x: number, y: number): void {
    if (this.glossy && this.compact) {
      this.label.setPosition(x, y)
      this.value.setPosition(x + 44, y)
      return
    }
    if (this.glossy) {
      this.label.setPosition(x + 2, y - 2)
      this.value.setPosition(x, y + 14)
      return
    }
    this.label.setPosition(x, y)
    this.value.setPosition(x + 24, y)
  }

  update(combo: number, now: number): void {
    if (combo !== this.shown) {
      const m = combo > this.shown ? milestoneFor(combo) : null
      if (combo > this.shown) {
        this.bumpAt = now
        // milestones grow more, but never enough to cover the first receiver for long
        this.grow = m ? Math.min(0.55, 0.25 + m.grow * 0.25) : 0.3
      }
      if (m) this.onMilestone?.(m, combo)
      this.shown = combo
      this.value.setText(this.glossy ? `x${combo}` : String(combo))
      for (const o of this.outline) o.setText(`x${combo}`)
      if (!this.glossy) this.value.setTint(combo >= 20 ? THEME.yellow : combo >= 10 ? THEME.green : THEME.white)
    }
    const t = Math.min(1, (now - this.bumpAt) / (this.grow > 0.35 ? 320 : 160))
    // three digits: a little smaller, so "x100" still fits left of the receivers
    const base = this.glossy && !this.compact && combo >= 100 ? 0.8 : 1
    const sc = base * (1 + (1 - t) * this.grow)
    if (this.glossy) {
      // the counter warms up with the combo: gold, orange, red, pink
      const lv = [...COMBO_MILESTONES].reverse().find((x) => combo >= x.at)
      if (lv) this.value.setTint(0xffffff, 0xffffff, lv.color, lv.color)
      else this.value.setTint(0xfff6b0, 0xfff6b0, 0xff9a1f, 0xff9a1f)
    }
    this.value.setScale(sc)
    const vis = combo > 0
    this.value.setAlpha(vis ? 1 : 0.4)
    this.label.setAlpha(vis ? 1 : 0.4)
    if (this.glossy) {
      this.value.setVisible(vis)
      this.label.setVisible(vis)
      // thin navy edge (one device pixel) + a slightly deeper drop: contrast without a heavy outline
      const off = [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 1]]
      this.outline.forEach((o, i) => o.setVisible(vis).setScale(sc).setPosition(this.value.x + off[i][0], this.value.y + off[i][1]))
    }
  }
}
