import { PACE } from "../../config/tempo.config"
import { BALANCE } from "../../config/balance.config"
import { FIELD, HALF_W } from "../../config/field.config"
import { clamp } from "../../core/math/Geometry"
import type { MatchState } from "../../match/MatchState"
import { other, type TeamSide } from "../../types/football"
import type { Player } from "../entities/Player"
import { attackGoalX } from "../tactics/FieldZones"
import { GAME } from "../../config/game.config"
import { lineTarget, updateLines } from "../tactics/LineCoordinator"
import { formationTarget } from "./FormationSystem"
import { keeperTarget } from "./GoalkeeperAI"
import { SPECIAL } from "../../config/special.config"
import { CHOREO } from "../../config/choreography.config"
import type { Intent } from "../../types/football"
import { pickOne, pickSticky, ramp, settle, stickyMark, styleOf } from "./Choreography"
import { fromProgress, progress } from "../tactics/FieldZones"
import { AGENCY } from "../../config/agency.config"

const MANAGED = new Set(["setPiece", "taker", "celebrate", "dribble", "keeper", "lunge"])

/**
 * Off-ball behavior for both teams: formation, pressing (one or two players, never everyone),
 * support runs, loose-ball chases, and the movement of players named in planned actions.
 */
export function updateTeamAI(state: MatchState): void {
  const now = state.timeMs
  const ball = state.ball
  const loose = ball.ownerId < 0 && (ball.flight === null || now > ball.flight.protectedUntil)
  // transition: whoever just won the ball (in open play) attacks the space before the other team recomposes
  const owner = ball.ownerId >= 0 ? state.player(ball.ownerId) : undefined
  if (owner && !owner.isKeeper && state.phase === "play" && state.transition.side !== owner.side) state.transition = { side: owner.side, until: now + BALANCE.ai.transitionMs }
  else if (owner && owner.isKeeper) state.transition = { side: owner.side, until: 0 }
  const inTransition = state.transition.side !== null && now < state.transition.until
  // v0.7.1: a keeper holding the ball in his own area (in hands or at a goal kick: he may not be the carrier)
  const gkBall = keeperBall(owner) ? owner : null
  const plannedRecv = new Map<number, { x: number; y: number; t: number }>()
  const contest = new Map<number, number>()
  const duel = new Map<number, number>()
  for (const pl of state.plans) {
    if (pl.status !== "planned" && pl.status !== "waiting") continue
    if (pl.kind === "duel") {
      duel.set(pl.actorId, pl.idealMs)
      duel.set(pl.defenderId, pl.idealMs)
      continue
    }
    if (pl.kind === "pass" && pl.receiverId >= 0 && pl.idealMs - now < 2600) plannedRecv.set(pl.receiverId, { ...pl.target, t: pl.arrivalMs })
    if (pl.defenderId >= 0) contest.set(pl.defenderId, pl.idealMs)
  }

  for (const side of [0, 1] as TeamSide[]) {
    const team = state.teamPlayers(side)
    const attacking = state.possession === side && !loose
    const style = styleOf(state, side)
    const jobs = state.jobs[side]
    if (state.lines) updateLines(state, side, attacking, GAME.stepMs)
    // chasers for a loose ball: the two closest per team (0.12: the same two while nobody is clearly closer)
    const chasers = loose ? pickSticky(jobs.chasers, team.filter((p) => !p.isKeeper), ball.pos.x, ball.pos.y, 2, now) : (jobs.chasers.length = 0, [])
    // pressers when defending: closest one (two inside our defensive third)
    let pressers: Player[] = []
    // cover: near our goal one more defender stands goal-side of the carrier, in the shooting lane
    let cover: Player | null = null
    const carrier = state.carrier
    const ownGoal = { x: attackGoalX(other(side)), y: HALF_W }
    if (!attacking && !loose && carrier && carrier.side === other(side)) {
      const toGoal = Math.hypot(carrier.pos.x - ownGoal.x, carrier.pos.y - ownGoal.y)
      // 0.10: on hard the CPU presses with two from further out (its block meets the user earlier)
      // 0.12 Japão: disciplined pressing, two from midfield (the rest hold the shape longer)
      const deep = Math.abs(carrier.pos.x - ownGoal.x) < Math.max(side === 1 ? state.tactics.pressTwoWithinM : 35, style.pressTwoMid ? FIELD.length / 2 : 0)
      // PRESSÃO TOTAL (user special): three defenders jump on the carrier together
      const total = side === 0 && now < state.special.pressUntil
      pressers = pickSticky(jobs.pressers, team.filter((p) => !p.isKeeper && !contest.has(p.id)), carrier.pos.x, carrier.pos.y, total ? SPECIAL.totalPress.pressers : deep ? 2 : 1, now)
      if (toGoal < BALANCE.ai.coverDistance * style.coverReach) cover = pickOne(jobs, team.filter((p) => !p.isKeeper && !contest.has(p.id) && !pressers.includes(p)), carrier.pos.x, carrier.pos.y, now)
      else jobs.cover = null
    } else {
      jobs.pressers.length = 0
      jobs.cover = null
    }
    // 0.12 support: the two teammates closest to the carrier offer short options (triangles)
    const supporters = attacking && carrier && carrier.side === side && !carrier.isKeeper ? closest(team.filter((p) => !p.isKeeper && p.id !== carrier.id && Math.hypot(p.pos.x - carrier.pos.x, p.pos.y - carrier.pos.y) < CHOREO.support.reach), carrier.pos.x, carrier.pos.y, 2) : []
    const tStart = state.transition.until - BALANCE.ai.transitionMs
    const boxSpots = attacking && carrier && carrier.side === side && !carrier.isKeeper ? boxRuns(state, side, carrier, team, style.boxRunners) : null
    for (const p of team) {
      const wasFree = p.ai === "formation" || p.ai === "support"
      if (MANAGED.has(p.ai) && !((p.ai === "keeper" || p.ai === "lunge") && p.arriveBy < now - (p.ai === "lunge" ? 120 : 400))) {
        p.setIntent(p.ai === "keeper" ? "hold" : p.ai === "dribble" ? "ball" : "set", now)
        continue
      }
      if (p.ai === "receive" && ball.flight && ball.flight.intendedId === p.id && now < ball.flight.protectedUntil) {
        p.cap = p.maxSpeed
        p.setIntent("support", now)
        continue
      }
      if (p.id === state.carrierId) {
        carry(p, state)
        p.setIntent("ball", now)
        continue
      }
      const dIdeal = duel.get(p.id)
      if (dIdeal !== undefined) {
        p.ai = "chase"
        const off = p.side === 0 ? -0.7 : 0.7
        p.target.x = ball.pos.x + off
        p.target.y = ball.pos.y
        p.arriveBy = dIdeal - 150
        p.cap = p.maxSpeed
        p.setIntent("intercept", now)
        continue
      }
      const recv = plannedRecv.get(p.id)
      if (recv) {
        p.ai = "receive"
        p.target.x = recv.x
        p.target.y = recv.y
        p.arriveBy = recv.t
        p.cap = p.maxSpeed
        p.setIntent("support", now)
        continue
      }
      const cIdeal = contest.get(p.id)
      // the keeper answers a shot from his goal (positioning + dive), never by running out to the shooter
      if (cIdeal !== undefined && carrier && !p.isKeeper) {
        p.ai = "contest"
        const dir = carrier.side === 0 ? 1 : -1
        p.target.x = carrier.pos.x + dir * 1.4 + carrier.vel.x * Math.max(0, (cIdeal - now) / 1000) * 0.6
        p.target.y = carrier.pos.y + carrier.vel.y * Math.max(0, (cIdeal - now) / 1000) * 0.6
        p.arriveBy = cIdeal
        p.cap = p.maxSpeed
        p.setIntent("press", now)
        continue
      }
      if (p.isKeeper) {
        keeperTarget(state, p)
        // back to his spot at full speed when he is far from it (after coming out), calm otherwise
        p.cap = p.maxSpeed * (Math.hypot(p.target.x - p.pos.x, p.target.y - p.pos.y) > 5 ? 1 : 0.8)
        p.setIntent("hold", now)
        continue
      }
      p.arriveBy = 0
      if (chasers.includes(p)) {
        p.ai = "chase"
        p.target.x = ball.pos.x + ball.vx * 0.3
        p.target.y = ball.pos.y + ball.vy * 0.3
        p.cap = p.maxSpeed
        p.setIntent("intercept", now)
        continue
      }
      if (pressers.includes(p) && carrier) {
        p.ai = "press"
        const dir = carrier.side === 0 ? 1 : -1
        const deep = Math.abs(carrier.pos.x - attackGoalX(carrier.side)) < 30
        // near the box the closest defenders step up goal-side of the shooter
        p.target.x = carrier.pos.x + dir * (deep && state.lines ? 1.2 : 1.8)
        p.target.y = carrier.pos.y + (deep && state.lines ? (HALF_W - carrier.pos.y) * 0.08 : 0)
        p.cap = p.maxSpeed * (deep && state.lines ? 0.95 : 0.8)
        // v0.7.1: a keeper holding the ball in his area is pressed from the edge of the area
        if (gkBall) keepOutOfBox(p.target, gkBall.side)
        if (side === 0 && now < state.special.pressUntil) p.cap = p.maxSpeed
        p.setIntent("press", now)
        continue
      }
      if (cover === p && carrier) {
        // between the carrier and the middle of our goal, a few metres from him: blocks the shot and the run
        p.ai = "formation"
        const dx = ownGoal.x - carrier.pos.x, dy = ownGoal.y - carrier.pos.y
        const d = Math.hypot(dx, dy) || 1
        const k = Math.min(BALANCE.ai.coverGap, d * 0.5) / d
        p.target.x = carrier.pos.x + dx * k
        p.target.y = carrier.pos.y + dy * k
        p.cap = p.maxSpeed * 0.95
        p.setIntent("cover", now)
        continue
      }
      // ---- free athlete: the shape tells where; the choreography decides how he gets there ----
      const t = state.lines ? lineTarget(state, p, attacking) : formationTarget(state, p, attacking)
      let intent: Intent = "hold"
      const front = p.role === "ST" || p.role === "RW" || p.role === "LW" || p.role === "AM"
      if (attacking) {
        if (supportSpace(state, p, t)) intent = "lane"
        if (carrier && supporters.includes(p) && supportSpot(p, carrier, t, style.support)) intent = "support"
        else if (front && state.lines && progress(side, t.x) > progress(side, ball.pos.x) + 4) intent = "depth"
        else if (Math.abs(t.y - HALF_W) > FIELD.width * 0.36) intent = "width"
      } else if (carrier && carrier.side !== side && cutLane(state, p, carrier, t)) intent = "mark"
      // v0.6.1: the attack reaches the box: the forwards attack it (near post, far post, spot, edge)
      const box = boxSpots?.get(p.id)
      if (box) {
        t.x = box.x
        t.y = box.y
        intent = "depth"
      }
      // transition: the team that won the ball pushes its front players into the space; the other runs
      // back (0.12: ramps in and out instead of switching)
      let urgent = false
      if (inTransition) {
        const dir = side === 0 ? 1 : -1
        const k = ramp(now, tStart, state.transition.until)
        if (attacking && state.transition.side === side && front) {
          t.x = clamp(t.x + dir * BALANCE.ai.transitionPush * style.transition * k, 2, FIELD.length - 2)
          intent = "depth"
          urgent = true
        }
        if (!attacking && state.transition.side === other(side)) {
          t.x = clamp(t.x - dir * BALANCE.ai.transitionPush * 0.5 * k, 2, FIELD.length - 2)
          // caught ahead of the ball: recover behind it
          if (progress(side, p.pos.x) > progress(side, ball.pos.x)) {
            intent = "recover"
            urgent = true
          }
        }
      }
      if (box) urgent = true
      // v0.7.1: the keeper has the ball in his area: his team opens up for the build-up (passing options
      // across the width and in depth, lines kept), the other team waits outside the area
      if (gkBall) {
        if (gkBall.side === side) keeperBuildUp(state, p, t)
        else keepOutOfBox(t, gkBall.side)
        // a goal kick usually follows an attack that ended in that area: who is still around the keeper
        // clears it with purpose (not at a walk)
        if (Math.hypot(p.pos.x - gkBall.pos.x, p.pos.y - gkBall.pos.y) < BUILD.clearReach && Math.hypot(t.x - p.pos.x, t.y - p.pos.y) > 4) urgent = true
      }
      const overlap = !!state.lines && state.lines[side].overlapId === p.id && now < state.lines[side].overlapUntil
      if (overlap) {
        intent = "depth"
        urgent = true
      }
      // PRESSÃO TOTAL: the whole block steps up toward the ball
      const totalPress = side === 0 && !attacking && !!carrier && now < state.special.pressUntil
      if (totalPress && carrier) {
        t.x += (carrier.pos.x - t.x) * 0.35
        t.y += (carrier.pos.y - t.y) * 0.2
        urgent = true
      }
      // opponent runners attack free space harder when the user's shape is broken
      const brokenPush = side === 1 && attacking && front ? (100 - state.integrity) / 100 : 0
      if (brokenPush > 0) t.x -= brokenPush * 10
      p.ai = attacking ? "support" : "formation"
      settle(state, p, t, urgent, wasFree, GAME.stepMs, style.holdOut, !attacking)
      if (p.holding && intent === "hold") intent = Math.hypot(ball.pos.x - p.pos.x, ball.pos.y - p.pos.y) > CHOREO.farFromBall ? "wait" : "hold"
      p.setIntent(intent, now)
      if (overlap) p.cap = Math.max(p.cap, p.maxSpeed * 0.95)
      // broken shape: the user's defenders recompose late (one variable, not everyone abandoning roles)
      if (side === 0 && !attacking) p.cap *= state.defenseSpeedFactor
      if (totalPress) p.cap = Math.max(p.cap, p.maxSpeed * 0.95)
      if (brokenPush > 0 && !p.holding) p.cap = Math.max(p.cap, p.maxSpeed * (0.6 + brokenPush * 0.35))
    }
  }
}

