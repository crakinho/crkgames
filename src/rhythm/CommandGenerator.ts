import { AGENCY } from "../config/agency.config"
import { PACE } from "../config/tempo.config"
import { BALANCE } from "../config/balance.config"
import { FIELD, HALF_W } from "../config/field.config"
import type { SeededRandom } from "../core/SeededRandom"
import { clamp, pointSegment } from "../core/math/Geometry"
import { chooseCross, choosePass, loftedTime } from "../football/ai/PassTargetSelector"
import { closest } from "../football/ai/TeamAI"
import type { Player } from "../football/entities/Player"
import { isClearChance, shotDistance, shotPressure } from "../football/actions/ShotAction"
import { shotOpportunity } from "../match/ShotOpportunity"
import { attackGoalX, progress, shotAngle } from "../football/tactics/FieldZones"
import type { MatchState } from "../match/MatchState"
import type { ActionId } from "../types/commands"
import { other, type TeamSide, type Vec2 } from "../types/football"
import type { ActionKind } from "../types/match"

/** Speed of a run with the ball at the current match pace. */
const runSpeed = (): number => BALANCE.dribble.speed * PACE.athletes

export interface ActionDraft {
  kind: ActionKind
  actor: Player
  receiver?: Player
  target: Vec2
  lofted: boolean
  firstTime: boolean
  travel: number
  context: string
  /** v0.6: a step of the CPU's attacking move (see PlannedAction.move). */
  move?: boolean
}

/** Attacking boldness 0..1. The opponent grows bolder with the user's broken shape and error streak. */
/**
 * How boldly a side looks forward with the ball (0..1). Momentum still matters, but it does not
 * snowball: the user's boldness has a ceiling, and the opponent keeps a floor and attacks harder
 * on transitions and against a broken shape, so even a flawless player has to defend.
 */
export function aggressionFor(state: MatchState, side: TeamSide, combo: number): number {
  const A = BALANCE.ai.aggression
  if (side === 0) {
    // v0.5: basic initiative even with combo zero (regular play builds attacks); momentum and the
    // combo add a limited bonus, never a requirement
    const I = AGENCY.initiative
    return clamp(I.base + (state.momentum - 50) * I.momentum + Math.min(combo, I.comboCap) * I.comboStep, I.min, I.max)
  }
  const T = state.tactics
  // 0.10: on normal/hard the CPU looks forward more, and much more right after winning the ball
  const transition = state.transition.side === 1 && state.timeMs < state.transition.until ? A.cpuTransition + T.vertical : 0
  return clamp(A.cpuBase + T.verticalBase + (60 - state.momentum) / 160 + (100 - state.integrity) / 150 + state.errorStreak * 0.1 + transition, A.cpuMin, 1)
}

export const contextOf = (side: TeamSide, p: Vec2): string => {
  const pr = progress(side, p.x)
  if (pr < 35) return "build-up"
  if (pr < 70) return Math.abs(p.y - HALF_W) > 20 ? "wing" : "midfield"
  return Math.abs(p.y - HALF_W) > 18 ? "wing" : "final-third"
}

/** Closest opponent in front of a point (within the next 10 m toward goal). */
function markerAhead(state: MatchState, side: TeamSide, at: Vec2): { p: Player | null; d: number } {
  const dir = side === 0 ? 1 : -1
  let best: Player | null = null
  let bd = 99
  for (const o of state.teamPlayers(other(side))) {
    if (o.isKeeper) continue
    const ahead = (o.pos.x - at.x) * dir
    if (ahead < -1.5 || ahead > 10) continue
    const d = Math.hypot(o.pos.x - at.x, o.pos.y - at.y)
    if (d < bd) {
      bd = d
      best = o
    }
  }
  return { p: best, d: bd }
}

/**
 * v0.6.1 final ball: the team-mate a carrier about to shoot should find instead (or null). Read
 * from positions with the same evaluation that decides shots: the team-mate's chance beats the
 * carrier's by `finalBall.gain`, is at least FAVORÁVEL, he is near goal and in reach, and no
 * opponent stands on the pass line. Deterministic.
 */
