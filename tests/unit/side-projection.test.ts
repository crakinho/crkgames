import { describe, expect, it } from "vitest"
import { FIELD } from "../../src/config/field.config"
import { SideProjection } from "../../src/rendering/side/SideProjection"

describe("v0.7.0 side projection", () => {
  for (const [name, w, h] of [["portrait", 270, 584], ["landscape", 584, 270]] as const) {
    const p = new SideProjection(w, h, Math.round(h * 0.5))
    it(`${name}: the whole pitch fits the world, near is lower and larger than far`, () => {
      const a = p.project(0, 0)
      const b = p.project(FIELD.length, FIELD.width)
      expect(a.x).toBeGreaterThan(0)
      expect(b.x).toBeLessThan(p.width)
      const far = p.project(50, 0)
      const near = p.project(50, FIELD.width)
      expect(near.y).toBeGreaterThan(far.y)
      expect(near.s).toBeGreaterThan(far.s)
      // the near touchline stays above the bottom of the pitch picture (the track's area)
      expect(near.y).toBeLessThanOrEqual(p.fieldBottom)
    })
    it(`${name}: unproject inverts project; the camera reaches both goals and stops just behind them`, () => {
      const q = p.project(31.5, 22.4)
      const u = p.unproject(q.x, q.y)
      expect(u.x).toBeCloseTo(31.5, 4)
      expect(u.y).toBeCloseTo(22.4, 4)
      expect(p.camMax).toBeGreaterThan(p.camMin)
      // both goal mouths can be seen
      expect(p.project(-1, 34).x).toBeGreaterThanOrEqual(p.camMin)
      expect(p.project(FIELD.length + 1, 34).x).toBeLessThanOrEqual(p.camMax + w)
      // never more than about 4 m of ground behind a goal line on the near touchline
      expect(p.unproject(p.camMin, p.yNear).x).toBeGreaterThan(-4)
      expect(p.unproject(p.camMax + w, p.yNear).x).toBeLessThan(FIELD.length + 4)
    })
  }
})
