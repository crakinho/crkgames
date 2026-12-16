import Phaser from "phaser"
import { textAboveDimmer } from "../theme/TextLayer"
import { FONT } from "../theme/Typography"
import { handledKeys } from "../FocusNav"
import { MA, ctaPoints, fillBox, type Metrics } from "./ModernTheme"

type Role = keyof typeof FONT

/** One line of text in a Modern Arcade role. */
export function maText(scene: Phaser.Scene, x: number, y: number, role: Role, size: number, text: string, color: number = MA.color.text): Phaser.GameObjects.BitmapText {
  return scene.add.bitmapText(Math.round(x), Math.round(y), FONT[role], text, size).setTint(color)
}

/** Shrinks a single line until it fits `maxW` (down to 70% of its size). */
export function fitText(t: Phaser.GameObjects.BitmapText, maxW: number): Phaser.GameObjects.BitmapText {
  const base = t.fontSize
  while (t.width > maxW && t.fontSize > base * 0.7) t.setFontSize(t.fontSize - 0.5)
  return t
}

/** Small monochrome icons drawn with plain shapes (no illustration assets). */
export type IconName = "cup" | "target" | "bars" | "sliders" | "help" | "back" | "play" | "restart" | "exit"

export function drawIcon(g: Phaser.GameObjects.Graphics, name: IconName, cx: number, cy: number, s: number, color: number): void {
  const u = s / 10
  g.fillStyle(color, 1)
  g.lineStyle(Math.max(1, u), color, 1)
  switch (name) {
    case "cup":
      g.fillRect(cx - 3 * u, cy - 4 * u, 6 * u, 4 * u)
      g.fillRect(cx - 2 * u, cy, 4 * u, u)
      g.fillRect(cx - 0.5 * u, cy + u, u, 2 * u)
      g.fillRect(cx - 2.5 * u, cy + 3 * u, 5 * u, u)
      g.strokeRect(cx - 5 * u, cy - 3.5 * u, 2 * u, 2 * u)
      g.strokeRect(cx + 3 * u, cy - 3.5 * u, 2 * u, 2 * u)
      break
    case "target":
      g.strokeCircle(cx, cy, 4.5 * u)
      g.strokeCircle(cx, cy, 2.2 * u)
      g.fillCircle(cx, cy, 0.8 * u)
      break
    case "bars":
      g.fillRect(cx - 4.5 * u, cy, 2.2 * u, 4.5 * u)
      g.fillRect(cx - 1.1 * u, cy - 2.5 * u, 2.2 * u, 7 * u)
      g.fillRect(cx + 2.3 * u, cy - 4.5 * u, 2.2 * u, 9 * u)
      break
    case "sliders":
      for (const [dy, kx] of [[-3, 1.5], [0, -2], [3, 2.5]] as const) {
        g.fillRect(cx - 4.5 * u, cy + dy * u - 0.4 * u, 9 * u, 0.8 * u)
        g.fillRect(cx + kx * u - u, cy + dy * u - 1.3 * u, 2 * u, 2.6 * u)
      }
      break
    case "help":
      g.strokeCircle(cx, cy, 4.5 * u)
      g.fillRect(cx - 0.6 * u, cy + 1.6 * u, 1.2 * u, 1.2 * u)
      g.fillRect(cx - 0.6 * u, cy - 0.6 * u, 1.2 * u, 1.6 * u)
      g.fillRect(cx - 1.8 * u, cy - 2.8 * u, 3.6 * u, 1.1 * u)
      g.fillRect(cx + 1.2 * u, cy - 2.2 * u, 1.1 * u, 2 * u)
      break
    case "back":
      g.fillTriangle(cx - 4 * u, cy, cx, cy - 3.5 * u, cx, cy + 3.5 * u)
      g.fillRect(cx, cy - u, 4 * u, 2 * u)
      break
    case "play":
      g.fillTriangle(cx - 3 * u, cy - 4 * u, cx - 3 * u, cy + 4 * u, cx + 4 * u, cy)
      break
    case "restart":
      g.beginPath()
      g.arc(cx, cy, 4 * u, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(240), false)
      g.strokePath()
      g.fillTriangle(cx + 2 * u, cy - 5.5 * u, cx + 4.5 * u, cy - 2 * u, cx + 0.5 * u, cy - 2 * u)
      break
    case "exit":
      g.strokeRect(cx - 4.5 * u, cy - 4.5 * u, 5 * u, 9 * u)
      g.fillRect(cx - u, cy - 0.6 * u, 5 * u, 1.2 * u)
      g.fillTriangle(cx + 5 * u, cy, cx + 2.5 * u, cy - 2.5 * u, cx + 2.5 * u, cy + 2.5 * u)
      break
  }
}

