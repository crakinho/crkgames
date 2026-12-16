import Phaser from "phaser"
import { THEME, darken, lighten } from "../theme/Theme"
import { MA, ctaPoints, fillBox } from "../modern/ModernTheme"
import { FONT } from "../theme/Typography"

/** Theme colors → arcade colors (same palette as the Reverse Highway HUD). */
const ARCADE: Record<number, number> = {
  [THEME.panel]: 0x22325e,
  [THEME.yellow]: 0xffd029,
  [THEME.green]: 0x20d065,
  [THEME.red]: 0xff3f8f,
  [THEME.blue]: 0x2f7dff,
  [THEME.graphite]: 0x18244d,
}

export interface PixelButtonOptions {
  width: number
  height: number
  label: string
  color?: number
  textColor?: number
  fontSize?: number
  skin?: "modern"
  onClick: () => void
}

/** Menu button: pixel panel, bitmap label, press feedback, keyboard focus highlight. */
export class PixelButton extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics
  private text: Phaser.GameObjects.BitmapText
  private focused = false
  private down = false

  constructor(scene: Phaser.Scene, x: number, y: number, private opts: PixelButtonOptions) {
    super(scene, x, y)
    this.g = scene.add.graphics()
    const dark = opts.textColor !== undefined && opts.textColor === THEME.ink
    this.text = scene.add.bitmapText(0, 0, opts.skin === "modern" ? FONT.label : FONT.display, opts.label, opts.fontSize ?? 11).setOrigin(0.5, 0.5)
    this.text.setTint(dark ? 0x101a35 : (opts.textColor ?? THEME.white))
    this.add([this.g, this.text])
    this.setSize(opts.width, opts.height)
    this.setInteractive({ useHandCursor: true })
    this.on("pointerdown", () => {
      this.down = true
      this.redraw()
    })
    this.on("pointerout", () => {
      this.down = false
      this.redraw()
    })
    this.on("pointerup", () => {
      if (!this.down) return
      this.down = false
      this.redraw()
      opts.onClick()
    })
    this.redraw()
    scene.add.existing(this)
  }

  setLabel(s: string): this {
    this.text.setText(s)
    return this
  }

  setColor(c: number): this {
    this.opts.color = c
    this.redraw()
    return this
  }

  /** The main action of its screen (first focus for keyboard and controller). */
  get primary(): boolean {
    return this.opts.color === THEME.yellow
  }

  setFocus(f: boolean): this {
    this.focused = f
    this.redraw()
    return this
  }

  private redraw(): void {
    const { width: w, height: h } = this.opts
    if (this.opts.skin === "modern") {
      const { g } = this
      const primary = this.primary
      const color = primary ? MA.color.primary : MA.color.surface
      const alpha = this.down ? 0.78 : this.focused ? 1 : 0.92
      g.clear()
      if (primary) g.fillStyle(color, alpha).fillPoints(ctaPoints(-w / 2, -h / 2, w, h), true)
      else fillBox(g, -w / 2, -h / 2, w, h, color, alpha)
      if (!primary && this.opts.color === THEME.panelLight) g.fillStyle(MA.color.primary, 1).fillRect(-w / 2 + 2, h / 2 - 2, w - 4, 1.5)
      if (this.focused) g.lineStyle(1.25, MA.color.text, 1).strokeRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2)
      this.text.setTint(primary ? MA.color.base : MA.color.text)
      return
    }
    // arcade skin shared with the match HUD: chamfered plate, deep lip, gloss, navy outline
    const c = ARCADE[this.opts.color ?? THEME.panel] ?? this.opts.color ?? ARCADE[THEME.panel]
    const g = this.g
    g.clear()
    const off = this.down ? 1.5 : 0
    const lip = this.down ? 1 : 2.5
    const k = Math.min(4, h / 4)
    const plate = (x: number, y: number, ww: number, hh: number, kk: number) => {
      const v = [x + kk, y, x + ww - kk, y, x + ww, y + kk, x + ww, y + hh - kk, x + ww - kk, y + hh, x + kk, y + hh, x, y + hh - kk, x, y + kk]
      const pts: { x: number; y: number }[] = []
      for (let i = 0; i < v.length; i += 2) pts.push({ x: v[i], y: v[i + 1] })
      return pts as unknown as Phaser.Math.Vector2[]
    }
    const x0 = -w / 2
    const y0 = -h / 2
    // hard drop shadow under the plate (tactile depth), then the navy outline
    if (!this.down) g.fillStyle(0x060b1c, 0.55).fillPoints(plate(x0 + 1, y0 + 2, w, h, k), true)
    g.fillStyle(0x101a35, 1).fillPoints(plate(x0 - 1, y0 - 1 + off, w + 2, h + 2 - off, k + 1), true)
    g.fillStyle(darken(c, 0.55), 1).fillPoints(plate(x0, y0 + off, w, h - off, k), true)
    const face = this.focused ? lighten(c, 0.12) : c
    g.fillStyle(face, 1).fillPoints(plate(x0, y0 + off, w, h - off - lip, k), true)
    const lum = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11
    if (lum < 80) {
      // navy plate: neon edge as the in-game plates, no grey gloss band
      g.lineStyle(1, THEME.edge, 0.95).strokePoints(plate(x0 + 0.5, y0 + off + 0.5, w - 1, h - off - lip - 1, k), true)
      g.fillStyle(0x7fb0ff, 0.5).fillRect(x0 + k + 1, y0 + off + 2, w - k * 2 - 2, 1)
    } else {
      g.fillStyle(lighten(c, 0.35), 1).fillRect(x0 + k, y0 + off + 1, w - k * 2, Math.max(1, (h - lip) * 0.3))
      g.fillStyle(0xffffff, 0.55).fillRect(x0 + k + 2, y0 + off + 1, w - k * 2 - 4, 1)
    }
    if (this.focused) {
      g.lineStyle(1.5, 0xffffff, 0.9).strokePoints(plate(x0 - 2.5, y0 - 2.5 + off, w + 5, h + 5 - off, k + 2), true)
    }
    this.text.setY(off - lip / 2)
  }
}
