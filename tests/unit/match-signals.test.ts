import { describe, expect, it } from "vitest"
import { BEAT_MS } from "../../src/config/music.config"
import { EventBus } from "../../src/core/EventBus"
import { matchSignal, PlayAnnouncer, SIGNAL_COLOR } from "../../src/presentation/MatchSignals"
import type { RhythmCommand } from "../../src/types/commands"
import type { GameEvents } from "../../src/types/events"

const cmd = (id: number, idealMs: number, lane = 0) => ({ id, idealMs, lane, kind: "tap" }) as unknown as RhythmCommand

function setup() {
  const bus = new EventBus<GameEvents>()
  let now = 0
  const a = new PlayAnnouncer(bus, () => now)
  const start = (run: number, at: number) =>
    bus.emit("PHRASE_STARTED", { run, id: "ginga", name: "GINGA", family: "g", category: "dribles", side: "attack", atMs: at, beats: 4, signature: "s", variant: "A", steps: [{ action: "pass", kind: "tap" }, { action: "dribble", kind: "tap" }, { action: "carry", action2: "shot", kind: "chord" }, { action: "shot", kind: "tap" }] })
  const publish = (run: number, id: number, at: number) => {
    bus.emit("COMMAND_CREATED", { command: cmd(id, at) })
    bus.emit("PHRASE_NOTES", { run, ids: [id] })
  }
  return { bus, a, start, publish, set: (t: number) => (now = t) }
}

describe("match state signal (§10)", () => {
  it("names every state with text and icon, not colour alone", () => {
    expect(matchSignal("ATTACK", "buildUp", { ready: false, active: false })).toMatchObject({ mode: "attack", label: "ATAQUE", icon: "arrow", color: SIGNAL_COLOR.attack })
    expect(matchSignal("ATTACK", "counter", { ready: false, active: false }).label).toBe("CONTRA-ATAQUE")
    expect(matchSignal("DEFENSE", "pressure", { ready: false, active: false }).label).toBe("DEFESA")
    expect(matchSignal("DEFENSE", "chance", { ready: false, active: false }).label).toBe("PERIGO")
    expect(matchSignal("CRITICAL_SAVE", "chance", { ready: false, active: false }).mode).toBe("danger")
    expect(matchSignal("CONTESTED", "contested", { ready: false, active: false }).label).toBe("DISPUTA")
    expect(matchSignal("SET_PIECE", "buildUp", { ready: false, active: false }).label).toBe("BOLA PARADA")
  })
  it("the special is a modifier over the main state", () => {
    const s = matchSignal("ATTACK", "buildUp", { ready: true, active: false })
    expect(s.mode).toBe("attack")
    expect(s.special).toBe("ready")
    expect(matchSignal("DEFENSE", "pressure", { ready: true, active: true }).special).toBe("on")
  })
})

describe("play preview, progress and conclusion (§11-§15)", () => {
  it("announces a play only once the scheduler published its first note", () => {
    const t = setup()
    t.start(1, 1000)
    t.set(1000 - BEAT_MS)
    expect(t.a.preview(1000 - BEAT_MS)).toBeNull()
    t.publish(1, 10, 1000)
    const p = t.a.preview(1000 - BEAT_MS)!
    expect(p.name).toBe("GINGA")
    expect(p.steps).toHaveLength(4)
    expect(p.steps[2].lanes).toHaveLength(2)
    expect(p.beatsToGo).toBeCloseTo(1, 5)
  })
  it("shows the preview at most two beats before the first note", () => {
    const t = setup()
    t.start(1, 5000)
    t.publish(1, 10, 5000)
    expect(t.a.preview(5000 - 3 * BEAT_MS)).toBeNull()
    expect(t.a.preview(5000 - 2 * BEAT_MS)).not.toBeNull()
    expect(t.a.preview(5001)).toBeNull()
  })
  it("counts the steps played and ends with PERFECT PLAY!", () => {
    const t = setup()
    t.start(1, 1000)
    t.publish(1, 10, 1000)
    t.bus.emit("COMMAND_EVALUATED", { command: cmd(10, 1000), judgement: "perfect", deltaMs: 0 })
    expect(t.a.preview(1000)).toBeNull()
    expect(t.a.progress()).toMatchObject({ name: "GINGA", done: 1, total: 4, clean: true })
    t.publish(1, 11, 1500)
    t.bus.emit("COMMAND_EVALUATED", { command: cmd(11, 1500), judgement: "great", deltaMs: 40 })
    expect(t.a.progress()).toMatchObject({ done: 2, clean: false })
    t.set(3000)
    t.bus.emit("PHRASE_ENDED", { run: 1, id: "ginga", reason: "fim", ok: true, variant: "A", intact: true, segments: 4, done: 4 })
    t.bus.emit("PHRASE_RESULT", { run: 1, id: "ginga", name: "GINGA", variant: "A", difficulty: "normal", notes: 4, hits: 4, perfect: 4, misses: 0, accuracy: 100, completed: true, cut: false })
    expect(t.a.progress()).toBeNull()
    expect(t.a.conclusion(3100)?.text).toBe("PERFECT PLAY!")
    expect(t.a.conclusion(3000 + 5000)).toBeNull()
  })
  it("a play cut by the match leaves quietly (neutral cancellation)", () => {
    const t = setup()
    t.start(1, 1000)
    t.publish(1, 10, 1000)
    t.bus.emit("COMMAND_EVALUATED", { command: cmd(10, 1000), judgement: "miss", deltaMs: 0 })
    t.bus.emit("PHRASE_ENDED", { run: 1, id: "ginga", reason: "posse", ok: false, variant: "A", intact: false, segments: 4, done: 1 })
    t.bus.emit("PHRASE_RESULT", { run: 1, id: "ginga", name: "GINGA", variant: "A", difficulty: "normal", notes: 1, hits: 0, perfect: 0, misses: 1, accuracy: 0, completed: false, cut: true })
    expect(t.a.progress()).toBeNull()
    expect(t.a.conclusion(1100)).toBeNull()
  })
  it("a missed note in a play played to the end is COMBO BROKEN", () => {
    const t = setup()
    t.start(1, 1000)
    t.publish(1, 10, 1000)
    t.bus.emit("PHRASE_ENDED", { run: 1, id: "ginga", reason: "fim", ok: false, variant: "A", intact: true, segments: 4, done: 4 })
    t.bus.emit("PHRASE_RESULT", { run: 1, id: "ginga", name: "GINGA", variant: "A", difficulty: "normal", notes: 4, hits: 3, perfect: 2, misses: 1, accuracy: 70, completed: false, cut: false })
    expect(t.a.conclusion(0)?.text).toBe("COMBO BROKEN")
  })
  it("GREAT SAVE! and COUNTER ATTACK!", () => {
    const t = setup()
    t.bus.emit("CRITICAL_SAVE", { stage: "resolved", result: "catch" })
    expect(t.a.conclusion(0)?.text).toBe("GREAT SAVE!")
    t.set(2000)
    t.bus.emit("CONTEXT_CHANGED", { from: "DEFENSE", to: "ATTACK", label: "CONTRA-ATAQUE" })
    expect(t.a.conclusion(2000)?.text).toBe("COUNTER ATTACK!")
    t.set(5000)
    t.bus.emit("CRITICAL_SAVE", { stage: "resolved", result: "goal" })
    expect(t.a.conclusion(5000)).toBeNull()
  })
})