export function finalBall(state: MatchState, side: TeamSide, actor: Player, at: Vec2, gain: number = AGENCY.finalBall.gain): { receiver: Player; target: Vec2; travel: number; quality: number } | null {
  const F = AGENCY.finalBall
  const own = shotOpportunity(state, side, at).quality
  let best: { receiver: Player; target: Vec2; travel: number; quality: number } | null = null
  for (const m of state.teamPlayers(side)) {
    if (m.id === actor.id || m.isKeeper || shotDistance(side, m.pos) > F.maxGoalM) continue
    const d = Math.hypot(m.pos.x - at.x, m.pos.y - at.y)
    if (d < 3 || d > F.maxPassM) continue
    let open = true
    for (const o of state.teamPlayers(other(side))) {
      if (o.isKeeper || state.timeMs < o.stunUntil) continue
      const ps = pointSegment(o.pos, at, m.pos)
      if (ps.t > 0.08 && ps.t < 0.95 && ps.d < F.laneM) {
        open = false
        break
      }
    }
    if (!open) continue
    const q = shotOpportunity(state, side, m.pos).quality
    if (q < AGENCY.shot.bands.favoravel || q < own + gain) continue
    if (!best || q > best.quality) best = { receiver: m, target: { x: m.pos.x, y: m.pos.y }, travel: clamp(d / 18, 0.4, 1.3), quality: q }
  }
  return best
}

/** No opponent (keeper excluded) within `laneM` of the line from `a` to `b`. */
function laneOpen(state: MatchState, side: TeamSide, a: Vec2, b: Vec2, laneM: number): boolean {
  for (const o of state.teamPlayers(other(side))) {
    if (o.isKeeper || state.timeMs < o.stunUntil) continue
    const ps = pointSegment(o.pos, a, b)
    if (ps.t > 0.08 && ps.t < 0.95 && ps.d < laneM) return false
  }
  return true
}

/** Space to receive, measured against active opponents. */
function receivingRoom(state: MatchState, side: TeamSide, at: Vec2): number {
  let room = 12
  for (const p of state.teamPlayers(other(side))) {
    if (p.isKeeper || state.timeMs < p.stunUntil) continue
    room = Math.min(room, Math.hypot(p.pos.x - at.x, p.pos.y - at.y))
  }
  return room
}

/** A supporting outlet across the pitch when the forward lane has been closed. */
function switchOutlet(state: MatchState, side: TeamSide, actor: Player, at: Vec2): ActionDraft | null {
  const fromProgress = progress(side, at.x)
  const laneM = AGENCY.finalBall.laneM
  let best: Player | null = null
  let bestScore = -Infinity
  let distance = 0
  for (const p of state.teamPlayers(side)) {
    if (p.id === actor.id || p.isKeeper || state.timeMs < p.stunUntil) continue
    const width = Math.abs(p.pos.y - at.y)
    const advance = progress(side, p.pos.x) - fromProgress
    const d = Math.hypot(p.pos.x - at.x, width)
    if (width < 7 || d > 26 || advance < -12 || !laneOpen(state, side, at, p.pos, laneM)) continue
    const room = receivingRoom(state, side, p.pos)
    if (room < 4.5) continue
    const score = room * (1 + state.tactics.seekSpace * 0.25) + advance * 0.28 + width * 0.13
    if (score > bestScore) {
      best = p
      bestScore = score
      distance = d
    }
  }
  return best ? { kind: "pass", actor, receiver: best, target: { ...best.pos }, lofted: false, firstTime: false, travel: clamp(distance / 18, 0.4, 1.4), context: "switch" } : null
}

/** The most advanced open team-mate with space for a first touch. */
function openAhead(state: MatchState, side: TeamSide, actor: Player, at: Vec2): Player | null {
  const pr = progress(side, at.x)
  let best: Player | null = null
  for (const m of state.teamPlayers(side)) {
    if (m.id === actor.id || m.isKeeper || state.timeMs < m.stunUntil || progress(side, m.pos.x) < pr + 4) continue
    if (Math.hypot(m.pos.x - at.x, m.pos.y - at.y) > 30 || !laneOpen(state, side, at, m.pos, AGENCY.finalBall.laneM)) continue
    if (receivingRoom(state, side, m.pos) < 4.5) continue
    if (!best || progress(side, m.pos.x) > progress(side, best.pos.x)) best = m
  }
  return best
}