/**
 * v0.7.1 keeper build-up. Measured before the change (headless matches): with the keeper holding the
 * ball (goal kicks and catches) about 5 athletes stood within 12 m of him, 3 or more 93% of the time:
 * his own back line anchored right in front of him, middle and narrow, and the opponents' pressers
 * and markers walked into his area. These spots only move free athletes; the athletes named in a
 * planned action (receiver, contest, duel) are not touched, nor is any resolution.
 */
const BUILD = {
  /** Back-line wide players: depth (m from the goal line) and distance from the middle (the box corners). */
  backDepth: 12,
  backWidth: 21,
  /** The central back-line player steps in front of the keeper, in depth. */
  centreDepth: 21,
  /** The rest of the team keeps its lines at least this far beyond the central defender (mid, att). */
  midGap: 10,
  attGap: 22,
  /** Opponents wait this far beyond the area's line. */
  boxMargin: 1.5,
  /** Athletes this close to the keeper move to their spot at a run. */
  clearReach: 18,
}

/** The ball is in a keeper's hands inside his own area. */
function keeperBall(c: Player | undefined | null): c is Player {
  return !!c && c.isKeeper && progress(c.side, c.pos.x) < FIELD.penaltyDepth && Math.abs(c.pos.y - HALF_W) < FIELD.penaltyWidth / 2
}

