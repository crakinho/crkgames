import { describe, expect, it } from "vitest"
import { TEAMS } from "../../src/data"
import { GAME } from "../../src/config/game.config"
import type { MatchSession } from "../../src/match/MatchSession"
import type { DifficultyId } from "../../src/config/difficulty.config"
import { playProfile } from "./profiles"

interface Need {
  lanes: number[]
  from: number
  to: number
}

/**
 * v0.6.1: the most columns a match asks for at the same moment. Every note that was played (not
 * cancelled, not voided) needs its column from its time to the end of its hold; a chord needs two.
 * Two notes closer than the chord window count as one moment.
 */
function maxLanes(seed: number, difficulty: DifficultyId): { max: number; at: number } {
  const seen = new Map<number, { lane: number; lane2?: number; idealMs: number; holdMs?: number; state: string; voided?: string }>()
  const s: MatchSession = playProfile("perfect", seed, difficulty, 180, [TEAMS[seed % TEAMS.length], TEAMS[(seed + 3) % TEAMS.length]], {
    onStep: (m) => {
      for (const c of m.rhythm.queue.items) seen.set(c.id, c)
    },
  })
  void s
  const needs: Need[] = []
  for (const c of seen.values()) {
    if (c.state === "cancelled" || c.voided) continue
    const lanes = c.lane2 !== undefined ? [c.lane, c.lane2] : [c.lane]
    needs.push({ lanes, from: c.idealMs, to: c.idealMs + (c.holdMs ?? 0) })
  }
  const w = GAME.chordWindowMs
  let max = 0
  let at = -1
  for (const n of needs) {
    const t = n.from
    const busy = new Set<number>()
    for (const o of needs) if (o.from - w <= t && t <= o.to + w) for (const l of o.lanes) busy.add(l)
    if (busy.size > max) {
      max = busy.size
      at = t
    }
  }
  return { max, at }
}

describe("v0.6.1 simultaneous inputs", () => {
  it("no moment asks for more than two columns at once (never 3 or 4 buttons), on every difficulty", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      for (const seed of [11, 29, 47]) {
        const r = maxLanes(seed, d)
        expect(r.max, `${d} seed ${seed} at ${Math.round(r.at)} ms`).toBeLessThanOrEqual(2)
      }
    }
  }, 240_000)
})