/**
 * Base of every focusable control of the Modern Arcade screens: a container laid out from its
 * top-left corner, with hover, pressed, focus and disabled states and a hit zone of at least
 * the touch size. Keyboard and controller reach it through `MAFocus`.
 */
export abstract class MAControl extends Phaser.GameObjects.Container {
  readonly isMAControl = true
  protected g: Phaser.GameObjects.Graphics
  protected zone: Phaser.GameObjects.Zone
  focused = false
  protected hovered = false
  protected pressed = false
  disabled = false
  /** Main action of its screen: the first focus. */
  primary = false

  constructor(scene: Phaser.Scene, x: number, y: number, readonly w: number, readonly h: number) {
    super(scene, Math.round(x), Math.round(y))
    this.g = scene.add.graphics()
    this.zone = scene.add.zone(0, 0, w, h).setOrigin(0, 0)
    this.add([this.g, this.zone])
    this.zone.setInteractive({ useHandCursor: true })
    this.zone.on("pointerover", () => {
      this.hovered = true
      this.redraw()
    })
    this.zone.on("pointerout", () => {
      this.hovered = this.pressed = false
      this.redraw()
    })
    this.zone.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (this.disabled) return
      this.pressed = true
      this.redraw()
      this.onPointerDown(p)
    })
    this.zone.on("pointermove", (p: Phaser.Input.Pointer) => this.pressed && this.onPointerMove(p))
    this.zone.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (!this.pressed) return
      this.pressed = false
      this.redraw()
      if (!this.disabled) {
        this.emit("ma-tap", this)
        this.onPointerUp(p)
      }
    })
    scene.add.existing(this)
  }

  protected onPointerDown(_p: Phaser.Input.Pointer): void {}
  protected onPointerMove(_p: Phaser.Input.Pointer): void {}
  protected onPointerUp(_p: Phaser.Input.Pointer): void {
    this.activate()
  }

  /** Enter / A / tap. */
  abstract activate(): void
  /** Left / right on the control; false when it does not take them (focus moves instead). */
  step(_d: number): boolean {
    return false
  }

  setFocus(f: boolean): this {
    this.focused = f
    this.redraw()
    return this
  }

  setDisabled(d: boolean): this {
    this.disabled = d
    this.setAlpha(d ? MA.alpha.disabled : 1)
    this.redraw()
    return this
  }

  abstract redraw(): void

  /** Centre in screen (logical) coordinates, for the spatial navigation. */
  center(): { x: number; y: number } {
    const m = this.getWorldTransformMatrix()
    return { x: m.tx + this.w / 2, y: m.ty + this.h / 2 }
  }

  protected ring(lw: number): void {
    if (this.focused) this.g.lineStyle(lw, MA.color.primary, 1).strokeRect(-lw, -lw, this.w + lw * 2, this.h + lw * 2)
  }
}

export interface ButtonOpts {
  /** cta: yellow plate. row: navigation line with icon and arrow. danger: row in the alert tone. back: small header action (its icon is the back arrow unless one is given). */
  kind: "cta" | "row" | "danger" | "back"
  label: string
  icon?: IconName
  /** Text on the right of a row (a value or a state). */
  value?: string
  /** Second line under the label (rows). */
  sub?: string
  arrow?: boolean
  onClick: () => void
}

