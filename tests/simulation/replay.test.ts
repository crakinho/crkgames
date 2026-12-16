import { describe, expect, it } from "vitest"
import { fingerprint, recordOf, replay } from "../../src/match/MatchReplay"
import { playMatch } from "./agents"

describe("deterministic replay (seed, catalog, tuning, inputs on the musical clock)", () => {
  for (const d of ["easy", "normal", "hard"] as const) {
    it(`${d}: a recorded match plays back identically`, () => {
      const orig = playMatch("good", 17, d, 75, 1000 / 60, true, undefined, true)
      const rec = JSON.parse(JSON.stringify(recordOf(orig)))
      expect(rec.inputs.length).toBeGreaterThan(50)
      const r = replay(rec)
      expect(r.warnings).toEqual([])
      expect(r.session.state.score).toEqual(orig.state.score)
      expect(r.session.rhythm.stats).toEqual(orig.rhythm.stats)
      expect(fingerprint(r.session)).toBe(rec.result)
      expect(r.same).toBe(true)
    }, 60_000)
  }

  it("another tuning is reported, not hidden", () => {
    const orig = playMatch("good", 4, "normal", 20, 1000 / 60, true, undefined, true)
    const rec = { ...recordOf(orig), catalog: "0.8.9", config: "deadbeef" }
    expect(replay(rec).warnings.length).toBe(2)
    // the inputs are what drives it: without them the match goes another way
    expect(replay({ ...recordOf(orig), inputs: [] }).same).toBe(false)
  }, 60_000)
})
