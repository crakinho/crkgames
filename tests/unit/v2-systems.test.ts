import { AGENCY } from "../../src/config/agency.config"
import { describe, expect, it } from "vitest"
import { BALANCE } from "../../src/config/balance.config"
import { DIFFICULTIES, type DifficultyId } from "../../src/config/difficulty.config"
import { EventBus } from "../../src/core/EventBus"
import { SeededRandom } from "../../src/core/SeededRandom"
import { TEAMS } from "../../src/data"
import { decideCpuShot } from "../../src/football/actions/ShotAction"
import type { Judgement } from "../../src/types/commands"
import { recordForm } from "../../src/match/FormSystem"
import { integrityGain, integrityHit, integrityTick, recompositionFactor } from "../../src/match/DefensiveIntegritySystem"
import { applyJudgementToStreak, streakMultiplier } from "../../src/match/ErrorStreakSystem"
import type { MatchContext } from "../../src/match/MatchContext"
import { MatchState } from "../../src/match/MatchState"
import { threatTarget, updateThreat } from "../../src/match/ThreatSystem"
import { laneActionsFor, resolveContext, updateContext } from "../../src/rhythm/ActionContextResolver"
import { RhythmEngine } from "../../src/rhythm/RhythmEngine"
import type { GameEvents } from "../../src/types/events"

const ctxOf = (difficulty: DifficultyId = "normal", seed = 1): MatchContext => {
  const state = new MatchState(TEAMS[0], TEAMS[1], 180000, seed)
  state.phase = "play"
  state.setPiece = null
  return { state, bus: new EventBus<GameEvents>(), rng: new SeededRandom(seed), difficulty: DIFFICULTIES[difficulty] }
}
const userPlayer = (c: MatchContext) => c.state.teamPlayers(0).find((p) => !p.isKeeper)!
const cpuPlayer = (c: MatchContext) => c.state.teamPlayers(1).find((p) => !p.isKeeper)!

describe("context transitions", () => {
  it("follows effective possession, disputes, set pieces and critical saves", () => {
    const c = ctxOf()
    c.state.ball.ownerId = userPlayer(c).id
    expect(resolveContext(c.state, false, false)).toBe("ATTACK")
    c.state.ball.ownerId = cpuPlayer(c).id
    expect(resolveContext(c.state, false, false)).toBe("DEFENSE")
    expect(resolveContext(c.state, true, false)).toBe("CRITICAL_SAVE")
    c.state.ball.ownerId = -1
    expect(resolveContext(c.state, false, true)).toBe("CONTESTED")
    c.state.phase = "kickoff"
    expect(resolveContext(c.state, false, false)).toBe("SET_PIECE")
  })
  it("emits one CONTEXT_CHANGED with a HUD label and maps columns atomically", () => {
    const c = ctxOf()
    const seen: string[] = []
    c.bus.on("CONTEXT_CHANGED", (e) => seen.push(`${e.to}:${e.label}`))
    c.state.ball.ownerId = cpuPlayer(c).id
    updateContext(c, false, false, false)
    updateContext(c, false, false, false)
    c.state.ball.ownerId = userPlayer(c).id
    updateContext(c, false, false, true)
    expect(seen).toEqual(["DEFENSE:DEFESA", "ATTACK:CONTRA-ATAQUE"])
    expect(laneActionsFor("ATTACK")).toEqual(["pass", "carry", "shot", "dribble"])
    expect(laneActionsFor("DEFENSE")).toEqual(["mark", "press", "slide", "duel"])
    expect(laneActionsFor("CRITICAL_SAVE")[3]).toBe("save")
  })
})

describe("neutral cancellation", () => {
  it("a cancelled note is never judged and never counts as an error", () => {
    const bus = new EventBus<GameEvents>()
    const r = new RhythmEngine(DIFFICULTIES.normal, bus)
    const judged: string[] = []
    r.onJudged = (cm) => judged.push(cm.judgement!)
    const cm = r.create(0, { action: "mark", context: "DEFENSE", idealMs: 1000, actorId: 1, targetId: 2, planId: 1, consequence: "" })
    r.cancel(cm.id, "possession-changed", 500)
    r.update(3000)
    expect(judged).toEqual([])
    expect(cm.state).toBe("cancelled")
    expect(r.stats.miss + r.stats.fail).toBe(0)
  })
})

