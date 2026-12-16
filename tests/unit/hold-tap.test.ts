import { describe, expect, it } from "vitest"
import { DIFFICULTIES } from "../../src/config/difficulty.config"
import { EventBus } from "../../src/core/EventBus"
import { GamepadAdapter } from "../../src/input/GamepadAdapter"
import { RhythmEngine, type NewCommand } from "../../src/rhythm/RhythmEngine"
import type { GameEvents } from "../../src/types/events"
import type { ActionId, Lane } from "../../src/types/commands"

/**
 * v0.6.1 HOLD + TAP: each column keeps its own state per input source (pointer, key, button); each
 * note of a pair is judged on its own (head, length, release, timing) and credited once.
 */
const make = (difficulty: keyof typeof DIFFICULTIES = "normal") => {
  const bus = new EventBus<GameEvents>()
  const r = new RhythmEngine(DIFFICULTIES[difficulty], bus)
  const judged: { id: number; j: string }[] = []
  const holds: { id: number; res: string }[] = []
  r.onJudged = (c) => judged.push({ id: c.id, j: c.judgement! })
  r.onHoldEnded = (c, res) => holds.push({ id: c.id, res })
  return { bus, r, judged, holds }
}
const cmd = (r: RhythmEngine, action: ActionId, ideal: number, extra: Partial<NewCommand> = {}) =>
  r.create(0, { action, context: "ATTACK", idealMs: ideal, actorId: 1, targetId: -1, planId: 1, consequence: "", ...extra })