/** CTA, navigation rows and header actions. */
export class MAButton extends MAControl {
  private label: Phaser.GameObjects.BitmapText
  private valueText: Phaser.GameObjects.BitmapText | null = null
  private sub: Phaser.GameObjects.BitmapText | null = null
  private icon: Phaser.GameObjects.Graphics | null = null

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, private readonly m: Metrics, private opts: ButtonOpts) {
    super(scene, x, y, w, h)
    const cta = opts.kind === "cta"
    this.primary = cta
    const size = cta ? m.size.cta : opts.kind === "back" ? m.size.label : m.size.body

    const ix = opts.kind === "back" ? m.px(10) + size * 1.2 : opts.icon ? m.px(cta ? 16 : 12) + size * 1.15 + m.px(12) : cta ? m.px(16) : m.px(6)
    this.label = maText(scene, ix, h / 2, "label", size, opts.label).setOrigin(0, 0.5)
    if (opts.sub) {
      this.label.setY(h / 2 - size * 0.45)
      this.sub = maText(scene, ix, h / 2 + size * 0.55, "body", m.size.small, opts.sub, MA.color.muted).setOrigin(0, 0.5)
      this.add(this.sub)
    }
    this.add(this.label)
    if (opts.icon && opts.kind !== "back") {
      this.icon = scene.add.graphics()
      this.add(this.icon)
    }
    if (opts.value !== undefined) {
      this.valueText = maText(scene, w - (opts.arrow === false ? m.px(6) : m.px(6) + size * 1.2), h / 2, "label", m.size.label, opts.value, MA.color.muted).setOrigin(1, 0.5)
      this.add(this.valueText)
    }
    const room = w - ix - (this.valueText ? this.valueText.width + m.px(24) : m.px(28))
    fitText(this.label, room)
    this.redraw()
  }

  setLabel(s: string): this {
    this.label.setText(s)
    return this
  }

  setValue(s: string): this {
    this.valueText?.setText(s)
    return this
  }

  activate(): void {
    if (!this.disabled) this.opts.onClick()
  }

  redraw(): void {
    const { g, w, h, m } = this
    const k = this.opts.kind
    g.clear()
    const lw = Math.max(1, m.px(2))
    const txtColor = k === "cta" ? MA.color.base : k === "danger" ? MA.color.danger : this.focused && k !== "back" ? MA.color.primary : MA.color.text
    if (k === "cta") {
      const c = this.pressed ? 0xd9b935 : this.hovered || this.focused ? 0xf8de6e : MA.color.primary
      g.fillStyle(c, 1).fillPoints(ctaPoints(0, this.pressed ? 1 : 0, w, h - (this.pressed ? 1 : 0)), true)
      // a hairline under the plate (no glow)
      if (this.focused) g.lineStyle(lw, MA.color.text, 1).strokePoints(ctaPoints(-lw * 1.5, -lw * 1.5, w + lw * 3, h + lw * 3), true)
      // the arrow of the action, right aligned
      const s = m.size.cta * 0.42
      g.fillStyle(MA.color.base, 1).fillTriangle(w - m.px(16) - s, h / 2 - s, w - m.px(16) - s, h / 2 + s, w - m.px(16), h / 2)
    } else if (k === "back") {
      if (this.hovered || this.pressed) fillBox(g, 0, 0, w, h, MA.color.line, this.pressed ? MA.alpha.pressed : MA.alpha.hover)
      drawIcon(g, this.opts.icon ?? "back", m.px(6) + m.size.label * 0.5, h / 2, m.size.label * (this.opts.icon ? 1.1 : 0.9), this.opts.icon ? MA.color.muted : MA.color.text)
      this.ring(lw)
    } else {
      if (this.hovered || this.pressed || this.focused) g.fillStyle(MA.color.line, this.pressed ? MA.alpha.pressed : MA.alpha.hover).fillRect(0, 0, w, h)
      // low-opacity separator
      g.fillStyle(MA.color.line, MA.alpha.line).fillRect(0, h - 1, w, 1)
      if (this.focused) g.fillStyle(MA.color.primary, 1).fillRect(0, 0, Math.max(2, m.px(3)), h)
      if (this.opts.arrow !== false) {
        const s = m.size.body * 0.3
        const ax = w - m.px(8)
        g.lineStyle(Math.max(1, m.px(2)), txtColor, 0.9).lineBetween(ax - s, h / 2 - s, ax, h / 2).lineBetween(ax, h / 2, ax - s, h / 2 + s)
      }
    }
    if (this.icon && this.opts.icon) {
      this.icon.clear()
      drawIcon(this.icon, this.opts.icon, (k === "cta" ? m.px(16) : m.px(12)) + m.size.body * 0.6, h / 2, m.size.body * 1.05, k === "cta" ? MA.color.base : k === "danger" ? MA.color.danger : MA.color.muted)
    }
    this.label.setTint(txtColor)
  }
}

