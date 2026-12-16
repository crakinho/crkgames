import { BALANCE } from "../../config/balance.config"
import { FIELD, HALF_W } from "../../config/field.config"
import type { SeededRandom } from "../../core/SeededRandom"
import { pointSegment, clamp } from "../../core/math/Geometry"
import type { MatchState } from "../../match/MatchState"
import { other, type TeamSide, type Vec2 } from "../../types/football"
import type { Player } from "../entities/Player"
import { groundPassTime } from "../physics/BallPhysics"
import { attackGoalX, progress } from "../tactics/FieldZones"

export interface PassChoice {
  receiver: Player
  target: Vec2
  lofted: boolean
  travel: number
  cross: boolean
}

export const loftedTime = (d: number): number => clamp(d / 17, 0.8, 1.6)

/**
 * Scores every teammate as a pass option: forward progress (weighted by aggression),
 * free space around the receiver, and how clean the passing lane is.
 */
export function choosePass(state: MatchState, side: TeamSide, carrierId: number, from: Vec2, aggression: number, maxTravel: number, rng: SeededRandom): PassChoice | null {
  const mates = state.teamPlayers(side)
  const opps = state.teamPlayers(other(side))
  const dir = side === 0 ? 1 : -1
  let best: PassChoice | null = null
  let bestScore = -1e9
  const fromPr = progress(side, from.x)
  // 0.10 passing lanes (CPU, by difficulty): a receiver out of every marker's reach is worth more
  const seek = side === 1 ? state.tactics.seekSpace : 0
  const openCap = 8 + 4 * seek
  for (const m of mates) {
    if (m.id === carrierId) continue
    if (m.isKeeper && (aggression > 0.35 || fromPr > 40)) continue
    const lead = 1 + aggression * 3
    const tp = { x: clamp(m.pos.x + dir * lead, 2, FIELD.length - 2), y: clamp(m.pos.y, 2, FIELD.width - 2) }
    const d = Math.hypot(tp.x - from.x, tp.y - from.y)
    if (d < 7 || d > 32) continue
    const lofted = d > 26
    const travel = lofted ? loftedTime(d) : groundPassTime(d)
    if (travel > maxTravel) continue
    const fwd = Math.min(10, progress(side, tp.x) - fromPr)
    let open = openCap
    let lane = 9
    for (const o of opps) {
      open = Math.min(open, Math.hypot(o.pos.x - tp.x, o.pos.y - tp.y))
      if (!lofted) {
        const ps = pointSegment(o.pos, from, tp)
        if (ps.t > 0.15 && ps.t < 0.9) lane = Math.min(lane, ps.d)
      }
    }
    const free = seek && open >= BALANCE.cpu.defenseGap.far ? seek * 0.8 : 0
    const score = free + (fwd * (0.15 + aggression * 0.85)) / 8 + Math.min(8, open) * 0.22 + (open - Math.min(8, open)) * 0.1 * seek - Math.abs(d - 15) * 0.03 - (lane < 1.6 ? 2.2 : lane < 3 ? 0.6 : 0) + rng.next() * 0.35 - (fwd < -12 ? 0.8 : 0)
    if (score > bestScore) {
      bestScore = score
      best = { receiver: m, target: tp, lofted, travel, cross: false }
    }
  }
  return best
}

/** A cross from the flank into the box, aimed at the best-placed forward. */
export function chooseCross(state: MatchState, side: TeamSide, carrierId: number, from: Vec2, rng: SeededRandom): PassChoice | null {
  const gx = attackGoalX(side)
  const dir = side === 0 ? 1 : -1
  const candidates = state.teamPlayers(side).filter((m) => m.id !== carrierId && (m.role === "ST" || m.role === "AM" || m.role === "LW" || m.role === "RW" || m.role === "CM"))
  if (!candidates.length) return null
  candidates.sort((a, b) => Math.abs(a.pos.x - gx) - Math.abs(b.pos.x - gx))
  const r = candidates[0]
  const farPost = from.y < HALF_W ? 1 : -1
  const target = { x: gx - dir * rng.range(7, 10), y: HALF_W + farPost * rng.range(0, 4) }
  const d = Math.hypot(target.x - from.x, target.y - from.y)
  return { receiver: r, target, lofted: true, travel: loftedTime(d), cross: true }
}