/** The final ball and the first-time finish it sets up. */
function finalBallDrafts(actor: Player, fb: NonNullable<ReturnType<typeof finalBall>>): ActionDraft[] {
  return [
    { kind: "pass", actor, receiver: fb.receiver, target: fb.target, lofted: false, firstTime: false, travel: fb.travel, context: "cutback" },
    { kind: "shot", actor: fb.receiver, target: fb.target, lofted: false, firstTime: true, travel: 0, context: "cutback" },
  ]
}

/**
 * Next coherent action for a carrier at a predicted position: shots only with a reasonable
 * chance, crosses from the flanks, DRIBLE when a marker is close in front, CONDUÇÃO with space.
 */
export function draftActions(state: MatchState, rng: SeededRandom, side: TeamSide, actor: Player, at: Vec2, aggression: number, recentRuns: number, maxTravel: number, allowShot = true): ActionDraft[] {
  const dist = shotDistance(side, at)
  const ang = shotAngle(side, at)
  const ctx = contextOf(side, at)
  let shootOK: boolean
  // v0.5: the user may shoot from the same range whatever the momentum (the band tells how good it is)
  if (side === 0) shootOK = ang > 0.18 && dist <= AGENCY.userShotRangeM
  else shootOK = dist <= (state.momentum < 30 ? BALANCE.cpu.shootDistanceLowMomentum : BALANCE.cpu.shootDistance) && ang > 0.18
  if (allowShot && shootOK && !actor.isKeeper) {
    // v0.6.1: a team-mate clearly better placed gets the ball first (both sides, same rule)
    const fb = finalBall(state, side, actor, at)
    if (fb) {
      state.telemetry.finalBalls[side]++
      return finalBallDrafts(actor, fb)
    }
    return [{ kind: "shot", actor, target: { x: 0, y: 0 }, lofted: false, firstTime: false, travel: 0, context: "final-third" }]
  }

  const pr = progress(side, at.x)
  if (pr >= 70 && Math.abs(at.y - HALF_W) >= 16 && rng.chance(0.55)) {
    const cross = chooseCross(state, side, actor.id, at, rng)
    if (cross) {
      return [
        { kind: "pass", actor, receiver: cross.receiver, target: cross.target, lofted: true, firstTime: false, travel: cross.travel, context: "cross" },
        { kind: "shot", actor: cross.receiver, target: cross.target, lofted: false, firstTime: true, travel: 0, context: "cross" },
      ]
    }
  }
  const dir = side === 0 ? 1 : -1
  const marker = markerAhead(state, side, at)
  const [lo, hi] = BALANCE.dribble.distance
  const runTarget = (len: number): Vec2 => {
    const toCenter = (HALF_W - at.y) * (pr > 60 ? 0.35 : 0.1)
    return { x: clamp(at.x + dir * len, 2, FIELD.length - 2), y: clamp(at.y + toCenter + rng.range(-2, 2), 2, FIELD.width - 2) }
  }
  if (!actor.isKeeper && recentRuns < 2) {
    if (marker.d < 4.2 && rng.chance(0.45 + aggression * 0.2)) {
      const len = rng.range(lo, hi)
      return [{ kind: "dribble", actor, target: runTarget(len), lofted: false, firstTime: false, travel: len / runSpeed(), context: ctx }]
    }
    if (marker.d > 6 && rng.chance(0.42 + aggression * 0.15)) {
      const len = rng.range(lo, hi)
      return [{ kind: "carry", actor, target: runTarget(len), lofted: false, firstTime: false, travel: len / runSpeed(), context: ctx }]
    }
  }
  const pass = choosePass(state, side, actor.id, at, actor.isKeeper ? 0.2 : aggression, actor.isKeeper ? 1.6 : maxTravel, rng)
  if (pass) return [{ kind: "pass", actor, receiver: pass.receiver, target: pass.target, lofted: pass.lofted, firstTime: false, travel: pass.travel, context: ctx }]
  const len = rng.range(lo, hi)
  return [{ kind: marker.d < 4.2 ? "dribble" : "carry", actor, target: runTarget(len), lofted: false, firstTime: false, travel: len / runSpeed(), context: ctx }]
}

