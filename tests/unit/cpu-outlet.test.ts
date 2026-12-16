import { describe, expect, it } from "vitest"
import { SeededRandom } from "../../src/core/SeededRandom"
import { TEAMS } from "../../src/data"
import { MatchSession } from "../../src/match/MatchSession"
import { draftPenetration } from "../../src/rhythm/CommandGenerator"

describe("CPU attacking movement", () => {
  const scenario = () => {
    const { state } = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed: 6 })
    state.phase = "play"
    for (const p of state.players) Object.assign(p.pos, { x: 100, y: 5 })
    const [carrier, blocked, outlet] = state.teamPlayers(1).filter(p => !p.isKeeper)
    const [presser, marker] = state.teamPlayers(0).filter(p => !p.isKeeper)
    Object.assign(carrier.pos, { x: 60, y: 34 })
    Object.assign(blocked.pos, { x: 51, y: 34 })
    Object.assign(outlet.pos, { x: 63, y: 48 })
    Object.assign(presser.pos, { x: 56, y: 34 })
    Object.assign(marker.pos, { x: 52, y: 35 })
    return { state, carrier, outlet, marker, plan: () => draftPenetration(state, new SeededRandom(6), 1, carrier, carrier.pos, [10, 14], true, undefined, 14, 20) }
  }

  it("switches to an open outlet when the defence has closed the forward lane", () => {
    const { carrier, outlet, plan, state } = scenario()
    expect(plan()).toMatchObject([{ kind: "pass", context: "switch", actor: { id: carrier.id }, receiver: { id: outlet.id } }])
    expect(state.score).toEqual([0, 0])
    expect(state.ball.ownerId).toBe(-1)
  })

  it("declines the outlet when an opponent closes the lane", () => {
    const { outlet, marker, plan } = scenario()
    Object.assign(marker.pos, { x: 61.5, y: 41 })
    expect(plan().some(d => d.receiver?.id === outlet.id)).toBe(false)
  })
})
