import { describe, expect, it } from "vitest"
import { DIFFICULTIES } from "../../src/config/difficulty.config"
import { FIELD } from "../../src/config/field.config"
import { EventBus } from "../../src/core/EventBus"
import { GameClock } from "../../src/core/GameClock"
import { GameLifecycle } from "../../src/core/GameLifecycle"
import { SeededRandom } from "../../src/core/SeededRandom"
import { StateMachine } from "../../src/core/StateMachine"
import { spring } from "../../src/core/math/Interpolation"
import { TEAMS } from "../../src/data"
import { decideUserShot } from "../../src/football/actions/ShotAction"
import { AGENCY } from "../../src/config/agency.config"
import { decideFinish, executionOf, type ShotOpportunity } from "../../src/match/ShotOpportunity"
import { checkLines } from "../../src/football/physics/FieldBoundaries"
import type { MatchContext } from "../../src/match/MatchContext"
import { MatchState } from "../../src/match/MatchState"
import { addMomentum, momentumForJudgement } from "../../src/match/MomentumSystem"
import { givePossession } from "../../src/match/PossessionSystem"
import { WorldProjection } from "../../src/rendering/WorldProjection"
import { CameraController } from "../../src/camera/CameraController"
import type { GameEvents } from "../../src/types/events"

const ctxOf = (seed = 1): MatchContext => ({
  state: new MatchState(TEAMS[0], TEAMS[1], 180000, seed),
  bus: new EventBus<GameEvents>(),
  rng: new SeededRandom(seed),
  difficulty: DIFFICULTIES.normal,
})

describe("Momentum", () => {
  it("applies configured deltas and clamps to 0..100", () => {
    const c = ctxOf()
    addMomentum(c, momentumForJudgement("perfect", 0, 1))
    expect(c.state.momentum).toBe(56)
    addMomentum(c, momentumForJudgement("fail", 0, 1))
    expect(c.state.momentum).toBe(44)
    addMomentum(c, 500)
    expect(c.state.momentum).toBe(100)
    addMomentum(c, -500)
    expect(c.state.momentum).toBe(0)
  })
  it("combo amplifies gains and difficulty amplifies losses", () => {
    expect(momentumForJudgement("perfect", 30, 1)).toBeCloseTo(6 * 1.3)
    expect(momentumForJudgement("wrong", 0, 1.3)).toBeCloseTo(-8 * 1.3)
    // RUIM (right button, poor timing) costs half
    expect(momentumForJudgement("miss", 0, 1.3)).toBeCloseTo(-4 * 1.3)
  })
})

describe("Possession", () => {
  it("is independent from momentum and emits changes", () => {
    const c = ctxOf()
    let changes = 0
    c.bus.on("POSSESSION_CHANGED", () => changes++)
    const before = c.state.momentum
    givePossession(c, c.state.players[15])
    expect(c.state.possession).toBe(1)
    expect(c.state.carrierId).toBe(15)
    expect(c.state.momentum).toBe(before)
    givePossession(c, c.state.players[16])
    expect(changes).toBe(1)
  })
})

describe("Field boundaries and goal detection", () => {
  it("detects a goal only inside posts and under the bar", () => {
    expect(checkLines(FIELD.length + 0.2, 34, 1)).toMatchObject({ line: "goal", inside: true })
    expect(checkLines(FIELD.length + 0.2, 34, 2.6)).toMatchObject({ inside: false })
    expect(checkLines(-0.2, 34 + 5, 0.5)).toMatchObject({ line: "goal", inside: false })
    expect(checkLines(50, -0.2, 0)).toMatchObject({ line: "touch" })
    expect(checkLines(50, 30, 0)).toBeNull()
  })
})

