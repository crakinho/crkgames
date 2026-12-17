import Phaser from "phaser"
import { ACTION_LABEL, LANE_KEYS, type ActionId, type Lane } from "../../types/commands"
import { bindTouchZone } from "../../input/TouchInput"
import { THEME, darken, drawPanel, lighten } from "../theme/Theme"
import { TOKENS } from "../theme/tokens"
import { REVERSE } from "../../config/reverse.config"
import { FONT } from "../theme/Typography"
import { keepNativeText } from "../theme/TextLayer"

/**
 * One of the four column buttons. Position, key and color never change; icon and label follow
 * the context (attack, defense, critical save) and switch together with the note queue.
 */
export class ActionButton {
  private g: Phaser.GameObjects.Graphics
  private icon: Phaser.GameObjects.Image
  private label: Phaser.GameObjects.BitmapText
  private key: Phaser.GameObjects.BitmapText
  /** Small mouse drawn instead of a key when the column is a mouse button (0.11 computer controls). */
  private mouseG: Phaser.GameObjects.Graphics
  private mouseSide: "" | "L" | "R" = ""
  readonly zone: Phaser.GameObjects.Zone
  private flashUntil = 0
  private x = 0
  private y = 0
  private w = 0
  private h = 0
  private lastDrawn = -1
  private action: ActionId | null = null
  private iconScale = 1
  /** Result flash over the plate (hit: bright edge; miss: dark with a red base) and the sustained glow of a hold. */
  private fxg: Phaser.GameObjects.Graphics
  private resultAt = -1e9
  private resultKind: "perfect" | "hit" | "miss" = "hit"
  sustain = false

  /** Hard shadow under the plate (Visual v0.2): the button sits up, and drops onto it when pressed. */
  private drop: Phaser.GameObjects.Graphics

  /** Arcade skin (Reverse Highway): chamfered neon plate (2x art, 9-slice), white icon and label. */
  private skin: Phaser.GameObjects.NineSlice | null = null
  private iconShadow: Phaser.GameObjects.Image | null = null
  private labelShadow: Phaser.GameObjects.BitmapText | null = null

  constructor(private readonly scene: Phaser.Scene, readonly lane: Lane, onPress: (lane: Lane, ts: number, source?: string) => void, glossy = false, onRelease?: (lane: Lane, ts: number, system: boolean, source?: string) => void) {
    this.g = scene.add.graphics().setDepth(25)
    this.fxg = scene.add.graphics().setDepth(26.5)
    this.drop = scene.add.graphics().setDepth(24.5)
    if (glossy) {
      this.skin =scene.add.nineslice(0, 0, "uirev", `rbtn_${lane}`, 128, 128, 22, 22, 22, 28).setOrigin(0, 0).setScale(REVERSE.artScale).setDepth(25)
      this.iconShadow = scene.add.image(0, 0, "uirev", "ricon_pass").setScale(REVERSE.artScale).setTint(REVERSE.laneDeep[lane]).setAlpha(0.7).setDepth(25.5)
      this.labelShadow = scene.add.bitmapText(0, 0, FONT.label, "", 11).setOrigin(0.5, 0).setTint(REVERSE.laneDeep[lane]).setDepth(25.5)
    }
    this.icon = glossy ? scene.add.image(0, 0, "uirev", "ricon_pass").setScale(REVERSE.artScale).setDepth(26) : scene.add.image(0, 0, "ui2", "ic9_pass").setTint(THEME.ink).setDepth(26)
    this.label = glossy ? scene.add.bitmapText(0, 0, FONT.label, "", 11).setOrigin(0.5, 0).setDepth(26) : scene.add.bitmapText(0, 0, FONT.label, "", 11).setOrigin(0.5, 0).setTint(THEME.ink).setDepth(26)
    this.key = scene.add.bitmapText(0, 0, FONT.label, LANE_KEYS[lane], 8).setOrigin(1, 0).setAlpha(0.85).setDepth(26)
    // the label moves down while pressed: it stays out of the screen text layer (see keepNativeText)
    keepNativeText(this.label, this.labelShadow, this.key)
    this.mouseG = scene.add.graphics().setDepth(26).setAlpha(0.9).setVisible(false)
    this.mouseSide = lane === 2 ? "L" : lane === 3 ? "R" : ""
    if (this.mouseSide) this.key.setText("")
    this.zone = scene.add.zone(0, 0, 10, 10).setOrigin(0, 0)
    bindTouchZone(this.zone, lane, onPress, (l, ts, src) => onRelease?.(l, ts, false, src), (l, ts, src) => onRelease?.(l, ts, true, src))
  }

