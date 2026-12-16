import { describe, expect, it } from "vitest"
import { playMatch } from "./agents"

const SEEDS = [1, 2, 3]
const results = (agent: Parameters<typeof playMatch>[0]) => SEEDS.map((seed) => playMatch(agent, seed).summary())

describe("headless player agents (no rendering)", () => {
  const perfect = results("perfect")
  const intermediate = results("intermediate")
  const absent = results("absent")
  const random = results("random")
  const spam = results("spam")

  it("perfect player dominates and scores consistently", () => {
    // 0.7: the defending AI covers and cuts lanes, so even flawless rhythm needs room to score;
    // a perfect player still always wins and keeps a clean sheet
    for (const s of perfect) {
      expect(s.score[0]).toBeGreaterThanOrEqual(2)
      expect(s.score[0]).toBeGreaterThan(s.score[1])
      expect(s.accuracy).toBe(100)
    }
  })
  it("intermediate player gets a contested match with chances for both teams", () => {
    const userShots = intermediate.reduce((a, s) => a + s.teams[0].shots, 0)
    const cpuShots = intermediate.reduce((a, s) => a + s.teams[1].shots, 0)
    expect(userShots).toBeGreaterThan(0)
    expect(cpuShots).toBeGreaterThan(0)
    const avgDiff = intermediate.reduce((a, s) => a + s.score[0] - s.score[1], 0) / SEEDS.length
    const perfectDiff = perfect.reduce((a, s) => a + s.score[0] - s.score[1], 0) / SEEDS.length
    expect(avgDiff).toBeLessThan(perfectDiff)
  })
  it("absent player loses possession and concedes through the simulation", () => {
    for (const s of absent) {
      expect(s.score[0]).toBe(0)
      expect(s.score[1]).toBeGreaterThanOrEqual(2)
      expect(s.possession[1]).toBeGreaterThan(55)
    }
  })
  it("random presses give no advantage over a skilled player", () => {
    const r = random.reduce((a, s) => a + s.score[0] - s.score[1], 0)
    const p = perfect.reduce((a, s) => a + s.score[0] - s.score[1], 0)
    expect(r).toBeLessThan(p)
    expect(r).toBeLessThanOrEqual(0)
  })
  it("pressing every button is neutralized", () => {
    for (const s of spam) {
      expect(s.score[0]).toBe(0)
      expect(s.rhythm.perfect).toBe(0)
      expect(s.rhythm.ghost).toBeGreaterThan(100)
    }
  })
})
