import type { DifficultyId } from "../../src/config/difficulty.config"
import { TEAMS } from "../../src/data"
import type { MatchSession } from "../../src/match/MatchSession"
import { shotOpportunity } from "../../src/match/ShotOpportunity"
import type { TeamData } from "../../src/types/football"
import { playProfile, type ProfileId } from "./profiles"

/**
 * Football First measurements (v0.6). Reads only domain events and the match state, so the same
 * file measures the build before the changes (copied into the old tree) and after them.
 */
export interface WeakPasses {
  attempts: number
  selfBefore150Ms: number
  selfLater: number
  teammate: number
  opponent: number
  interrupted: number
}

export interface MatchMeasure {
  weakPasses: [WeakPasses, WeakPasses]
  seed: number
  profile: ProfileId
  difficulty: DifficultyId
  durationSec: number
  teams: [string, string]
  goals: [number, number]
  shots: [number, number]
  /** Shots from a chance the rules read as clear (band "clara"). */
  bigChances: [number, number]
  /** Possession changes between the teams. */
  alternations: number
  possessionShare: number
  fouls: number
  /** Penalties: beneficiary side, game minute, where, and how it was converted. */
  penalties: { side: number; minute: number; x: number; y: number; outcome?: string; tier?: string }[]
  /** Same foul reported twice within 50 ms (should be 0). */
  duplicateFouls: number
  /** Main notes and holds per lane (0..3) for the user. */
  notesLane: [number, number, number, number]
  holdsLane: [number, number, number, number]
  holdActions: Record<string, number>
  chords: number
  cancelled: number
  /** v0.6 telemetry (absent before). */
  recoveries?: [Record<string, number>, Record<string, number>]
  attacks?: [number, number]
  combos?: Record<string, number>
  audit?: Record<string, number>
  foulCauses?: Record<string, number>
  cpuMoves?: number
  /** v0.6: share of eligible main notes made holds per lane, holds by action:generator, holds kept to the tail per lane. */
  holdShare?: number[]
  holdBy?: Record<string, number>
  holdDone?: number[]
  /** CPU possessions in play and their mean length (s). */
  cpuPossessions: number
  cpuPossessionS: number
  /** v0.6.1 telemetry (absent before): finish origins per side, moves held up / ended by the defence, final balls. */
  finishes?: [Record<string, number>, Record<string, number>]
  movesHeld?: number
  movesStopped?: number
  finalBalls?: [number, number]
  /** v0.6.1: shots by band per side and goals from open play (no penalty). */
  bands?: [Record<string, number>, Record<string, number>]
  openGoals?: [number, number]
  pairs?: Record<string, number>
}

