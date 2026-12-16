import { describe, expect, it } from "vitest"
import { TEAMS } from "../../src/data"
import { MatchSession } from "../../src/match/MatchSession"
import { givePossession } from "../../src/match/PossessionSystem"
import { AGENCY } from "../../src/config/agency.config"
import { HOLD } from "../../src/config/hold.config"
import { decideCpuPass } from "../../src/football/actions/PassAction"
import { riskyFoul, steal } from "../../src/football/actions/DefenseActions"
import { executeUserDribble } from "../../src/football/actions/DribbleAction"
import { foulCheck } from "../../src/football/actions/TackleAction"
import type { PlannedAction } from "../../src/types/match"
import type { Tier } from "../../src/football/actions/ActionTier"

/** v0.6 Football First: fouls and penalties, the CPU's initiative, recoveries with a cause, HOLD in four lanes. */
const session = (difficulty: "easy" | "normal" | "hard" = "normal") => {
  const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty, durationSec: 180, seed: 7, reverse: true, lineFormation: "3-4-3" })
  s.begin(0)
  for (let t = 0; t < 3000; t += 1000 / 60) s.advance(1000 / 60)
  s.state.phase = "play"
  return s
}
const place = (s: MatchSession, id: number, x: number, y: number) => {
  const p = s.state.player(id)!
  p.pos.x = x
  p.pos.y = y
  p.vel.x = 0
  p.vel.y = 0
  p.stunUntil = 0
  return p
}
/** Everyone out of the way: user players near their own goal, CPU players far up the pitch. */
const clear = (s: MatchSession) => {
  for (const p of s.state.teamPlayers(0)) if (!p.isKeeper) place(s, p.id, 20, 10)
  for (const p of s.state.teamPlayers(1)) if (!p.isKeeper) place(s, p.id, 60, 60)
}
const plan = (actorId: number, target: { x: number; y: number }): PlannedAction =>
  ({ id: 1, side: 0, kind: "dribble", actorId, receiverId: -1, target, lofted: false, firstTime: false, idealMs: 0, createdMs: 0, commandId: 1, defenderId: -1, context: "final-third", arrivalMs: 0, status: "planned" }) as PlannedAction

describe("v0.6 penalties: only a real infraction in the box", () => {
  it("a perfect skill move draws the penalty only past the last man, in the corridor, in contact", () => {
    const s = session()
    clear(s)
    const user = s.state.teamPlayers(0).find((p) => !p.isKeeper)!
    const cpu = s.state.teamPlayers(1).filter((p) => !p.isKeeper)
    place(s, user.id, 95, 34)
    s.state.ball.place({ x: 95, y: 34 })
    givePossession(s.ctx, user)
    place(s, cpu[0].id, 95.8, 34.2)
    // another defender goal-side: no last man, no penalty
    place(s, cpu[1].id, 99, 36)
    let r = executeUserDribble(s.ctx, plan(user.id, { x: 99, y: 34 }), "perfect", false)
    expect(r.foul).toBeUndefined()
    // now he is the last man and still on him: the trip is a penalty (with its cause)
    const s2 = session()
    clear(s2)
    const u2 = s2.state.teamPlayers(0).find((p) => !p.isKeeper)!
    place(s2, u2.id, 95, 34)
    s2.state.ball.place({ x: 95, y: 34 })
    givePossession(s2.ctx, u2)
    place(s2, s2.state.teamPlayers(1).filter((p) => !p.isKeeper)[0].id, 95.8, 34.2)
    r = executeUserDribble(s2.ctx, plan(u2.id, { x: 99, y: 34 }), "perfect", false)
    expect(r.foul?.penalty).toBe(true)
    expect(r.foul?.cause).toBe("último homem derruba o driblador")
    // a good (not perfect) move never draws it
    const s3 = session()
    clear(s3)
    const u3 = s3.state.teamPlayers(0).find((p) => !p.isKeeper)!
    place(s3, u3.id, 95, 34)
    s3.state.ball.place({ x: 95, y: 34 })
    givePossession(s3.ctx, u3)
    place(s3, s3.state.teamPlayers(1).filter((p) => !p.isKeeper)[0].id, 95.8, 34.2)
    expect(executeUserDribble(s3.ctx, plan(u3.id, { x: 99, y: 34 }), "great", false).foul).toBeUndefined()
  })

  it("a note not played is no challenge: never a foul; a mistimed one is, when the contact is real", () => {
    const s = session()
    clear(s)
    const def = s.state.teamPlayers(0).find((p) => !p.isKeeper)!
    const att = s.state.teamPlayers(1).find((p) => !p.isKeeper)!
    place(s, att.id, 30, 34)
    place(s, def.id, 32, 34) // 2 m behind the carrier (the CPU attacks toward x = 0)
    expect(riskyFoul(s.ctx, def, att, "slide", "awful")).toBeNull()
    const f = riskyFoul(s.ctx, def, att, "slide", "bad")
    expect(f?.cause).toBe("carrinho por trás")
  })

  it("one whistle per contact: no foul while a penalty or a goal is being played; every check is logged", () => {
    const s = session()
    const a = s.state.teamPlayers(0)[3]
    const b = s.state.teamPlayers(1)[3]
    s.state.phase = "penalty"
    expect(foulCheck(s.ctx, a, b, 1, "teste")).toBeNull()
    s.state.phase = "play"
    expect(foulCheck(s.ctx, a, b, 1, "teste")).not.toBeNull()
    // the rate limit still holds for the next one
    expect(foulCheck(s.ctx, a, b, 1, "teste")).toBeNull()
    expect(s.state.telemetry.fouls.slice(-3).map((f) => f.result)).toEqual(["bola parada", "falta", "intervalo"])
  })

  it("the kick: PERFEITO always scores; ÓTIMO is in the corner only on Fácil", () => {
    const out = (d: "easy" | "normal" | "hard", t: Tier) => (session(d).director as unknown as { penaltyOutcome(u: boolean, t: Tier): string }).penaltyOutcome(true, t)
    for (const d of ["easy", "normal", "hard"] as const) expect(out(d, "perfect")).toBe("goal")
    expect(out("easy", "great")).toBe("goal")
    expect(out("normal", "great")).toBe("parry")
    expect(out("hard", "great")).toBe("parry")
    expect(out("normal", "awful")).toBe("wide")
    expect(AGENCY.penalty.window).toBeLessThan(0.8)
  })
})

