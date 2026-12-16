import { CUP } from "../config/cup.config"
import type { CupMatch, StandingRow } from "./types"

/** Deterministic lot for one team in one cup (the last tiebreaker). */
export function lotOf(seed: number, team: string): number {
  let h = (seed ^ 0x9e3779b9) >>> 0
  for (let i = 0; i < team.length; i++) h = Math.imul(h ^ team.charCodeAt(i), 0x01000193) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995) >>> 0
  return (h ^ (h >>> 15)) >>> 0
}

function rows(teams: string[], matches: CupMatch[]): Map<string, StandingRow> {
  const out = new Map<string, StandingRow>()
  for (const t of teams) out.set(t, { team: t, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0 })
  const P = CUP.points
  for (const m of matches) {
    if (!m.score) continue
    const h = out.get(m.home)
    const a = out.get(m.away)
    if (!h || !a) continue
    const [x, y] = m.score
    h.played++
    a.played++
    h.gf += x
    h.ga += y
    a.gf += y
    a.ga += x
    if (x > y) {
      h.won++
      a.lost++
      h.points += P.win
      a.points += P.loss
    } else if (x < y) {
      a.won++
      h.lost++
      a.points += P.win
      h.points += P.loss
    } else {
      h.drawn++
      a.drawn++
      h.points += P.draw
      a.points += P.draw
    }
  }
  for (const r of out.values()) r.gd = r.gf - r.ga
  return out
}

const key = (r: StandingRow) => `${r.points}|${r.gd}|${r.gf}`

/**
 * Group table. Order: points, goal difference, goals for, head-to-head (points, difference and
 * goals among the tied teams only), then a lot drawn from the cup seed.
 */
export function standings(teams: string[], matches: CupMatch[], seed: number): StandingRow[] {
  const all = rows(teams, matches)
  const list = [...all.values()].sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf)
  const out: StandingRow[] = []
  for (let i = 0; i < list.length; ) {
    let j = i + 1
    while (j < list.length && key(list[j]) === key(list[i])) j++
    const tied = list.slice(i, j)
    if (tied.length === 1) out.push(tied[0])
    else {
      // head-to-head among the tied teams; teams still level after it go to the lot
      const names = tied.map((r) => r.team)
      const h2h = rows(names, matches.filter((m) => names.includes(m.home) && names.includes(m.away)))
      const hk = (t: string) => key(h2h.get(t)!)
      const sorted = [...tied].sort((a, b) => {
        const x = h2h.get(a.team)!
        const y = h2h.get(b.team)!
        return y.points - x.points || y.gd - x.gd || y.gf - x.gf || lotOf(seed, b.team) - lotOf(seed, a.team)
      })
      sorted.forEach((r, k) => {
        const next = sorted[k + 1]
        if (next) r.decidedBy = hk(r.team) === hk(next.team) ? "lot" : "h2h"
      })
      out.push(...sorted)
    }
    i = j
  }
  // the criterion that separated each row from the next one (when not already set by a tie)
  out.forEach((r, k) => {
    const n = out[k + 1]
    if (!n || r.decidedBy) return
    r.decidedBy = r.points !== n.points ? "points" : r.gd !== n.gd ? "gd" : "gf"
  })
  return out
}