export function measureMatch(profile: ProfileId, seed: number, difficulty: DifficultyId, durationSec = 180, pair: [TeamData, TeamData] = [TEAMS[0], TEAMS[1]]): MatchMeasure {
  const weakPasses = (): WeakPasses => ({ attempts: 0, selfBefore150Ms: 0, selfLater: 0, teammate: 0, opponent: 0, interrupted: 0 })
  const m: MatchMeasure = {
    weakPasses: [weakPasses(), weakPasses()],
    seed, profile, difficulty, durationSec, teams: [pair[0].id, pair[1].id], goals: [0, 0], shots: [0, 0], bigChances: [0, 0], alternations: 0, possessionShare: 0,
    fouls: 0, penalties: [], duplicateFouls: 0, cpuPossessions: 0, cpuPossessionS: 0, notesLane: [0, 0, 0, 0], holdsLane: [0, 0, 0, 0], holdActions: {}, chords: 0, cancelled: 0,
  }
  let weak: { from: number; side: 0 | 1; at: number } | null = null
  const interruptWeak = () => {
    if (weak) m.weakPasses[weak.side].interrupted++
    weak = null
  }
  let hooked = false
  let lastSide: number | null = null
  let lastFoul = { at: -1e9, by: -1, on: -1 }
  let pendingPen: (typeof m.penalties)[number] | null = null
  let owned = [0, 0]
  let cpuFrom = -1
  let cpuTotal = 0
  const hook = (s: MatchSession) => {
    if (hooked) return
    hooked = true
    const minute = () => Math.floor((s.state.timeMs / (durationSec * 1000)) * 90)
    s.bus.on("PASS_STARTED", ({ from, quality }) => {
      interruptWeak()
      const passer = s.state.player(from)
      if (quality !== "weak" || !passer || passer.isKeeper) return
      weak = { from, side: passer.side, at: s.state.timeMs }
      m.weakPasses[passer.side].attempts++
    })
    s.bus.on("BALL_TOUCH", ({ playerId, kind }) => {
      if (!weak || (kind !== "control" && kind !== "header")) return
      const player = s.state.player(playerId)
      if (!player) return
      const counters = m.weakPasses[weak.side]
      if (player.side !== weak.side) counters.opponent++
      else if (playerId !== weak.from) counters.teammate++
      else if (s.state.timeMs - weak.at < 150) counters.selfBefore150Ms++
      else counters.selfLater++
      weak = null
    })
    s.bus.on("BALL_OUT", interruptWeak)
    s.bus.on("SET_PIECE_STARTED", interruptWeak)
    s.bus.on("SHOT_EXECUTED", ({ side, from, outcome }) => {
      interruptWeak()
      m.shots[side]++
      try {
        const band = shotOpportunity(s.state, side, from).band
        m.bands ??= [{}, {}]
        m.bands[side][band] = (m.bands[side][band] ?? 0) + 1
        if (band === "clara") m.bigChances[side]++
      } catch {
        /* older builds */
      }
      if (pendingPen && s.state.phase === "penalty") {
        pendingPen.outcome = outcome
        pendingPen = null
      }
    })
    s.bus.on("POSSESSION_CHANGED", ({ side }) => {
      if (side === null) return
      if (side === 1) cpuFrom = s.state.timeMs
      else if (cpuFrom >= 0) {
        m.cpuPossessions++
        cpuTotal += s.state.timeMs - cpuFrom
        cpuFrom = -1
      }
      if (lastSide !== null && side !== lastSide) m.alternations++
      lastSide = side
    })
    s.bus.on("FOUL_COMMITTED", ({ by, on, at, penalty }) => {
      const now = s.state.timeMs
      if (now - lastFoul.at < 50 && by === lastFoul.by && on === lastFoul.on) m.duplicateFouls++
      lastFoul = { at: now, by, on }
      m.fouls++
      if (penalty) {
        const fouled = s.state.player(on)
        pendingPen = { side: fouled?.side ?? -1, minute: minute(), x: +at.x.toFixed(1), y: +at.y.toFixed(1) }
        m.penalties.push(pendingPen)
      }
    })
    s.bus.on("COMMAND_CREATED", ({ command: c }) => {
      if (c.role === "sub") return
      m.notesLane[c.lane]++
      if (c.kind === "hold") {
        m.holdsLane[c.lane]++
        m.holdActions[c.action] = (m.holdActions[c.action] ?? 0) + 1
      }
      if (c.kind === "chord") m.chords++
    })
    s.bus.on("COMMAND_CANCELLED", () => m.cancelled++)
  }
  const s = playProfile(profile, seed, difficulty, durationSec, pair, {
    onStep: (ss) => {
      hook(ss)
      if (ss.state.ball.ownerId >= 0) owned[ss.state.player(ss.state.ball.ownerId)!.side]++
    },
  })
  interruptWeak()
  m.goals = [s.state.score[0], s.state.score[1]]
  m.possessionShare = +(owned[0] / Math.max(1, owned[0] + owned[1])).toFixed(3)
  const t = s.state.telemetry as unknown as Record<string, unknown>
  for (const p of m.penalties) {
    const log = s.state.telemetry.shotLog.filter((l) => l.context === "penalty")
    const i = m.penalties.indexOf(p)
    if (log[i]) {
      p.tier = log[i].tier
      p.outcome = log[i].outcome
    }
  }
  m.cpuPossessionS = +(cpuTotal / 1000 / Math.max(1, m.cpuPossessions)).toFixed(2)
  if (typeof t.cpuMoves === "number") m.cpuMoves = t.cpuMoves
  const hl = t.holdLanes as { eligible?: number[]; made: number[]; done: number[]; by?: Record<string, number> } | undefined
  if (hl?.eligible) m.holdShare = hl.eligible.map((e, i) => +(hl.made[i] / Math.max(1, e)).toFixed(3))
  if (hl?.by) m.holdBy = hl.by
  if (hl) m.holdDone = hl.done
  if (t.recoveries) m.recoveries = t.recoveries as MatchMeasure["recoveries"]
  if (t.attacks) m.attacks = t.attacks as [number, number]
  if (t.finishes) m.finishes = t.finishes as MatchMeasure["finishes"]
  if (typeof t.movesHeld === "number") m.movesHeld = t.movesHeld
  if (typeof t.movesStopped === "number") m.movesStopped = t.movesStopped
  if (t.finalBalls) m.finalBalls = t.finalBalls as [number, number]
  if (t.pairs) m.pairs = t.pairs as Record<string, number>
  m.openGoals = [m.goals[0] - m.penalties.filter((p) => p.side === 0 && p.outcome === "goal").length, m.goals[1] - m.penalties.filter((p) => p.side === 1 && p.outcome === "goal").length]
  if (t.combos) m.combos = t.combos as Record<string, number>
  if (Array.isArray(t.fouls)) {
    const c: Record<string, number> = {}
    for (const e of t.fouls as { cause: string; penalty: boolean; result: string }[]) {
      const k = `${e.cause}${e.penalty ? " [área]" : ""} → ${e.result}`
      c[k] = (c[k] ?? 0) + 1
    }
    m.foulCauses = c
  }
  if (Array.isArray(t.audit)) {
    const a: Record<string, number> = {}
    for (const e of t.audit as { kind: string; result: string }[]) a[`${e.kind}:${e.result}`] = (a[`${e.kind}:${e.result}`] ?? 0) + 1
    m.audit = a
  }
  owned = [0, 0]
  return m
}

/** The matrix of the comparison: profiles × difficulties × team pairs × seeds. */
export function matrix(seeds: number[], profiles: ProfileId[] = ["intermediate", "advanced", "perfect"], difficulties: DifficultyId[] = ["easy", "normal", "hard"], durationSec = 180) {
  const pairs: [TeamData, TeamData][] = [[TEAMS[0], TEAMS[1]], [TEAMS[2], TEAMS[3]], [TEAMS[4], TEAMS[5]], [TEAMS[1], TEAMS[6 % TEAMS.length]]]
  const out: MatchMeasure[] = []
  let k = 0
  for (const difficulty of difficulties) for (const profile of profiles) for (const seed of seeds) out.push(measureMatch(profile, seed, difficulty, durationSec, pairs[k++ % pairs.length]))
  return out
}
