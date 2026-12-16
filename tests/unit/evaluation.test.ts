import { describe, expect, it } from "vitest"
import { EventBus } from "../../src/core/EventBus"
import { ScoreKeeper, comboMultiplier, evaluate, rankOf, weightedAccuracy } from "../../src/match/Evaluation"
import type { MatchSummary } from "../../src/match/MatchStatistics"
import { MemoryStore } from "../../src/platform/Storage"
import { STATS_KEY, STATS_KEY_V1, StatisticsStorage, migrateStats } from "../../src/storage/StatisticsStorage"
import type { GameEvents } from "../../src/types/events"
import type { RhythmCommand } from "../../src/types/commands"
import { playMatch } from "../simulation/agents"

const stats = (o: Partial<Record<string, number>>) => ({ perfect: 0, great: 0, good: 0, miss: 0, wrong: 0, fail: 0, maxCombo: 0, maxPerfectStreak: 0, ghost: 0, ...o })

describe("post-match evaluation", () => {
  it("ranks follow the documented thresholds; S+ needs a match without misses", () => {
    expect(rankOf(99, 0, 100)).toBe("S+")
    expect(rankOf(99, 1, 100)).toBe("S")
    expect(rankOf(98, 0, 100)).toBe("S+")
    expect(rankOf(95, 3, 100)).toBe("S")
    expect(rankOf(94.9, 0, 100)).toBe("A")
    expect(rankOf(90, 0, 100)).toBe("A")
    expect(rankOf(80, 0, 100)).toBe("B")
    expect(rankOf(65, 0, 100)).toBe("C")
    expect(rankOf(64.9, 0, 100)).toBe("D")
    expect(rankOf(100, 0, 0)).toBe("D")
  })

  it("weighted accuracy: PERFEITO 1, ÓTIMO 0.8, BOM 0.5, errors 0", () => {
    expect(weightedAccuracy(stats({ perfect: 10 }))).toBe(100)
    expect(weightedAccuracy(stats({ perfect: 5, great: 5 }))).toBe(90)
    expect(weightedAccuracy(stats({ good: 1, miss: 1 }))).toBe(25)
  })

  it("combo multiplier grows in steps and has a ceiling", () => {
    expect(comboMultiplier(0)).toBe(1)
    expect(comboMultiplier(10)).toBeCloseTo(1.1)
    expect(comboMultiplier(500)).toBe(2)
  })

  it("score: judged notes with the combo, phrase steps worth half, holds and specials add", () => {
    const bus = new EventBus<GameEvents>()
    let combo = 0
    const k = new ScoreKeeper(bus, () => combo)
    const cmd = (role: "main" | "sub") => ({ role }) as unknown as RhythmCommand
    bus.emit("COMMAND_EVALUATED", { command: cmd("main"), judgement: "perfect", deltaMs: 0 })
    combo = 10
    bus.emit("COMMAND_EVALUATED", { command: cmd("sub"), judgement: "perfect", deltaMs: 0 })
    bus.emit("COMMAND_EVALUATED", { command: cmd("main"), judgement: "miss", deltaMs: 0 })
    bus.emit("HOLD_ENDED", { command: cmd("main"), result: "complete", kept: 1 })
    bus.emit("SPECIAL_ACTIVATED", { kind: "power-shot", tier: "perfect", atMs: 0 })
    expect(k.score).toBe(300 + 165 + 150 + 500)
    expect(k.specials).toBe(1)
  })

  it("notes cancelled by the director never count: only judged notes are in the evaluation", () => {
    const s = playMatch("perfect", 5, "normal", 120, 1000 / 60, true, undefined, true)
    const cancelled = s.rhythm.queue.items.filter((c) => c.state === "cancelled").length
    const perf = s.summary().performance!
    expect(perf.judged).toBe(perf.perfect + perf.great + perf.good + perf.misses)
    expect(perf.accuracy).toBeGreaterThan(95)
    expect(["S+", "S"]).toContain(perf.rank)
    expect(cancelled).toBeGreaterThanOrEqual(0)
    expect(perf.score).toBeGreaterThan(0)
  }, 60_000)

  it("holds ended by the system are not the player's", () => {
    const p = evaluate(stats({ perfect: 1 }) as never, { complete: 3, broken: 1, system: 5 }, 0, 0)
    expect(p.holdsTotal).toBe(4)
  })
})

const summary = (score: [number, number], perfScore: number, judged = 10): MatchSummary => ({
  score,
  teams: [{}, {}] as never,
  rhythm: stats({ perfect: judged, maxCombo: 7 }) as never,
  accuracy: 100,
  possession: [50, 50],
  performance: { accuracy: 100, rank: "S+", score: perfScore, maxCombo: 7, judged, perfect: judged, great: 0, good: 0, misses: 0, holdsComplete: 0, holdsTotal: 0, specials: 0 },
})

describe("records and save migration", () => {
  it("a 0.8 save (v1) keeps its career and gains records", () => {
    const st = new MemoryStore()
    st.set(STATS_KEY_V1, JSON.stringify({ played: 12, wins: 7, draws: 2, losses: 3, bestCombo: 88, bestAccuracy: 91 }))
    const s = new StatisticsStorage(st)
    expect(s.data).toEqual({ played: 12, wins: 7, draws: 2, losses: 3, bestCombo: 88, bestAccuracy: 91 })
    s.record(summary([2, 1], 5000), { mode: "reverse", difficulty: "normal", chart: "0.9.0" })
    const saved = JSON.parse(st.get(STATS_KEY)!)
    expect(saved.version).toBe(2)
    expect(saved.career.played).toBe(13)
    expect(saved.career.wins).toBe(8)
    // the old save stays where it was
    expect(st.get(STATS_KEY_V1)).not.toBeNull()
  })

  it("records are kept per mode, difficulty and chart version; only a higher score replaces one", () => {
    const st = new MemoryStore()
    const s = new StatisticsStorage(st)
    const k = { mode: "reverse", difficulty: "hard", chart: "0.9.0" }
    expect(s.record(summary([0, 0], 1000), k).record).toBe(true)
    const r2 = s.record(summary([0, 0], 800), k)
    expect(r2.record).toBe(false)
    expect(r2.previous?.score).toBe(1000)
    expect(s.record(summary([0, 0], 1200), k).previous?.score).toBe(1000)
    expect(s.best(k)?.score).toBe(1200)
    expect(s.best({ ...k, chart: "0.8" })).toBeUndefined()
    expect(s.record(summary([0, 0], 10), { ...k, difficulty: "easy" }).record).toBe(true)
    // a reload reads the same
    expect(new StatisticsStorage(st).best(k)?.score).toBe(1200)
  })

  it("broken saves never crash and never wipe a valid career", () => {
    expect(migrateStats("lixo", null).career.played).toBe(0)
    expect(migrateStats(null, { played: "x", wins: 3 }).career).toMatchObject({ played: 0, wins: 3 })
    const st = new MemoryStore()
    st.set(STATS_KEY, "{not json")
    st.set(STATS_KEY_V1, JSON.stringify({ played: 4 }))
    expect(new StatisticsStorage(st).data.played).toBe(4)
  })
})