/** Mutually exclusive options in one strip (difficulty, duration, quality...). Left/right change it. */
export class MASegment<T> extends MAControl {
  private texts: Phaser.GameObjects.BitmapText[] = []

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, private readonly m: Metrics, private readonly options: { label: string; value: T }[], private value: T, private readonly onChange: (v: T) => void) {
    super(scene, x, y, w, h)
    const cw = this.cellW()
    options.forEach((o, i) => {
      const t = maText(scene, i * (cw + this.gap()) + cw / 2, h / 2, "label", m.size.label, o.label).setOrigin(0.5, 0.5)
      fitText(t, cw - m.px(6))
      this.texts.push(t)
      this.add(t)
    })
    this.redraw()
  }

  private gap(): number {
    return Math.max(1, this.m.px(3))
  }

  private cellW(): number {
    return (this.w - this.gap() * (this.options.length - 1)) / this.options.length
  }

  get current(): T {
    return this.value
  }

  protected onPointerUp(p: Phaser.Input.Pointer): void {
    const lx = this.scene.cameras.main.getWorldPoint(p.x, p.y).x - this.getWorldTransformMatrix().tx
    const i = Math.max(0, Math.min(this.options.length - 1, Math.floor(lx / (this.cellW() + this.gap()))))
    this.pick(i)
  }

  private pick(i: number): void {
    const o = this.options[i]
    if (!o || o.value === this.value) return
    this.value = o.value
    this.redraw()
    this.onChange(o.value)
  }

  activate(): void {
    // Enter moves to the next option, wrapping (left / right step without wrapping)
    const i = this.options.findIndex((o) => o.value === this.value)
    this.pick((i + 1) % this.options.length)
  }

  step(d: number): boolean {
    const i = this.options.findIndex((o) => o.value === this.value) + d
    if (i < 0 || i >= this.options.length) return false
    this.pick(i)
    return true
  }

  redraw(): void {
    const { g, h, m } = this
    g.clear()
    const cw = this.cellW()
    this.options.forEach((o, i) => {
      const x = i * (cw + this.gap())
      const sel = o.value === this.value
      if (!sel) fillBox(g, x, 0, cw, h, MA.color.base, 0.6)
      fillBox(g, x, 0, cw, h, sel ? MA.color.primary : MA.color.line, sel ? 1 : this.hovered ? 0.14 : 0.08)
      this.texts[i]?.setTint(sel ? MA.color.base : MA.color.text)
    })
    this.ring(Math.max(1, m.px(2)))
  }
}

/** Text tabs with the active one underlined in yellow. Left/right change tab. */
export class MATabs extends MAControl {
  private texts: Phaser.GameObjects.BitmapText[] = []

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, private readonly m: Metrics, private readonly labels: string[], private index: number, private readonly onChange: (i: number) => void) {
    super(scene, x, y, w, h)
    const cw = w / labels.length
    labels.forEach((l, i) => {
      const t = maText(scene, i * cw + cw / 2, h / 2, "label", m.size.label, l.toUpperCase()).setOrigin(0.5, 0.5)
      fitText(t, cw - m.px(8))
      this.texts.push(t)
      this.add(t)
    })
    this.primary = false
    this.redraw()
  }

  protected onPointerUp(p: Phaser.Input.Pointer): void {
    const lx = this.scene.cameras.main.getWorldPoint(p.x, p.y).x - this.getWorldTransformMatrix().tx
    this.go(Math.max(0, Math.min(this.labels.length - 1, Math.floor(lx / (this.w / this.labels.length)))))
  }

  private go(i: number): void {
    if (i === this.index) return
    this.index = i
    this.redraw()
    this.onChange(i)
  }

  activate(): void {
    this.go((this.index + 1) % this.labels.length)
  }

  step(d: number): boolean {
    const i = this.index + d
    if (i < 0 || i >= this.labels.length) return false
    this.go(i)
    return true
  }

  redraw(): void {
    const { g, w, h, m } = this
    g.clear()
    const cw = w / this.labels.length
    g.fillStyle(MA.color.line, MA.alpha.line).fillRect(0, h - 1, w, 1)
    this.texts.forEach((t, i) => {
      const on = i === this.index
      t.setTint(on ? MA.color.primary : MA.color.muted)
      if (on) g.fillStyle(MA.color.primary, 1).fillRect(i * cw + m.px(4), h - Math.max(2, m.px(2)), cw - m.px(8), Math.max(2, m.px(2)))
    })
    this.ring(Math.max(1, m.px(2)))
  }
}

