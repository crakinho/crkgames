import { PACE } from "../../config/tempo.config"
import { BALANCE } from "../../config/balance.config"
import { FIELD } from "../../config/field.config"
import type { Ball } from "../entities/Ball"
import type { Player } from "../entities/Player"

export const GRAVITY = 9.8
const BOUNCE = 0.45
const AIR_DRAG = 0.04

/** Free-ball integration: gravity, bounces, rolling friction. Deterministic. */
export function integrateBall(b: Ball, dt: number): void {
  b.prev.x = b.pos.x
  b.prev.y = b.pos.y
  b.prevZ = b.z
  if (b.z > 0 || b.vz > 0) {
    b.vz -= GRAVITY * dt
    b.z += b.vz * dt
    const drag = 1 - AIR_DRAG * dt
    b.vx *= drag
    b.vy *= drag
    if (b.z <= 0) {
      b.z = 0
      if (b.vz < -1.6) {
        b.vz = -b.vz * BOUNCE
        b.vx *= 0.82
        b.vy *= 0.82
      } else b.vz = 0
    }
  } else {
    const sp = Math.hypot(b.vx, b.vy)
    if (sp > 0) {
      const ns = Math.max(0, sp - BALANCE.pass.rollingDecel * dt)
      b.vx *= ns / sp
      b.vy *= ns / sp
    }
  }
  b.pos.x += b.vx * dt
  b.pos.y += b.vy * dt
  b.roll += Math.hypot(b.vx, b.vy) * dt
}

/** How fast the ball can move around its carrier (turns, a catch into the hands), m/s on top of his run. */
export const BALL_GATHER_SPEED = 9

/**
 * Ball at the carrier's feet, slightly ahead in the facing direction. When he turns (or a keeper
 * gathers a shot) the ball travels to the new spot at a limited speed instead of jumping there;
 * `snap` places it at once (restarts, when play is stopped).
 */
export function attachBall(b: Ball, p: Player, dt: number, nowMs: number, snap = false): void {
  b.prev.x = b.pos.x
  b.prev.y = b.pos.y
  b.prevZ = b.z
  const sp = p.speed()
  const ahead = 0.55 + Math.min(0.5, sp * 0.06)
  const touch = sp > 1 ? Math.abs(Math.sin(nowMs / 170)) * 0.25 : 0
  const tx = p.pos.x + Math.cos(p.facing) * (ahead + touch)
  const ty = p.pos.y + Math.sin(p.facing) * (ahead + touch) * 0.8
  if (snap) {
    b.pos.x = tx
    b.pos.y = ty
  } else {
    // follow the carrier's own run, then close the remaining gap at BALL_GATHER_SPEED
    const fx = b.pos.x + p.vel.x * dt, fy = b.pos.y + p.vel.y * dt
    const gx = tx - fx, gy = ty - fy
    const gap = Math.hypot(gx, gy)
    // the arcade pace (0.8) moves the gather along with the faster ball
    const max = BALL_GATHER_SPEED * Math.max(1, PACE.ball) * dt
    const k = gap > max ? max / gap : 1
    b.pos.x = fx + gx * k
    b.pos.y = fy + gy * k
  }
  // a ball at someone's feet never counts as out: keep it just inside the lines
  b.pos.x = Math.min(FIELD.length - 0.15, Math.max(0.15, b.pos.x))
  b.pos.y = Math.min(FIELD.width - 0.15, Math.max(0.15, b.pos.y))
  b.z = 0
  b.vx = p.vel.x
  b.vy = p.vel.y
  b.vz = 0
  b.roll += sp * dt
}

/** Initial speed for a ground pass covering `d` meters in `t` seconds with rolling friction. */
export const groundPassSpeed = (d: number, t: number): number => d / t + (BALANCE.pass.rollingDecel * t) / 2

/** Time for a ground pass of length d at a comfortable pace. */
export function groundPassTime(d: number): number {
  const t = d / (BALANCE.pass.groundSpeed * PACE.ball)
  return Math.min(BALANCE.pass.maxTravel / PACE.ball, Math.max(BALANCE.pass.minTravel / PACE.ball, t))
}

/** Lofted ball: horizontal speed and vertical speed to land at distance d after time t. */
export function loftedVelocity(d: number, t: number): { h: number; vz: number } {
  return { h: d / t, vz: (GRAVITY * t) / 2 }
}
