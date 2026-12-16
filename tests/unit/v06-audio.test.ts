import { describe, expect, it } from "vitest"
import { safetyCurve } from "../../src/audio/OutputBus"
import { MUSIC } from "../../src/config/music.config"
import { AUDIO } from "../../src/config/audio.config"

/** v0.6 audio: the shared output stage and the voice limits. */
describe("v0.6 output stage", () => {
  const c = safetyCurve(4097)
  const at = (x: number) => c[Math.round(((x / 2 + 1) / 2) * (c.length - 1))]

  it("leaves the level unchanged up to 0.9 of full scale", () => {
    for (const x of [-0.9, -0.5, -0.1, 0, 0.25, 0.6, 0.89]) expect(at(x)).toBeCloseTo(x, 3)
  })

  it("never reaches full scale, even at twice the level, and keeps rising (no flat cut)", () => {
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1])
    expect(Math.max(...c)).toBeLessThan(1)
    expect(at(1.2)).toBeGreaterThan(at(1))
    expect(at(-2)).toBeGreaterThan(-1)
  })

  it("limits: voices at once above the measured mean, duplicates only within a few ms", () => {
    expect(MUSIC.maxLiveVoices).toBeGreaterThan(42)
    expect(AUDIO.sfx.dedupMs).toBeLessThanOrEqual(40)
  })
})