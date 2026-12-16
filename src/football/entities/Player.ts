import { PACE } from "../../config/tempo.config"
import type { AiState, AnimState, Intent, PlayerData, Role, TeamSide, Vec2 } from "../../types/football"

export class Player {
  readonly pos: Vec2
  readonly prev: Vec2
  readonly vel: Vec2 = { x: 0, y: 0 }
  readonly target: Vec2
  /** Radians; 0 faces +x. */
  facing: number
  maxSpeed: number
  /** Speed limit for the current behavior, set by the AI every step. */
  cap = 4
  /** Desired arrival time (ms) at the target, or 0 when free. */
  arriveBy = 0
  ai: AiState = "formation"
  /** 0.12: tactical intention (movement and diagnosis) and since when (ms). */
  intent: Intent = "hold"
  intentSince = 0
  /** 0.12: smoothed positional reference of a free athlete (slides, never jumps). */
  readonly ref: Vec2
  /** 0.12: standing in position (hysteresis) and the spot he stands on. */
  holding = false
  readonly holdAt: Vec2 = { x: 0, y: 0 }
  /** 0.12: gait of a free athlete (0 walk, 1 jog, 2 run), with hysteresis. */
  gait = 0
  /** 0.12: attacker whose passing lane this defender is reading (-1 none). */
  markId = -1
  anim: AnimState = "idle"
  animStart = 0
  /** Animation is locked (kick, slide, fall...) until this match time (ms). */
  lockUntil = 0
  /** Movement disabled until this match time (fallen, slide recovery). */
  stunUntil = 0
  /** Ball control is ready after this time (bad first touch). */
  controlReadyAt = 0

  constructor(
    readonly id: number,
    readonly side: TeamSide,
    readonly slot: number,
    readonly data: PlayerData,
    start: Vec2,
  ) {
    this.pos = { ...start }
    this.prev = { ...start }
    this.target = { ...start }
    this.ref = { ...start }
    this.facing = side === 0 ? 0 : Math.PI
    this.maxSpeed = data.speed * PACE.athletes
  }

  get role(): Role {
    return this.data.role
  }

  get isKeeper(): boolean {
    return this.data.role === "GK"
  }

  get name(): string {
    return this.data.name
  }

  setIntent(i: Intent, now: number): void {
    if (this.intent !== i) this.intentSince = now
    this.intent = i
  }

  setAnim(a: AnimState, now: number, lockMs = 0): void {
    if (this.anim !== a) this.animStart = now
    this.anim = a
    if (lockMs > 0) this.lockUntil = now + lockMs * PACE.anim
  }

  speed(): number {
    return Math.hypot(this.vel.x, this.vel.y)
  }
}
