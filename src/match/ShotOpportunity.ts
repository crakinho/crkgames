import { AGENCY } from "../config/agency.config"
import { HALF_W } from "../config/field.config"
import type { DifficultyId } from "../config/difficulty.config"
import type { ShotPrecision } from "../config/shot.config"
import { clamp, pointSegment } from "../core/math/Geometry"
import { attackGoalX, shotAngle } from "../football/tactics/FieldZones"
import type { Tier } from "../football/actions/ActionTier"
import type { ShotOutcome } from "../types/events"
import { other, type TeamSide, type Vec2 } from "../types/football"
import type { Judgement } from "../types/commands"
import type { MatchState } from "./MatchState"

/**
 * v0.5 — the quality of a shooting opportunity, read from the play the player can see: distance,
 * angle, defenders on the shooter and in the lane, the keeper set on his line. The same evaluation
 * is shown before the Perfect Shot bar (band + one reason) and decides the shot: nothing hidden,
 * no roll after the note.
 */
export type ShotBand = "dificil" | "favoravel" | "clara"
export type ShotReason = "DE LONGE" | "MARCADO" | "ÂNGULO FECHADO" | "JOGADA LIMPA"

export const BAND_LABEL: Record<ShotBand, string> = { dificil: "DIFÍCIL", favoravel: "FAVORÁVEL", clara: "CHANCE CLARA" }

export interface ShotOpportunity {
  quality: number
  band: ShotBand
  /** At most one reason, the dominant one (null when nothing stands out). */
  reason: ShotReason | null
  distanceM: number
  angle: number
  /** Factors (0..1, 1 = no limit): distance, angle, pressure on the shooter, keeper. */
  factors: { dist: number; angle: number; pressure: number; keeper: number }
  /** A defender standing in the shooting lane (id), or -1. */
  blockerId: number
  /** Defenders within reach of the shooter. */
  tight: number
}

const S = AGENCY.shot

/** Evaluates a shot by `side` from `from` against the current positions. `clean`: the build-up had no error. */
export function shotOpportunity(state: MatchState, side: TeamSide, from: Vec2, clean = false): ShotOpportunity {
  const gx = attackGoalX(side)
  const dir = side === 0 ? 1 : -1
  const goal = { x: gx, y: HALF_W }
  const distanceM = Math.hypot(gx - from.x, HALF_W - from.y)
  const angle = shotAngle(side, from)
  const dist = clamp((S.farM - distanceM) / (S.farM - S.nearM), 0, 1)
  const angF = 0.55 + 0.45 * angle
  let tight = 0
  let lane = 0
  let keeper = 1
  let blockerId = -1
  let blockerD = 99
  for (const o of state.teamPlayers(other(side))) {
    if (state.timeMs < o.stunUntil) continue
    const ps = pointSegment(o.pos, from, goal)
    if (o.isKeeper) {
      if (ps.t > 0.75 && ps.d < 1.2) keeper = 0.85
      continue
    }
    const d = Math.hypot(o.pos.x - from.x, o.pos.y - from.y)
    // v0.6.1: a defender close by limits the shot when he is goal-side of the shooter (or right on
    // him); one left behind by the play, chasing, no longer blocks the strike (v0.6 counted any
    // defender within 2.4 m, even beaten ones)
    if (d < 2.4 && ((o.pos.x - from.x) * dir > -S.trailM || d < S.onHimM)) tight++
    else if (ps.t > 0.08 && ps.t < 0.92 && ps.d < 0.9 + ps.t * 1.2) {
      lane++
      if (d < blockerD) {
        blockerD = d
        blockerId = o.id
      }
    }
  }
  const pressure = 0.7 ** Math.min(2, tight) * 0.6 ** Math.min(2, lane)
  let quality = dist * angF * pressure * keeper
  if (clean && tight === 0 && lane === 0) quality += S.cleanBuildUp
  quality = clamp(quality, 0, 1)
  const band: ShotBand = quality >= S.bands.clara ? "clara" : quality >= S.bands.favoravel ? "favoravel" : "dificil"
  // the one reason: what limits the chance most, or a clean play when nothing does
  let reason: ShotReason | null = null
  const limits: [ShotReason, number][] = [
    ["MARCADO", pressure],
    ["DE LONGE", dist],
    ["ÂNGULO FECHADO", angF],
  ]
  limits.sort((a, b) => a[1] - b[1])
  if (band !== "clara" && limits[0][1] < 0.8) reason = limits[0][0]
  else if (band !== "dificil" && tight === 0 && lane === 0 && (clean || band === "clara")) reason = "JOGADA LIMPA"
  return { quality, band, reason, distanceM, angle, factors: { dist, angle: angF, pressure, keeper }, blockerId, tight }
}

