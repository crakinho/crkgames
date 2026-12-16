import { describe, expect, it } from "vitest"
import { AGENCY } from "../../src/config/agency.config"
import type { DifficultyId } from "../../src/config/difficulty.config"
import { TEAMS } from "../../src/data"
import { decideCpuShot } from "../../src/football/actions/ShotAction"
import { MatchSession } from "../../src/match/MatchSession"
import { givePossession } from "../../src/match/PossessionSystem"
import { decideFinish, decideSave, executionOf, type ShotOpportunity } from "../../src/match/ShotOpportunity"
import { isCommitted } from "../../src/rhythm/Commitment"
import { aggressionFor } from "../../src/rhythm/CommandGenerator"
import { PHRASE_SOURCES, PHRASES_09 } from "../../src/rhythm/playbook/catalog"
import { validateCatalog } from "../../src/rhythm/playbook/validate"
import { playMatch } from "../simulation/agents"

/** v0.5 Player Agency & Game Balance: the five targeted acceptance cases. */
const LEVELS: DifficultyId[] = ["easy", "normal", "hard"]
const opp = (band: ShotOpportunity["band"], quality: number): ShotOpportunity => ({ quality, band, reason: null, distanceM: 10, angle: 0.7, factors: { dist: 0.9, angle: 0.9, pressure: 1, keeper: 1 }, blockerId: -1, tight: 0 })

describe("1. combo zero with regular hits builds attacks", () => {
  it("basic initiative with combo zero, a limited bonus from the combo", () => {
    const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed: 1 })
    s.state.momentum = 50
    expect(aggressionFor(s.state, 0, 0)).toBeCloseTo(AGENCY.initiative.base)
    s.state.momentum = 20
    expect(aggressionFor(s.state, 0, 0)).toBeGreaterThanOrEqual(AGENCY.initiative.min)
    expect(aggressionFor(s.state, 0, 999)).toBeLessThanOrEqual(AGENCY.initiative.max)
  })
  it("an intermediate player (regular hits) shoots in every match", () => {
    for (const seed of [1, 2, 3]) expect(playMatch("intermediate", seed, "normal").summary().teams[0].shots).toBeGreaterThan(0)
  }, 60_000)
})

describe("2. merit: clear chance, penalty and save", () => {
  it("clear chance + perfect note + perfect bar = goal on every level", () => {
    for (const d of LEVELS) expect(decideFinish(opp("clara", 0.6), executionOf("perfect", "perfeito"), AGENCY.shot.keeper[d]).outcome).toBe("goal")
  })
  it("a perfect penalty is a goal on every level", () => {
    for (const d of LEVELS) {
      const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: d, durationSec: 60, seed: 3, reverse: true })
      expect((s.director as unknown as { penaltyOutcome: (u: boolean, t: string) => string }).penaltyOutcome(true, "perfect")).toBe("goal")
    }
  })
  it("a perfect save prevents the goal, whatever the chance and the level", () => {
    for (const d of LEVELS) for (const b of ["dificil", "favoravel", "clara"] as const) expect(decideSave(opp(b, 0.6), "perfect", d)).not.toBe("goal")
    const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "hard", durationSec: 60, seed: 4 })
    expect(decideCpuShot(s.ctx, { x: 8, y: 34 }, "save", "perfect")).not.toBe("goal")
  })
})

describe("3. losing the ball never erases notes already on the track", () => {
  it("committed notes keep column, beat and action; hidden ones are replanned; no streak", () => {
    let checked = 0
    for (let seed = 1; seed <= 10 && checked < 2; seed++) {
      const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 120, seed, reverse: true, groove: true, lineFormation: "3-4-3" })
      s.begin(0)
      const lead = s.rhythm.difficulty.leadMs
      for (let i = 0; i < 60 * 40 && checked < 2; i++) {
        s.advance(1000 / 60)
        const st = s.state
        if (st.phase !== "play" || st.possession !== 0) continue
        const shown = s.rhythm.queue.pending().filter((c) => c.context === "ATTACK" && !c.voided && isCommitted(c, st.timeMs, lead) && c.idealMs - st.timeMs > 250)
        if (!shown.length) continue
        const snap = shown.map((c) => ({ c, lane: c.lane, idealMs: c.idealMs, action: c.action, kind: c.kind }))
        const streak = st.errorStreak
        givePossession(s.ctx, st.teamPlayers(1).find((p) => !p.isKeeper)!)
        for (const x of snap) {
          expect(x.c.state).toBe("pending")
          expect(x.c.voided).toBeTruthy()
          expect([x.c.lane, x.c.idealMs, x.c.action, x.c.kind]).toEqual([x.lane, x.idealMs, x.action, x.kind])
        }
        // the kept notes are judged (here: not pressed) for rhythm only: the error streak does not move
        const end = Math.max(...snap.map((x) => x.idealMs)) + 900
        while (s.state.timeMs < end) s.advance(1000 / 60)
        for (const x of snap) expect(x.c.state === "judged" || x.c.state === "cancelled").toBe(true)
        expect(s.state.errorStreak).toBe(streak)
        expect(s.state.telemetry.committedDropped).toBe(0)
        checked++
        break
      }
    }
    expect(checked).toBeGreaterThan(0)
  }, 60_000)
})

describe("4. expanded holds", () => {
  it("PASSE, CHUTE, DRIBLE, MARCAÇÃO and DISPUTA holds ship in the catalog, with Hold + Tap on hard, all valid", () => {
    const all = Object.values(PHRASE_SOURCES).flatMap((x) => [x.n, x.h])
    for (const a of ["P~", "CH~", "D~", "M~", "DU~"]) expect(all.some((c) => c.split(" ").some((t) => t.startsWith(a)))).toBe(true)
    // hold + tap on the other thumb inside the hold (hard)
    expect(PHRASE_SOURCES["tabela-na-area"].h.startsWith("P~2 D")).toBe(true)
    expect(validateCatalog(PHRASES_09)).toEqual([])
  })
})
