import { CHOREO, choreoStyle, type ChoreoStyle } from "../../config/choreography.config"
import { PACE } from "../../config/tempo.config"
import type { MatchState } from "../../match/MatchState"
import type { TeamSide, Vec2 } from "../../types/football"
import type { Player } from "../entities/Player"

/**
 * 0.12 Tactical Choreography: the layer that turns the AI's wish for a spot into the movement of a
 * footballer. It never decides what the team does (TeamAI, the lines and the planned actions do);
 * it makes each athlete commit to it:
 *
 * - jobs (presser, chaser, cover, marked lane) stay with the same athlete while nobody else is
 *   clearly better, and at least for a minimum time;
 * - the positional reference of a free athlete slides toward the wished spot at a bounded speed,
 *   so a decision that changes (possession, transition, overlap) bends the run instead of snapping;
 * - an athlete close to his reference stands still (hysteresis), and walks, jogs or runs by how far
 *   he is from it (hysteresis again), never sprinting far from the ball without a reason.
 */

/** Per-team memory of who holds each collective job. */
export interface TeamJobs {
  pressers: { id: number; since: number }[]
  chasers: { id: number; since: number }[]
  cover: { id: number; since: number } | null
}

export const createJobs = (): TeamJobs => ({ pressers: [], chasers: [], cover: null })

export function styleOf(state: MatchState, side: TeamSide): ChoreoStyle {
  return choreoStyle(state.teams[side].data.id)
}

const d2 = (p: Player, x: number, y: number) => (p.pos.x - x) ** 2 + (p.pos.y - y) ** 2

/**
 * Picks `n` athletes for a job near (x, y) with stickiness: a current holder keeps it while he is
 * within `stickMargin` of the n-th best candidate's distance, or while his commitment lasts.
 */
export function pickSticky(held: { id: number; since: number }[], candidates: Player[], x: number, y: number, n: number, now: number): Player[] {
  if (n <= 0 || !candidates.length) {
    held.length = 0
    return []
  }
  const sorted = [...candidates].sort((a, b) => d2(a, x, y) - d2(b, x, y))
  const nth = Math.sqrt(d2(sorted[Math.min(n, sorted.length) - 1], x, y))
  const keep: { id: number; since: number }[] = []
  for (const h of held) {
    const p = candidates.find((c) => c.id === h.id)
    if (!p) continue
    const d = Math.sqrt(d2(p, x, y))
    if (now - h.since < CHOREO.commitMs || d <= nth + CHOREO.stickMargin) keep.push(h)
    if (keep.length >= n) break
  }
  for (const p of sorted) {
    if (keep.length >= n) break
    if (!keep.some((k) => k.id === p.id)) keep.push({ id: p.id, since: now })
  }
  held.length = 0
  held.push(...keep)
  return keep.map((k) => candidates.find((c) => c.id === k.id)!)
}

/** One job holder (cover), with the same stickiness. */
export function pickOne(jobs: TeamJobs, candidates: Player[], x: number, y: number, now: number): Player | null {
  const held = jobs.cover ? [jobs.cover] : []
  const got = pickSticky(held, candidates, x, y, 1, now)
  jobs.cover = held[0] ?? null
  return got[0] ?? null
}

/** The attacker whose lane this defender reads: the same one while no other is clearly closer. */
export function stickyMark(p: Player, attackers: Player[], reach: number): Player | null {
  let best: Player | null = null
  let bd = 1e9
  for (const a of attackers) {
    const d = Math.sqrt(d2(p, a.pos.x, a.pos.y))
    if (d < bd) {
      bd = d
      best = a
    }
  }
  const cur = attackers.find((a) => a.id === p.markId)
  if (cur) {
    const dc = Math.sqrt(d2(p, cur.pos.x, cur.pos.y))
    if (dc <= reach + CHOREO.markMargin && dc <= bd + CHOREO.markMargin) return cur
  }
  if (!best || bd > reach) {
    p.markId = -1
    return null
  }
  p.markId = best.id
  return best
}

/** 0..1 ramp of a timed state (in from `start`, out toward `until`). */
export function ramp(now: number, start: number, until: number): number {
  if (now >= until) return 0
  const r = CHOREO.rampMs
  return Math.max(0, Math.min(1, (now - start) / r, (until - now) / r))
}

/**
 * A free athlete (formation / support) moves toward `wish`: the reference slides, he stands still
 * near it, and his gait follows the distance. `urgent` lets him run regardless of the ball's
 * distance (transition, recovering behind the ball, overlap). Sets target, cap and `holding`.
 */
export function settle(state: MatchState, p: Player, wish: Vec2, urgent: boolean, wasFree: boolean, dtMs: number, holdOutK = 1, defending = false): void {
  if (!wasFree) {
    // coming back from a job (press, chase, set piece...): the reference starts where he is
    p.ref.x = p.pos.x
    p.ref.y = p.pos.y
    p.holding = false
  }
  const step = CHOREO.refSpeed * PACE.athletes * (dtMs / 1000)
  const rx = wish.x - p.ref.x, ry = wish.y - p.ref.y
  const rd = Math.hypot(rx, ry)
  if (rd <= step) {
    p.ref.x = wish.x
    p.ref.y = wish.y
  } else {
    p.ref.x += (rx / rd) * step
    p.ref.y += (ry / rd) * step
  }
  const d = Math.hypot(p.ref.x - p.pos.x, p.ref.y - p.pos.y)
  if (p.holding && d > CHOREO.holdOut * holdOutK) p.holding = false
  else if (!p.holding && d < CHOREO.holdIn && p.speed() < 1.6) {
    p.holding = true
    p.holdAt.x = p.pos.x
    p.holdAt.y = p.pos.y
  }
  if (p.holding) {
    p.target.x = p.holdAt.x
    p.target.y = p.holdAt.y
  } else {
    p.target.x = p.ref.x
    p.target.y = p.ref.y
  }
  // gait with hysteresis
  const g = CHOREO.gait
  const th = defending ? g.defend : g
  if (p.gait === 0 && d > th.jogUp) p.gait = 1
  if (p.gait === 1 && d > th.runUp) p.gait = 2
  if (p.gait === 2 && d < th.runDown) p.gait = 1
  if (p.gait === 1 && d < th.jogDown) p.gait = 0
  let gait = p.gait
  const ball = state.ball.pos
  // far from the ball an attacker never runs without a reason; a defender recomposes regardless
  if (!urgent && !defending && gait === 2 && Math.hypot(ball.x - p.pos.x, ball.y - p.pos.y) > CHOREO.farFromBall) gait = 1
  if (urgent && d > g.jogDown) gait = 2
  p.cap = p.maxSpeed * (gait === 2 ? g.run : gait === 1 ? g.jog : g.walk)
}
