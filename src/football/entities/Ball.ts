import type { BallState, TeamSide, Vec2 } from "../../types/football"
import type { ShotOutcome } from "../../types/events"

export interface BallFlight {
  kind: "pass" | "shot" | "deflection"
  /** Only this player may control the ball while the flight is protected (-1 = nobody). */
  intendedId: number
  /** Protection ends at this match time (ms). */
  protectedUntil: number
  shotOutcome?: ShotOutcome
  /** Planned contact handled by the shot system (keeper save, block). */
  contactId?: number
  fromSide: TeamSide
  startMs?: number
  /** Earliest return to the player who last kicked an unprotected weak pass. */
  reclaimAfter?: number
  /** Where the ball left the foot (0.10: a keeper only claims a pass that really rolls into him). */
  from?: Vec2
}

export class Ball {
  readonly pos: Vec2
  readonly prev: Vec2
  z = 0
  prevZ = 0
  vx = 0
  vy = 0
  vz = 0
  ownerId = -1
  state: BallState = "dead"
  lastTouchSide: TeamSide = 0
  lastTouchId = -1
  flight: BallFlight | null = null
  /** Visual spin accumulator for the rolling animation. */
  roll = 0

  constructor(start: Vec2) {
    this.pos = { ...start }
    this.prev = { ...start }
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy)
  }

  stop(): void {
    this.vx = 0
    this.vy = 0
    this.vz = 0
  }

  place(p: Vec2): void {
    this.pos.x = p.x
    this.pos.y = p.y
    this.prev.x = p.x
    this.prev.y = p.y
    this.z = 0
    this.prevZ = 0
    this.stop()
    this.flight = null
  }
}