/** A value on a bar (volumes, latency, trigger): drag or tap the bar, left/right step it. */
export class MASlider extends MAControl {
  private valueText: Phaser.GameObjects.BitmapText
  private label: Phaser.GameObjects.BitmapText
  private trackX: number
  private trackW: number

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, private readonly m: Metrics, label: string, private readonly range: { min: number; max: number; step: number }, private readonly get: () => number, private readonly set: (v: number) => void, private readonly format: (v: number) => string) {
    super(scene, x, y, w, h)
    this.label = maText(scene, m.px(6), h / 2, "body", m.size.body, label).setOrigin(0, 0.5)
    this.valueText = maText(scene, w - m.px(6), h / 2, "label", m.size.label, format(get()), MA.color.primary).setOrigin(1, 0.5)
    this.add([this.label, this.valueText])
    const valueW = Math.max(m.size.label * 4.2, m.px(56))
    this.trackW = Math.max(m.px(60), Math.min(w * 0.45, w - this.label.width - valueW - m.px(24)))
    this.trackX = w - valueW - m.px(8) - this.trackW
    fitText(this.label, this.trackX - m.px(12))
    this.redraw()
  }

  private fromPointer(p: Phaser.Input.Pointer): void {
    const lx = this.scene.cameras.main.getWorldPoint(p.x, p.y).x - this.getWorldTransformMatrix().tx
    const f = Phaser.Math.Clamp((lx - this.trackX) / this.trackW, 0, 1)
    const { min, max, step } = this.range
    this.apply(Math.round((min + f * (max - min)) / step) * step)
  }

  protected onPointerDown(p: Phaser.Input.Pointer): void {
    this.fromPointer(p)
  }

  protected onPointerMove(p: Phaser.Input.Pointer): void {
    this.fromPointer(p)
  }

  protected onPointerUp(p: Phaser.Input.Pointer): void {
    this.fromPointer(p)
  }

  private apply(v: number): void {
    const { min, max } = this.range
    const c = Math.round(Phaser.Math.Clamp(v, min, max) * 1000) / 1000
    if (c === this.get()) return
    this.set(c)
    this.valueText.setText(this.format(this.get()))
    this.redraw()
  }

  activate(): void {}

  step(d: number): boolean {
    this.apply(this.get() + d * this.range.step)
    return true
  }

  refresh(): void {
    this.valueText.setText(this.format(this.get()))
    this.redraw()
  }

  redraw(): void {
    const { g, w, h, m } = this
    if (!this.trackW) return
    g.clear()
    if (this.hovered || this.focused) g.fillStyle(MA.color.line, MA.alpha.hover).fillRect(0, 0, w, h)
    g.fillStyle(MA.color.line, MA.alpha.line).fillRect(0, h - 1, w, 1)
    const th = Math.max(2, m.px(4))
    const ty = h / 2 - th / 2
    const { min, max } = this.range
    const f = (this.get() - min) / (max - min || 1)
    g.fillStyle(MA.color.line, 0.16).fillRect(this.trackX, ty, this.trackW, th)
    // a signed range (latency) fills from its zero
    const z = min < 0 && max > 0 ? -min / (max - min) : 0
    const a = Math.min(z, f)
    const b = Math.max(z, f)
    g.fillStyle(MA.color.primary, 1).fillRect(this.trackX + a * this.trackW, ty, (b - a) * this.trackW, th)
    const kw = Math.max(3, m.px(6))
    const kh = Math.max(8, m.px(16))
    g.fillStyle(MA.color.text, 1).fillRect(this.trackX + f * this.trackW - kw / 2, h / 2 - kh / 2, kw, kh)
    if (this.focused) g.fillStyle(MA.color.primary, 1).fillRect(0, 0, Math.max(2, m.px(3)), h)
  }
}

/** On / off option in a row (switch on the right). */
export class MAToggle extends MAControl {
  private label: Phaser.GameObjects.BitmapText
  private stateText: Phaser.GameObjects.BitmapText

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, private readonly m: Metrics, label: string, private readonly get: () => boolean, private readonly set: (v: boolean) => void, private readonly names: [string, string] = ["LIGADO", "DESLIGADO"]) {
    super(scene, x, y, w, h)
    this.label = maText(scene, m.px(6), h / 2, "body", m.size.body, label).setOrigin(0, 0.5)
    this.stateText = maText(scene, 0, h / 2, "label", m.size.label, "").setOrigin(1, 0.5)
    this.add([this.label, this.stateText])
    fitText(this.label, w - m.px(110))
    this.redraw()
  }

  activate(): void {
    this.set(!this.get())
    this.redraw()
  }

  step(d: number): boolean {
    const want = d > 0
    if (want !== this.get()) this.activate()
    return true
  }

  redraw(): void {
    const { g, w, h, m } = this
    if (!this.stateText) return
    g.clear()
    if (this.hovered || this.focused) g.fillStyle(MA.color.line, MA.alpha.hover).fillRect(0, 0, w, h)
    g.fillStyle(MA.color.line, MA.alpha.line).fillRect(0, h - 1, w, 1)
    const on = this.get()
    const sw = Math.max(16, m.px(34))
    const sh = Math.max(9, m.px(18))
    const sx = w - m.px(6) - sw
    const sy = h / 2 - sh / 2
    fillBox(g, sx, sy, sw, sh, on ? MA.color.primary : MA.color.line, on ? 1 : 0.18)
    const kw = sh - Math.max(2, m.px(4))
    fillBox(g, on ? sx + sw - kw - Math.max(1, m.px(2)) : sx + Math.max(1, m.px(2)), sy + Math.max(1, m.px(2)), kw, kw, on ? MA.color.base : MA.color.text)
    this.stateText.setText(on ? this.names[0] : this.names[1]).setX(sx - m.px(8)).setTint(on ? MA.color.text : MA.color.muted)
    if (this.focused) g.fillStyle(MA.color.primary, 1).fillRect(0, 0, Math.max(2, m.px(3)), h)
  }
}

