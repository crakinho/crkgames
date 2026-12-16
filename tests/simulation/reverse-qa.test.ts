import { describe, expect, it } from "vitest"
import { deliberateDefensiveErrors, playMatch } from "./agents"

/** Reverse Highway QA: frame rate, spam, no input and deliberate errors on the hardest level. */
describe("Reverse Highway QA", () => {
  it("frame rate never changes a judgement (30 / 60 / 120 / 240 FPS, perfect player)", () => {
    for (const fps of [30, 60, 120, 240]) {
      const s = playMatch("perfect", 5, "hard", 90, 1000 / fps, true, undefined, true)
      const st = s.rhythm.stats
      expect(st.fail + st.miss + st.wrong, `${fps} fps`).toBe(0)
      expect(st.perfect, `${fps} fps`).toBeGreaterThan(80)
      expect(s.state.telemetry.holds.broken, `${fps} fps`).toBe(0)
    }
  }, 120_000)
  it("spamming every button is never rewarded", () => {
    const spam = playMatch("spam", 7, "normal", 120, 1000 / 60, true, undefined, true)
    const perfect = playMatch("perfect", 7, "normal", 120, 1000 / 60, true, undefined, true)
    const ok = (s: typeof spam) => s.rhythm.stats.perfect + s.rhythm.stats.great + s.rhythm.stats.good
    expect(ok(spam)).toBeLessThan(ok(perfect) * 0.35)
    expect(spam.state.score[0]).toBeLessThanOrEqual(perfect.state.score[0])
  }, 120_000)
  it("without input the match keeps running and the opponent gets through", () => {
    const s = playMatch("absent", 9, "normal", 150, 1000 / 60, true, undefined, true)
    expect(s.state.phase).toBe("finished")
    expect(s.state.score[1]).toBeGreaterThan(0)
  }, 120_000)
  it("hard: 2 defensive errors open a clear chance, 3 lead to a likely goal (seeds)", () => {
    let chances2 = 0
    let goals3 = 0
    const seeds = [3, 4, 5, 6, 7, 8]
    for (const seed of seeds) {
      if (deliberateDefensiveErrors(2, seed, "hard", false, 14000, true, true).chance) chances2++
      if (deliberateDefensiveErrors(3, seed, "hard", true, 16000, true, true).goal) goals3++
    }
    // eslint-disable-next-line no-console
    console.log("hard reverse", { chances2, goals3, of: seeds.length })
    expect(chances2).toBeGreaterThanOrEqual(seeds.length * 0.6)
    expect(goals3).toBeGreaterThanOrEqual(seeds.length * 0.5)
  }, 240_000)
})
