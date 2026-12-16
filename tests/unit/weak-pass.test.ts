import { describe, expect, it } from "vitest"
import { TEAMS } from "../../src/data"
import { executePass, type PassOutcome } from "../../src/football/actions/PassAction"
import { integrateBall } from "../../src/football/physics/BallPhysics"
import { resolveContacts } from "../../src/football/physics/CollisionSystem"
import { MatchSession } from "../../src/match/MatchSession"
import { givePossession } from "../../src/match/PossessionSystem"
import type { TeamSide } from "../../src/types/football"
import type { PlannedAction } from "../../src/types/match"

function release(side: TeamSide, outcome: PassOutcome = "weak") {
  const { ctx, state } = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed: 6 })
  state.phase = "play"
  state.timeMs = 1000
  for (const p of state.players) Object.assign(p.pos, { x: 14, y: 8 })
  const [passer, receiver] = state.teamPlayers(side).filter(p => !p.isKeeper)
  const opponent = state.teamPlayers(side === 0 ? 1 : 0).find(p => !p.isKeeper)!
  Object.assign(passer.pos, { x: 50, y: 34 })
  Object.assign(receiver.pos, { x: side === 0 ? 55 : 45, y: 34 })
  givePossession(ctx, passer)
  state.ball.place({ x: side === 0 ? 50.25 : 49.75, y: 34 })
  const plan: PlannedAction = {
    id: 1, side, kind: "pass", actorId: passer.id, receiverId: receiver.id, target: { ...receiver.pos },
    lofted: false, firstTime: false, idealMs: 1000, createdMs: 900, commandId: 1,
    defenderId: -1, context: "midfield", arrivalMs: 1400, status: "waiting",
  }
  executePass(ctx, plan, outcome)
  const step = () => {
    state.timeMs += 1000 / 60
    integrateBall(state.ball, 1 / 60)
    resolveContacts(ctx)
  }
  return { ctx, state, passer, receiver, opponent, step }
}

describe("outfield weak passes", () => {
  it.each([0, 1] as const)("side %i leaves the ball loose on release and may recover it later", side => {
    const { state, passer, step } = release(side)
    step()
    expect(state.ball.ownerId).toBe(-1)
    state.timeMs += 400
    Object.assign(passer.pos, state.ball.pos)
    step()
    expect(state.ball.ownerId).toBe(passer.id)
  })

  it("an opponent in reach can claim immediately", () => {
    const { state, opponent, step } = release(0)
    Object.assign(opponent.pos, state.ball.pos)
    step()
    expect(state.ball.ownerId).toBe(opponent.id)
  })

  it("a clean pass still belongs to its receiver", () => {
    const { state, receiver, opponent, step } = release(0, "complete")
    Object.assign(receiver.pos, state.ball.pos)
    Object.assign(opponent.pos, state.ball.pos)
    step()
    expect(state.ball.ownerId).toBe(receiver.id)
  })

  it("a deflection after release can be recovered immediately", () => {
    const { state, passer, step } = release(0)
    state.ball.flight = { kind: "deflection", intendedId: -1, protectedUntil: 1000, fromSide: 1 }
    step()
    expect(state.ball.ownerId).toBe(passer.id)
  })
})