/** A row that shows a value and runs an action (calibrate, remap, test the vibration...). */
export class MAAction extends MAControl {
  private label: Phaser.GameObjects.BitmapText
  private valueText: Phaser.GameObjects.BitmapText

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, private readonly m: Metrics, label: string, value: string, private readonly onClick: (self: MAAction) => void) {
    super(scene, x, y, w, h)
    this.label = maText(scene, m.px(6), h / 2, "body", m.size.body, label).setOrigin(0, 0.5)
    this.valueText = maText(scene, w - m.px(10), h / 2, "label", m.size.label, value, MA.color.primary).setOrigin(1, 0.5)
    this.add([this.label, this.valueText])
    fitText(this.label, w - this.valueText.width - m.px(36))
    this.redraw()
  }

  setValue(s: string): this {
    this.valueText.setText(s)
    return this
  }

  activate(): void {
    if (!this.disabled) this.onClick(this)
  }

  redraw(): void {
    const { g, w, h, m } = this
    g.clear()
    if (this.hovered || this.focused) g.fillStyle(MA.color.line, MA.alpha.hover).fillRect(0, 0, w, h)
    g.fillStyle(MA.color.line, MA.alpha.line).fillRect(0, h - 1, w, 1)
    if (this.valueText) {
      const b = this.valueText.getTextBounds().local
      const pw = b.width + m.px(16)
      const ph = Math.min(h - m.px(10), m.size.label * 2.2)
      g.lineStyle(1, MA.color.primary, 0.7).strokeRect(w - m.px(10) - b.width - m.px(8), h / 2 - ph / 2, pw, ph)
    }
    if (this.focused) g.fillStyle(MA.color.primary, 1).fillRect(0, 0, Math.max(2, m.px(3)), h)
  }
}

/** Previous / next arrow (team choice): a square of at least the touch size. */
export class MAStep extends MAControl {
  constructor(scene: Phaser.Scene, x: number, y: number, size: number, private readonly m: Metrics, private readonly dir: -1 | 1, private readonly onClick: () => void) {
    super(scene, x, y, size, size)
    this.redraw()
  }

  activate(): void {
    if (!this.disabled) this.onClick()
  }

  redraw(): void {
    const { g, w, h, m } = this
    g.clear()
    fillBox(g, 0, 0, w, h, MA.color.line, this.pressed ? 0.2 : this.hovered ? 0.14 : 0.08)
    const s = Math.min(w, h) * 0.16
    const cx = w / 2 + this.dir * s * 0.4
    g.lineStyle(Math.max(1.5, m.px(3)), this.focused ? MA.color.primary : MA.color.text, 1)
    g.lineBetween(cx - this.dir * s, h / 2 - s * 1.6, cx + this.dir * s, h / 2).lineBetween(cx + this.dir * s, h / 2, cx - this.dir * s, h / 2 + s * 1.6)
    this.ring(Math.max(1, m.px(2)))
  }
}

/** Plain information row (label and value, not focusable). */
export function infoRow(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, m: Metrics, label: string, value: string, valueColor: number = MA.color.text): void {
  const g = scene.add.graphics()
  g.fillStyle(MA.color.line, MA.alpha.line).fillRect(x, y + h - 1, w, 1)
  const l = maText(scene, x + m.px(6), y + h / 2, "body", m.size.body, label).setOrigin(0, 0.5)
  // figures in the score face, words in the label face
  const figure = /^[\d\s%×,.:–-]+$/.test(value)
  const v = maText(scene, x + w - m.px(6), y + h / 2, figure ? "display" : "label", figure ? m.size.body * 1.3 : m.size.label, value, valueColor).setOrigin(1, 0.5)
  fitText(l, w - v.width - m.px(20))
  parent.add([g, l, v])
}