/**
 * Penetration after repeated defensive errors: a through ball into the box (visible, fast
 * progression even from far away), followed by the shot that triggers the critical save.
 */
export function draftPenetration(state: MatchState, rng: SeededRandom, side: TeamSide, actor: Player, at: Vec2, runTo: [number, number] = [14, 17], recycle = false, longShot?: { maxM: number; room: number }, crossFromM = 14, maxRunM = Infinity): ActionDraft[] {
  // v0.6.1: from the flank in the last third the move crosses for a runner in the box (header or volley)
  if (progress(side, at.x) >= 70 && Math.abs(at.y - HALF_W) >= crossFromM) {
    const cross = chooseCross(state, side, actor.id, at, rng)
    if (cross)
      return [
        { kind: "pass", actor, receiver: cross.receiver, target: cross.target, lofted: true, firstTime: false, travel: cross.travel, context: "cross" },
        { kind: "shot", actor: cross.receiver, target: cross.target, lofted: false, firstTime: true, travel: 0, context: "cross" },
      ]
  }
  // v0.6.1: a move held up by the defence looks for a team-mate in the box first (any open one with
  // a chance at least FAVORÁVEL), wherever the carrier was stopped
  if (recycle) {
    const fb = finalBall(state, side, actor, at, -1)
    if (fb) {
      state.telemetry.finalBalls[side]++
      return finalBallDrafts(actor, fb)
    }
    // held up at the edge of the box with room in front: a shot from distance
    if (longShot && shotDistance(side, at) <= longShot.maxM && shotDistance(side, at) > 18 && shotAngle(side, at) > 0.3 && shotPressure(state, side, at) >= longShot.room) return [{ kind: "shot", actor, target: { ...at }, lofted: false, firstTime: false, travel: 0, context: "long-shot" }]
    // held up far from goal: the ball moves on to the most advanced team-mate with an open lane
    // (instead of a new run into the same defender), and he shoots when he is already in range
    const fwd = openAhead(state, side, actor, at)
    if (fwd) {
      const d = Math.hypot(fwd.pos.x - at.x, fwd.pos.y - at.y)
      const pass: ActionDraft = { kind: "pass", actor, receiver: fwd, target: { x: fwd.pos.x, y: fwd.pos.y }, lofted: d > 26, firstTime: false, travel: d > 26 ? loftedTime(d) : clamp(d / 18, 0.4, 1.4), context: "recycle" }
      if (shotDistance(side, fwd.pos) <= 21 && shotAngle(side, fwd.pos) > 0.25) return [pass, { kind: "shot", actor: fwd, target: { x: fwd.pos.x, y: fwd.pos.y }, lofted: false, firstTime: false, travel: 0, context: "clear-chance" }]
      return [pass]
    }
    const outlet = switchOutlet(state, side, actor, at)
    if (outlet) return [outlet]
  }
  if (shotDistance(side, at) <= 22 && shotAngle(side, at) > 0.25) {
    // v0.6.1: the final ball when a team-mate in the box is clearly better placed
    const fb = finalBall(state, side, actor, at)
    if (fb) {
      state.telemetry.finalBalls[side]++
      return finalBallDrafts(actor, fb)
    }
    return [{ kind: "shot", actor, target: at, lofted: false, firstTime: false, travel: 0, context: "clear-chance" }]
  }
  const gx = attackGoalX(side)
  const dir = side === 0 ? 1 : -1
  const near = gx - dir * 10
  /**
   * A run toward the box. The CPU's attacking move runs at most `maxRunM` at a time (it is planned step
   * by step: the shot comes only once in range); a broken defence (errors in a row) runs straight
   * through to the finish, as in v0.6.
   */
  const runFrom = (who: Player, from: Vec2): ActionDraft[] => {
    const goal = { x: gx - dir * rng.range(runTo[0], runTo[1]), y: from.y + (HALF_W - from.y) * 0.5 }
    const len = Math.hypot(goal.x - from.x, goal.y - from.y)
    const k = Math.min(1, maxRunM / Math.max(1, len))
    const end = { x: from.x + (goal.x - from.x) * k, y: from.y + (goal.y - from.y) * k }
    const run: ActionDraft = { kind: "carry", actor: who, target: end, lofted: false, firstTime: false, travel: (len * k) / (runSpeed() * AGENCY.cpuAttack.runSpeed), context: "through-run" }
    if (shotDistance(side, end) > 22) return [run]
    return [run, { kind: "shot", actor: who, target: end, lofted: false, firstTime: false, travel: 0, context: "clear-chance" }]
  }
  // a team-mate already ahead of the ball and close enough for a through ball
  const underPressure = Number.isFinite(maxRunM) && markerAhead(state, side, at).d < 5
  const fwd = underPressure ? openAhead(state, side, actor, at) : state
    .teamPlayers(side)
    .filter((p) => p.id !== actor.id && !p.isKeeper && progress(side, p.pos.x) > progress(side, at.x) + 3 && Math.hypot(p.pos.x - at.x, p.pos.y - at.y) < 42)
    .sort((a, b) => progress(side, b.pos.x) - progress(side, a.pos.x))[0]
  // nobody ahead: the carrier runs into the space the broken line left
  if (!fwd) {
    const outlet = underPressure ? switchOutlet(state, side, actor, at) : null
    return outlet ? [outlet] : runFrom(actor, at)
  }
  // into the space just ahead of the forward (reachable), never past the penalty spot
  const ahead = fwd.pos.x + dir * rng.range(4, 7)
  const tx = dir > 0 ? Math.min(ahead, near) : Math.max(ahead, near)
  const target = { x: tx, y: fwd.pos.y + (HALF_W - fwd.pos.y) * 0.35 }
  const d = Math.hypot(target.x - at.x, target.y - at.y)
  const lofted = d > 26
  const travel = lofted ? loftedTime(d) : clamp(d / 18, 0.5, 1.4)
  const pass: ActionDraft = { kind: "pass", actor, receiver: fwd, target, lofted, firstTime: false, travel, context: "through-ball" }
  if (shotDistance(side, target) <= 21) return [pass, { kind: "shot", actor: fwd, target, lofted: false, firstTime: false, travel: 0, context: "clear-chance" }]
  return [pass, ...runFrom(fwd, target)]
}