/** Keeps a spot out of the penalty area of `keeperSide` (pushed up to its line, plus a margin). */
function keepOutOfBox(t: { x: number; y: number }, keeperSide: TeamSide): void {
  if (Math.abs(t.y - HALF_W) > FIELD.penaltyWidth / 2 + BUILD.boxMargin) return
  const edge = FIELD.penaltyDepth + BUILD.boxMargin
  if (progress(keeperSide, t.x) < edge) t.x = fromProgress(keeperSide, edge)
}

/** A free athlete's spot while his keeper has the ball: options across the width and in depth. */
function keeperBuildUp(state: MatchState, p: Player, t: { x: number; y: number }): void {
  const side = p.side
  const ref = state.lines?.[side].formation.slotOf[p.slot]
  if (!ref) return
  let x = progress(side, t.x)
  let y = side === 0 ? t.y : FIELD.width - t.y
  if (ref.line === "def") {
    const central = Math.abs(ref.lateral) < 0.35
    x = central ? BUILD.centreDepth : BUILD.backDepth
    y = HALF_W + (central ? ref.lateral * 4 : ref.lateral * BUILD.backWidth)
  } else {
    x = Math.max(x, BUILD.centreDepth + (ref.line === "mid" ? BUILD.midGap : BUILD.attGap))
  }
  t.x = fromProgress(side, clamp(x, 4, FIELD.length - 4))
  const yy = clamp(y, 2.5, FIELD.width - 2.5)
  t.y = side === 0 ? yy : FIELD.width - yy
}

