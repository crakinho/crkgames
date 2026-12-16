import { FIELD } from "../config/field.config"
import { PROJECTION, type Orientation, type ProjectionConfig, DEPTH_SCALE } from "../config/visual.config"

export interface Projected {
  x: number
  y: number
  /** Horizontal perspective scale at this depth. */
  s: number
}

/**
 * Oblique 2.5D projection from pitch meters to world pixels, for both orientations.
 * Internally a point has a depth d (0 = far edge, grows toward the camera) and a lateral
 * position l. Landscape: d = y, l = x (side camera). Portrait: d = length - x, l = y
 * (camera behind the user's goal, attacking upward). Logic never uses these pixels.
 */
export class WorldProjection {
  readonly cfg: ProjectionConfig
  readonly originX: number
  readonly originY: number
  readonly width: number
  readonly height: number
  /** Length of the depth and lateral axes in meters. */
  readonly D: number
  readonly LAT: number
  private readonly dMin: number
  private readonly dMax: number

  constructor(readonly orientation: Orientation = "landscape") {
    this.cfg = PROJECTION[orientation]
    const portrait = orientation === "portrait"
    this.D = portrait ? FIELD.length : FIELD.width
    this.LAT = portrait ? FIELD.width : FIELD.length
    this.dMin = -this.cfg.marginFar
    this.dMax = this.D + this.cfg.marginNear
    this.originX = (this.LAT / 2 + this.cfg.marginLat) * this.cfg.ppm * this.scaleAtD(this.dMax)
    this.originY = -this.depthPx(this.dMin)
    this.width = Math.ceil(this.originX * 2)
    this.height = Math.ceil(this.depthPx(this.dMax) - this.depthPx(this.dMin))
  }

  get portrait(): boolean {
    return this.orientation === "portrait"
  }

  /**
   * Sprite scale at a ground point. v0.4: continuous (the old snap to whole pixels of a `px`-tall
   * sprite made athletes pop a size while moving in depth).
   */
  spriteScale(x: number, y: number, px = DEPTH_SCALE.spritePx): number {
    void px
    return 1 - (1 - this.scaleAtD(this.depthOf(x, y)) / this.cfg.nearScale) * DEPTH_SCALE.strength
  }

  depthOf(x: number, y: number): number {
    return this.portrait ? FIELD.length - x : y
  }

  lateralOf(x: number, y: number): number {
    return this.portrait ? y : x
  }

  scaleAtD(d: number): number {
    const c = this.cfg
    return c.farScale + ((c.nearScale - c.farScale) * d) / this.D
  }

  /** Screen depth (px) of a ground point at depth d, before the origin offset. */
  depthPx(d: number): number {
    const c = this.cfg
    const k = (c.nearScale - c.farScale) / (2 * this.D)
    return c.ppm * c.depth * (c.farScale * d + k * d * d)
  }

  /** Inverse of depthPx + origin (quadratic). */
  depthAt(py: number): number {
    const c = this.cfg
    const a = (c.ppm * c.depth * (c.nearScale - c.farScale)) / (2 * this.D)
    const b = c.ppm * c.depth * c.farScale
    const q = -(py - this.originY)
    const disc = b * b - 4 * a * q
    return (-b + Math.sqrt(Math.max(0, disc))) / (2 * a)
  }

  /** Projects depth/lateral coordinates directly (stadium pieces). */
  projectDL(d: number, l: number, z = 0, out?: Projected): Projected {
    const s = this.scaleAtD(d)
    const o = out ?? { x: 0, y: 0, s: 1 }
    o.x = this.originX + (l - this.LAT / 2) * this.cfg.ppm * s
    o.y = this.originY + this.depthPx(d) - z * this.cfg.ppm * this.cfg.zScale * s
    o.s = s
    return o
  }

  project(x: number, y: number, z = 0, out?: Projected): Projected {
    return this.projectDL(this.depthOf(x, y), this.lateralOf(x, y), z, out)
  }

  /** Pitch point (meters) under a world pixel. */
  unproject(px: number, py: number): { x: number; y: number } {
    const d = this.depthAt(py)
    const l = this.LAT / 2 + (px - this.originX) / (this.cfg.ppm * this.scaleAtD(d))
    return this.portrait ? { x: FIELD.length - d, y: l } : { x: l, y: d }
  }
}
