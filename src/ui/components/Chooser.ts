import Phaser from "phaser"
import { THEME } from "../theme/Theme"
import { MA, fillBox } from "../modern/ModernTheme"
import { FONT } from "../theme/Typography"

/** Row of mutually exclusive chips (difficulty, duration...). */
export class Chooser<T> extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics
  private texts: Phaser.GameObjects.BitmapText[] = []
  private zones: Phaser.GameObjects.Zone[] = []
  private focused = false

  constructor(scene: Phaser.Scene, x: number, y: number, private options: { label: string; value: T }[], private value: T, private chipW: number, private onChange: (v: T) => void, private modern = false, private chipH = 18) {
    super(scene, x, y)
    this.g = scene.add.graphics()
    this.add(this.g)
    options.forEach((o, i) => {
      const t = scene.add.bitmapText(i * (chipW + 4) + chipW / 2, chipH / 2, FONT.label, o.label, 11).setOrigin(0.5, 0.5)
      const z = scene.add.zone(i * (chipW + 4), 0, chipW, chipH).setOrigin(0, 0).setInteractive({ useHandCursor: true })
      z.on("pointerup", () => {
        this.value = o.value
        this.redraw()
        this.onChange(o.value)
      })
      this.texts.push(t)
      this.zones.push(z)
      this.add([t, z])
    })
    this.setSize(this.spanWidth, chipH)
    this.redraw()
    scene.add.existing(this)
  }

  get spanWidth(): number {
    return this.options.length * (this.chipW + 4) - 4
  }

  setFocus(f: boolean): this {
    this.focused = f
    this.redraw()
    return this
  }

  /** Keyboard / controller: next or previous option. Returns false at the ends. */
  step(d: number): boolean {
    const i = this.options.findIndex((o) => o.value === this.value) + d
    if (i < 0 || i >= this.options.length) return false
    this.value = this.options[i].value
    this.redraw()
    this.onChange(this.value)
    return true
  }

  /** Arcade chips: the chosen one is a glossy yellow plate, the others navy with a neon edge. */
  private redraw(): void {
    const g = this.g
    g.clear()
    this.options.forEach((o, i) => {
      const sel = o.value === this.value
      const x = i * (this.chipW + 4)
      const w = this.chipW
      const h = this.chipH
      if (this.modern) {
        fillBox(g, x, 0, w, h, sel ? MA.color.primary : MA.color.surface, 1)
        this.texts[i].setTint(sel ? MA.color.base : MA.color.text)
        if (sel && this.focused) g.lineStyle(1.25, MA.color.text, 1).strokeRect(x - 1, -1, w + 2, h + 2)
        return
      }
      const c = 2
      // chamfered outline
      g.fillStyle(THEME.ink, 1).fillRect(x + c, 0, w - 2 * c, h).fillRect(x, c, w, h - 2 * c).fillRect(x + 1, 1, w - 2, h - 2)
      if (sel) {
        g.fillStyle(0xc79400, 1).fillRect(x + 2, 2, w - 4, h - 4)
        g.fillStyle(THEME.yellow, 1).fillRect(x + 2, 2, w - 4, h - 6)
        g.fillStyle(0xffe36b, 1).fillRect(x + 4, 3, w - 8, 2)
      } else {
        g.fillStyle(THEME.edge, 0.9).fillRect(x + 2, 2, w - 4, h - 4)
        g.fillStyle(THEME.panel, 1).fillRect(x + 3, 3, w - 6, h - 6)
      }
      this.texts[i].setFont(FONT.label, 11).setTint(sel ? THEME.ink : THEME.white)
      if (sel && this.focused) g.lineStyle(1.5, 0xffffff, 1).strokeRect(x - 2, -2, w + 4, h + 4)
    })
  }
}
