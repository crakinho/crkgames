import { FIELD } from "../../config/field.config"
import type { Projected } from "../WorldProjection"

/** Pitch area drawn around the field (metres beyond the lines on each end, on the stand side). */
export const SIDE_MARGIN_X = 9
/** How far behind a goal line the camera may show (metres, on the near touchline). */
const CAM_BEHIND_GOAL = 3.5

/**
 * Reborn v0.7.0: fixed side view of the whole pitch, painted once as a wide picture.
 *
 * World pixels: the picture of the pitch, `width` × `height`, never changes. A ground point at
 * depth t = y / 68 (0 = far touchline, 1 = near one) sits on row `yFar + t · depthPx`; across, the
 * pitch narrows a little toward the far touchline around the halfway line (the same fixed trapezoid
 * as the approved Reborn prototype). The camera only pans this picture horizontally, so neither the
 * perspective, nor the athletes' scale, nor the geometry of the pitch ever moves.
 */
export class SideProjection {
  /** World size of the painted picture (logical px). */
  readonly width: number
  readonly height: number
  /** Pixels per metre along the length, on the near touchline. */
  readonly ppm: number
  /** Rows of the far and near touchlines. */
  readonly yFar: number
  readonly yNear: number
  /** Halfway line (x of the picture). */
  readonly cx: number
  /** Width of the screen the picture is panned in (logical px) and its height. */
  readonly viewW: number
  readonly viewH: number
  /** Where the pitch picture ends and the command track's dark area begins (screen y). */
  readonly fieldBottom: number
  /** Height of a standing athlete on the near touchline (logical px). */
  readonly athletePx: number
  /** Camera: left edge of the view in world px (set by the renderer every frame). */
  camX = 0
  /** Pixels per metre of height (ball and athletes in the air), on the near touchline. */
  readonly zPx: number

  constructor(viewW: number, viewH: number, hitY: number) {
    const portrait = viewH > viewW
    this.viewW = viewW
    this.viewH = viewH
    // the pitch lives above the receivers line: the stand at the top, the near touchline just under
    // the line (the command track's gradient covers the rest, as in the approved mobile reference)
    this.fieldBottom = Math.round(portrait ? hitY + viewH * 0.05 : hitY + viewH * 0.17)
    this.yNear = Math.round(this.fieldBottom - (portrait ? viewH * 0.03 : viewH * 0.05))
    this.yFar = Math.round(portrait ? viewH * 0.215 : viewH * 0.15)
    // metres seen across. v0.7.1: a more open frame, 44 in portrait (was 38) and 66 in landscape (was
    // 58): the team's shape and the runs around the ball read, the ball stays near the middle
    this.ppm = viewW / (portrait ? 44 : 66)
    // v0.7.0 review: smaller athletes (the pitch reads around them; caricature, not giants).
    // v0.7.1: about 12% smaller again, for the more open frame
    this.athletePx = Math.round(Math.max(25, Math.min(portrait ? viewW * 0.119 : (this.yNear - this.yFar) * 0.273, 64)))
    // heights follow the caricature athletes (a 1.8 m athlete is drawn about athletePx tall), so a
    // header meets the head and the crossbar stands over the athletes as it should
    this.zPx = this.athletePx / 1.85
    this.width = Math.ceil((FIELD.length + SIDE_MARGIN_X * 2) * this.ppm + viewW * 0.2)
    this.height = viewH
    this.cx = this.width / 2
  }

  /** Depth on screen, 0 = far touchline, 1 = near touchline. */
  t(y: number): number {
    return y / FIELD.width
  }

  /** Horizontal scale at a depth (fixed trapezoid, never animated). */
  scaleAt(t: number): number {
    return 0.86 + 0.14 * t
  }

  /** Athletes' scale at a depth: a little smaller far away (fixed, depends on depth only). */
  spriteScale(y: number): number {
    return 0.84 + 0.16 * this.t(y)
  }

  project(x: number, y: number, z = 0, out?: Projected): Projected {
    const t = this.t(y)
    const s = this.scaleAt(t)
    const o = out ?? { x: 0, y: 0, s: 1 }
    o.x = this.cx + (x - FIELD.length / 2) * this.ppm * s
    o.y = this.yFar + t * (this.yNear - this.yFar) - z * this.zPx * s
    o.s = s
    return o
  }

  /** Pitch point (metres) under a world pixel on the ground. */
  unproject(px: number, py: number): { x: number; y: number } {
    const t = (py - this.yFar) / (this.yNear - this.yFar)
    return { x: FIELD.length / 2 + (px - this.cx) / (this.ppm * this.scaleAt(t)), y: t * FIELD.width }
  }

  /**
   * Camera limits (left edge of the view, world px): the view stops a few metres behind each goal
   * line (the net and a strip of the stand), never showing empty ground beyond it.
   */
  get camMin(): number {
    return Math.max(0, Math.round(this.cx + (-CAM_BEHIND_GOAL - FIELD.length / 2) * this.ppm))
  }

  get camMax(): number {
    return Math.min(this.width - this.viewW, Math.round(this.cx + (FIELD.length + CAM_BEHIND_GOAL - FIELD.length / 2) * this.ppm - this.viewW))
  }
}
