import Phaser from "phaser"
import { isSuccess, type RhythmCommand } from "../../types/commands"
import { ensureChanceTexture } from "../draw/NoteTextures"

/**
 * Pooled note sprite. Hit notes burst at the zone, missed ones drop, cancelled ones fade out.
 * A chord shows its two gems stacked at the same instant (the track draws the bar between them).
 */
export class RhythmNote {
  private img: Phaser.GameObjects.Image
  private img2: Phaser.GameObjects.Image
  /** 0.11 P2: pixel ball on a defensive note that can win the ball back. */
  private ball: Phaser.GameObjects.Image
  private endAt = 0
  private chord = false
  private chance = false

  /** Arcade skin (Reverse Highway in landscape): round neon gems in the column color. */
  constructor(scene: Phaser.Scene, private readonly arcade = false) {
    this.img = arcade ? scene.add.image(0, 0, "uirev", "rgem_0").setDepth(20).setVisible(false) : scene.add.image(0, 0, "ui2", "hn_pass_l").setDepth(20).setVisible(false)
    this.img2 = arcade ? scene.add.image(0, 0, "uirev", "rgem_0").setDepth(20).setVisible(false) : scene.add.image(0, 0, "ui2", "hn_pass_l").setDepth(20).setVisible(false)
    ensureChanceTexture(scene)
    this.ball = scene.add.image(0, 0, "nchance").setDepth(20.4).setScale(0.5).setVisible(false)
  }

  private get base(): number {
    return (this.arcade ? 0.36 : 1) * (this.chord ? 0.78 : 1)
  }

  /** Vertical offset of the two gems of a chord from the track center. */
  static readonly CHORD_DY = 5

  bind(c: RhythmCommand): void {
    this.chord = c.kind === "chord" && c.lane2 !== undefined
    this.img.setFrame(this.arcade ? `rgem_${c.lane}` : `hn_${c.action}_l`).setVisible(true).setAlpha(1).setScale(this.base).clearTint()
    if (this.chord) this.img2.setFrame(this.arcade ? `rgem_${c.lane2}` : `hn_${c.action2 ?? c.action}_l`).setVisible(true).setAlpha(1).setScale(this.base).clearTint()
    else this.img2.setVisible(false)
    this.chance = !!c.chance
    this.ball.setVisible(false)
    this.endAt = 0
  }

  place(x: number, y: number, c: RhythmCommand, now: number, offTrack: boolean): void {
    const dy = this.chord ? RhythmNote.CHORD_DY : 0
    const each = (f: (img: Phaser.GameObjects.Image, oy: number) => void) => {
      f(this.img, -dy)
      if (this.chord) f(this.img2, dy)
    }
    if (c.state === "pending") {
      each((img, oy) => img.setPosition(x, Math.round(y + oy)).setAlpha(offTrack ? 0 : 1))
      if (this.chance) this.ball.setVisible(!offTrack).setPosition(Math.round(x + this.img.displayWidth * 0.4), Math.round(y - dy - this.img.displayHeight * 0.4))
      return
    }
    this.ball.setVisible(false)
    const resolved = c.resolvedMs ?? now
    if (!this.endAt) this.endAt = resolved + (c.state === "cancelled" ? 320 : 260)
    const t = Math.min(1, (now - resolved) / (this.endAt - resolved))
    if (c.state === "cancelled") {
      each((img) => img.setAlpha((1 - t) * 0.8).setScale(this.base * (1 - t * 0.4)).setTint(0x8a8f99))
    } else if (c.holding) {
      // a hold being kept: the head stays on the zone, lit
      each((img, oy) => img.setPosition(x, Math.round(y + oy)).setAlpha(1).setScale(this.base * 1.08).clearTint())
      this.endAt = now + 260
    } else if (c.judgement && isSuccess(c.judgement)) {
      each((img, oy) => img.setPosition(img.x, Math.round(y + oy)).setScale(this.base * (1 + t * 0.6)).setAlpha(1 - t))
    } else {
      each((img, oy) => img.setPosition(x, Math.round(y + oy + t * 8)).setAlpha(1 - t).setTint(0x8a8f99))
    }
  }

  done(now: number): boolean {
    return this.endAt > 0 && now >= this.endAt
  }

  hide(): void {
    this.img.setVisible(false)
    this.img2.setVisible(false)
    this.ball.setVisible(false)
  }
}
