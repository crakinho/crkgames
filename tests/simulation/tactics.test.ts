import { describe, expect, it } from "vitest"
import { TACTICS, teamTactics } from "../../src/config/tactics.config"
import { FIELD, HALF_W } from "../../src/config/field.config"
import { decideCpuShot } from "../../src/football/actions/ShotAction"
import { keeperTarget } from "../../src/football/ai/GoalkeeperAI"
import { pointSegment } from "../../src/core/math/Geometry"
import { MatchSession } from "../../src/match/MatchSession"
import { TEAMS } from "../../src/data"
import { matrixMatch } from "./matrix"

const session = (difficulty: "easy" | "normal" | "hard", seed = 1) => new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty, durationSec: 60, seed, reverse: true, lineFormation: "3-4-3" })

describe("CPU tactics by difficulty (0.10)", () => {
  it("easy keeps the 0.9 behaviour; normal and hard add tactics, never fixed results", () => {
    expect(TACTICS.easy).toMatchObject({ longShotM: 0, verticalBase: 0, vertical: 0, keeperAngle: 0, pressTwoWithinM: 35 })
    // 0.11: the CPU team's style shifts the difficulty's tactics (Argentina here)
    expect(session("hard").state.tactics).toEqual(teamTactics(TACTICS.hard, TEAMS[1].style))
    expect(teamTactics(TACTICS.easy, { vertical: 0.1, press: 5, longShot: 3 }).longShotM).toBe(0)
    expect(TACTICS.hard.longShotM).toBeGreaterThan(TACTICS.normal.longShotM)
  })

  it("a perfect DEFESA always stops a shot, long or close; a long shot is a lesser chance", () => {
    const s = session("hard", 3)
    const ctx = (s as unknown as { ctx: Parameters<typeof decideCpuShot>[0] }).ctx ?? (s.director as unknown as { ctx: Parameters<typeof decideCpuShot>[0] }).ctx
    const gx = 0
    const near = { x: gx + 12, y: HALF_W }
    const far = { x: gx + 31, y: HALF_W }
    let goodNear = 0
    let goodFar = 0
    for (let i = 0; i < 600; i++) {
      expect(decideCpuShot(ctx, far, "save", "perfect", false)).not.toBe("goal")
      expect(decideCpuShot(ctx, near, "save", "perfect", false)).not.toBe("goal")
      if (decideCpuShot(ctx, near, "save", "good", false) === "goal") goodNear++
      if (decideCpuShot(ctx, far, "save", "good", false) === "goal") goodFar++
    }
    expect(goodFar).toBeLessThan(goodNear)
  })

  it("the hard keeper plays the angle: set on the ball–goal line far more often", () => {
    const rate = (k: number) => {
      const s = session("hard")
      s.state.tactics = { ...TACTICS.hard, keeperAngle: k }
      const gk = s.state.teams[1].keeper
      let set = 0
      let n = 0
      const gx = FIELD.length
      for (let dx = 8; dx <= 26; dx += 3)
        for (let off = -15; off <= 15; off += 3) {
          s.state.ball.pos.x = gx - dx
          s.state.ball.pos.y = HALF_W + off
          s.state.ball.ownerId = s.state.teams[0].players[5].id
          gk.arriveBy = 0
          keeperTarget(s.state, gk)
          const ps = pointSegment(gk.target, s.state.ball.pos, { x: gx, y: HALF_W })
          n++
          if (ps.t > 0.75 && ps.d < 1.2) set++
        }
      return set / n
    }
    expect(rate(1)).toBeGreaterThan(rate(0) + 0.25)
  })

  it("perfect defense stays possible: a perfect player concedes nothing on any difficulty; long shots only from normal up", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      for (let i = 0; i < 6; i++) expect(matrixMatch("perfect", 7001 + i * 37, d).goalsAgainst, `${d} ${i}`).toBe(0)
    }
    const long = (d: "easy" | "hard") => [0, 1, 2, 3, 4, 5].reduce((a, i) => a + matrixMatch("intermediate", 7001 + i * 37, d).longShots, 0)
    expect(long("easy")).toBe(0)
    expect(long("hard")).toBeGreaterThan(0)
  })
})
