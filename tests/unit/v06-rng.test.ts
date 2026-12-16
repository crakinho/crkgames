import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { TEAMS } from "../../src/data"
import { SeededRandom } from "../../src/core/SeededRandom"
import { MatchSession } from "../../src/match/MatchSession"
import { givePossession } from "../../src/match/PossessionSystem"
import { SPECIAL } from "../../src/config/special.config"
import { executeShot } from "../../src/football/actions/ShotAction"
import { popLoose } from "../../src/football/actions/DefenseActions"
import { decideFinish, executionOf, shotOpportunity } from "../../src/match/ShotOpportunity"
import type { ShotOutcome } from "../../src/types/events"

/**
 * v0.6 Football First — RNG audit. The seeded stream may choose situations (phrases, CPU tactics,
 * variants, cadence); it must never decide the result of an action. These tests change only the
 * seed of the stream at the moment of a resolution and expect the very same result.
 */
const session = (seed = 3) => {
  const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 120, seed, reverse: true, lineFormation: "3-4-3" })
  s.begin(0)
  for (let t = 0; t < 4000; t += 1000 / 60) s.advance(1000 / 60)
  return s
}
const carrierAt = (s: MatchSession, id: number, x: number, y: number) => {
  const p = s.state.players[id]
  p.pos.x = x
  p.pos.y = y
  s.state.ball.place({ x, y })
  givePossession(s.ctx, p)
  s.state.phase = "play"
  return p
}
/** Runs `act` on a fresh copy of the same situation for each resolution seed; returns what `read` saw. */
const acrossSeeds = <T>(build: () => MatchSession, act: (s: MatchSession) => void, read: (s: MatchSession) => T): T[] =>
  [1, 77, 4242, 99991].map((seed) => {
    const s = build()
    s.ctx.rng = new SeededRandom(seed)
    act(s)
    return read(s)
  })

