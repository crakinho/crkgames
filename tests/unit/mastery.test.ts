import { describe, expect, it } from "vitest"
import { EventBus } from "../../src/core/EventBus"
import { MemoryStore } from "../../src/platform/Storage"
import { PHRASES_09 } from "../../src/rhythm/playbook/catalog"
import { parseChart } from "../../src/rhythm/playbook/chart"
import { MASTERY_KEY, MasteryStore, masteryOf } from "../../src/rhythm/playbook/Mastery"
import { PhraseTracker } from "../../src/rhythm/playbook/PhraseTracker"
import { PlaybookDirector } from "../../src/rhythm/playbook/PlaybookDirector"
import { skeleton, validateCatalog } from "../../src/rhythm/playbook/validate"
import { SeededRandom } from "../../src/core/SeededRandom"
import type { GameEvents, PhraseResult } from "../../src/types/events"
import type { RhythmCommand } from "../../src/types/commands"
import { playMatch } from "../simulation/agents"

const res = (o: Partial<PhraseResult>): PhraseResult => ({ run: 1, id: "toque-curto", name: "TOQUE CURTO", variant: "A", difficulty: "normal", notes: 6, hits: 6, perfect: 6, misses: 0, accuracy: 100, completed: true, cut: false, ...o })

describe("phrase identity and variations", () => {
  it("15 phrases have an authored variation B with the same skeleton at every difficulty", () => {
    const withB = PHRASES_09.filter((p) => p.variants?.length)
    expect(withB.length).toBe(15)
    for (const p of withB) for (const d of ["easy", "normal", "hard"] as const) expect(skeleton(p, p.variants![0].charts[d])).toBe(skeleton(p, p.charts[d]))
    expect(validateCatalog(PHRASES_09)).toEqual([])
  })

  it("the validator refuses a variation that moves a main action", () => {
    const p = PHRASES_09.find((x) => x.id === "toque-curto")!
    const bad = { ...p, variants: [{ id: "B", version: 1, charts: { ...p.charts, normal: parseChart("P . C . . P . C P . C .") } }] }
    expect(validateCatalog([bad]).some((e) => e.includes("assinatura"))).toBe(true)
  })

  it("variation B only for phrases the player masters, every other time, deterministic", () => {
    const pb = new PlaybookDirector(PHRASES_09, "normal", new SeededRandom(1))
    const p = PHRASES_09.find((x) => x.id === "ginga")!
    expect(pb.begin(p, 0).variant).toBe("A")
    pb.mastered = new Set(["ginga"])
    const seq = [1, 2, 3, 4].map(() => pb.begin(p, 0).variant)
    expect(seq).toEqual(["A", "B", "A", "B"])
    const noVar = PHRASES_09.find((x) => !x.variants)!
    pb.mastered.add(noVar.id)
    expect(pb.begin(noVar, 0).variant).toBe("A")
  })

  it("in a match most phrases keep their rhythm intact (no slide, no lost ornament)", () => {
    let intact = 0
    let finished = 0
    for (const d of ["easy", "normal", "hard"] as const)
      for (const seed of [5, 6]) {
        const s = playMatch("perfect", seed, d, 150, 1000 / 60, true, undefined, true)
        const f = s.state.telemetry.playbook.fidelity
        expect(f.runs).toBeGreaterThan(20)
        expect(f.intact / Math.max(1, f.runs - f.cut)).toBeGreaterThan(0.6)
        intact += f.intact
        finished += f.runs - f.cut
      }
    // v0.6: HOLD in the four lanes turns some phrase taps into holds (15–25% per lane); a hold can
    // push the next step of its phrase, which counts as a slide here (measured 0.71–0.72, 0.75+ before)
    expect(intact / finished).toBeGreaterThan(0.68)
  }, 120_000)
})

describe("phrase tracking and mastery", () => {
  it("a run is settled only after its last note, faded notes do not count", () => {
    const bus = new EventBus<GameEvents>()
    const tr = new PhraseTracker(bus, "hard")
    const out: PhraseResult[] = []
    bus.on("PHRASE_RESULT", (r) => out.push(r))
    const c = (id: number) => ({ id }) as unknown as RhythmCommand
    bus.emit("PHRASE_STARTED", { run: 7, id: "ginga", name: "GINGA", family: "ginga", category: "dribles", side: "attack", atMs: 0, beats: 6, signature: "ginga", variant: "B" })
    bus.emit("PHRASE_NOTES", { run: 7, ids: [1, 2, 3] })
    bus.emit("PHRASE_ENDED", { run: 7, id: "ginga", reason: "fim", ok: true, variant: "B", intact: true, segments: 3, done: 3 })
    bus.emit("COMMAND_EVALUATED", { command: c(1), judgement: "perfect", deltaMs: 0 })
    bus.emit("COMMAND_CANCELLED", { command: c(2), reason: "fade:x" })
    expect(out.length).toBe(0)
    bus.emit("COMMAND_EVALUATED", { command: c(3), judgement: "great", deltaMs: 0 })
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: "ginga", variant: "B", difficulty: "hard", notes: 2, hits: 2, perfect: 1, misses: 0, accuracy: 90, completed: true, cut: false })
    tr.dispose()
  })

  it("mastery is consistency: one perfect run is not enough, a lucky best is not enough", () => {
    const m = new MasteryStore(new MemoryStore())
    expect(m.record(res({ accuracy: 100 })).newlyMastered).toBe(false)
    expect(masteryOf(m.get("normal", "toque-curto")).level).toBe("aprendendo")
    // erratic: 100, 40, 100, 40, 100 → not mastered (spread)
    const e = new MasteryStore(new MemoryStore())
    for (const a of [100, 40, 100, 40, 100]) e.record(res({ accuracy: a, completed: a === 100, misses: a === 100 ? 0 : 3 }))
    expect(e.get("normal", "toque-curto")!.mastered).toBe(false)
    // steady: three clean runs in a row
    const s = new MasteryStore(new MemoryStore())
    const r = [96, 98, 95].map((a) => s.record(res({ accuracy: a })))
    expect(r.map((x) => x.newlyMastered)).toEqual([false, false, true])
    expect(s.masteredIds("normal")).toEqual(["toque-curto"])
    expect(s.masteredIds("hard")).toEqual([])
  })

  it("cut phrases count as exposure, not as attempts; the store survives a reload and bad data", () => {
    const st = new MemoryStore()
    const m = new MasteryStore(st)
    m.record(res({ cut: true, completed: false }))
    m.record(res({}))
    const g = new MasteryStore(st).get("normal", "toque-curto")!
    expect(g.exposures).toBe(2)
    expect(g.attempts).toBe(1)
    st.set(MASTERY_KEY, "{lixo")
    expect(new MasteryStore(st).data).toEqual({})
  })

  it("a real match produces phrase results for most phrases", () => {
    const out: PhraseResult[] = []
    let hooked = false
    const s = playMatch("perfect", 9, "normal", 120, 1000 / 60, true, (ss) => {
      if (hooked) return
      hooked = true
      ss.bus.on("PHRASE_RESULT", (r) => out.push(r))
    }, true)
    const started = s.state.telemetry.playbook.started.length
    expect(out.length).toBeGreaterThan(started * 0.8)
    const done = out.filter((r) => !r.cut)
    expect(done.filter((r) => r.completed).length / done.length).toBeGreaterThan(0.9)
  }, 60_000)
})