describe("error streak", () => {
  it("errors grow it, RUIM leaves it, perfect/great reset it, good reduces it", () => {
    const c = ctxOf()
    applyJudgementToStreak(c, "wrong", false)
    applyJudgementToStreak(c, "miss", false)
    expect(c.state.errorStreak).toBe(1)
    applyJudgementToStreak(c, "fail", false)
    applyJudgementToStreak(c, "wrong", false)
    expect(c.state.errorStreak).toBe(3)
    applyJudgementToStreak(c, "good", false)
    expect(c.state.errorStreak).toBe(2)
    applyJudgementToStreak(c, "great", false)
    expect(c.state.errorStreak).toBe(0)
  })
  it("penalty multiplier grows gently per error and saturates (v0.5: one error, one consequence)", () => {
    expect(streakMultiplier(0)).toBe(1)
    expect(streakMultiplier(1)).toBe(1)
    expect(streakMultiplier(2)).toBeCloseTo(1 + AGENCY.streak.growth)
    expect(streakMultiplier(3)).toBeCloseTo(1 + 2 * AGENCY.streak.growth)
    expect(streakMultiplier(40)).toBe(AGENCY.streak.cap)
  })
  it("thresholds per difficulty follow the spec", () => {
    const k = (d: DifficultyId) => DIFFICULTIES[d].consequences
    expect([k("easy").defensiveChanceStreak, k("normal").defensiveChanceStreak, k("hard").defensiveChanceStreak]).toEqual([5, 3, 2])
    expect([k("easy").defensiveGoalStreak, k("normal").defensiveGoalStreak, k("hard").defensiveGoalStreak]).toEqual([6, 4, 3])
    expect([k("easy").offensiveTurnoverStreak, k("normal").offensiveTurnoverStreak]).toEqual([3, 2])
    expect(k("hard").offensiveTurnoverStreak).toBeLessThanOrEqual(2)
  })
})

describe("defensive integrity", () => {
  it("drops on failures, recovers on successes and with time, clamped 0..100", () => {
    const c = ctxOf("hard")
    for (let i = 0; i < 5; i++) integrityHit(c)
    expect(c.state.integrity).toBe(0)
    expect(recompositionFactor(c)).toBeCloseTo(1 - DIFFICULTIES.hard.consequences.recompositionDelay)
    integrityGain(c)
    expect(c.state.integrity).toBe(DIFFICULTIES.hard.consequences.integrityGain)
    c.state.context = "DEFENSE"
    integrityTick(c, 1000)
    expect(c.state.integrity).toBe(DIFFICULTIES.hard.consequences.integrityGain)
    c.state.context = "ATTACK"
    integrityTick(c, 1000)
    expect(c.state.integrity).toBeCloseTo(DIFFICULTIES.hard.consequences.integrityGain + BALANCE.integrity.regenPerSecond)
    integrityGain(c, 500)
    expect(c.state.integrity).toBe(100)
  })
})

describe("threat", () => {
  it("is zero with the ball, rises near the user goal and with errors, and is smoothed", () => {
    const c = ctxOf()
    c.state.possession = 0
    expect(threatTarget(c)).toBe(0)
    const cpu = cpuPlayer(c)
    c.state.possession = 1
    c.state.ball.ownerId = cpu.id
    c.state.ball.pos.x = 60
    c.state.ball.pos.y = 34
    const far = threatTarget(c)
    c.state.ball.pos.x = 8
    const near = threatTarget(c)
    expect(near).toBeGreaterThan(far)
    c.state.errorStreak = 3
    c.state.integrity = 20
    expect(threatTarget(c)).toBeGreaterThan(near)
    c.state.threat = 0
    updateThreat(c, 16)
    expect(c.state.threat).toBeGreaterThan(0)
    expect(c.state.threat).toBeLessThan(threatTarget(c))
  })
})

describe("critical save", () => {
  const J = { perfect: "perfect", great: "great", good: "good", bad: "miss", awful: "fail" } as const
  /** `before` = the main notes before the save (the build-up the form reads); default: one PERFEITO. */
  const outcomes = (tier: "perfect" | "great" | "good" | "bad" | "awful" | null, atGoal = false, n = 400, before: Judgement[] = ["perfect"]) => {
    const c = ctxOf()
    before.forEach((j, i) => recordForm(c.state, i + 1, j))
    if (tier) recordForm(c.state, 99, J[tier])
    const r: Record<string, number> = {}
    for (let i = 0; i < n; i++) {
      const o = decideCpuShot(c, { x: 10, y: 34 }, "save", tier, atGoal, tier ? 99 : -1)
      r[o] = (r[o] ?? 0) + 1
    }
    return r
  }
  it("perfect = clean save, great = save with rebound/parry, never a goal", () => {
    expect(outcomes("perfect")).toEqual({ catch: 400 })
    const g = outcomes("great")
    expect(g.goal ?? 0).toBe(0)
    expect((g.parry ?? 0) + (g.rebound ?? 0)).toBe(400)
  })
  it("v0.5: the same save in the same spot always gives the same result (no roll)", () => {
    for (const t of ["perfect", "great", "good", "bad", "awful"] as const) expect(Object.keys(outcomes(t, false, 50)).length).toBe(1)
    // a BOM save keeps a non-clear shot out (rebound); the streak no longer changes the result
    expect(outcomes("good")).toEqual(outcomes("good", true))
  })
  it("v0.5: the build-up before the save does not decide it; a perfect save still holds", () => {
    const weak = ["good", "great"] as Judgement[]
    expect(outcomes("perfect", false, 400, weak)).toEqual({ catch: 400 })
    expect(outcomes("great", false, 400, weak).goal ?? 0).toBe(0)
  })
  it("a missed save is a probable goal and a failed one is always a goal", () => {
    const m = outcomes("bad")
    expect(m.goal / 400).toBeGreaterThan(0.6)
    expect(outcomes(null)).toEqual({ goal: 400 })
  })
})
