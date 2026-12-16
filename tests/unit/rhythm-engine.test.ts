import { describe, expect, it } from "vitest"
import { DIFFICULTIES } from "../../src/config/difficulty.config"
import { EventBus } from "../../src/core/EventBus"
import { RhythmEngine } from "../../src/rhythm/RhythmEngine"
import type { GameEvents } from "../../src/types/events"
import { ACTION_LANE, type ActionId, type Lane } from "../../src/types/commands"

const make = () => {
  const bus = new EventBus<GameEvents>()
  const r = new RhythmEngine(DIFFICULTIES.normal, bus)
  const judged: string[] = []
  r.onJudged = (c) => judged.push(c.judgement!)
  return { bus, r, judged }
}
const cmd = (r: RhythmEngine, action: ActionId, ideal: number) =>
  r.create(0, { action, context: "ATTACK", idealMs: ideal, actorId: 1, targetId: -1, planId: 1, consequence: "" })

describe("RhythmEngine", () => {
  it("judges a press by its timestamp, not by when it is processed", () => {
    const { r, judged } = make()
    cmd(r, "pass", 1000)
    r.press(0, 1005)
    r.update(1400)
    expect(judged).toEqual(["perfect"])
  })
  it("never evaluates a command twice", () => {
    const { r, judged } = make()
    const c = cmd(r, "pass", 1000)
    r.press(0, 1000)
    r.update(1100)
    r.press(0, 1010)
    r.update(1200)
    expect(judged).toEqual(["perfect"])
    expect(c.state).toBe("judged")
  })
  it("penalizes the wrong button", () => {
    const { r, judged } = make()
    cmd(r, "shot", 1000)
    r.press(0, 1000)
    r.update(1200)
    expect(judged).toEqual(["wrong"])
  })
  it("fails notes nobody pressed", () => {
    const { r, judged } = make()
    cmd(r, "duel", 1000)
    r.update(1200)
    expect(judged).toEqual([])
    r.update(1400)
    expect(judged).toEqual(["fail"])
  })
  it("pressing all buttons together never scores", () => {
    const { r, judged } = make()
    cmd(r, "pass", 1000)
    for (const l of [0, 1, 2, 3] as Lane[]) r.press(l, 1000)
    r.update(1300)
    expect(judged).toEqual(["wrong"])
  })
  it("cancelled commands cannot be judged and give no penalty", () => {
    const { r, judged } = make()
    const c = cmd(r, "pass", 1000)
    r.cancel(c.id, "test", 500)
    r.press(0, 1000)
    r.update(1500)
    expect(judged).toEqual([])
    expect(r.stats.ghost).toBe(1)
  })
  it("flags spam presses", () => {
    const { r, bus } = make()
    let spam = 0
    bus.on("GHOST_PRESS", (e) => (spam += e.spam ? 1 : 0))
    for (let i = 0; i < 10; i++) r.press((i % 2 ? 0 : 2) as Lane, 100 + i * 80)
    r.update(2000)
    expect(spam).toBeGreaterThan(0)
  })
  it("latency offset shifts presses", () => {
    const { r, judged } = make()
    r.latency.offsetMs = 100
    cmd(r, "pass", 1000)
    r.press(0, 1100)
    r.update(1500)
    expect(judged).toEqual(["perfect"])
  })
})

describe("lanes and actions", () => {
  it("the same column carries attack and defense meanings", () => {
    expect(ACTION_LANE.pass).toBe(ACTION_LANE.mark)
    expect(ACTION_LANE.dribble).toBe(ACTION_LANE.duel)
    expect(ACTION_LANE.save).toBe(3)
  })
  it("a defensive note is judged by its column, keeping its semantic action", () => {
    const { r, judged } = make()
    const c = cmd(r, "slide", 1000)
    expect(c.lane).toBe(2)
    r.press(2, 1010)
    r.update(1500)
    expect(judged).toEqual(["perfect"])
    expect(c.action).toBe("slide")
  })
  it("emits press feedback before judging (no buffering delay)", () => {
    const { r, bus } = make()
    let seen = -1
    bus.on("INPUT_PRESSED", ({ lane }) => (seen = lane))
    r.press(3, 500)
    expect(seen).toBe(3)
  })
})
