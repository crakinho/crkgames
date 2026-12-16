import { describe, expect, it } from "vitest"
import { TEAMS } from "../../src/data"
import { givePossession } from "../../src/match/PossessionSystem"
import type { MatchSession } from "../../src/match/MatchSession"
import type { RhythmCommand } from "../../src/types/commands"
import { playProfile } from "./profiles"

const PAIR_SPECS = ["arrancada-finta", "passe-finta", "mira-ajeita", "marca-desarme", "pressao-carrinho", "corpo-cobertura", "toca-e-sai", "desarme-cobertura", "marca-corpo"]

/** A match where the ball changes hands in the middle of the first pair whose hold is running. */
function run(seed: number) {
  let forced: { hold: RhythmCommand; companions: RhythmCommand[]; streak: number } | null = null
  const s: MatchSession = playProfile("advanced", seed, "hard", 150, [TEAMS[0], TEAMS[1]], {
    onStep: (m) => {
      if (forced) return
      const st = m.state
      if (st.phase !== "play") return
      for (const c of m.rhythm.queue.items) {
        if (c.role !== "main" || c.kind !== "hold" || !c.holding || c.phraseId === undefined) continue
        const ph = st.phrases.find((p) => p.id === c.phraseId)
        if (!ph || !PAIR_SPECS.includes(ph.spec)) continue
        const companions = ph.stepIds.map((id) => m.rhythm.queue.get(id)).filter((q): q is RhythmCommand => !!q && q.role === "sub" && q.state === "pending")
        if (!companions.length) continue
        // the ball goes to the other side right now (a loose ball picked up by the nearest opponent)
        const other = st.possession === 0 ? 1 : 0
        const taker = st.teamPlayers(other).find((p) => !p.isKeeper)
        if (!taker) continue
        forced = { hold: c, companions, streak: st.errorStreak }
        givePossession(m.ctx, taker)
        return
      }
    },
  })
  return { s, forced: forced as { hold: RhythmCommand; companions: RhythmCommand[]; streak: number } | null }
}

describe("possession change during a pair's HOLD", () => {
  it("the companion leaves without penalty, the visible notes stay rhythm-only and the match stays reproducible", () => {
    let found = 0
    for (const seed of [101, 118, 135, 152, 169]) {
      const { s, forced } = run(seed)
      if (!forced) continue
      found++
      // the hold whose play is gone is kept as rhythm only (voided) or cancelled, never a failed note
      expect(!!forced.hold.voided || forced.hold.state === "cancelled" || forced.hold.holdResult !== "broken").toBe(true)
      for (const c of forced.companions) {
        // a companion either leaves silently or stays on the track as rhythm only (no football effect)
        expect(c.state === "cancelled" || !!c.voided).toBe(true)
      }
      // same seed and the same inputs: the same match
      const again = run(seed)
      expect(again.s.state.score).toEqual(s.state.score)
      expect(again.s.state.telemetry.pairs).toEqual(s.state.telemetry.pairs)
      expect(again.s.rhythm.stats).toEqual(s.rhythm.stats)
    }
    expect(found).toBeGreaterThan(0)
  }, 120000)
})
