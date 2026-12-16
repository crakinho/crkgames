import type { DifficultyId } from "../../src/config/difficulty.config"
import type { MatchSession } from "../../src/match/MatchSession"
import type { TeamData } from "../../src/types/football"
import { isDefensiveAction } from "../../src/types/commands"
import { playMatch, type AgentKind } from "./agents"

/**
 * One match of the 0.10 matrix (Reverse, 3 min): goals, accuracy, density, idle track, phrase
 * repetition and hits without effect, with the same method as the physics audit (a successful main
 * note whose plan never ran on the field). Hits the director converted or cancelled neutrally are
 * reported apart when the build classifies them (0.10+).
 */
export interface MatrixRow {
  seed: number
  difficulty: DifficultyId
  agent: AgentKind
  goalsFor: number
  goalsAgainst: number
  accuracy: number
  notesPerMin: number
  idle: number
  familyRepeat: number
  phrases: number
  mainSuccess: number
  wasted: number
  wastedShare: number
  converted: number
  neutralEarly: number
  finished: boolean
  invalid: number
  shotsAgainst: number
  savesUser: number
  /** 0.10: CPU long shots (tactics; 0 before 0.10). */
  longShots: number
  /** 0.11 P2: teams (user's first). */
  home?: string
  away?: string
  /** Main defensive notes of the user that were PERFEITO, and how many of those won the ball back. */
  defPerfect?: number
  defPerfectRecovered?: number
  /** Defensive notes judged (main, not the keeper's) and recoveries that followed any of them. */
  defNotes?: number
  recoveries?: number
  /** Perfect defensive notes shown with a recovery chance (0.11 P2; 0 before). */
  defChance?: number
  defChancePerfect?: number
  defChancePerfectRecovered?: number
  /** Critical saves: PERFEITO ones and goals conceded after a PERFEITO save. */
  savePerfect?: number
  savePerfectGoal?: number
  turnovers?: number
}

export function matrixMatch(agent: AgentKind, seed: number, difficulty: DifficultyId, durationSec = 180, pair?: [TeamData, TeamData], onStep?: (s: MatchSession) => void): MatrixRow {
  const executed = new Set<number>()
  const succeeded = new Set<number>()
  let hooked = false
  let playMs = 0
  let totalMs = 0
  let last = 0
  let invalid = 0
  let shotsAgainst = 0
  let saves = 0
  const created = new Map<number, { t: number; c: { state: string; judgement?: string } }>()
  let defPerfect = 0, defPerfectRecovered = 0, defNotes = 0, recoveries = 0, savePerfect = 0, savePerfectGoal = 0
  let defChance = 0, defChancePerfect = 0, defChancePerfectRecovered = 0
  /** Plans of perfect defensive notes still waiting to see whether the ball came back (until ms). */
  const watch: { until: number; chance: boolean }[] = []
  const s = playMatch(agent, seed, difficulty, durationSec, 1000 / 60, true, (ss: MatchSession) => {
    const st = ss.state
    if (!hooked) {
      hooked = true
      ss.bus.on("COMMAND_EVALUATED", ({ command, judgement }) => {
        if (command.role === "sub" || !isDefensiveAction(command.action)) return
        if (command.action === "save") {
          if (judgement === "perfect") savePerfect++
          return
        }
        // counted on evaluation (notes dropped when the play ends do not count on either side)
        defNotes++
        const chance = !!(command as { chance?: boolean }).chance
        if (chance) defChance++
        if (judgement !== "perfect") return
        defPerfect++
        if (chance) defChancePerfect++
        watch.push({ until: ss.state.timeMs + 1500, chance })
      })
      ss.bus.on("POSSESSION_CHANGED", ({ side }) => {
        if (side !== 0 || ss.state.phase !== "play") return
        recoveries++
        const w = watch.shift()
        if (w) {
          defPerfectRecovered++
          if (w.chance) defChancePerfectRecovered++
          watch.length = 0
        }
      })
      ss.bus.on("COMMAND_CREATED", ({ command }) => {
        if (ss.state.phase === "play") created.set(command.id, { t: command.idealMs, c: command as never })
      })
      ss.bus.on("COMMAND_EVALUATED", ({ command, judgement }) => {
        // v0.5: a kept note whose play is gone counts for rhythm only (Rhythm Commitment), not as a hit without effect
        if (command.role !== "sub" && !command.voided && (judgement === "perfect" || judgement === "great" || judgement === "good")) succeeded.add(command.planId)
      })
      ss.bus.on("SHOT_EXECUTED", ({ side, outcome }) => {
        if (side !== 1) return
        shotsAgainst++
        if (outcome === "catch" || outcome === "parry" || outcome === "rebound") saves++
      })
      const d = ss.director as unknown as { execute: (p: { id: number }, ...r: unknown[]) => void; resolveDuel: (p: { id: number }, ...r: unknown[]) => void }
      const ex = d.execute.bind(d)
      d.execute = (p, ...r) => {
        executed.add(p.id)
        ex(p, ...r)
      }
      const du = d.resolveDuel.bind(d)
      d.resolveDuel = (p, ...r) => {
        executed.add(p.id)
        du(p, ...r)
      }
    }
    const now = st.timeMs
    while (watch.length && watch[0].until < now) watch.shift()
    const dt = now - last
    totalMs += dt
    if (st.phase === "play") playMs += dt
    last = now
    const b = st.ball.pos
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) invalid++
    onStep?.(ss)
  }, true, pair)
  const st = s.state
  const t = st.telemetry
  // notes that reached the player (a note cancelled before judgement never filled the track)
  const live = [...created.values()].filter((x) => x.c.state !== "cancelled" || x.c.judgement !== undefined).map((x) => x.t).sort((a, b) => a - b)
  let idle = 0
  for (let i = 1; i < live.length; i++) {
    const g = live[i] - live[i - 1]
    if (g > 1500) idle += g - 1500
  }
  const fams = t.playbook.started.map((x) => x.family)
  let rep = 0
  for (let i = 1; i < fams.length; i++) if (fams[i] === fams[i - 1]) rep++
  const conv = (t as unknown as { hits?: { converted: number } }).hits?.converted ?? 0
  let wasted = 0
  for (const id of succeeded) if (!executed.has(id)) wasted++
  const perf = s.summary().performance!
  savePerfectGoal = t.criticalSaves.filter((x) => x === "perfect:goal").length
  return {
    seed,
    difficulty,
    agent,
    goalsFor: st.score[0],
    goalsAgainst: st.score[1],
    accuracy: perf.accuracy,
    notesPerMin: +(t.notes.length / Math.max(0.01, playMs / 60000)).toFixed(1),
    idle: +((idle / Math.max(1, totalMs)) * 100).toFixed(2),
    familyRepeat: fams.length > 1 ? +(rep / (fams.length - 1)).toFixed(3) : 0,
    phrases: fams.length,
    mainSuccess: succeeded.size,
    wasted,
    wastedShare: succeeded.size ? +(wasted / succeeded.size).toFixed(4) : 0,
    converted: conv,
    neutralEarly: (t as unknown as { neutralEarly?: number }).neutralEarly ?? 0,
    finished: st.phase === "finished",
    invalid,
    shotsAgainst,
    savesUser: saves,
    longShots: (t as unknown as { longShots?: number }).longShots ?? 0,
    home: s.options.home.id,
    away: s.options.away.id,
    defPerfect,
    defPerfectRecovered,
    defNotes,
    recoveries,
    defChance,
    defChancePerfect,
    defChancePerfectRecovered,
    savePerfect,
    savePerfectGoal,
    turnovers: t.turnovers,
  }
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)
const sd = (v: number[]) => {
  const m = mean(v)
  return v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)) : 0
}

