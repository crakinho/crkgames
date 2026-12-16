import { describe, expect, it } from "vitest"
import { BALANCE } from "../../src/config/balance.config"
import { TEAMS } from "../../src/data"
import { executeCpuCarry } from "../../src/football/actions/CarryAction"
import { executeCpuDribble } from "../../src/football/actions/DribbleAction"
import { decideCpuPass } from "../../src/football/actions/PassAction"
import { decideCpuShot } from "../../src/football/actions/ShotAction"
import { defenseChance, looseChance } from "../../src/match/DefenseOpportunity"
import { MatchSession } from "../../src/match/MatchSession"
import { givePossession } from "../../src/match/PossessionSystem"
import type { ActionId } from "../../src/types/commands"
import type { PlannedAction } from "../../src/types/match"

/**
 * 0.11 P2 — new defensive rule. A correct (PERFEITO) note always does what it says; it wins the ball
 * only when the note was shown with the chance (decided when it appears, drawn as a ball on it).
 */
function setup(seed = 3) {
  const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed })
  const ctx = s.ctx
  const st = ctx.state
  st.phase = "play"
  const carrier = st.teamPlayers(1).find((p) => !p.isKeeper)!
  const def = st.teamPlayers(0).find((p) => !p.isKeeper)!
  carrier.pos.x = 50
  carrier.pos.y = 34
  // goal-side: the user defends x = 0
  def.pos.x = 48.8
  def.pos.y = 34
  givePossession(ctx, carrier)
  st.ball.pos.x = carrier.pos.x
  st.ball.pos.y = carrier.pos.y
  const plan = (defAction: ActionId, defChance: boolean, kind: PlannedAction["kind"] = "carry"): PlannedAction => ({
    id: 1, side: 1, kind, actorId: carrier.id, receiverId: -1, target: { x: 40, y: 34 }, lofted: false, firstTime: false,
    idealMs: st.timeMs, createdMs: st.timeMs, commandId: 5, defenderId: def.id, defAction, context: "build-up", arrivalMs: st.timeMs + 800, status: "waiting", defChance,
  })
  return { ctx, st, carrier, def, plan }
}

describe("defensive opportunity (when the note appears)", () => {
  const P = (x: number, y: number) => ({ pos: { x, y } }) as never
  it("DISPUTA and PRESSÃO need a goal-side defender in reach; a beaten one has no chance", () => {
    expect(defenseChance("duel", "carry", P(48, 34), { x: 50, y: 34 }, undefined, 0)).toBe(true)
    expect(defenseChance("duel", "carry", P(54, 34), { x: 50, y: 34 }, undefined, 0)).toBe(false) // behind the carrier
    expect(defenseChance("duel", "carry", P(40, 34), { x: 50, y: 34 }, undefined, 0)).toBe(false) // 10 m, no time
    expect(defenseChance("press", "carry", P(46, 34), { x: 50, y: 34 }, undefined, 0)).toBe(true)
    expect(defenseChance("press", "carry", P(55, 34), { x: 50, y: 34 }, undefined, 0)).toBe(false)
  })
  it("the time the note travels counts: the defender closes in (capped)", () => {
    const C = BALANCE.defenseChance
    const far = C.duelReach + C.approachSpeed * C.approachCapS - 0.5
    expect(defenseChance("duel", "carry", P(50 - far, 34), { x: 50, y: 34 }, undefined, 0)).toBe(false)
    expect(defenseChance("duel", "carry", P(50 - far, 34), { x: 50, y: 34 }, undefined, C.approachCapS * 1000)).toBe(true)
    expect(defenseChance("duel", "carry", P(50 - far - 1, 34), { x: 50, y: 34 }, undefined, 10_000)).toBe(false)
  })
  it("CARRINHO: in reach from any side; on a pass, near the pass line", () => {
    expect(defenseChance("slide", "dribble", P(53, 34), { x: 50, y: 34 }, undefined, 0)).toBe(true)
    expect(defenseChance("slide", "pass", P(55, 35), { x: 50, y: 34 }, { x: 60, y: 34 }, 0)).toBe(true)
    expect(defenseChance("slide", "pass", P(55, 45), { x: 50, y: 34 }, { x: 60, y: 34 }, 0)).toBe(false)
  })
  it("MARCAÇÃO never promises the ball (no mark)", () => {
    expect(defenseChance("mark", "pass", P(59, 34), { x: 50, y: 34 }, { x: 60, y: 34 }, 0)).toBe(false)
    expect(defenseChance("mark", "carry", P(49, 34), { x: 50, y: 34 }, undefined, 0)).toBe(false)
  })
  it("loose ball: our man may be a little farther than theirs, not much", () => {
    const m = BALANCE.defenseChance.looseMargin
    expect(looseChance(P(0, 0), P(3, 0), { x: 0, y: 0 } as never)).toBe(true)
    expect(looseChance(P(3 + m - 0.1, 0), P(3, 0), { x: 0, y: 0 } as never)).toBe(true)
    expect(looseChance(P(3 + m + 1, 0), P(3, 0), { x: 0, y: 0 } as never)).toBe(false)
  })
})

