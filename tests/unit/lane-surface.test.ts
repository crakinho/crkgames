import { describe, expect, it } from "vitest"
import { reverseLaneAt } from "../../src/input/LaneSurface"

// portrait Reverse Highway shape: narrow at the receivers (top), wide at the buttons (bottom)
const t = { cx: 135, hitY: 300, bottomY: 500, hitHalf: 60, bottomHalf: 130 }

describe("v0.7.1 touch surface on the track", () => {
  it("maps the columns at the bottom edge", () => {
    expect([10, 100, 160, 230, 262].map((x) => reverseLaneAt(t, x, 499))).toEqual([0, 1, 2, 3, 3])
  })
  it("follows the perspective: the same x is another column higher up", () => {
    // x = 80 is column 1 at the bottom, column 0 near the receivers (narrower track)
    expect(reverseLaneAt(t, 80, 499)).toBe(1)
    expect(reverseLaneAt(t, 80, 302)).toBe(0)
  })
  it("ignores touches outside the trapezoid", () => {
    expect(reverseLaneAt(t, 20, 305)).toBeNull() // left of the narrow top
    expect(reverseLaneAt(t, 135, 520)).toBeNull() // below: the buttons
    expect(reverseLaneAt(t, 135, 250)).toBeNull() // well above the receivers
  })
  it("reaches the receiver rings just over the hit line", () => {
    expect(reverseLaneAt(t, 135 + 40, 300 - 10)).toBe(3)
  })
  it("column borders line up with the drawn column centers", () => {
    for (let col = 0; col < 4; col++) {
      for (const f of [0, 0.5, 1]) {
        const half = t.bottomHalf + (t.hitHalf - t.bottomHalf) * f
        const x = t.cx - half + ((half * 2) / 4) * (col + 0.5)
        const y = t.bottomY - (t.bottomY - t.hitY) * f
        expect(reverseLaneAt(t, x, y)).toBe(col)
      }
    }
  })
})