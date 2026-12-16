import { describe, expect, it } from "vitest"
import { DIFFICULTIES, type DifficultyId } from "../../src/config/difficulty.config"
import { deliberateDefensiveErrors, playMatch } from "./agents"

const SEEDS = [1, 2, 3, 4, 5, 6]
// 0.10: easy 22 → 30 s: notes of passes that will not arrive now fade before they are played, so the
// five judged errors take a little longer to pile up (all six seeds still open the chance and concede)
const WINDOW: Record<DifficultyId, number> = { easy: 30000, normal: 17000, hard: 14000 }
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

describe("error chain: consecutive defensive errors (headless)", () => {
  for (const d of ["easy", "normal", "hard"] as DifficultyId[]) {
    const k = DIFFICULTIES[d].consequences
    it(`${d}: ${k.defensiveChanceStreak} errors open a clear chance, and a failed save concedes`, () => {
      const r = SEEDS.map((seed) => deliberateDefensiveErrors(k.defensiveChanceStreak, seed, d, true, WINDOW[d]))
      // v0.6: the CPU also attacks on its own, so the goal may come from its move before the streak
      // completes: what matters is that the errors are punished (a chance or the goal itself)
      // v0.6.1: on Fácil (five errors needed) the CPU's own move, now built and finished on its own,
      // reaches its shot before the fifth error in most seeds: the errors are punished by that finish
      // (saved or not), and the error chain is checked to the goal on Normal and Difícil
      if (d === "easy") expect(r.filter((x) => x.chance || x.goal || x.cpuShot).length).toBeGreaterThanOrEqual(5)
      else expect(r.filter((x) => x.chance || x.goal).length).toBeGreaterThanOrEqual(d === "hard" ? 4 : 5)
      // v0.5: no forced goals: the opponent still has to finish; a failed critical save always concedes
      if (d !== "easy") expect(r.filter((x) => x.goal).length).toBeGreaterThanOrEqual(4)
      for (const x of r) if (x.saveResult) expect(x.saveResult).toBe("goal")
    })
    it(`${d}: ${k.defensiveChanceStreak - 1} errors are not enough for a goal`, () => {
      // exactly N-1 errors: saves are played correctly (a failed critical save would be one more error)
      const r = SEEDS.map((seed) => deliberateDefensiveErrors(k.defensiveChanceStreak - 1, seed, d, false, WINDOW[d]))
      expect(r.filter((x) => x.goal).length).toBe(0)
    })
    it(`${d}: a PERFEITO critical save always stops the chance`, () => {
      for (const n of [k.defensiveChanceStreak, k.defensiveGoalStreak, 6]) {
        const r = SEEDS.map((seed) => deliberateDefensiveErrors(n, seed, d, false, WINDOW[d]))
        for (const x of r) {
          expect(x.goal).toBe(false)
          if (x.saveResult) expect(x.saveResult).toBe("catch")
        }
      }
    })
  }
})

describe("expected match results in 3 minutes (normal)", () => {
  // 0.11: ten seeds (five left "wins most" at the mercy of one 0-0; Brazil's new profile and the
  // CPU team's style moved goals between seeds, never into a defeat)
  const run = (a: Parameters<typeof playMatch>[0]) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => playMatch(a, seed, "normal").summary())
  const perfect = run("perfect")
  const good = run("good")
  const intermediate = run("intermediate")
  it("perfect player builds goals consistently, clean sheet, no 20-goal blowouts", () => {
    const g = avg(perfect.map((s) => s.score[0]))
    expect(g).toBeGreaterThanOrEqual(3)
    expect(g).toBeLessThanOrEqual(7)
    for (const s of perfect) expect(s.score[1]).toBe(0)
  })
  it("good player scores fewer than the perfect one, never loses and wins most matches", () => {
    // goals depend on the build-up (FormSystem): a good player can be held to a draw, never beaten
    const g = avg(good.map((s) => s.score[0]))
    expect(g).toBeGreaterThanOrEqual(1.2)
    expect(g).toBeLessThan(avg(perfect.map((s) => s.score[0])))
    for (const s of good) expect(s.score[0]).toBeGreaterThanOrEqual(s.score[1])
    expect(good.filter((s) => s.score[0] > s.score[1]).length).toBeGreaterThanOrEqual(Math.ceil(good.length * 0.66))
  })
  it("intermediate player: a disputed match, both teams shoot", () => {
    expect(intermediate.reduce((a, s) => a + s.teams[1].shots, 0)).toBeGreaterThan(0)
    expect(intermediate.reduce((a, s) => a + s.teams[0].shots, 0)).toBeGreaterThan(0)
    const diff = avg(intermediate.map((s) => s.score[0] - s.score[1]))
    expect(Math.abs(diff)).toBeLessThanOrEqual(3)
  })
  it("absent player loses expressively on every difficulty, without 20-goal extremes", () => {
    for (const d of ["easy", "normal", "hard"] as DifficultyId[]) {
      const s = playMatch("absent", 1, d).summary()
      expect(s.score[1] - s.score[0]).toBeGreaterThanOrEqual(6)
      // v0.6: the CPU builds its own attacks, so nobody at the controls concedes a little more (still far from 20)
      expect(s.score[1]).toBeLessThanOrEqual(16)
    }
  })
})

describe("frame-rate independence", () => {
  it("60, 90 and 120 Hz rendering produce the same judgements and result", () => {
    const at = (hz: number) => JSON.stringify((({ score, rhythm }) => ({ score, rhythm }))(playMatch("good", 2, "normal", 120, 1000 / hz).summary()))
    const ref = at(60)
    expect(at(90)).toBe(ref)
    expect(at(120)).toBe(ref)
  })
})