/** Header bar: back action or brand on the left, a crumb on the right, low-opacity separator. */
export function header(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, m: Metrics, opts: { back?: () => void; left?: string; leftAccent?: string; right?: string; height?: number }): number {
  const hh = opts.height ?? Math.max(m.hit, m.px(48))
  const g = scene.add.graphics()
  g.fillStyle(MA.color.base, 0.55).fillRect(0, 0, m.w, hh)
  g.fillStyle(MA.color.line, MA.alpha.line).fillRect(0, hh - 1, m.w, 1)
  parent.add(g)
  if (opts.back) {
    const back = new MAButton(scene, m.pad - m.px(6), 0, Math.max(m.hit * 2.4, m.px(110)), hh - 1, m, { kind: "back", label: "VOLTAR", onClick: opts.back })
    parent.add(back)
  } else if (opts.left) {
    const a = maText(scene, m.pad, hh / 2, "label", m.size.label, opts.left, MA.color.text).setOrigin(0, 0.5)
    parent.add(a)
    if (opts.leftAccent) parent.add(maText(scene, a.x + a.width + m.px(6), hh / 2, "label", m.size.label, opts.leftAccent, MA.color.muted).setOrigin(0, 0.5))
  }
  if (opts.right) {
    const r = maText(scene, m.w - m.pad, hh / 2, "label", m.size.label, opts.right, MA.color.muted).setOrigin(1, 0.5)
    fitText(r, m.w - m.pad * 2 - (opts.back ? Math.max(m.hit * 2.4, m.px(110)) : m.w * 0.5) - m.px(8))
    parent.add(r)
  }
  return hh
}

/** Footer bar (#0D1728) with two short texts. Returns its top. */
export function footer(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, m: Metrics, left: string, right: string, height?: number): number {
  const fh = height ?? Math.max(m.px(34), m.size.small * 2.6)
  const y = m.h - fh
  const g = scene.add.graphics()
  g.fillStyle(MA.color.footer, 0.94).fillRect(0, y, m.w, fh)
  parent.add(g)
  parent.add(maText(scene, m.pad, y + fh / 2, "label", m.size.small, left, MA.color.muted).setOrigin(0, 0.5))
  parent.add(maText(scene, m.w - m.pad, y + fh / 2, "label", m.size.small, right, MA.color.muted).setOrigin(1, 0.5))
  return y
}

/**
 * Keyboard and controller navigation of a Modern Arcade screen: arrows move to the nearest
 * control in that direction, left/right change selectors, Enter/Space activate, Escape goes back
 * (or closes the open modal). Focus starts on the screen's CTA; a modal traps the focus and gives
 * it back to the control that opened it when it closes. Tapping a control moves the focus there.
 */
export class MAFocus {
  focus: MAControl | null = null
  private modal: MAModal | null = null
  private returnTo: MAControl | null = null
  enabled = true

  constructor(private readonly scene: Phaser.Scene, private readonly onBack?: () => void, private readonly root?: () => Phaser.GameObjects.GameObject[]) {
    const kb = scene.input.keyboard
    const handler = (e: KeyboardEvent) => {
      // a menu that is not in use leaves the key to the one that is
      if (!this.enabled || handledKeys.has(e)) return
      handledKeys.add(e)
      this.key(e.code)
    }
    kb?.on("keydown", handler)
    scene.events.once("shutdown", () => kb?.off("keydown", handler))
    // a tap moves the focus to the control
    const tap = (_p: Phaser.Input.Pointer, objs: Phaser.GameObjects.GameObject[]) => {
      const c = objs.map((o) => o.parentContainer).find((p): p is MAControl => !!p && (p as MAControl).isMAControl)
      if (c && this.items().includes(c)) this.set(c)
    }
    scene.input.on("pointerdown", tap)
    scene.events.once("shutdown", () => scene.input.off("pointerdown", tap))
  }

  items(): MAControl[] {
    const out: MAControl[] = []
    const walk = (list: Phaser.GameObjects.GameObject[]) => {
      for (const o of list) {
        if ((o as MAControl).isMAControl) {
          const c = o as MAControl
          if (c.visible && c.active && !c.disabled && visibleChain(c)) out.push(c)
        } else if (o instanceof Phaser.GameObjects.Container && o.visible) walk(o.list)
      }
    }
    walk(this.modal ? this.modal.list : this.root ? this.root() : this.scene.children.list)
    return out
  }

  set(c: MAControl | null): void {
    if (this.focus && this.focus !== c && this.focus.active) this.focus.setFocus(false)
    this.focus = c
    c?.setFocus(true)
  }

  /** First focus: the CTA (or the first control). */
  start(prefer?: MAControl | null): void {
    const all = this.items()
    this.set(prefer && all.includes(prefer) ? prefer : (all.find((c) => c.primary) ?? all[0] ?? null))
  }