describe("v0.6 recoveries and the CPU's initiative", () => {
  it("without the chance read from positions a right note never takes the CPU's pass", () => {
    for (const def of ["mark", "press", "duel", "slide"] as const)
      for (const t of ["perfect", "great", "good"] as const) {
        const o = decideCpuPass(session().ctx, def, t, 1, false)
        expect(o === "intercept" || o === "weak").toBe(false)
      }
  })

  it("every recovery is told by its cause", () => {
    const s = session()
    const c = s.state.teamPlayers(1)[5]
    const d = s.state.teamPlayers(0)[5]
    place(s, c.id, 50, 34)
    place(s, d.id, 49.5, 34)
    s.state.ball.place({ x: 50, y: 34 })
    givePossession(s.ctx, c)
    steal(s.ctx, d, c, "tackle", "DISPUTA certa")
    expect(s.state.telemetry.recoveries[0]["DISPUTA certa"]).toBe(1)
  })

  it("the CPU's build-up time follows the level, the score and the clock", () => {
    const ms = (s: MatchSession) => (s.director as unknown as { cpuAttackMs(): number }).cpuAttackMs()
    const e = session("easy")
    const n = session("normal")
    const h = session("hard")
    expect(ms(e)).toBeGreaterThan(ms(n))
    expect(ms(n)).toBeGreaterThan(ms(h))
    const base = ms(n)
    n.state.score[0] = 1
    expect(ms(n)).toBeLessThan(base)
    n.state.timeMs = n.state.durationMs * 0.9
    expect(ms(n)).toBeLessThan(base * AGENCY.cpuAttack.behind)
    n.state.score[0] = 0
    n.state.score[1] = 1
    expect(ms(n)).toBeGreaterThan(base)
  })
})

describe("v0.6 HOLD in the four lanes", () => {
  it("each lane keeps its share of holds inside the band (no roll)", () => {
    const s = session()
    const d = s.director as unknown as { balanceHold(a: string, p: PlannedAction, dc: unknown): { kind: string } | null; grid: unknown }
    expect(d.grid).not.toBeNull()
    const p = plan(1, { x: 50, y: 34 })
    for (const action of ["pass", "carry", "shot", "duel"]) for (let i = 0; i < 200; i++) d.balanceHold(action, p, null)
    const h = s.state.telemetry.holdLanes
    for (let lane = 0; lane < 4; lane++) {
      const share = h.made[lane] / h.eligible[lane]
      expect(share).toBeGreaterThanOrEqual(HOLD.min)
      expect(share).toBeLessThanOrEqual(HOLD.max)
    }
    // the same calls give the same holds
    const s2 = session()
    const d2 = s2.director as unknown as typeof d
    for (const action of ["pass", "carry", "shot", "duel"]) for (let i = 0; i < 200; i++) d2.balanceHold(action, p, null)
    expect(s2.state.telemetry.holdLanes.made).toEqual(h.made)
  })

  it("authored holds above the maximum go back to taps", () => {
    const s = session()
    const d = s.director as unknown as { balanceHold(a: string, p: PlannedAction, dc: unknown): { kind: string } | null; grid: unknown }
    expect(d.grid).not.toBeNull()
    const p = plan(1, { x: 50, y: 34 })
    for (let i = 0; i < 100; i++) d.balanceHold("press", p, { kind: "hold", holdMs: 500, subs: [], spec: "pressao-total" })
    const h = s.state.telemetry.holdLanes
    expect(h.made[1] / h.eligible[1]).toBeLessThanOrEqual(HOLD.max)
  })
})