/**
 * v0.6.1: where the attackers go when their team attacks the box (a move under way, or the carrier
 * in the last third): the box spots, nearest first, each taken by the closest of the most advanced
 * free team-mates. The near post is on the ball's side. Read from positions only (no roll).
 */
function boxRuns(state: MatchState, side: TeamSide, carrier: Player, team: Player[], runners: number): Map<number, { x: number; y: number }> | null {
  const B = AGENCY.boxRuns
  if (state.phase !== "play" || (state.boxRun !== side && progress(side, carrier.pos.x) < B.fromProgress)) return null
  const gx = attackGoalX(side)
  const dir = side === 0 ? 1 : -1
  const sgn = carrier.pos.y >= HALF_W ? 1 : -1
  const free = team.filter((p) => !p.isKeeper && p.id !== carrier.id && (p.ai === "formation" || p.ai === "support")).sort((a, b) => progress(side, b.pos.x) - progress(side, a.pos.x)).slice(0, runners)
  const out = new Map<number, { x: number; y: number }>()
  for (const s of B.spots.slice(0, runners)) {
    const spot = { x: gx - dir * s.x, y: HALF_W + sgn * s.y }
    let best: Player | null = null
    let bd = Infinity
    for (const p of free) {
      if (out.has(p.id)) continue
      const d = Math.hypot(p.pos.x - spot.x, p.pos.y - spot.y)
      if (d < bd) {
        bd = d
        best = p
      }
    }
    if (best) out.set(best.id, spot)
  }
  return out
}