  setAction(a: ActionId): void {
    if (a === this.action) return
    this.action = a
    this.icon.setFrame(this.skin ? `ricon_${a}` : `ic9_${a}`)
    this.label.setText(ACTION_LABEL[a])
    this.iconShadow?.setFrame(`ricon_${a}`)
    this.labelShadow?.setText(ACTION_LABEL[a])
  }

  layout(x: number, y: number, w: number, h: number, showKey: boolean, trackBottom?: number): void {
    this.x = x
    this.y = y
    this.w = w
    this.h = h
    // touch target extends a little beyond the drawn button for thumbs
    // Reverse Highway: the touch target also covers a strip above the button (thumbs land high)
    const extra = this.skin ? 26 : 4
    // The strip over a Reverse button must not steal touches from a perspective lane.
    const top = trackBottom === undefined ? y - extra : Math.max(y - extra, Math.floor(trackBottom) + 1)
    const hitH = y + h + 4 - top
    this.zone.setPosition(x - 1, top).setSize(w + 2, hitH)
    this.zone.input!.hitArea.setTo(0, 0, w + 2, hitH)
    this.iconScale = h >= 44 ? 2 : 1
    if (!this.skin) this.icon.setScale(this.iconScale)
    this.key.setPosition(x + w - 3, y + 3).setVisible(showKey && !this.mouseSide)
    this.drawMouse(showKey)
    this.lastDrawn = -1
  }

  /**
   * Label of the key / controller button that plays this column ("" hides it). "MOUSE_L" and
   * "MOUSE_R" draw a small mouse with the left or right button filled.
   */
  setKeyLabel(text: string): void {
    this.mouseSide = text === "MOUSE_L" ? "L" : text === "MOUSE_R" ? "R" : ""
    this.key.setText(this.mouseSide ? "" : text).setVisible(!!text && !this.mouseSide)
    this.drawMouse(!!text)
  }

  private drawMouse(show: boolean): void {
    const g = this.mouseG
    g.clear().setVisible(show && !!this.mouseSide)
    if (!this.mouseSide) return
    // 8 x 11 pixel mouse, top-right corner of the button, where the key letter goes
    const w = 8, h = 11, x = Math.round(this.x + this.w - 3 - w), y = Math.round(this.y + 2)
    const body = (dx: number, dy: number, c: number, a: number) => {
      g.fillStyle(c, a)
      g.fillRect(x + dx + 2, y + dy, w - 4, h)
      g.fillRect(x + dx + 1, y + dy + 1, w - 2, h - 2)
      g.fillRect(x + dx, y + dy + 2, w, h - 4)
    }
    body(1, 1, 0x0b1030, 0.5)
    body(0, 0, 0xffffff, 1)
    // the column's button, filled; split line and button edge
    g.fillStyle(0x0b1030, 1)
    if (this.mouseSide === "L") g.fillRect(x + 1, y + 1, 3, 4).fillRect(x + 2, y, 2, 1)
    else g.fillRect(x + 4, y + 1, 3, 4).fillRect(x + 4, y, 2, 1)
    g.fillRect(x, y + 5, w, 1)
  }

  /** Immediate press feedback (before any judgement). */
  flash(): void {
    this.flashUntil = this.scene.time.now + TOKENS.state.flashMs
    this.lastDrawn = -1
  }

  /** Column kept down (holds): the button stays pressed. */
  held = false

  /** Judgement of a note of this column (drawn for a short moment). */
  result(kind: "perfect" | "hit" | "miss"): void {
    this.resultAt = this.scene.time.now
    this.resultKind = kind
  }

  /** States drawn every frame while active: result flash, sustained hold. */
  private fxDrawn = false

