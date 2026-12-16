import { afterEach, beforeEach, describe, expect, it } from "vitest"

/**
 * 0.11 P2: the mouse buttons are columns 3 and 4. The browser fires pointerdown only for the first
 * button down and pointerup only for the last one up; a button pressed or released while the other
 * is held arrives as a pointermove with a new `buttons` mask. A fake window replays exactly that.
 */
class FakeCanvas {}
const g = globalThis as unknown as Record<string, unknown>
let win: EventTarget

function ev(type: string, buttons: number, target: unknown = new FakeCanvas(), timeStamp = 0, button = -1) {
  const e = new Event(type) as Event & Record<string, unknown>
  Object.assign(e, { pointerType: "mouse", buttons, button, clientX: 10, clientY: 10 })
  Object.defineProperty(e, "target", { value: target })
  Object.defineProperty(e, "timeStamp", { value: timeStamp })
  win.dispatchEvent(e)
}

describe("mouse columns with both buttons", () => {
  beforeEach(() => {
    win = new EventTarget()
    g.window = win
    g.HTMLCanvasElement = FakeCanvas
  })
  afterEach(() => {
    delete g.window
    delete g.HTMLCanvasElement
  })

  it("a button pressed and released while the other is held is still a press and a release", async () => {
    const { KeyboardInput } = await import("../../src/input/KeyboardInput")
    const log: string[] = []
    const k = new KeyboardInput((l, t) => log.push(`down${l}@${t}`), () => {}, () => {}, (l, t) => log.push(`up${l}@${t}`))
    ev("pointerdown", 1, undefined, 100, 0) // left down
    ev("pointermove", 3, undefined, 150, 2) // right down while left held (no pointerdown)
    ev("pointermove", 2, undefined, 200, 0) // left up while right held (no pointerup)
    ev("pointerup", 0, undefined, 260, 2) // right up
    expect(log).toEqual(["down2@100", "down3@150", "up2@200", "up3@260"])
    k.dispose()
  })

  it("events without the mask (synthetic) still press and release only their own button", async () => {
    const { KeyboardInput } = await import("../../src/input/KeyboardInput")
    const log: string[] = []
    const k = new KeyboardInput((l) => log.push(`down${l}`), () => {}, () => {}, (l) => log.push(`up${l}`))
    ev("pointerdown", 0, undefined, 0, 2) // right down
    ev("pointerdown", 0, undefined, 0, 0) // left down, right still held
    ev("pointerup", 0, undefined, 0, 0) // left up: the right stays held
    expect(log).toEqual(["down3", "down2", "up2"])
    ev("pointerup", 0, undefined, 0, 2)
    expect(log).toEqual(["down3", "down2", "up2", "up3"])
    k.dispose()
  })

  it("plain moves do not press, and a press off the game or on the interface does not count", async () => {
    const { KeyboardInput } = await import("../../src/input/KeyboardInput")
    const log: string[] = []
    const k = new KeyboardInput((l) => log.push(`down${l}`), () => {}, () => {}, (l) => log.push(`up${l}`))
    ev("pointermove", 0)
    ev("pointerdown", 1, { notCanvas: true })
    ev("pointerup", 0, { notCanvas: true })
    k.mouseIgnore = () => true
    ev("pointerdown", 2)
    ev("pointerup", 0)
    expect(log).toEqual([])
    k.mouseIgnore = () => false
    ev("pointerdown", 2)
    ev("pointercancel", 0)
    expect(log).toEqual(["down3", "up3"])
    k.dispose()
  })
})