export function summarize(rows: MatrixRow[]) {
  const out: Record<string, Record<string, unknown>> = {}
  const keys = ["goalsFor", "goalsAgainst", "accuracy", "notesPerMin", "idle", "familyRepeat", "wastedShare", "shotsAgainst", "longShots"] as const
  const groups = new Map<string, MatrixRow[]>()
  for (const r of rows) {
    const k = `${r.difficulty}/${r.agent}`
    groups.set(k, [...(groups.get(k) ?? []), r])
  }
  for (const [k, rs] of groups) {
    const o: Record<string, unknown> = { n: rs.length }
    for (const key of keys) {
      const v = rs.map((r) => r[key] as number)
      o[key] = { mean: +mean(v).toFixed(3), sd: +sd(v).toFixed(3) }
    }
    const succ = rs.reduce((a, r) => a + r.mainSuccess, 0)
    o.wastedPooled = succ ? +(rs.reduce((a, r) => a + r.wasted, 0) / succ).toFixed(4) : 0
    o.convertedPooled = succ ? +(rs.reduce((a, r) => a + r.converted, 0) / succ).toFixed(4) : 0
    o.concededMatches = rs.filter((r) => r.goalsAgainst > 0).length
    o.unfinished = rs.filter((r) => !r.finished).length
    o.invalid = rs.reduce((a, r) => a + r.invalid, 0)
    const sc = new Map<string, number>()
    for (const r of rs) sc.set(`${r.goalsFor}-${r.goalsAgainst}`, (sc.get(`${r.goalsFor}-${r.goalsAgainst}`) ?? 0) + 1)
    o.scores = Object.fromEntries([...sc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6))
    out[k] = o
  }
  const succ = rows.reduce((a, r) => a + r.mainSuccess, 0)
  out.all = { n: rows.length, wastedPooled: succ ? +(rows.reduce((a, r) => a + r.wasted, 0) / succ).toFixed(4) : 0, unfinished: rows.filter((r) => !r.finished).length, invalid: rows.reduce((a, r) => a + r.invalid, 0) }
  return out
}
