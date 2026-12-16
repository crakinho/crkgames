import { REVERSE } from "../../config/reverse.config"
import type { Projected } from "../WorldProjection"

/**
 * Camera-relative perspective for the Reverse Highway: a virtual camera stands behind the
 * user's team looking up-field (+x is up on screen). Screen rows map to ground distance
 * (y = yh + K / dz), so pitch lines converge, near athletes are larger and the far goal only
 * enters the frame when the play gets close to it. Pure math: tested without Phaser.
 */
export class ChaseProjection {
  camX = 0
  camY = 34
  readonly K: number
  readonly yh: number
  readonly F: number
  readonly refDz: number

  /** Rows the framing moves by when the receivers are not at REVERSE.hitFrac (landscape, 0.14). */
  readonly shift: number

  constructor(readonly width: number, readonly height: number, hitFrac: number = REVERSE.hitFrac) {
    const { hitDistance: D, pxPerMeterAtHit, horizonFrac, spriteScaleAtHit } = REVERSE
    this.shift = hitFrac - REVERSE.hitFrac
    // ground row y = yh + K / dz; lateral x = cx + lat * F / dz (same pinhole for both axes)
    this.yh = horizonFrac * height
    // Raising the virtual pinhole as it moves back keeps the focus row fixed.
    // F and refDz stay fixed, so the extra depth widens the view and shrinks players.
    const distance = width >= height ? REVERSE.landscapeDistance : 1
    this.K = (hitFrac - horizonFrac) * height * D * distance
    this.F = pxPerMeterAtHit * D * (width / 270)
    this.refDz = D * spriteScaleAtHit
  }

  readonly portrait = true
  readonly orientation = "portrait" as const

  /** Ground distance in front of the camera for a field x. */
  dz(x: number): number {
    return x - this.camX
  }

  /** Field x seen at a screen row. */
  xAt(screenY: number): number {
    return this.camX + this.K / Math.max(1e-3, screenY - this.yh)
  }

  /** Ground distance whose ground row is `screenY`. */
  dzAt(screenY: number): number {
    return this.K / Math.max(1e-3, screenY - this.yh)
  }

  scaleAt(x: number): number {
    return this.refDz / Math.max(1, this.dz(x))
  }

  /** Sprite scale quantized to whole pixels of a `px`-tall sprite, within limits. */
  spriteScale(x: number, px: number = REVERSE.spritePx): number {
    // v0.4: continuous (it used to snap to 1/px steps, so athletes popped a size while running in
    // depth); nearest filtering keeps the pixels crisp, the snap to whole device pixels is the renderer's
    void px
    return Math.min(REVERSE.scaleMax, Math.max(REVERSE.scaleMin, this.scaleAt(x)))
  }

  project(x: number, y: number, z = 0, out?: Projected): Projected {
    const dz = Math.max(1, this.dz(x))
    const o = out ?? { x: 0, y: 0, s: 1 }
    o.x = this.width / 2 + ((y - this.camY) * this.F) / dz
    o.y = this.yh + (this.K - z * this.F) / dz
    o.s = this.refDz / dz
    return o
  }

  /** Visible field x range (bottom row to top row). */
  visibleX(): [number, number] {
    return [this.xAt(this.height), this.xAt(0)]
  }
}
