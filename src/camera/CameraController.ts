import { CAMERA } from "../config/camera.config"
import { clamp } from "../core/math/Geometry"
import { spring } from "../core/math/Interpolation"
import { RS } from "../app/RenderScale"

export interface CameraTarget {
  x: number
  y: number
  /** Velocity in world px/s, used to look ahead along the play. */
  vx: number
  vy: number
  stiffness?: number
  /** Skip the dead zone (special framings). */
  precise?: boolean
}

export interface CameraBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

/**
 * Smooth broadcast-style camera in world pixels: dead zone, look-ahead, critically damped
 * spring, speed limit and bounds. Pure math, independent from Phaser.
 */
export class CameraController {
  cx = 0
  cy = 0
  private vx = 0
  private vy = 0
  private focusX = 0
  private focusY = 0
  lastTarget = { x: 0, y: 0 }
  /** Vertical offset so the play sits in the part of the screen the HUD leaves free. */
  bias: number = CAMERA.verticalBias

  constructor(public viewW: number, public viewH: number, public bounds: CameraBounds) {}

  snap(x: number, y: number): void {
    this.cx = this.focusX = x
    this.cy = this.focusY = y + this.bias
    this.vx = this.vy = 0
    this.clampToBounds()
  }

  update(t: CameraTarget, dt: number): void {
    const la = CAMERA.lookAhead
    let tx = t.x + clamp(t.vx * la, -CAMERA.maxLookAhead, CAMERA.maxLookAhead)
    let ty = t.y + clamp(t.vy * la * 0.6, -CAMERA.maxLookAhead * 0.6, CAMERA.maxLookAhead * 0.6) + this.bias
    this.lastTarget.x = tx
    this.lastTarget.y = ty
    if (!t.precise) {
      // dead zone: the focus point only moves when the target leaves the box around it
      const dz = CAMERA.deadZone
      if (tx > this.focusX + dz.x) this.focusX = tx - dz.x
      else if (tx < this.focusX - dz.x) this.focusX = tx + dz.x
      if (ty > this.focusY + dz.y) this.focusY = ty - dz.y
      else if (ty < this.focusY - dz.y) this.focusY = ty + dz.y
      tx = this.focusX
      ty = this.focusY
    } else {
      this.focusX = tx
      this.focusY = ty
    }
    const k = t.stiffness ?? CAMERA.stiffness
    const prevX = this.cx
    const prevY = this.cy
    ;[this.cx, this.vx] = spring(this.cx, this.vx, tx, k, dt)
    ;[this.cy, this.vy] = spring(this.cy, this.vy, ty, k, dt)
    const max = CAMERA.maxSpeed * dt
    this.cx = prevX + clamp(this.cx - prevX, -max, max)
    this.cy = prevY + clamp(this.cy - prevY, -max, max)
    this.clampToBounds()
  }

  private clampToBounds(): void {
    const b = this.bounds
    this.cx = clamp(this.cx, b.minX + this.viewW / 2, Math.max(b.minX + this.viewW / 2, b.maxX - this.viewW / 2))
    this.cy = clamp(this.cy, b.minY + this.viewH / 2, Math.max(b.minY + this.viewH / 2, b.maxY - this.viewH / 2))
  }

  get scrollX(): number {
    return Math.round((this.cx - this.viewW / 2) * RS) / RS
  }

  get scrollY(): number {
    return Math.round((this.cy - this.viewH / 2) * RS) / RS
  }
}
