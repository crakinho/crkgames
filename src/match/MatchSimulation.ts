import { FIELD, HALF_W } from "../config/field.config"
import { updateAnimState } from "../animation/PlayerAnimationState"
import { updateTeamAI } from "../football/ai/TeamAI"
import { checkLines } from "../football/physics/FieldBoundaries"
import { attachBall, integrateBall } from "../football/physics/BallPhysics"
import { resolveContacts } from "../football/physics/CollisionSystem"
import { faceToward, movePlayer, separate } from "../football/physics/PlayerMovement"
import { MatchEventManager } from "../events/MatchEventManager"
import { other, type TeamSide } from "../types/football"
import { scoreGoal } from "./GoalSystem"
import type { MatchContext } from "./MatchContext"
import { trackPossessionTime } from "./PossessionSystem"

/**
 * Advances the football world by one fixed step: AI, movement, ball, contacts, rules.
 * Has no knowledge of rendering, input or rhythm; it is fully testable headless.
 */
export class MatchSimulation {
  constructor(private readonly ctx: MatchContext, readonly events: MatchEventManager) {}

  step(dtMs: number): void {
    const { state } = this.ctx
    if (state.phase === "finished") return
    const dt = dtMs / 1000
    state.timeMs += dtMs
    const now = state.timeMs
    this.events.update()
    if (state.phase === "play") state.clockMs += dtMs

    updateTeamAI(state)
    for (const p of state.players) {
      const cap = p.ai === "setPiece" || p.ai === "taker" ? Math.min(p.cap, p.maxSpeed) : p.cap
      movePlayer(p, dt, now, cap)
      if (p.speed() < 0.3) faceToward(p, state.ball.pos.x, state.ball.pos.y, dt)
    }
    separate(state.players, dt)

    const b = state.ball
    const owner = state.player(b.ownerId)
    if (owner) {
      attachBall(b, owner, dt, now, state.phase !== "play")
    } else if (b.state !== "dead") {
      integrateBall(b, dt)
      if (state.phase === "play") resolveContacts(this.ctx)
    }
    if (state.phase === "play") this.checkBallLines()
    if (b.state === "inGoal") this.netDamping(dt)

    for (const p of state.players) updateAnimState(state, p)
    trackPossessionTime(this.ctx, dtMs)
    // COPA golden goal: the first goal of the extra time ends the match at once
    if (state.goldenGoalScored) return this.finish()
    if (state.phase === "play" && state.timeUp && !(b.flight && b.flight.kind === "shot")) {
      // COPA knockout level at the end of regular time: extra time with golden goal
      if (state.extraTimeMs > 0 && !state.goldenGoal && state.score[0] === state.score[1]) {
        state.goldenGoal = true
        this.ctx.bus.emit("EXTRA_TIME", { durationMs: state.extraTimeMs })
        return
      }
      this.finish()
    }
  }