export interface Defense {
  defender: Player
  action: ActionId
  consequence: string
  critical: boolean
}

/**
 * Picks the user's defensive answer to an opponent action from the spatial situation: who can
 * reach, from where and how close. Every opponent action gets an answer (defense is never idle).
 */
export function chooseDefense(state: MatchState, draft: ActionDraft, at: Vec2, recent: ActionId[]): Defense {
  const users = state.teamPlayers(0).filter((p) => !p.isKeeper)
  const gk = state.teams[0].keeper
  const near = (x: number, y: number) => closest(users, x, y, 1)[0]
  const dist = (p: Player, x: number, y: number) => Math.hypot(p.pos.x - x, p.pos.y - y)
  const avoidRepeat = (a: ActionId, alt: ActionId): ActionId => (recent.length >= 2 && recent[recent.length - 1] === a && recent[recent.length - 2] === a ? alt : a)
  if (draft.kind === "shot") {
    const blocker = near(at.x - 3, at.y)
    const between = blocker && blocker.pos.x < at.x && dist(blocker, at.x, at.y) < 3.2
    if (between && !draft.firstTime && !isClearChance(1, at)) return { defender: blocker, action: "slide", consequence: "bloqueio", critical: false }
    return { defender: gk, action: "save", consequence: "defesa do goleiro", critical: true }
  }
  if (draft.kind === "pass") {
    let lane: Player | null = null
    let ld = 99
    for (const u of users) {
      const ps = pointSegment(u.pos, at, draft.target)
      if (ps.t > 0.15 && ps.t < 0.85 && ps.d < ld) {
        ld = ps.d
        lane = u
      }
    }
    if (lane && ld < 2.4) return { defender: lane, action: avoidRepeat("slide", "mark"), consequence: "carrinho na linha de passe", critical: false }
    const r = near(draft.target.x, draft.target.y)
    if (r && dist(r, draft.target.x, draft.target.y) < 11) return { defender: r, action: avoidRepeat("mark", "press"), consequence: "marcação no receptor", critical: false }
    const pz = near(at.x, at.y)
    if (pz && dist(pz, at.x, at.y) < 9) return { defender: pz, action: avoidRepeat("press", "mark"), consequence: "pressão no passe", critical: false }
    return { defender: r ?? pz!, action: "mark", consequence: "recompor", critical: false }
  }
  const d = near(at.x, at.y)
  const dd = d ? dist(d, at.x, at.y) : 99
  const behind = d && d.pos.x > at.x + 0.5
  let action: ActionId
  if (draft.kind === "dribble") action = behind || dd > 3 ? "slide" : "duel"
  else if (dd < 1.9) action = behind ? "slide" : "duel"
  else if (dd < 8) action = "press"
  else action = "mark"
  action = avoidRepeat(action, action === "press" ? "duel" : action === "duel" ? "press" : "mark")
  const label: Record<string, string> = { duel: "disputa", press: "pressão", slide: "carrinho", mark: "marcação" }
  return { defender: d!, action, consequence: label[action] ?? action, critical: false }
}