/**
 * 0.12: a supporter leans toward a short option beside the carrier, slightly behind or ahead by
 * role (triangles), on his own side of the carrier. Returns true when it moved his spot.
 */
function supportSpot(p: Player, carrier: Player, t: { x: number; y: number }, k: number): boolean {
  const S = CHOREO.support
  const dir = carrier.side === 0 ? 1 : -1
  const ahead = p.role === "ST" || p.role === "RW" || p.role === "LW" || p.role === "AM"
  const lat = Math.sign(p.pos.y - carrier.pos.y) || (p.slot % 2 ? 1 : -1)
  // a team that circulates the ball (k > 1) offers shorter triangles, and closer
  const near = 1 / (0.5 + 0.5 * k)
  const sx = carrier.pos.x + dir * (ahead ? S.ahead : -S.behind) * near
  const sy = clamp(carrier.pos.y + lat * S.lateral * near, 3, FIELD.width - 3)
  const w = Math.min(0.85, S.pull * k)
  t.x += (sx - t.x) * w
  t.y += (sy - t.y) * w
  return true
}

function carry(p: Player, state: MatchState): void {
  p.ai = "carry"
  p.arriveBy = 0
  if (p.isKeeper) {
    // a keeper with the ball distributes it: a couple of steps to the edge of his area at most
    const gx = p.side === 0 ? 0 : FIELD.length
    const dirK = p.side === 0 ? 1 : -1
    p.target.x = gx + dirK * Math.min(Math.abs(p.pos.x - gx) + 0.5, 14)
    p.target.y = clamp(p.pos.y, HALF_W - 12, HALF_W + 12)
    p.cap = BALANCE.dribble.carrySpeed * 0.5
    return
  }
  const dir = p.side === 0 ? 1 : -1
  const gx = attackGoalX(p.side)
  const nearGoal = Math.abs(gx - p.pos.x) < 14
  p.target.x = clamp(p.pos.x + dir * (nearGoal ? 0.5 : 2.5), 3, FIELD.length - 3)
  p.target.y = clamp(p.pos.y + (FIELD.width / 2 - p.pos.y) * 0.08, 2, FIELD.width - 2)
  p.cap = BALANCE.dribble.carrySpeed * PACE.athletes * PACE.carry
  // CORRIDA SUPER: full speed straight at the goal, through the lines
  if (state.special.turboId === p.id && state.timeMs < state.special.turboUntil) {
    p.target.x = clamp(p.pos.x + dir * (nearGoal ? 1.5 : 7), 3, FIELD.length - 3)
    p.target.y = clamp(p.pos.y + (FIELD.width / 2 - p.pos.y) * 0.12, 2, FIELD.width - 2)
    p.cap = p.maxSpeed * SPECIAL.superRun.speed
    p.arriveBy = 0
  }
}