/** Execution the finish needs to beat the keeper from this opportunity (monotonic in the quality). */
export function needFor(quality: number, keeper = 0): number {
  return Math.max(S.needMin, S.needBase - S.needSlope * quality + keeper)
}

/** Execution score of a strike: the note's tier and, with a Perfect Shot bar, its precision. */
export function executionOf(tier: Tier, precision?: ShotPrecision, prep?: Judgement, power = false): number {
  let e = S.tierScore[tier] * (precision ? S.precisionScore[precision] : 1)
  if (prep === "perfect") e += S.prepPerfect
  else if (prep === "miss" || prep === "wrong" || prep === "fail") e -= S.prepMissed
  if (power) e += S.powerBonus
  return clamp(e, 0, 1)
}

/** Why a shot ended as it did (feedback of a real cause; null = show only the result). */
export type ShotCause = "MIRA IMPRECISA" | "SEM ESPAÇO" | "DE LONGE" | "ÂNGULO FECHADO" | "GOLEIRO BEM COLOCADO" | "NA TRAVE" | "JOGADA LIMPA" | null

export interface ShotDecision {
  outcome: ShotOutcome
  cause: ShotCause
  execution: number
  need: number
}

/**
 * The outcome of a finish: a goal when the execution reaches what the opportunity needs; otherwise
 * the dominant real factor decides how it is stopped (a wild strike goes wide, a body in the lane
 * blocks, a far shot or a set keeper is saved). Deterministic.
 */
export function decideFinish(opp: ShotOpportunity, execution: number, keeper = 0): ShotDecision {
  const need = needFor(opp.quality, keeper)
  if (execution >= need) return { outcome: "goal", cause: opp.band === "clara" ? "JOGADA LIMPA" : null, execution, need }
  if (execution < S.wildBelow) return { outcome: "wide", cause: "MIRA IMPRECISA", execution, need }
  if (need - execution < 0.04) return { outcome: "post", cause: "NA TRAVE", execution, need }
  if (opp.blockerId >= 0) return { outcome: "block", cause: "SEM ESPAÇO", execution, need }
  const f = opp.factors
  if (f.angle < 0.75 && f.angle <= f.dist) return { outcome: "wide", cause: "ÂNGULO FECHADO", execution, need }
  const save: ShotOutcome = execution >= 0.75 ? "parry" : "catch"
  if (f.dist < 0.45) return { outcome: save, cause: "DE LONGE", execution, need }
  return { outcome: save, cause: f.keeper < 1 ? "GOLEIRO BEM COLOCADO" : null, execution, need }
}

/** The user's keeper answering an opponent shot with DEFESA: perfect always saves (deterministic). */
export function decideSave(opp: ShotOpportunity, tier: Tier | null, difficulty: DifficultyId): ShotOutcome {
  const t = tier ?? "awful"
  if (t === "perfect") return "catch"
  if (t === "great") return opp.band === "dificil" ? "catch" : "parry"
  if (t === "good") return opp.band === "clara" && difficulty !== "easy" ? "goal" : "rebound"
  // a failed save (no answer) concedes; a late/early one (bad) still gets a hand to a hard shot
  if (t === "awful") return "goal"
  if (opp.band === "dificil" || (difficulty === "easy" && opp.band === "favoravel")) return "rebound"
  return "goal"
}
