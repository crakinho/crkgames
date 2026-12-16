import { describe, expect, it, vi } from "vitest"
import { Announcer } from "../../src/audio/Announcer"
import type { AudioManager } from "../../src/audio/AudioManager"
import { EventBus } from "../../src/core/EventBus"
import type { GameEvents } from "../../src/types/events"

function setup() {
  vi.useFakeTimers()
  let t = 0
  const calls: [string, boolean][] = []
  const audio = { voice: (k: string, force = false) => (calls.push([k, force]), true) } as unknown as AudioManager
  const bus = new EventBus<GameEvents>()
  const a = new Announcer(audio, bus, () => t)
  return { bus, calls, a, at: (ms: number) => (t = ms), flush: () => vi.advanceTimersByTime(2000) }
}

describe("announcer", () => {
  it("calls set pieces, saves and the goal (forced)", () => {
    const { bus, calls, flush } = setup()
    bus.emit("SET_PIECE_STARTED", { kind: "kickoff", side: 0, spot: { x: 0, y: 0 }, cause: "start" })
    bus.emit("SET_PIECE_STARTED", { kind: "goalKick", side: 1, spot: { x: 0, y: 0 }, cause: "wide" })
    bus.emit("SHOT_RESOLVED", { side: 0, outcome: "post" })
    bus.emit("GOAL_SCORED", { side: 0, scorerId: 9, score: [1, 0] })
    flush()
    expect(calls.map((c) => c[0]).sort()).toEqual(["vox_goal", "vox_goalkick", "vox_kickoff", "vox_post"])
    expect(calls.find((c) => c[0] === "vox_goal")![1]).toBe(true)
    vi.useRealTimers()
  })

  it("says the kick-off once and throttles throw-ins", () => {
    const { bus, calls, at, flush } = setup()
    const sp = (kind: "kickoff" | "throwIn") => bus.emit("SET_PIECE_STARTED", { kind, side: 0, spot: { x: 0, y: 0 }, cause: "" })
    sp("kickoff"); sp("throwIn"); at(5000); sp("throwIn"); sp("kickoff"); at(30000); sp("throwIn")
    flush()
    expect(calls.filter((c) => c[0] === "vox_kickoff").length).toBe(1)
    expect(calls.filter((c) => c[0] === "vox_throwin").length).toBe(2)
    vi.useRealTimers()
  })

  it("stays silent after dispose", () => {
    const { bus, calls, a, flush } = setup()
    bus.emit("GOAL_SCORED", { side: 0, scorerId: 9, score: [1, 0] })
    a.dispose()
    flush()
    expect(calls.length).toBe(0)
    vi.useRealTimers()
  })
})