/**
 * A defender who is neither pressing nor covering leans toward the passing lane between the
 * carrier and the attacker closest to him (without leaving his zone).
 */
function cutLane(state: MatchState, p: Player, carrier: Player, t: { x: number; y: number }): boolean {
  // 0.12: the same attacker while no other is clearly closer, and a lean that fades with distance
  // (it used to switch fully on and off at the reach, moving the spot by metres in one frame)
  const atk = stickyMark(p, state.teamPlayers(carrier.side).filter((q) => q.id !== carrier.id && !q.isKeeper), BALANCE.ai.laneReach)
  if (!atk) return false
  const d = Math.hypot(atk.pos.x - p.pos.x, atk.pos.y - p.pos.y)
  const fade = clamp((BALANCE.ai.laneReach + CHOREO.markMargin - d) / (CHOREO.markMargin * 2), 0, 1)
  if (fade <= 0) return false
  const mx = carrier.pos.x + (atk.pos.x - carrier.pos.x) * 0.62
  const my = carrier.pos.y + (atk.pos.y - carrier.pos.y) * 0.62
  t.x += (mx - t.x) * BALANCE.ai.laneLean * fade
  t.y += (my - t.y) * BALANCE.ai.laneLean * fade
  return true
}

/** Attackers drift away from the closest opponent to offer a passing lane (true when it moved the spot). */
function supportSpace(state: MatchState, p: Player, t: { x: number; y: number }): boolean {
  const opp = state.teamPlayers(other(p.side))
  let best: Player | null = null
  let bd = 1e9
  for (const o of opp) {
    const d = (o.pos.x - t.x) ** 2 + (o.pos.y - t.y) ** 2
    if (d < bd) {
      bd = d
      best = o
    }
  }
  let moved = false
  if (best && bd < 16) {
    const d = Math.sqrt(bd) || 1
    t.x += ((t.x - best.pos.x) / d) * (4 - d) * 0.8
    t.y += ((t.y - best.pos.y) / d) * (4 - d) * 0.8
    moved = true
  }
  t.x = clamp(t.x, 2, FIELD.length - 2)
  t.y = clamp(t.y, 2, FIELD.width - 2)
  return moved
}

export function closest(list: Player[], x: number, y: number, n: number): Player[] {
  return [...list].sort((a, b) => (a.pos.x - x) ** 2 + (a.pos.y - y) ** 2 - ((b.pos.x - x) ** 2 + (b.pos.y - y) ** 2)).slice(0, n)
}