describe("v0.6 RNG audit: resolution never depends on the seed", () => {
  it("a shot's line (aim, speed, contact) is the same whatever the seed, for every outcome", () => {
    for (const outcome of ["goal", "catch", "parry", "post", "wide", "block"] as ShotOutcome[]) {
      const runs = acrossSeeds(
        () => {
          const s = session(11)
          carrierAt(s, 9, 88, 30)
          return s
        },
        (s) => executeShot(s.ctx, { id: -1, side: 0, kind: "shot", actorId: 9, receiverId: -1, target: { x: 105, y: 34 }, lofted: false, firstTime: false, idealMs: 0, createdMs: 0, commandId: -1, defenderId: -1, context: "open", arrivalMs: 0, status: "done" } as never, outcome, false),
        (s) => [s.state.ball.vx.toFixed(4), s.state.ball.vy.toFixed(4), s.state.ball.vz.toFixed(4), s.state.ball.flight?.shotOutcome, s.state.ball.flight?.contactId],
      )
      for (const r of runs) expect(r).toEqual(runs[0])
    }
  })

  it("a ball knocked loose goes the same way whatever the seed", () => {
    const runs = acrossSeeds(
      () => {
        const s = session(5)
        carrierAt(s, 9, 60, 34)
        return s
      },
      (s) => popLoose(s.ctx, s.state.players[9], 1),
      (s) => [s.state.ball.vx.toFixed(4), s.state.ball.vy.toFixed(4), s.state.ball.vz.toFixed(4)],
    )
    for (const r of runs) expect(r).toEqual(runs[0])
  })

  it("DEFESA MONSTRA: kept or not, caught or parried, the same whatever the seed", () => {
    for (const tier of ["perfect", "great", "good"] as const) {
      for (const [x, y] of [[7, 34], [14, 28], [24, 40]]) {
        const runs = acrossSeeds(
          () => session(8),
          (s) => {
            s.state.special.saveTier = tier
            s.state.special.saveUntil = s.state.timeMs + 1000
          },
          (s) => s.special!.saveOutcome("goal", { x, y }),
        )
        for (const r of runs) expect(r).toBe(runs[0])
      }
    }
  })

  it("PRESSÃO TOTAL: steal, dividida or nothing follows the reach against the gap, whatever the seed", () => {
    for (const gap of [1.2, 2.2, 2.9, 4]) {
      const runs = acrossSeeds(
        () => {
          const s = session(9)
          const c = carrierAt(s, 16, 50, 34)
          // the nearest user defender, goal-side of the carrier at `gap` metres; everyone else far away
          for (const p of s.state.teamPlayers(0)) if (!p.isKeeper) p.pos.x = 5
          for (const p of s.state.teamPlayers(1)) if (p.id !== c.id && !p.isKeeper) p.pos.x = 100
          const d = s.state.players[2]
          d.pos.x = 50 - gap
          d.pos.y = 34
          d.stunUntil = 0
          return s
        },
        (s) => (s.special as unknown as { totalPress: (t: string) => boolean }).totalPress("great"),
        (s) => s.state.telemetry.audit.at(-1)?.result,
      )
      for (const r of runs) expect(r).toBe(runs[0])
      const exp = SPECIAL.totalPress.reach.great >= gap ? "steal" : SPECIAL.totalPress.reach.great >= gap - SPECIAL.totalPress.contestM ? "dividida" : "none"
      expect(runs[0]).toBe(exp)
    }
  })

  it("context changes the result coherently: a cleaner strike or a better chance never does worse", () => {
    const s = session(4)
    const order: Record<ShotOutcome, number> = { goal: 3, post: 2, parry: 1, catch: 1, rebound: 1, block: 1, wide: 0 }
    for (const from of [{ x: 96, y: 34 }, { x: 90, y: 26 }, { x: 80, y: 34 }]) {
      const opp = shotOpportunity(s.state, 0, from)
      let last = -1
      for (const tier of ["awful", "bad", "good", "great", "perfect"] as const) {
        const o = decideFinish(opp, executionOf(tier), 0.03).outcome
        const goal = o === "goal" ? 1 : 0
        expect(goal).toBeGreaterThanOrEqual(last)
        last = goal
        expect(order[o]).toBeDefined()
      }
    }
  })

  it("the same seed and inputs replay the same match; another seed gives other situations", () => {
    const run = (seed: number) => {
      const s = new MatchSession({ home: TEAMS[2], away: TEAMS[3], difficulty: "normal", durationSec: 120, seed, reverse: true, lineFormation: "3-4-3" })
      s.begin(0)
      for (let t = 0; t < 120000 && s.state.phase !== "finished"; t += 1000 / 30) s.advance(1000 / 30)
      return JSON.stringify([s.state.score, s.state.telemetry.notes.length, s.state.telemetry.playbook.started.map((p) => p.id)])
    }
    expect(run(21)).toBe(run(21))
    expect(run(21)).not.toBe(run(22))
  })

  it("inventory: the resolution modules hold no random draw (only the context modules do)", () => {
    const resolution = [
      "src/football/actions/ShotAction.ts",
      "src/football/actions/PassAction.ts",
      "src/football/actions/CarryAction.ts",
      "src/football/actions/DribbleAction.ts",
      "src/football/actions/DefenseActions.ts",
      "src/football/physics/CollisionSystem.ts",
      "src/match/MatchSimulation.ts",
      "src/match/ShotOpportunity.ts",
      "src/cup/duel.ts",
    ]
    for (const f of resolution) {
      const src = readFileSync(f, "utf8")
      expect(src, f).not.toMatch(/Math\.random|\brng\.(chance|range|int|pick|weighted|next)\(/)
    }
    // the special system draws only the spacing of special notes (context), never an outcome
    const sp = readFileSync("src/match/SpecialSystem.ts", "utf8")
    expect(sp.match(/rng\.\w+\(/g)).toEqual(["rng.int(", "rng.int("])
    // sounds and music use their own Math.random, never the match stream
    expect(readFileSync("src/audio/CrowdAudio.ts", "utf8")).not.toMatch(/ctx\.rng/)
  })
})