  private drawFx(): void {
    const g = this.fxg
    const now = this.scene.time.now
    const k = (now - this.resultAt) / 220
    // nothing to show: leave the (already empty) layer alone
    if (!this.sustain && k >= 1) {
      if (this.fxDrawn) g.clear()
      this.fxDrawn = false
      return
    }
    g.clear()
    this.fxDrawn = true
    const x = this.x, y = this.y, w = this.w, h = this.h
    const pressed = this.held || now < this.flashUntil
    const off = this.skin && pressed ? 3 : 0
    if (this.sustain) {
      // a hold in progress: the plate breathes in its light color
      const a = 0.16 + 0.1 * Math.sin(now / 70)
      g.fillStyle(REVERSE.laneLight[this.lane], a).fillRect(x + 3, y + off + 3, w - 6, h - off - 9)
    }
    if (k >= 1) return
    const a = 1 - k
    if (this.resultKind === "miss") {
      g.fillStyle(0x0d1430, 0.45 * a).fillRect(x + 2, y + off + 2, w - 4, h - off - 6)
      g.fillStyle(0xff3b4f, 0.9 * a).fillRect(x + 4, y + h - 6, w - 8, 2)
      return
    }
    const c = this.resultKind === "perfect" ? 0xffffff : REVERSE.laneLight[this.lane]
    g.lineStyle(this.resultKind === "perfect" ? 3 : 2, c, a).strokeRect(x + 1.5, y + off + 1.5, w - 3, h - off - 4)
    if (this.resultKind === "perfect") g.fillStyle(0xffffff, 0.22 * a).fillRect(x + 3, y + off + 3, w - 6, (h - off) * 0.45)
  }

  update(highlight: boolean): void {
    this.drawFx()
    const pressed = this.held || this.scene.time.now < this.flashUntil
    const state = (pressed ? 2 : 0) + (highlight ? 1 : 0)
    if (state === this.lastDrawn) return
    this.lastDrawn = state
    const c = TOKENS.lane[this.lane]
    let off = pressed ? TOKENS.state.pressedOffset : 0
    this.g.clear()
    this.drop.clear()
    if (!pressed) {
      // chamfered dark shadow offset down-right: tactile depth (inside the drawn area, hitboxes unchanged)
      const k = 6
      const x = this.x + 2, y = this.y + 3, w = this.w, h = this.h - 1
      const pts = [x + k, y, x + w - k, y, x + w, y + k, x + w, y + h - k, x + w - k, y + h, x + k, y + h, x, y + h - k, x, y + k]
      const v = [] as { x: number; y: number }[]
      for (let i = 0; i < pts.length; i += 2) v.push({ x: pts[i], y: pts[i + 1] })
      this.drop.fillStyle(0x060b1c, 0.6).fillPoints(v as unknown as Phaser.Math.Vector2[], true)
    }
    if (this.skin) {
      off = pressed ? 3 : 0
      const lip = pressed ? 1.5 : 4.5
      this.skin.setFrame(pressed ? `rbtnp_${this.lane}` : `rbtn_${this.lane}`).setPosition(this.x, this.y).setSize(this.w * 2, this.h * 2)
      if (highlight) {
        // white neon outline following the chamfered plate
        const k = 6
        const x = this.x - 1.5, y = this.y - 1.5, w = this.w + 3, h = this.h + 3
        const pts = [x + k, y, x + w - k, y, x + w, y + k, x + w, y + h - k, x + w - k, y + h, x + k, y + h, x, y + h - k, x, y + k]
        const v = [] as { x: number; y: number }[]
        for (let i = 0; i < pts.length; i += 2) v.push({ x: pts[i], y: pts[i + 1] })
        this.g.lineStyle(4, REVERSE.laneLight[this.lane], 0.35).strokePoints(v as unknown as Phaser.Math.Vector2[], true)
        this.g.lineStyle(1.5, 0xffffff, 0.95).strokePoints(v as unknown as Phaser.Math.Vector2[], true)
      }
      const cx = this.x + this.w / 2
      const face = this.h - lip - off
      const iy = this.y + off + face * 0.4
      const ly = this.y + off + face - 13
      this.icon.setPosition(cx, iy)
      this.iconShadow?.setPosition(cx + 1, iy + 1.5)
      this.label.setPosition(cx, ly)
      this.labelShadow?.setPosition(cx + 0.5, ly + 1)
      return
    }
    drawPanel(this.g, this.x, this.y + off, this.w, this.h - off, pressed ? lighten(c, 0.3) : c, darken(c, 0.72), lighten(c, 0.4))
    if (highlight) {
      this.g.fillStyle(THEME.white, 1)
      this.g.fillRect(this.x + 3, this.y + off - 2, this.w - 6, 2)
    }
    const big = this.iconScale === 2
    this.icon.setPosition(Math.round(this.x + this.w / 2), Math.round(this.y + off + (big ? this.h * 0.38 : this.h / 2 - 5)))
    this.label.setPosition(Math.round(this.x + this.w / 2), Math.round(this.y + this.h - 14 + off))
  }
}
