import { REVERSE } from "../config/reverse.config"
import { HALF_W } from "../config/field.config"
import type { MatchState } from "../match/MatchState"
import type { ChaseProjection } from "../rendering/chase/ChaseProjection"
import { spring } from "../core/math/Interpolation"

/** v0.4: time constants (s) of the target's own smoothing (frame-rate independent low-pass). */
const TARGET_TAU = 0.12
/** Attack / defense framing switch, eased so the frame never jumps when possession changes. */
const FRAC_TAU = 0.35

/**
 * Framing for the Reverse Highway: the ball (or the carrier) sits just above the hit zone;
 * when defending the frame rises a little to show the threat coming toward the user's goal,
 * without ever flipping the screen. Smooth, critically damped, with look-ahead.
 *
 * v0.4 (fluidity): the target is taken from the same interpolated positions the renderer draws
 * (prev → pos by the sim clock's alpha), it is low-passed before the spring (a change of carrier or
 * a pass no longer steps it), and the spring is the closed-form one (exact for any dt: the same
 * motion at 60, 144 or 240 Hz).
 */
export class ActionFraming {
  private vx = 0
  private vy = 0
  private ready = false
  private tx = 0
  private ty = 0
  private frac = 0
  private fracGoal = 0

  constructor(private readonly proj: ChaseProjection) {}

  private target(state: MatchState, alpha: number): { fx: number; fy: number } {
    const c = state.carrier
    const b = state.ball
    const ix = (o: { prev: { x: number; y: number }; pos: { x: number; y: number } }) => o.prev.x + (o.pos.x - o.prev.x) * alpha
    const iy = (o: { prev: { x: number; y: number }; pos: { x: number; y: number } }) => o.prev.y + (o.pos.y - o.prev.y) * alpha
    const fx = (c ? ix(c) : ix(b)) + b.vx * REVERSE.lookAhead
    const fy = (c ? iy(c) : iy(b)) + b.vy * REVERSE.lookAhead
    const defending = state.possession === 1 && state.phase === "play"
    this.fracGoal = (defending ? REVERSE.ballFracDefend : REVERSE.ballFracAttack) + this.proj.shift
    return { fx, fy }
  }

  /** Camera position that puts the (smoothed) focus at the (smoothed) framing row. */
  private cam(fx: number, fy: number, frac: number): { camX: number; camY: number } {
    const p = this.proj
    const dz = p.K / (frac * p.height - p.yh)
    const camY = Math.min(REVERSE.lateralMax, Math.max(REVERSE.lateralMin, HALF_W + (fy - HALF_W) * REVERSE.lateralFollow))
    return { camX: fx - dz, camY }
  }

  snap(state: MatchState, alpha = 1): void {
    const t = this.target(state, alpha)
    this.tx = t.fx
    this.ty = t.fy
    this.frac = this.fracGoal
    const c = this.cam(this.tx, this.ty, this.frac)
    this.proj.camX = c.camX
    this.proj.camY = c.camY
    this.vx = this.vy = 0
    this.ready = true
  }

  update(state: MatchState, dt: number, alpha = 1): void {
    if (!this.ready) return this.snap(state, alpha)
    if (dt <= 0) return
    const t = this.target(state, alpha)
    const a = 1 - Math.exp(-dt / TARGET_TAU)
    this.tx += (t.fx - this.tx) * a
    this.ty += (t.fy - this.ty) * a
    this.frac += (this.fracGoal - this.frac) * (1 - Math.exp(-dt / FRAC_TAU))
    const goal = this.cam(this.tx, this.ty, this.frac)
    const p = this.proj
    ;[p.camX, this.vx] = spring(p.camX, this.vx, goal.camX, REVERSE.stiffness.depth, dt)
    ;[p.camY, this.vy] = spring(p.camY, this.vy, goal.camY, REVERSE.stiffness.lateral, dt)
  }
}