describe("Shot rule (v0.5): judgement and execution decide, by deterministic rules", () => {
  const opp = (band: "dificil" | "favoravel" | "clara", quality: number, blockerId = -1): ShotOpportunity => ({ quality, band, reason: null, distanceM: 12, angle: 0.6, factors: { dist: 0.8, angle: 0.9, pressure: 1, keeper: 1 }, blockerId, tight: 0 })
  it("the same shot in the same spot always gives the same result (seed does not matter)", () => {
    const outs = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) outs.add(decideUserShot(ctxOf(seed), { x: 92, y: 34 }, "great", -1))
    expect(outs.size).toBe(1)
  })
  it("clear chance + perfect note + perfect bar + free space = goal", () => {
    expect(decideFinish(opp("clara", 0.7), executionOf("perfect", "perfeito"), AGENCY.shot.keeper.hard).outcome).toBe("goal")
  })
  it("a perfect shot from a bad position is not guaranteed; a poorly executed clear chance can be wasted", () => {
    expect(decideFinish(opp("dificil", 0.15, 7), executionOf("perfect", "perfeito"), 0).outcome).not.toBe("goal")
    expect(decideFinish(opp("clara", 0.7), executionOf("good", "impreciso"), 0).outcome).not.toBe("goal")
  })
  it("better execution never makes the result worse (monotonic)", () => {
    const o = opp("favoravel", 0.45)
    const rank = (x: string) => (x === "goal" ? 1 : 0)
    let prev = 0
    for (const t of ["awful", "bad", "good", "great", "perfect"] as const) {
      const r = rank(decideFinish(o, executionOf(t, "perfeito"), 0).outcome)
      expect(r).toBeGreaterThanOrEqual(prev)
      prev = r
    }
  })
})
describe("Core", () => {
  it("clock does not advance while paused and maps input timestamps", () => {
    const k = new GameClock()
    k.start(1000)
    k.advance(1100)
    expect(k.now).toBe(100)
    k.stop()
    k.advance(5000)
    expect(k.now).toBe(100)
    k.start(6000)
    k.advance(6050)
    expect(k.now).toBe(150)
    expect(k.toMatch(6040)).toBe(140)
  })
  it("lifecycle resumes only after the countdown", () => {
    const l = new GameLifecycle()
    l.pause()
    l.requestResume(0)
    expect(l.update(1000)).toBe(false)
    expect(l.state).toBe("countdown")
    expect(l.update(3100)).toBe(true)
    expect(l.state).toBe("running")
  })
  it("state machine transitions", () => {
    const seen: string[] = []
    const m = new StateMachine<"a" | "b">("a", (to, from) => seen.push(`${from}>${to}`))
    m.go("b", 10)
    m.go("b", 20)
    expect(seen).toEqual(["a>b"])
    expect(m.enteredAt).toBe(10)
  })
  it("seeded random is reproducible", () => {
    const a = new SeededRandom(42)
    const b = new SeededRandom(42)
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()])
  })
  it("spring converges without overshooting wildly", () => {
    let v = 0
    let x = 0
    for (let i = 0; i < 300; i++) [x, v] = spring(x, v, 100, 5, 1 / 60)
    expect(x).toBeCloseTo(100, 0)
  })
})

describe("Projection and camera", () => {
  for (const o of ["landscape", "portrait"] as const) {
    it(`projection is invertible and the far side is narrower (${o})`, () => {
      const p = new WorldProjection(o)
      for (const [x, y] of [[10, 0], [50, 20], [90, 34], [104, 68]]) {
        const q = p.project(x, y)
        const u = p.unproject(q.x, q.y)
        expect(u.x).toBeCloseTo(x, 2)
        expect(u.y).toBeCloseTo(y, 2)
      }
      expect(p.project(10, 10, 2).y).toBeLessThan(p.project(10, 10, 0).y)
      const farW = o === "landscape" ? p.project(FIELD.length, 0).x - p.project(0, 0).x : p.project(FIELD.length, FIELD.width).x - p.project(FIELD.length, 0).x
      const nearW = o === "landscape" ? p.project(FIELD.length, FIELD.width).x - p.project(0, FIELD.width).x : p.project(0, FIELD.width).x - p.project(0, 0).x
      expect(farW).toBeLessThan(nearW)
    })
  }
  it("portrait: the user attacks up the screen", () => {
    const p = new WorldProjection("portrait")
    expect(p.project(100, 34).y).toBeLessThan(p.project(5, 34).y)
  })
  it("camera stays inside bounds", () => {
    const c = new CameraController(480, 270, { minX: 0, maxX: 1300, minY: -100, maxY: 500 })
    c.snap(0, 0)
    for (let i = 0; i < 200; i++) c.update({ x: -500, y: -500, vx: -900, vy: 0 }, 1 / 60)
    expect(c.scrollX).toBeGreaterThanOrEqual(0)
    expect(c.scrollY).toBeGreaterThanOrEqual(-100)
  })
})
