import { describe, expect, it } from "vitest"
import { TEAMS } from "../../src/data"
import { MatchSession } from "../../src/match/MatchSession"
import { givePossession } from "../../src/match/PossessionSystem"

const session = (seed = 3) => {
  const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 120, seed })
  s.begin(0)
  return s
}
const runUntil = (s: MatchSession, pred: () => boolean, maxMs = 20000) => {
  for (let t = 0; t < maxMs && !pred(); t += 1000 / 60) s.advance(1000 / 60)
}

describe("MatchSession", () => {
  it("starts with a kickoff and produces a first command for the kicking team", () => {
    const s = session()
    expect(s.state.phase).toBe("kickoff")
    runUntil(s, () => s.rhythm.queue.pending().length > 0)
    const c = s.rhythm.queue.pending()[0]
    expect(c.action).toBe("pass")
    expect(c.idealMs - c.createdMs).toBeGreaterThanOrEqual(s.rhythm.difficulty.leadMs)
  })
  it("22 athletes are simulated, including off-screen ones", () => {
    const s = session()
    expect(s.state.players).toHaveLength(22)
    runUntil(s, () => s.state.timeMs > 8000)
    const moved = s.state.players.filter((p) => p.speed() > 0.05 || p.ai !== "setPiece").length
    expect(moved).toBe(22)
  })
  it("invalidated commands are cancelled without momentum penalty", () => {
    const s = session()
    runUntil(s, () => s.rhythm.queue.pending().length > 0 && s.state.phase === "play")
    const before = s.state.momentum
    const pending = s.rhythm.queue.pending()
    const opp = s.state.players[17]
    s.state.ball.place({ x: opp.pos.x, y: opp.pos.y })
    givePossession(s.ctx, opp)
    expect(pending.every((c) => c.state === "cancelled")).toBe(true)
    expect(s.state.momentum).toBe(before)
  })
  it("ball out on the touchline gives a throw-in to the other team", () => {
    const s = session()
    runUntil(s, () => s.state.phase === "play")
    const b = s.state.ball
    s.ctx.state.carrierId = -1
    b.ownerId = -1
    b.flight = null
    b.state = "loose"
    b.lastTouchSide = 0
    b.place({ x: 50, y: 1 })
    b.state = "loose"
    b.vy = -8
    runUntil(s, () => s.state.setPiece !== null, 1500)
    expect(s.state.setPiece?.kind).toBe("throwIn")
    expect(s.state.setPiece?.side).toBe(1)
  })
  it("goal line: defender touch gives a corner, attacker touch a goal kick", () => {
    for (const [touch, kind] of [[1, "corner"], [0, "goalKick"]] as const) {
      const s = session()
      runUntil(s, () => s.state.phase === "play")
      const b = s.state.ball
      s.state.carrierId = -1
      b.ownerId = -1
      b.place({ x: 103, y: 50 })
      b.state = "loose"
      b.lastTouchSide = touch
      b.vx = 10
      runUntil(s, () => s.state.setPiece !== null, 1500)
      expect(s.state.setPiece?.kind).toBe(kind)
    }
  })
  it("a foul inside the box becomes a penalty with a special command", () => {
    const s = session()
    runUntil(s, () => s.state.phase === "play")
    s.events.startFoul(0, { x: 95, y: 34 }, true)
    expect(s.state.phase).toBe("penalty")
    runUntil(s, () => s.rhythm.queue.pending().length > 0)
    const c = s.rhythm.queue.pending()[0]
    expect(c.action).toBe("shot")
    expect(c.windowScale).toBeLessThan(1)
  })
  it("pause freezes match time and notes", () => {
    const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 120, seed: 1 })
    s.begin(0)
    s.frame(1000)
    const t = s.state.timeMs
    s.pause()
    s.frame(5000)
    expect(s.state.timeMs).toBe(t)
    s.resume(5000)
    s.frame(6000)
    expect(s.state.timeMs).toBe(t)
    s.frame(8100)
    s.frame(8200)
    expect(s.state.timeMs).toBeGreaterThan(t)
  })
  it("is deterministic for the same seed and inputs", () => {
    const run = () => {
      const s = session(11)
      for (let i = 0; i < 60 * 40; i++) {
        for (const c of s.rhythm.queue.pending()) if (Math.abs(c.idealMs - s.state.timeMs) < 8) s.press(c.lane, c.idealMs)
        s.advance(1000 / 60)
      }
      return JSON.stringify([s.state.score, s.state.momentum, s.state.ball.pos, s.rhythm.stats])
    }
    expect(run()).toBe(run())
  })
})
