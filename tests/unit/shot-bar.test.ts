import { describe, expect, it } from "vitest"
import { PRECISION_ORDER, SHOT } from "../../src/config/shot.config"
import { precisionOf, zoneCenter, zoneHalfMs } from "../../src/match/ShotBar"
import { userShotChance } from "../../src/football/actions/ShotAction"
import { MatchSession } from "../../src/match/MatchSession"
import { recordOf, replay } from "../../src/match/MatchReplay"
import { TEAMS } from "../../src/data"
import { ACTION_LANE, type Lane } from "../../src/types/commands"
import { PROFILES, playProfile } from "../simulation/profiles"

const plain = { firstTime: false, distanceM: 14, room: 1, goodBuildUp: false, specialFinish: false }

describe("Perfect Shot: precision", () => {
  it("tiers follow the distance to the beat, limits included", () => {
    const h = 100
    expect(precisionOf(1000, 1000, h)).toBe("perfeito")
    expect(precisionOf(1000 + h * SHOT.tiers.perfeito, 1000, h)).toBe("perfeito")
    expect(precisionOf(1000 - h * SHOT.tiers.perfeito - 1, 1000, h)).toBe("excelente")
    expect(precisionOf(1000 + h * SHOT.tiers.excelente, 1000, h)).toBe("excelente")
    expect(precisionOf(1000 + h * SHOT.tiers.bom, 1000, h)).toBe("bom")
    expect(precisionOf(1000 - h, 1000, h)).toBe("regular")
    expect(precisionOf(1000 + h + 1, 1000, h)).toBe("impreciso")
    expect(precisionOf(undefined, 1000, h)).toBe("impreciso")
  })

  it("the modifier rises with the precision and never makes a goal certain", () => {
    const f = PRECISION_ORDER.map((t) => SHOT.factor[t])
    for (let i = 1; i < f.length; i++) expect(f[i]).toBeGreaterThan(f[i - 1])
    expect(SHOT.maxChance).toBeLessThan(1)
  })

  it("the zone narrows with the difficulty and with harder shots, within its limits", () => {
    const e = zoneHalfMs("easy", plain).halfMs
    const n = zoneHalfMs("normal", plain).halfMs
    const h = zoneHalfMs("hard", plain).halfMs
    expect(e).toBeGreaterThan(n)
    expect(n).toBeGreaterThan(h)
    const hardest = zoneHalfMs("hard", { ...plain, firstTime: true, distanceM: 30, room: 0.3 })
    expect(hardest.halfMs).toBeLessThan(h)
    expect(hardest.halfMs).toBeGreaterThanOrEqual(SHOT.context.minHalfMs)
    expect(hardest.tags).toEqual(["DE PRIMEIRA", "DE LONGE", "MARCADO"])
    expect(zoneHalfMs("normal", { ...plain, goodBuildUp: true }).halfMs).toBeGreaterThan(n)
  })

  it("the middle of the zone is on a beat after the note, never too close to now", () => {
    const beat = 500
    expect(zoneCenter(1000, 1000, "normal", beat)).toBe(1000 + SHOT.leadBeats.normal * beat)
    // opened late (the shot waited for the ball): one more beat
    expect(zoneCenter(1000, 1400, "normal", beat)).toBe(2000)
  })
})

describe("Perfect Shot: in the match", () => {
  it("goal chance rises with precision, the same shot in the same spot", () => {
    const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed: 5, reverse: true, groove: true })
    s.begin(0)
    s.advance(3000)
    const spot = { x: 93, y: 34 }
    const c = PRECISION_ORDER.map((p) => userShotChance(s.ctx, spot, "perfect", -1, undefined, p))
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1])
    expect(c[c.length - 1]).toBeGreaterThan(c[0])
    // v0.5: deterministic; 1 = the execution reaches what this opportunity needs (a goal)
    for (const x of c) expect(x).toBeLessThanOrEqual(1)
  })

  it("a held note cannot confirm, one try only, other columns pass through", () => {
    const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed: 5, reverse: true, groove: true })
    const lane = ACTION_LANE.shot as Lane
    s.state.shotBar = { planId: 1, lane, openAt: 0, centerMs: 500, halfMs: 100, closeAt: 600, armed: false, tags: [] }
    expect(s.director.shotBarPress(lane, 480)).toBe(true)
    expect(s.state.shotBar.pressAt).toBeUndefined()
    s.director.shotBarRelease(lane)
    expect(s.director.shotBarPress(((lane + 1) % 4) as Lane, 490)).toBe(false)
    expect(s.director.shotBarPress(lane, 505)).toBe(true)
    expect(s.director.shotBarPress(lane, 560)).toBe(true)
    expect(s.state.shotBar.pressAt).toBe(505)
  })

  it("profiles: bars open, the perfect hand is always perfect, no confirm = impreciso", () => {
    const tiers: Record<string, number> = {}
    const s = playProfile("perfect", 9101, "normal", 180, [TEAMS[0], TEAMS[3]])
    for (const [k, v] of Object.entries(s.state.telemetry.shotBars.results)) tiers[k] = v
    expect(s.state.telemetry.shotBars.opened).toBeGreaterThan(0)
    expect(tiers.impreciso ?? 0).toBe(0)
    const keep = PROFILES.perfect.shotMiss
    PROFILES.perfect.shotMiss = 1
    try {
      const end = playProfile("perfect", 9101, "normal", 120, [TEAMS[0], TEAMS[3]]).state
      const t = end.telemetry.shotBars
      expect(t.opened).toBeGreaterThan(0)
      // a bar still open when the final whistle goes is not resolved (v0.6 timings can end on one)
      expect((t.results.impreciso ?? 0) + (t.results.cancelado ?? 0) + (end.shotBar ? 1 : 0)).toBe(t.opened)
      expect(t.results.perfeito ?? 0).toBe(0)
    } finally {
      PROFILES.perfect.shotMiss = keep
    }
  })

  it("no note is due while a bar is open", () => {
    let clashes = 0
    let open = 0
    for (const [i, diff] of (["easy", "normal", "hard"] as const).entries()) {
      playProfile("advanced", 9200 + i, diff, 180, [TEAMS[i], TEAMS[i + 3]], {
        onStep: (s) => {
          const b = s.state.shotBar
          if (!b) return
          open++
          for (const c of s.rhythm.queue.items) if (c.state === "pending" && c.idealMs >= b.openAt && c.idealMs <= b.closeAt) clashes++
        },
      })
    }
    expect(open).toBeGreaterThan(0)
    expect(clashes).toBe(0)
  })

  it("replay reproduces the bars and the result", () => {
    // v0.6.1: the bar is reserved for a CHANCE CLARA: a player who builds clear chances (advanced, a
    // longer match) so the replay has bars to reproduce
    const s = playProfile("advanced", 9301, "normal", 180, [TEAMS[2], TEAMS[5]])
    expect(s.state.telemetry.shotBars.opened).toBeGreaterThan(0)
    const r = replay(recordOf(s))
    expect(r.warnings).toEqual([])
    expect(r.same).toBe(true)
    expect(r.session.state.telemetry.shotBars).toEqual(s.state.telemetry.shotBars)
  })
})
