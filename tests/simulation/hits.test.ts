import { describe, expect, it } from "vitest"
import type { DifficultyId } from "../../src/config/difficulty.config"
import type { AgentKind } from "./agents"
import { matrixMatch } from "./matrix"

/** 0.10: hits without effect (a right note whose action never happened) under the audit's method. */
describe("hits without effect", () => {
  for (const d of ["easy", "normal", "hard"] as DifficultyId[])
    it(`${d}: under 1.3% for perfect, intermediate and random players, no invalid state`, () => {
      let succ = 0
      let wasted = 0
      for (const a of ["perfect", "intermediate", "random"] as AgentKind[])
        for (const seed of [11, 12, 13]) {
          const r = matrixMatch(a, seed, d, 120)
          succ += r.mainSuccess
          wasted += r.wasted
          expect(r.invalid).toBe(0)
          expect(r.finished).toBe(true)
        }
      expect(wasted / succ).toBeLessThan(0.013)
    }, 120_000)
})
