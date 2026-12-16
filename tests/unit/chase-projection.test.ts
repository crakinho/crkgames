import { describe, expect, it } from "vitest"
import { REVERSE } from "../../src/config/reverse.config"
import { ChaseProjection } from "../../src/rendering/chase/ChaseProjection"

describe("ChaseProjection landscape framing", () => {
  it("widens the view at the same focus row and preserves the sightline to the ball", () => {
    const focus = { x: 60, y: 34 }
    const p = new ChaseProjection(480, 270, REVERSE.landscapeHitFrac)
    const legacyK = (REVERSE.landscapeHitFrac - REVERSE.horizonFrac) * p.height * REVERSE.hitDistance
    for (const frac of [REVERSE.ballFracAttack + p.shift, REVERSE.ballFracDefend + p.shift]) {
      const row = frac * p.height
      const legacyDepth = legacyK / (row - p.yh)
      p.camX = focus.x - p.dzAt(row)
      p.camY = focus.y
      const projected = p.project(focus.x, focus.y)
      const teammate = p.project(focus.x, focus.y + 10)
      expect(p.dz(focus.x) / legacyDepth).toBeCloseTo(1.20)
      expect(projected.y).toBeCloseTo(row)
      expect(p.project(focus.x, focus.y, 1).y).toBeLessThan(row)
      expect((teammate.x - projected.x) / ((10 * p.F) / legacyDepth)).toBeCloseTo(1 / 1.20)
    }
  })

  it("retains the original portrait depth and scale", () => {
    const p = new ChaseProjection(270, 585)
    const row = p.height * REVERSE.hitFrac
    expect(p.dzAt(row)).toBeCloseTo(REVERSE.hitDistance)
    expect(p.scaleAt(p.xAt(row))).toBeCloseTo(REVERSE.spriteScaleAtHit)
  })
})