describe("HOLD + TAP", () => {
  it("holds one column while the other thumb taps: both judged on their own, the hold completes", () => {
    const { r, judged, holds } = make()
    const h = cmd(r, "carry", 1000, { kind: "hold", holdMs: 600 })
    const t = cmd(r, "dribble", 1300, { role: "sub" })
    r.press(1, 1000, "touch:1")
    r.update(1100)
    r.press(3, 1305, "touch:2")
    r.release(3, 1360, false, "touch:2")
    r.update(1400)
    expect(h.holding).toBe(true)
    r.update(1650)
    expect(judged.map((x) => x.j)).toEqual(["perfect", "perfect"])
    expect(holds).toEqual([{ id: h.id, res: "complete" }])
    expect(t.state).toBe("judged")
    // one combo step per note, never two for the pair
    expect(r.combo.combo).toBe(2)
  })

  it("the tap's release never touches the hold of the other column", () => {
    const { r, holds } = make()
    cmd(r, "mark", 1000, { kind: "hold", holdMs: 600, context: "DEFENSE" })
    cmd(r, "duel", 1250, { role: "sub", context: "DEFENSE" })
    r.press(0, 1000, "key:KeyA")
    r.update(1060)
    r.press(3, 1250, "mouse:2")
    r.update(1310)
    r.release(3, 1320, false, "mouse:2")
    r.update(1400)
    expect(holds).toEqual([])
    r.release(0, 1590, false, "key:KeyA")
    expect(holds.map((x) => x.res)).toEqual(["complete"])
  })

  it("a second finger on the held column, and its release, do not cancel the first hold", () => {
    const { r, holds } = make()
    const h = cmd(r, "carry", 1000, { kind: "hold", holdMs: 600 })
    r.press(1, 1000, "touch:1")
    r.update(1100)
    r.press(1, 1200, "touch:2")
    r.release(1, 1250, false, "touch:2")
    r.update(1300)
    expect(h.holding).toBe(true)
    expect(r.isDown(1)).toBe(true)
    expect(r.sourcesOn(1)).toEqual(["touch:1"])
    r.release(1, 1600, false, "touch:1")
    expect(holds.map((x) => x.res)).toEqual(["complete"])
  })

  it("the first finger leaves early while a second one holds: the hold goes on until the last source lets go", () => {
    const { r, holds } = make()
    cmd(r, "press", 1000, { kind: "hold", holdMs: 600, context: "DEFENSE" })
    r.press(1, 1000, "touch:1")
    r.update(1060)
    r.press(1, 1150, "key:KeyS")
    r.release(1, 1200, false, "touch:1")
    r.update(1300)
    expect(holds).toEqual([])
    r.release(1, 1590, false, "key:KeyS")
    expect(holds.map((x) => x.res)).toEqual(["complete"])
  })

  it("a release from a source that never pressed the column changes nothing", () => {
    const { r, holds } = make()
    const h = cmd(r, "carry", 1000, { kind: "hold", holdMs: 600 })
    r.press(1, 1000, "pad:0:4")
    r.update(1100)
    expect(r.release(1, 1200, false, "touch:9")).toBe(false)
    expect(h.holding).toBe(true)
    expect(holds).toEqual([])
  })

  it("HOLD + HOLD released out of order: each hold is judged against its own tail", () => {
    const { r, holds } = make("hard")
    const a = cmd(r, "mark", 1000, { kind: "hold", holdMs: 800, context: "DEFENSE" })
    const b = cmd(r, "duel", 1200, { kind: "hold", holdMs: 600, role: "sub", context: "DEFENSE" })
    r.press(0, 1000, "touch:1")
    r.update(1060)
    r.press(3, 1200, "touch:2")
    r.update(1260)
    // the second hold (started later) is let go first, early; the first one is kept to its tail
    r.release(3, 1500, false, "touch:2")
    r.release(0, 1790, false, "touch:1")
    expect(holds).toEqual([
      { id: b.id, res: "broken" },
      { id: a.id, res: "complete" },
    ])
  })

  it("a pause releases every source without penalty and a late key-up does nothing", () => {
    const { r, holds } = make()
    cmd(r, "carry", 1000, { kind: "hold", holdMs: 600 })
    cmd(r, "dribble", 1300, { role: "sub" })
    r.press(1, 1000, "touch:1")
    r.update(1100)
    r.press(3, 1300, "touch:2")
    r.releaseAll(1310)
    expect(holds.map((x) => x.res)).toEqual(["system"])
    expect(r.isDown(1) || r.isDown(3)).toBe(false)
    expect(r.release(1, 1400, false, "touch:1")).toBe(true)
    expect(holds.length).toBe(1)
  })

  it("two columns of different thumbs pressed together, each with its own note (TAP + TAP), are judged apart", () => {
    const { r, judged } = make()
    cmd(r, "pass", 1000)
    cmd(r, "dribble", 1030, { role: "sub" })
    r.press(0, 1000, "key:KeyA")
    r.press(3, 1032, "mouse:2")
    r.update(1200)
    expect(judged.map((x) => x.j)).toEqual(["perfect", "perfect"])
    expect(r.combo.combo).toBe(2)
  })

  it("mashing two columns of the same thumb is still one error (never rewarded)", () => {
    const { r, judged } = make()
    cmd(r, "pass", 1000)
    cmd(r, "carry", 1030, { role: "sub" })
    r.press(0, 1000)
    r.press(1, 1020)
    r.update(1200)
    expect(judged[0].j).not.toBe("perfect")
  })
})

describe("controller remap while a button is held", () => {
  it("the release goes to the column the button pressed", () => {
    const pad = { index: 0, id: "x", connected: true, timestamp: 0, buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0, touched: false })) }
    const ev: string[] = []
    const a = new GamepadAdapter(
      {
        lanePress: (l: Lane, _ts, src) => ev.push(`p${l}:${src}`),
        laneRelease: (l: Lane, _ts, src) => ev.push(`r${l}:${src}`),
        special: () => {},
        pause: () => {},
      },
      () => [pad as unknown as Gamepad],
    )
    pad.buttons[4] = { pressed: true, value: 1, touched: true }
    a.poll(10)
    // remapped while held: button 4 now belongs to column 3
    a.map = { ...a.map, lanes: [6, 5, 7, 4] }
    pad.buttons[4] = { pressed: false, value: 0, touched: false }
    a.poll(20)
    expect(ev).toEqual(["p1:pad:0:4", "r1:pad:0:4"])
  })
})
