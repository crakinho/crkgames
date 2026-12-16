import { describe, expect, it } from "vitest"
import { CHOREO } from "../../src/config/choreography.config"
import { TEAMS } from "../../src/data"
import { createJobs, pickSticky, ramp, settle, stickyMark } from "../../src/football/ai/Choreography"
import { MatchSession } from "../../src/match/MatchSession"

function players() {
  const ss = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed: 3 })
  const team = ss.state.teamPlayers(0).filter((p) => !p.isKeeper)
  return { ss, team, opp: ss.state.teamPlayers(1).filter((p) => !p.isKeeper) }
}

describe("0.12 choreography: committed jobs", () => {
  it("the presser keeps the job while nobody is clearly closer", () => {
    const { team } = players()
    const [a, b] = team
    a.pos.x = 50; a.pos.y = 30
    b.pos.x = 54; b.pos.y = 30
    const held = createJobs().pressers
    expect(pickSticky(held, [a, b], 50, 30, 1, 0)[0].id).toBe(a.id)
    // b is now 1 m closer than a: inside the margin, a keeps pressing
    a.pos.x = 46
    b.pos.x = 53
    expect(pickSticky(held, [a, b], 50, 30, 1, 5000)[0].id).toBe(a.id)
    // b is now clearly closer (beyond the margin) and a's commitment is over: the job moves
    a.pos.x = 40
    expect(pickSticky(held, [a, b], 50, 30, 1, 5000)[0].id).toBe(b.id)
  })
  it("a fresh job is kept for the commitment time even if another one gets closer", () => {
    const { team } = players()
    const [a, b] = team
    a.pos.x = 50; a.pos.y = 30
    b.pos.x = 70; b.pos.y = 30
    const held = createJobs().pressers
    pickSticky(held, [a, b], 50, 30, 1, 1000)
    a.pos.x = 30
    b.pos.x = 52
    expect(pickSticky(held, [a, b], 50, 30, 1, 1000 + CHOREO.commitMs - 1)[0].id).toBe(a.id)
    expect(pickSticky(held, [a, b], 50, 30, 1, 1000 + CHOREO.commitMs + 1)[0].id).toBe(b.id)
  })
  it("no job, no holders", () => {
    const { team } = players()
    const held = [{ id: team[0].id, since: 0 }]
    expect(pickSticky(held, team, 0, 0, 0, 0)).toHaveLength(0)
    expect(held).toHaveLength(0)
  })
  it("a defender keeps reading the same attacker unless another is clearly closer", () => {
    const { team, opp } = players()
    const d = team[0]
    const [x, y] = opp
    d.pos.x = 30; d.pos.y = 30
    x.pos.x = 33; x.pos.y = 30
    y.pos.x = 36; y.pos.y = 30
    expect(stickyMark(d, [x, y], 15)?.id).toBe(x.id)
    y.pos.x = 32
    expect(stickyMark(d, [x, y], 15)?.id).toBe(x.id)
    x.pos.x = 45
    expect(stickyMark(d, [x, y], 15)?.id).toBe(y.id)
  })
})

describe("0.12 choreography: natural movement", () => {
  it("the reference slides at a bounded speed: a new wish bends the run, never snaps it", () => {
    const { ss, team } = players()
    const p = team[0]
    p.pos.x = 40; p.pos.y = 30
    settle(ss.state, p, { x: 40, y: 30 }, false, false, 16)
    settle(ss.state, p, { x: 80, y: 30 }, false, true, 16)
    expect(p.ref.x - 40).toBeLessThan(1)
    expect(p.ref.x).toBeGreaterThan(40)
    // and the athlete heads there progressively (once out of the standing hysteresis)
    for (let i = 0; i < 40; i++) settle(ss.state, p, { x: 80, y: 30 }, false, true, 16)
    expect(p.holding).toBe(false)
    expect(p.target.x).toBeLessThan(50)
    expect(p.target.x).toBeGreaterThan(44)
  })
  it("an athlete close to his spot stands still and does not twitch on small changes", () => {
    const { ss, team } = players()
    const p = team[0]
    p.pos.x = 40; p.pos.y = 30
    p.vel.x = 0; p.vel.y = 0
    settle(ss.state, p, { x: 40.3, y: 30 }, false, false, 16)
    expect(p.holding).toBe(true)
    const at = { ...p.target }
    // the wish moves a little (less than holdOut): he keeps his ground
    for (let i = 0; i < 10; i++) settle(ss.state, p, { x: 41.5, y: 30.5 }, false, true, 16)
    expect(p.holding).toBe(true)
    expect(p.target).toEqual(at)
    // it moves well away: he goes
    for (let i = 0; i < 60; i++) settle(ss.state, p, { x: 50, y: 30 }, false, true, 16)
    expect(p.holding).toBe(false)
  })
  it("gait: walk near, jog, run far, with hysteresis; no sprinting far from the ball without a reason", () => {
    const { ss, team } = players()
    const p = team[0]
    p.pos.x = 20; p.pos.y = 30
    ss.state.ball.pos.x = 90
    ss.state.ball.pos.y = 30
    p.gait = 0
    p.ref.x = 20; p.ref.y = 30
    settle(ss.state, p, { x: 20, y: 31.5 }, false, true, 16)
    expect(p.cap).toBeCloseTo(p.maxSpeed * CHOREO.gait.walk)
    p.ref.x = 40
    settle(ss.state, p, { x: 40, y: 30 }, false, true, 16)
    expect(p.gait).toBe(2)
    // far from the ball (70 m) and nothing urgent: he jogs
    expect(p.cap).toBeCloseTo(p.maxSpeed * CHOREO.gait.jog)
    // urgent (recovering behind the ball): he runs
    settle(ss.state, p, { x: 40, y: 30 }, true, true, 16)
    expect(p.cap).toBeCloseTo(p.maxSpeed * CHOREO.gait.run)
    // defending: a defender recomposes at full speed even far from the ball
    settle(ss.state, p, { x: 40, y: 30 }, false, true, 16, 1, true)
    expect(p.cap).toBeCloseTo(p.maxSpeed * CHOREO.gait.run)
  })
  it("ramps in and out of timed states", () => {
    expect(ramp(0, 0, 5000)).toBe(0)
    expect(ramp(CHOREO.rampMs / 2, 0, 5000)).toBeCloseTo(0.5)
    expect(ramp(2500, 0, 5000)).toBe(1)
    expect(ramp(5000, 0, 5000)).toBe(0)
  })
})
