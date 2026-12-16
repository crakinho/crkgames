import { describe, expect, it } from "vitest"
import { DIFFICULTIES } from "../../src/config/difficulty.config"
import { judge, windowsFor } from "../../src/rhythm/TimingEvaluator"
import { ComboSystem } from "../../src/rhythm/ComboSystem"
import { InputBuffer } from "../../src/rhythm/InputBuffer"
import { LatencyCalibration } from "../../src/rhythm/LatencyCalibration"

describe("TimingEvaluator", () => {
  for (const d of Object.values(DIFFICULTIES)) {
    const w = windowsFor(d)
    it(`window edges (${d.id})`, () => {
      expect(judge(0, w, true)).toBe("perfect")
      expect(judge(d.perfectMs, w, true)).toBe("perfect")
      expect(judge(-d.perfectMs, w, true)).toBe("perfect")
      expect(judge(d.perfectMs + 1, w, true)).toBe("great")
      expect(judge(-(d.greatMs + 1), w, true)).toBe("good")
      expect(judge(d.maxMs, w, true)).toBe("good")
      expect(judge(d.maxMs + 1, w, true)).toBe("miss")
      expect(judge(d.earlyMissMs + 1, w, true)).toBeNull()
    })
  }
  it("wrong button inside the window is penalized", () => {
    const w = windowsFor(DIFFICULTIES.normal)
    expect(judge(0, w, false)).toBe("wrong")
  })
  it("window scale tightens penalties", () => {
    const w = windowsFor(DIFFICULTIES.normal, 0.8)
    expect(judge(100, w, true)).toBe("great")
  })
})

describe("ComboSystem", () => {
  it("perfect and great build the combo, errors break it", () => {
    const c = new ComboSystem()
    c.apply("perfect")
    c.apply("great")
    c.apply("good")
    expect(c.combo).toBe(2)
    expect(c.perfectStreak).toBe(0)
    c.apply("miss")
    expect(c.combo).toBe(0)
    expect(c.maxCombo).toBe(2)
  })
  it("tracks absolute perfect streak and milestones every 5", () => {
    const c = new ComboSystem()
    const m = [1, 2, 3, 4, 5].map(() => c.apply("perfect"))
    expect(m).toEqual([false, false, false, false, true])
    expect(c.maxPerfectStreak).toBe(5)
  })
})

describe("InputBuffer", () => {
  it("detects chords of different buttons", () => {
    const b = new InputBuffer(50)
    b.push({ lane: 0, tMs: 1000 })
    b.push({ lane: 2, tMs: 1010 })
    b.push({ lane: 3, tMs: 1020 })
    expect(b.drain(1040)).toEqual([])
    const g = b.drain(1100)
    expect(g).toHaveLength(1)
    expect(g[0].chord).toBe(true)
  })
  it("debounces repeated presses of the same button", () => {
    const b = new InputBuffer(50)
    b.push({ lane: 0, tMs: 1000 })
    b.push({ lane: 0, tMs: 1030 })
    const g = b.drain(2000)
    expect(g).toHaveLength(1)
    expect(g[0].presses).toHaveLength(1)
  })
})

describe("LatencyCalibration", () => {
  it("applies the offset and averages samples robustly", () => {
    const l = new LatencyCalibration(30)
    expect(l.apply(1000)).toBe(970)
    expect(LatencyCalibration.fromSamples([20, 22, 18, 21, 500, -400, 19, 20, 21, 20])).toBeGreaterThan(15)
  })
})
