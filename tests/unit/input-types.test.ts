import { describe, expect, it } from "vitest"
import { DIFFICULTIES } from "../../src/config/difficulty.config"
import { EventBus } from "../../src/core/EventBus"
import { CHORD_WAIT_MS, RhythmEngine, type NewCommand } from "../../src/rhythm/RhythmEngine"
import type { GameEvents } from "../../src/types/events"
import type { ActionId } from "../../src/types/commands"

const make = () => {
  const bus = new EventBus<GameEvents>()
  const r = new RhythmEngine(DIFFICULTIES.normal, bus)
  const judged: string[] = []
  const holds: string[] = []
  r.onJudged = (c) => judged.push(c.judgement!)
  r.onHoldEnded = (_c, res) => holds.push(res)
  return { bus, r, judged, holds }
}
const cmd = (r: RhythmEngine, action: ActionId, ideal: number, extra: Partial<NewCommand> = {}) =>
  r.create(0, { action, context: "ATTACK", idealMs: ideal, actorId: 1, targetId: -1, planId: 1, consequence: "", ...extra })

describe("hold", () => {
  it("completes when the column stays down until the tail", () => {
    const { r, judged, holds } = make()
    const c = cmd(r, "carry", 1000, { kind: "hold", holdMs: 600 })
    r.press(1, 1000)
    r.update(1100)
    expect(judged).toEqual(["perfect"])
    expect(c.holding).toBe(true)
    r.update(1650)
    expect(holds).toEqual(["complete"])
    expect(c.holdKept).toBe(1)
  })
  it("breaks when released early, with the kept fraction", () => {
    const { r, holds } = make()
    const c = cmd(r, "carry", 1000, { kind: "hold", holdMs: 600 })
    r.press(1, 1000)
    r.update(1100)
    r.release(1, 1300)
    expect(holds).toEqual(["broken"])
    expect(c.holdKept).toBeCloseTo(0.5, 1)
    expect(r.combo.combo).toBe(0)
  })
  it("a release just before the tail still completes", () => {
    const { r, holds } = make()
    cmd(r, "carry", 1000, { kind: "hold", holdMs: 600 })
    r.press(1, 1000)
    r.update(1100)
    r.release(1, 1520)
    expect(holds).toEqual(["complete"])
  })
  it("a quick tap on a hold breaks it as soon as the head is judged", () => {
    const { r, judged, holds } = make()
    cmd(r, "carry", 1000, { kind: "hold", holdMs: 600 })
    r.press(1, 1000)
    r.release(1, 1030)
    r.update(1100)
    expect(judged).toEqual(["perfect"])
    expect(holds).toEqual(["broken"])
  })
  it("a pause ends the hold without penalty", () => {
    const { r, holds } = make()
    cmd(r, "carry", 1000, { kind: "hold", holdMs: 600 })
    r.press(1, 1000)
    r.update(1100)
    const combo = r.combo.combo
    r.releaseAll(1200)
    expect(holds).toEqual(["system"])
    expect(r.combo.combo).toBe(combo)
  })
})

describe("chord", () => {
  it("both fingers in the same window are one correct note (real multitouch, not spam)", () => {
    const { r, judged } = make()
    const c = cmd(r, "shot", 1000, { kind: "chord", action2: "pass" })
    expect(c.lane2).toBe(0)
    r.press(2, 1000)
    r.press(0, 1020)
    r.update(1200)
    expect(judged).toEqual(["perfect"])
    expect(r.stats.ghost).toBe(0)
  })
  it("the second finger may come a little later: judged by the later one", () => {
    const { r, judged } = make()
    cmd(r, "shot", 1000, { kind: "chord", action2: "pass" })
    r.press(2, 1000)
    r.update(1080)
    expect(judged).toEqual([])
    r.press(0, 1130)
    r.update(1300)
    expect(judged).toEqual(["great"])
  })
  it("only one finger is an error once the wait is over; press feedback was immediate", () => {
    const { bus, r, judged } = make()
    const pressed: number[] = []
    bus.on("INPUT_PRESSED", ({ lane }) => pressed.push(lane))
    cmd(r, "shot", 1000, { kind: "chord", action2: "pass" })
    r.press(2, 1000)
    expect(pressed).toEqual([2])
    r.update(1000 + CHORD_WAIT_MS + 60)
    expect(judged).toEqual(["miss"])
  })
  it("mashing other columns together is still an error", () => {
    const { r, judged } = make()
    cmd(r, "pass", 1000)
    r.press(1, 1000)
    r.press(3, 1005)
    r.update(1200)
    expect(judged).toEqual(["wrong"])
  })
})

describe("double and burst", () => {
  it("two presses of the same column are judged separately", () => {
    const { r, judged } = make()
    cmd(r, "dribble", 1000, { kind: "double" })
    cmd(r, "dribble", 1220, { kind: "double", role: "sub" })
    r.press(3, 1000)
    r.press(3, 1225)
    r.update(1500)
    expect(judged).toEqual(["perfect", "perfect"])
  })
  it("a fast phrase alternating thumbs is judged note by note", () => {
    const { r, judged } = make()
    const unit = 111
    cmd(r, "carry", 1000, { kind: "burst" })
    for (let k = 1; k < 5; k++) cmd(r, k % 2 ? "dribble" : "carry", 1000 + k * unit, { kind: "burst", role: "sub" })
    for (let k = 0; k < 5; k++) r.press(k % 2 ? 3 : 1, 1000 + k * unit + 5)
    r.update(2000)
    expect(judged).toEqual(["perfect", "perfect", "perfect", "perfect", "perfect"])
  })
})
