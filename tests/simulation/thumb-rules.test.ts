import { describe, expect, it } from "vitest"
import { TEMPO } from "../../src/config/tempo.config"
import { fits, pairGap, type ThumbNote } from "../../src/rhythm/ThumbRules"
import type { RhythmCommand } from "../../src/types/commands"
import { playMatch } from "./agents"

/**
 * Two-thumb playability over whole matches: every note that reaches the track respects the spacing
 * of ThumbRules against every other note (cancelled notes never had to be played, so they don't count).
 */
describe("two thumbs: no note pair is closer than the rules allow", () => {
  for (const difficulty of ["easy", "normal", "hard"] as const) {
    it(`${difficulty}: reverse portrait, perfect and good players`, () => {
      const g = TEMPO[difficulty].thumb
      let checked = 0
      for (const [agent, seed] of [["perfect", 31], ["good", 32]] as const) {
        const notes: RhythmCommand[] = []
        let hooked = false
        playMatch(agent, seed, difficulty, 120, 1000 / 60, true, (s) => {
          if (hooked) return
          hooked = true
          s.bus.on("COMMAND_CREATED", ({ command }) => notes.push(command))
        }, true)
        const live = notes.filter((c) => c.state !== "cancelled" || c.judgement !== undefined).sort((a, b) => a.idealMs - b.idealMs)
        const asThumb = (c: RhythmCommand): ThumbNote => ({ t: c.idealMs, lanes: c.kind === "chord" && c.lane2 !== undefined ? [c.lane, c.lane2] : [c.lane], until: c.kind === "hold" && c.holdMs ? c.idealMs + c.holdMs : undefined })
        for (let i = 0; i < live.length; i++) {
          const a = asThumb(live[i])
          const near = live.filter((c, j) => j !== i && Math.abs(c.idealMs - live[i].idealMs) < 3000).map(asThumb)
          if (!fits(a.t, a.lanes, a.until, near, g)) {
            const bad = near.filter((n) => !fits(a.t, a.lanes, a.until, [n], g))[0]
            throw new Error(`${difficulty}/${agent}: note at ${a.t} on ${a.lanes} too close to ${bad?.t} on ${bad?.lanes}`)
          }
          checked++
        }
      }
      expect(checked).toBeGreaterThan(100)
    }, 120_000)
  }

  it("the gaps make sense: alternating thumbs < same column < same thumb on another column", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      const g = TEMPO[d].thumb
      expect(pairGap(0, 2, g)).toBeLessThan(pairGap(0, 0, g))
      expect(pairGap(0, 0, g)).toBeLessThan(pairGap(0, 1, g))
      expect(pairGap(2, 3, g)).toBe(g.sameThumb)
    }
  })

  it("a hold keeps its thumb busy until the release; the other thumb stays free", () => {
    const g = TEMPO.normal.thumb
    const hold: ThumbNote = { t: 1000, lanes: [1], until: 2000 }
    expect(fits(1500, [0], undefined, [hold], g)).toBe(false)
    expect(fits(2000 + g.sameThumb, [0], undefined, [hold], g)).toBe(true)
    expect(fits(1500, [3], undefined, [hold], g)).toBe(true)
  })
})
