import { PACE } from "../config/tempo.config"
import { BALANCE } from "../config/balance.config"
import { FIELD, HALF_W } from "../config/field.config"
import { attackGoalX } from "../football/tactics/FieldZones"
import type { MatchContext } from "../match/MatchContext"
import { givePossession } from "../match/PossessionSystem"
import { other, type TeamSide, type Vec2 } from "../types/football"
import type { SetPiece, SetPieceKind } from "../types/match"
import { chooseTaker, layoutSetPiece, restartSpot } from "./SetPieceLayouts"

export interface EventHooks {
  /** Called once a restart is ready: the director plans the restart command(s). */
  onReady(sp: SetPiece): void
  /** Called when play stops: pending commands must be cleared without penalty. */
  onInterrupt(reason: string): void
}

/**
 * Owns the lifecycle of interruptions: goal celebration, kickoff, throw-ins, corners,
 * goal kicks, free kicks and penalties. Each one has a cause, spot, beneficiary,
 * preparation stage, restart and return to normal play.
 */
export class MatchEventManager {
  constructor(private readonly ctx: MatchContext, private readonly hooks: EventHooks) {}

  get active(): SetPiece | null {
    return this.ctx.state.setPiece
  }

  startKickoff(side: TeamSide, cause = "início"): void {
    this.start("kickoff", side, { x: FIELD.length / 2, y: HALF_W }, cause, BALANCE.director.kickoffPrepMs * PACE.stoppage)
  }

  startSetPiece(kind: SetPieceKind, side: TeamSide, at: Vec2, cause: string): void {
    const s = this.ctx.state
    if (s.phase === "finished") return
    this.start(kind, side, at, cause, BALANCE.director.setPiecePrepMs * PACE.stoppage)
    if (kind === "corner") s.stats[side].corners++
  }

  private start(kind: SetPieceKind, side: TeamSide, at: Vec2, cause: string, prepMs: number): void {
    const { state, bus } = this.ctx
    this.hooks.onInterrupt(kind)
    const spot = restartSpot(kind, side, at)
    const taker = chooseTaker(state, kind, side, spot)
    state.phase = kind === "kickoff" ? "kickoff" : kind === "penalty" ? "penalty" : "setPiece"
    state.phaseSince = state.timeMs
    state.setPiece = { kind, side, spot, cause, takerId: taker.id, startMs: state.timeMs, readyMs: state.timeMs + prepMs, stage: "preparing" }
    state.carrierId = -1
    state.ball.ownerId = -1
    state.ball.state = "dead"
    state.ball.flight = null
    state.ball.stop()
    layoutSetPiece(state, kind, side, spot, taker)
    taker.ai = "taker"
    taker.cap = taker.maxSpeed
    bus.emit("SET_PIECE_STARTED", { kind, side, spot, cause })
  }

  startGoal(side: TeamSide, scorerId: number): void {
    const { state } = this.ctx
    this.hooks.onInterrupt("goal")
    state.phase = "goal"
    state.phaseSince = state.timeMs
    state.setPiece = null
    state.carrierId = -1
    const flagY = state.ball.pos.y < HALF_W ? 3 : FIELD.width - 3
    const gx = attackGoalX(side)
    const dir = side === 0 ? 1 : -1
    for (const p of state.teamPlayers(side)) {
      if (p.isKeeper) continue
      p.ai = "celebrate"
      const close = p.id === scorerId || Math.hypot(p.pos.x - gx, p.pos.y - flagY) < 30
      p.target.x = close ? gx - dir * (4 + (p.slot % 4) * 1.3) : p.pos.x + dir * 3
      p.target.y = close ? flagY + (p.slot % 3) * 1.2 * (flagY < HALF_W ? 1 : -1) : p.pos.y
      p.cap = p.maxSpeed * 0.8
      p.arriveBy = 0
    }
    for (const p of state.teamPlayers(other(side))) {
      p.ai = "celebrate"
      p.target.x = p.pos.x
      p.target.y = p.pos.y
      p.cap = 1.5
    }
  }

  /** Penalty or free kick after a foul. */
  startFoul(beneficiary: TeamSide, at: Vec2, penalty: boolean): void {
    if (penalty) this.start("penalty", beneficiary, at, "falta na área", (BALANCE.director.setPiecePrepMs + 600) * PACE.stoppage)
    else this.startSetPiece("freeKick", beneficiary, at, "falta")
  }

  /** Restart executed: back to normal play. */
  taken(): void {
    const { state, bus } = this.ctx
    const sp = state.setPiece
    if (!sp) return
    sp.stage = "taken"
    state.setPiece = null
    state.phase = "play"
    state.phaseSince = state.timeMs
    for (const p of state.players) if (p.ai === "setPiece" || p.ai === "taker") p.ai = "formation"
    bus.emit("SET_PIECE_TAKEN", { kind: sp.kind, side: sp.side })
  }

  update(): void {
    const { state } = this.ctx
    const now = state.timeMs
    if (state.phase === "goal") {
      for (const p of state.players) if (p.ai === "celebrate" && p.side === state.players[state.lastScorerId]?.side) p.setAnim("celebrate", now)
      if (now - state.phaseSince >= BALANCE.director.goalCelebrationMs * Math.max(0.75, PACE.stoppage)) {
        const scorer = state.player(state.lastScorerId)
        this.startKickoff(scorer ? other(scorer.side) : 0, "gol")
      }
      return
    }
    const sp = state.setPiece
    if (!sp || sp.stage !== "preparing") return
    const taker = state.player(sp.takerId)!
    const arrived = Math.hypot(taker.pos.x - taker.target.x, taker.pos.y - taker.target.y) < 0.6
    if ((arrived && now >= sp.readyMs - 600 * PACE.stoppage) || now >= sp.readyMs + 1200 * PACE.stoppage) {
      taker.pos.x = taker.target.x
      taker.pos.y = taker.target.y
      const dir = sp.side === 0 ? 1 : -1
      taker.facing = sp.kind === "throwIn" ? (sp.spot.y === 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI
      state.ball.place(sp.spot)
      givePossession(this.ctx, taker)
      taker.ai = "taker"
      taker.cap = 0
      sp.stage = "ready"
      this.hooks.onReady(sp)
    }
  }
}