  private checkBallLines(): void {
    const { state, bus } = this.ctx
    const b = state.ball
    const cross = checkLines(b.pos.x, b.pos.y, b.z)
    if (!cross) return
    if (cross.line === "goal") {
      const scoringSide: TeamSide = cross.x === FIELD.length ? 0 : 1
      const shotPost = b.flight?.kind === "shot" && b.flight.shotOutcome === "post"
      if (cross.post || (shotPost && Math.abs(b.pos.y - HALF_W) > FIELD.goalWidth / 2 - 0.3)) {
        b.pos.x = cross.x === 0 ? 0.2 : FIELD.length - 0.2
        b.vx = -b.vx * 0.35
        // v0.6: off the post back toward the middle, keeping part of the ball's line (no roll)
        b.vy = Math.max(-4, Math.min(4, (HALF_W - b.pos.y) * 0.9 - b.vy * 0.25))
        b.vz = Math.max(1, b.vz * 0.3)
        b.flight = { kind: "deflection", intendedId: -1, protectedUntil: state.timeMs + 200, fromSide: b.lastTouchSide }
        b.state = "loose"
        bus.emit("SHOT_RESOLVED", { side: scoringSide, outcome: "post" })
        return
      }
      // goals come only from shots decided as goals (build-up form, ShotAction): a saved, blocked or
      // post shot, or a deflection off one, that still reaches the mouth is cleared off the line
      const undecided = b.flight?.kind === "deflection" || (b.flight?.kind === "shot" && b.flight.shotOutcome !== "goal")
      if (cross.inside && undecided) {
        state.telemetry.goalSources.push(`cleared:${b.flight?.kind === "shot" ? b.flight.shotOutcome : "deflection"}`)
        b.pos.x = cross.x === 0 ? 0.4 : FIELD.length - 0.4
        b.vx = -b.vx * 0.3
        // v0.6: cleared away from the keeper's body, along the ball's own line (no roll)
        b.vy = Math.max(-5, Math.min(5, -b.vy * 0.4 + (b.pos.y - state.teams[other(scoringSide)].keeper.pos.y) * 1.6))
        b.vz = Math.max(1.5, Math.abs(b.vz) * 0.4)
        b.flight = { kind: "deflection", intendedId: -1, protectedUntil: state.timeMs + 200, fromSide: other(scoringSide) }
        b.lastTouchSide = other(scoringSide)
        b.state = "loose"
        // the keeper throws himself at it (no teleport: he dives toward the ball from where he is)
        const gk = state.teams[other(scoringSide)].keeper
        gk.target.x = b.pos.x
        gk.target.y = b.pos.y
        gk.setAnim("dive", state.timeMs, 500)
        b.lastTouchId = gk.id
        bus.emit("SHOT_RESOLVED", { side: scoringSide, outcome: "parry" })
        return
      }
      if (cross.inside) {
        state.telemetry.goalSources.push(`${b.flight?.kind ?? "none"}:${b.flight?.kind === "shot" ? b.flight.shotOutcome : "-"}`)
        b.state = "inGoal"
        b.ownerId = -1
        state.carrierId = -1
        if (b.flight?.kind === "shot") bus.emit("SHOT_RESOLVED", { side: b.flight.fromSide, outcome: "goal" })
        b.flight = null
        const scorer = b.lastTouchSide === scoringSide ? b.lastTouchId : -1
        scoreGoal(this.ctx, scoringSide, scorer >= 0 ? scorer : state.teams[scoringSide].players[8].id)
        this.events.startGoal(scoringSide, state.lastScorerId)
        return
      }
      const defending = other(scoringSide)
      if (b.flight?.kind === "shot") bus.emit("SHOT_RESOLVED", { side: b.flight.fromSide, outcome: "wide" })
      const at = { x: cross.x, y: b.pos.y }
      b.state = "out"
      if (b.lastTouchSide === defending) {
        bus.emit("BALL_OUT", { kind: "corner", side: scoringSide, at })
        this.events.startSetPiece("corner", scoringSide, at, "escanteio")
      } else {
        bus.emit("BALL_OUT", { kind: "goalKick", side: defending, at })
        this.events.startSetPiece("goalKick", defending, at, "tiro de meta")
      }
      return
    }
    const at = { x: b.pos.x, y: cross.y }
    const side = other(b.lastTouchSide)
    b.state = "out"
    bus.emit("BALL_OUT", { kind: "throwIn", side, at })
    this.events.startSetPiece("throwIn", side, at, "lateral")
  }

  private netDamping(dt: number): void {
    const b = this.ctx.state.ball
    const lim = b.pos.x < FIELD.length / 2 ? -FIELD.goalDepth + 0.3 : FIELD.length + FIELD.goalDepth - 0.3
    if ((lim < 0 && b.pos.x < lim) || (lim > 0 && b.pos.x > lim)) {
      b.pos.x = lim
      b.vx *= -0.2
    }
    b.vx *= 1 - 3 * dt
    b.vy *= 1 - 3 * dt
  }

  finish(): void {
    const { state, bus } = this.ctx
    if (state.phase === "finished") return
    state.phase = "finished"
    state.finished = true
    state.carrierId = -1
    for (const p of state.players) {
      p.ai = "setPiece"
      p.target.x = p.pos.x
      p.target.y = p.pos.y
    }
    bus.emit("MATCH_FINISHED", { score: [state.score[0], state.score[1]] })
  }
}