describe("a PERFEITO always executes correctly; the ball is won only with the chance", () => {
  it("DISPUTA on a carrier: with the chance it takes the ball, without it the challenge pops it loose", () => {
    const a = setup()
    const r1 = executeCpuCarry(a.ctx, a.plan("duel", true), "perfect", false)
    expect(r1.detail).toBe("won")
    const b = setup()
    const r2 = executeCpuCarry(b.ctx, b.plan("duel", false), "perfect", false)
    expect(r2.detail).toBe("dividida")
    expect(b.st.ball.ownerId).toBe(-1)
    expect(b.def.stunUntil).toBeLessThanOrEqual(b.st.timeMs) // never "beaten"
  })
  it("CARRINHO: with the chance it wins (goal-side) or clears (from behind); without it the carrier is held up, never fouled", () => {
    const a = setup()
    expect(executeCpuCarry(a.ctx, a.plan("slide", true), "perfect", false).detail).toBe("won")
    const b = setup()
    b.def.pos.x = 52.5
    expect(executeCpuCarry(b.ctx, b.plan("slide", true), "perfect", false).detail).toBe("cleared")
    for (let seed = 1; seed <= 40; seed++) {
      const c = setup(seed)
      const r = executeCpuCarry(c.ctx, c.plan("slide", false), "perfect", false)
      expect(r.detail).toBe("contained")
      expect(r.foul).toBeUndefined()
      expect(c.st.ball.ownerId).toBe(c.carrier.id)
    }
  })
  it("PRESSÃO without the chance pushes the carrier back and never forces the ball loose", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const c = setup(seed)
      expect(executeCpuCarry(c.ctx, c.plan("press", false), "perfect", false).detail).toBe("forced-back")
    }
  })
  it("a dribble is always stopped by a correct note; without the chance the ball runs loose", () => {
    const a = setup()
    expect(executeCpuDribble(a.ctx, a.plan("duel", true, "dribble"), "perfect", false).detail).toBe("dribble-stopped")
    expect(a.st.ball.ownerId === a.def.id || a.st.ball.flight?.intendedId === a.def.id).toBe(true)
    const b = setup()
    expect(executeCpuDribble(b.ctx, b.plan("duel", false, "dribble"), "perfect", false).detail).toBe("dribble-stopped")
    expect(b.st.ball.ownerId).toBe(-1)
  })
  it("passes: without the chance a perfect note spoils the pass but never cuts it out", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { ctx } = setup(seed)
      for (const d of ["slide", "press", "duel"] as ActionId[]) {
        const o = decideCpuPass(ctx, d, "perfect", 1, false)
        expect(o).not.toBe("intercept")
        expect(o).not.toBe("complete")
      }
      expect(decideCpuPass(ctx, "slide", "perfect", 1, true)).toBe("intercept")
    }
  })
  it("DEFESA CRÍTICA: a PERFEITO save still always keeps the ball out", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { ctx } = setup(seed)
      expect(decideCpuShot(ctx, { x: 8, y: 34 }, "save", "perfect", true, -1)).not.toBe("goal")
    }
  })
})