export interface KindOptions {
  /** Longest pass travel (s) that still reaches the receiver's next note. */
  maxTravel: number
  /** Run length in ms (CONDUÇÃO / DRIBLE: the carrier runs until the next action). */
  runMs: number
  aggression: number
  firstTime?: boolean
  /** A pass that may be a cross (a first-time finish follows). */
  cross?: boolean
  /** Shot plausibility for an authored finish. */
  shot: { maxDist: number; minAngle: number }
}

/**
 * Rhythm Playbook: an action of the kind the authored phrase asks for, if the play allows it
 * (a pass needs a receiver in reach, a shot needs distance and angle, the goalkeeper never runs).
 * Null: the phrase cannot go on here and ends at a safe point.
 */
export function draftKind(state: MatchState, rng: SeededRandom, side: TeamSide, actor: Player, at: Vec2, kind: ActionKind, o: KindOptions): ActionDraft | null {
  const ctx = contextOf(side, at)
  if (kind === "shot") {
    if (actor.isKeeper || shotDistance(side, at) > o.shot.maxDist || shotAngle(side, at) < o.shot.minAngle) return null
    return { kind: "shot", actor, target: { ...at }, lofted: false, firstTime: !!o.firstTime, travel: 0, context: shotDistance(side, at) < 18 ? "final-third" : ctx }
  }
  if (kind === "pass") {
    if (o.cross && progress(side, at.x) >= 66 && Math.abs(at.y - HALF_W) >= 12) {
      const cross = chooseCross(state, side, actor.id, at, rng)
      if (cross) return { kind: "pass", actor, receiver: cross.receiver, target: cross.target, lofted: true, firstTime: false, travel: cross.travel, context: "cross" }
    }
    for (const reach of [1, 1.35]) {
      const pass = choosePass(state, side, actor.id, at, actor.isKeeper ? 0.2 : o.aggression, Math.max(0.45, o.maxTravel * reach), rng)
      if (pass) return { kind: "pass", actor, receiver: pass.receiver, target: pass.target, lofted: pass.lofted, firstTime: false, travel: pass.travel, context: ctx }
    }
    return null
  }
  if (kind === "carry" || kind === "dribble") {
    if (actor.isKeeper) return null
    const [lo, hi] = BALANCE.dribble.distance
    const len = clamp((runSpeed() * o.runMs) / 1000, lo * 0.6, hi * 1.25)
    const dir = side === 0 ? 1 : -1
    const pr = progress(side, at.x)
    const toCenter = (HALF_W - at.y) * (pr > 60 ? 0.35 : 0.1)
    const target = { x: clamp(at.x + dir * len, 2, FIELD.length - 2), y: clamp(at.y + toCenter + rng.range(-2, 2), 2, FIELD.width - 2) }
    const real = Math.hypot(target.x - at.x, target.y - at.y)
    return { kind, actor, target, lofted: false, firstTime: false, travel: real / runSpeed(), context: ctx }
  }
  return null
}
