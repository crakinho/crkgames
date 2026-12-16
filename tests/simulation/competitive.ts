import type { DifficultyId } from "../../src/config/difficulty.config"
import { TEAMS } from "../../src/data"
import { isDefensiveAction } from "../../src/types/commands"
import type { MatchSession } from "../../src/match/MatchSession"
import { playProfile, type ProfileHooks, type ProfileId } from "./profiles"

/**
 * 0.14 measurements: one row per match, the same seeds for every difficulty and profile (paired).
 * Goals, shots and their outcomes for both sides, accuracy, recoveries, possession, hits without
 * consequence (a successful main note whose plan never ran on the field), Perfect Shot bars.
 */
export interface CompRow {
  seed: number
  difficulty: DifficultyId
  profile: ProfileId
  home: string
  away: string
  goalsFor: number
  goalsAgainst: number
  result: "W" | "D" | "L"
  accuracy: number
  shotsFor: number
  shotsAgainst: number
  shotGoalsFor: number
  savesAgainstUser: number
  recoveries: number
  turnovers: number
  possession: number
  notesPerMin: number
  mainSuccess: number
  wasted: number
  /** Perfect Shot (0.14+): bars opened, confirmed, accuracy tiers. */
  shotBars: number
  shotTiers: Record<string, number>
}

export function competitiveMatch(profile: ProfileId, seed: number, difficulty: DifficultyId, pairIndex: number, durationSec = 180, hooks: ProfileHooks = {}): CompRow {
  const pair = [TEAMS[pairIndex % TEAMS.length], TEAMS[(pairIndex + 3) % TEAMS.length]] as const
  let shotsFor = 0, shotsAgainst = 0, savesAgainstUser = 0, recoveries = 0
  let posMs = 0, playMs = 0, last = 0, notes = 0
  let shotBars = 0
  const shotTiers: Record<string, number> = {}
  const executed = new Set<number>()
  const succeeded = new Set<number>()
  let hooked = false
  const s = playProfile(profile, seed, difficulty, durationSec, [pair[0], pair[1]], {
    onShotBar: hooks.onShotBar,
    onStep: (ss: MatchSession) => {
      if (!hooked) {
        hooked = true
        ss.bus.on("SHOT_EXECUTED", ({ side, outcome }) => {
          if (side === 0) {
            shotsFor++
            if (outcome === "catch" || outcome === "parry" || outcome === "rebound") savesAgainstUser++
          } else shotsAgainst++
        })
        ss.bus.on("POSSESSION_CHANGED", ({ side }) => {
          if (side === 0 && ss.state.phase === "play") recoveries++
        })
        ss.bus.on("COMMAND_CREATED", () => notes++)
        ss.bus.on("COMMAND_EVALUATED", ({ command, judgement }) => {
          if (command.role !== "sub" && !isDefensiveAction(command.action) && (judgement === "perfect" || judgement === "great" || judgement === "good")) succeeded.add(command.planId)
        })
        const anyBus = ss.bus as unknown as { on: (e: string, f: (p: { tier: string }) => void) => void }
        anyBus.on("SHOT_BAR_OPENED", () => shotBars++)
        anyBus.on("SHOT_BAR_RESOLVED", ({ tier }) => (shotTiers[tier] = (shotTiers[tier] ?? 0) + 1))
        const d = ss.director as unknown as { execute: (p: { id: number }, ...r: unknown[]) => void }
        const ex = d.execute.bind(d)
        d.execute = (p, ...r) => {
          executed.add(p.id)
          ex(p, ...r)
        }
      }
      const st = ss.state
      const dt = st.timeMs - last
      last = st.timeMs
      if (st.phase === "play") {
        playMs += dt
        if (st.ball.ownerId !== null && st.player(st.ball.ownerId)?.side === 0) posMs += dt
      }
      hooks.onStep?.(ss)
    },
  })
  const st = s.state
  let wasted = 0
  for (const id of succeeded) if (!executed.has(id)) wasted++
  const gf = st.score[0]
  const ga = st.score[1]
  return {
    seed,
    difficulty,
    profile,
    home: pair[0].id,
    away: pair[1].id,
    goalsFor: gf,
    goalsAgainst: ga,
    result: gf > ga ? "W" : gf === ga ? "D" : "L",
    accuracy: s.summary().performance!.accuracy,
    shotsFor,
    shotsAgainst,
    shotGoalsFor: gf,
    savesAgainstUser,
    recoveries,
    turnovers: st.telemetry.turnovers,
    possession: playMs ? +(posMs / playMs).toFixed(3) : 0,
    notesPerMin: +(notes / Math.max(0.01, playMs / 60000)).toFixed(1),
    mainSuccess: succeeded.size,
    wasted,
    shotBars,
    shotTiers,
  }
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)
const sd = (v: number[]) => {
  const m = mean(v)
  return v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)) : 0
}

export function summarizeComp(rows: CompRow[]) {
  const groups = new Map<string, CompRow[]>()
  for (const r of rows) groups.set(`${r.difficulty}/${r.profile}`, [...(groups.get(`${r.difficulty}/${r.profile}`) ?? []), r])
  const out: Record<string, Record<string, unknown>> = {}
  for (const [k, rs] of groups) {
    const o: Record<string, unknown> = { n: rs.length }
    for (const key of ["goalsFor", "goalsAgainst", "accuracy", "shotsFor", "shotsAgainst", "recoveries", "turnovers", "possession", "notesPerMin"] as const) {
      const v = rs.map((r) => r[key] as number)
      o[key] = { mean: +mean(v).toFixed(3), sd: +sd(v).toFixed(3) }
    }
    o.winRate = +(rs.filter((r) => r.result === "W").length / rs.length).toFixed(3)
    o.lossRate = +(rs.filter((r) => r.result === "L").length / rs.length).toFixed(3)
    const shots = rs.reduce((a, r) => a + r.shotsFor, 0)
    o.goalsPerShot = shots ? +(rs.reduce((a, r) => a + r.goalsFor, 0) / shots).toFixed(3) : 0
    const succ = rs.reduce((a, r) => a + r.mainSuccess, 0)
    o.wastedShare = succ ? +(rs.reduce((a, r) => a + r.wasted, 0) / succ).toFixed(4) : 0
    const tiers: Record<string, number> = {}
    for (const r of rs) for (const [t, n] of Object.entries(r.shotTiers)) tiers[t] = (tiers[t] ?? 0) + n
    o.shotBars = rs.reduce((a, r) => a + r.shotBars, 0)
    o.shotTiers = tiers
    out[k] = o
  }
  return out
}