  openModal(modal: MAModal): void {
    this.returnTo = this.focus
    this.modal = modal
    this.start()
  }

  closeModal(): void {
    this.modal = null
    const back = this.returnTo
    this.returnTo = null
    if (back && back.active) this.set(back)
    else this.start()
  }

  get modalOpen(): boolean {
    return !!this.modal
  }

  private move(dx: number, dy: number): void {
    const all = this.items()
    if (!all.length) return
    if (!this.focus || !all.includes(this.focus)) {
      this.start()
      return
    }
    const a = this.focus.center()
    let best: MAControl | null = null
    let bs = 1e9
    for (const o of all) {
      if (o === this.focus) continue
      const b = o.center()
      const along = dx ? (b.x - a.x) * dx : (b.y - a.y) * dy
      if (along <= 2) continue
      const across = dx ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x)
      const score = along + across * 2.5
      if (score < bs) {
        bs = score
        best = o
      }
    }
    if (best) this.set(best)
  }

  key(code: string): void {
    if (!this.enabled) return
    if (code === "Escape" || code === "Backspace") {
      if (this.modal) this.modal.cancel()
      else this.onBack?.()
      return
    }
    const f = this.focus && this.items().includes(this.focus) ? this.focus : null
    if (!f) {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "NumpadEnter", "Space"].includes(code)) this.start()
      return
    }
    if (code === "ArrowUp") this.move(0, -1)
    else if (code === "ArrowDown") this.move(0, 1)
    else if (code === "ArrowLeft" || code === "ArrowRight") {
      const d = code === "ArrowLeft" ? -1 : 1
      if (!f.step(d)) this.move(d, 0)
    } else if (code === "Enter" || code === "NumpadEnter" || code === "Space") f.activate()
  }
}

const visibleChain = (o: Phaser.GameObjects.GameObject): boolean => {
  let p = o.parentContainer
  while (p) {
    if (!p.visible) return false
    p = p.parentContainer
  }
  return true
}

/**
 * Confirmation dialog: dim layer that swallows every tap, a surface panel, title and text, the safe
 * option (CANCELAR, the CTA and the first focus) and the confirming row (alert tone when it destroys
 * something).
 */
export class MAModal extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, private readonly m: Metrics, private readonly nav: MAFocus, opts: { title: string; body: string; confirm: string; danger?: boolean; onConfirm: () => void; onCancel?: () => void }) {
    super(scene, 0, 0)
    const dim = scene.add.rectangle(0, 0, m.w, m.h, MA.color.base, 0.75).setOrigin(0, 0).setInteractive()
    const pw = Math.min(m.w - m.pad * 2, m.px(380))
    const gap = m.px(12)
    const title = maText(scene, 0, 0, "display", m.size.title * 0.75, opts.title)
    const body = maText(scene, 0, 0, "body", m.size.body, opts.body, MA.color.muted).setMaxWidth(pw - m.px(32))
    const bh = m.hit
    const ph = m.px(20) + title.height + gap + body.height + m.px(20) + bh + m.px(4) + bh + m.px(16)
    const px = Math.round((m.w - pw) / 2)
    const py = Math.round((m.h - ph) / 2)
    const g = scene.add.graphics()
    fillBox(g, px, py, pw, ph, MA.color.surface, 1)
    g.lineStyle(1, MA.color.muted, 0.35).strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1)
    title.setPosition(px + m.px(16), py + m.px(20))
    body.setPosition(px + m.px(16), title.y + title.height + gap)
    const by = body.y + body.height + m.px(20)
    const cancel = new MAButton(scene, px + m.px(16), by, pw - m.px(32), bh, m, {
      kind: "cta",
      label: "CANCELAR",
      onClick: () => this.cancel(opts.onCancel),
    })
    const ok = new MAButton(scene, px + m.px(16), by + bh + m.px(4), pw - m.px(32), bh, m, {
      kind: opts.danger ? "danger" : "row",
      label: opts.confirm,
      onClick: () => {
        this.close()
        opts.onConfirm()
      },
    })
    this.cancelCb = opts.onCancel
    this.add([dim, g, title, body, cancel, ok])
    this.setDepth(1000)
    textAboveDimmer(this)
    scene.add.existing(this)
    nav.openModal(this)
  }

  private cancelCb?: () => void

  cancel(cb?: () => void): void {
    const f = cb ?? this.cancelCb
    this.close()
    f?.()
  }

  close(): void {
    if (!this.active) return
    this.destroy()
    this.nav.closeModal()
  }

  get metrics(): Metrics {
    return this.m
  }
}
