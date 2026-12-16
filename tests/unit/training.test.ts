import { describe, expect, it } from "vitest"
import { BEAT_MS } from "../../src/config/music.config"
import { TEMPO } from "../../src/config/tempo.config"
import { PHRASES_09 } from "../../src/rhythm/playbook/catalog"
import { TrainingSession, type LoopResult } from "../../src/training/TrainingSession"
import type { Lane } from "../../src/types/commands"

const run = (s: TrainingSession, ms: number, play?: (s: TrainingSession) => void) => {
  for (let t = 0; t < ms; t += 1000 / 60) {
    play?.(s)
    s.update(1000 / 60)
  }
}

/** Plays every visible note at its time plus `offset` (holds kept, chords with both fingers). */
const player = (offset: number) => {
  const done = new Set<number>()
  const up: { t: number; lane: Lane }[] = []
  return (s: TrainingSession) => {
    const now = s.timeMs + 1000 / 60
    for (const c of s.rhythm.queue.pending()) {
      if (done.has(c.id) || c.idealMs + offset > now) continue
      done.add(c.id)
      const lanes = c.kind === "chord" && c.lane2 !== undefined ? [c.lane, c.lane2] : [c.lane]
      for (const l of lanes) {
        s.press(l, c.idealMs + offset)
        up.push({ t: c.idealMs + offset + (c.holdMs ? c.holdMs + 5 : 50), lane: l })
      }
    }
    for (const u of up.splice(0).filter((u) => (u.t <= now ? (s.release(u.lane, u.t), false) : true))) up.push(u)
  }
}

describe("Treino", () => {
  it("demo plays the phrase by itself, perfect, loop after loop, for every phrase and difficulty", () => {
    for (const p of PHRASES_09)
      for (const d of ["easy", "normal", "hard"] as const) {
        const s = new TrainingSession({ phrase: p, variant: "A", difficulty: d, speed: 1, mode: "demo" })
        run(s, s.startMs + s.loopMs * 2 + 3000)
        expect(s.results.length, `${p.id}/${d}`).toBeGreaterThanOrEqual(2)
        for (const r of s.results.slice(0, 2)) {
          expect(r.misses, `${p.id}/${d}`).toBe(0)
          expect(r.completed).toBe(true)
        }
      }
  }, 120_000)

  it("reduced speed slows the phrase (tempo), not the judging windows", () => {
    const p = PHRASES_09.find((x) => x.id === "ginga")!
    const a = new TrainingSession({ phrase: p, variant: "A", difficulty: "normal", speed: 1, mode: "loop" })
    const b = new TrainingSession({ phrase: p, variant: "A", difficulty: "normal", speed: 0.5, mode: "loop" })
    expect(a.bpm).toBe(TEMPO.normal.bpm)
    expect(b.bpm).toBe(Math.round(TEMPO.normal.bpm / 2))
    expect(b.stepMs).toBeCloseTo(a.stepMs * 2, 0)
    expect(b.rhythm.difficulty).toBe(a.rhythm.difficulty)
    expect(BEAT_MS).toBeCloseTo(b.beatMs, 3)
  })

  it("early and late are measured per loop; only full-speed loops count for mastery", () => {
    const p = PHRASES_09.find((x) => x.id === "toque-curto")!
    const late = new TrainingSession({ phrase: p, variant: "A", difficulty: "normal", speed: 1, mode: "loop" })
    run(late, late.startMs + late.loopMs + 2500, player(30))
    const r = late.results[0] as LoopResult
    expect(r.meanDelta).toBeGreaterThan(15)
    expect(r.completed).toBe(true)
    expect(late.asPhraseResult(r)).toMatchObject({ id: "toque-curto", completed: true, cut: false })
    const early = new TrainingSession({ phrase: p, variant: "A", difficulty: "normal", speed: 0.75, mode: "loop" })
    run(early, early.startMs + early.loopMs + 2500, player(-30))
    expect(early.results[0].meanDelta).toBeLessThan(-15)
    expect(early.asPhraseResult(early.results[0])).toBeNull()
  })

  it("nobody playing: every note of the loop is a miss, nothing else happens", () => {
    const p = PHRASES_09.find((x) => x.id === "muralha")!
    const s = new TrainingSession({ phrase: p, variant: "A", difficulty: "hard", speed: 1, mode: "loop" })
    run(s, s.startMs + s.loopMs + 2500)
    expect(s.results[0].hits).toBe(0)
    expect(s.results[0].misses).toBe(s.results[0].notes)
  })

  it("variation B is practised as written", () => {
    const p = PHRASES_09.find((x) => x.id === "ginga")!
    const s = new TrainingSession({ phrase: p, variant: "B", difficulty: "normal", speed: 1, mode: "demo" })
    run(s, s.startMs + s.loopMs + 2500)
    expect(s.results[0].notes).toBe(p.variants![0].charts.normal.notes.length)
  })
})
