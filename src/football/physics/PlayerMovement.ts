import { angleDiff, clamp } from "../../core/math/Geometry"
import { FIELD } from "../../config/field.config"
import { PACE } from "../../config/tempo.config"
import type { Player } from "../entities/Player"

const ACCEL = 16
const TURN_RATE = 9

/** Steering "arrive" toward the player's target, with acceleration limits so nobody snaps or slides. */
export function movePlayer(p: Player, dt: number, nowMs: number, speedCap: number): void {
  p.prev.x = p.pos.x
  p.prev.y = p.pos.y
  if (nowMs < p.stunUntil) {
    p.vel.x *= 0.82
    p.vel.y *= 0.82
    p.pos.x += p.vel.x * dt
    p.pos.y += p.vel.y * dt
    return
  }
  const dx = p.target.x - p.pos.x
  const dy = p.target.y - p.pos.y
  const d = Math.hypot(dx, dy)
  let want = 0
  if (d > 0.05) {
    if (p.arriveBy > nowMs) want = d / Math.max(0.15, (p.arriveBy - nowMs) / 1000)
    else want = d * 2.4
    want = Math.min(want, speedCap)
  }
  const tx = d > 0.05 ? (dx / d) * want : 0
  const ty = d > 0.05 ? (dy / d) * want : 0
  const ax = tx - p.vel.x
  const ay = ty - p.vel.y
  const a = Math.hypot(ax, ay)
  const maxDv = ACCEL * PACE.accel * dt
  if (a > maxDv) {
    p.vel.x += (ax / a) * maxDv
    p.vel.y += (ay / a) * maxDv
  } else {
    p.vel.x = tx
    p.vel.y = ty
  }
  p.pos.x += p.vel.x * dt
  p.pos.y += p.vel.y * dt
  p.pos.x = clamp(p.pos.x, -3, FIELD.length + 3)
  p.pos.y = clamp(p.pos.y, -2.5, FIELD.width + 2.5)
  const sp = Math.hypot(p.vel.x, p.vel.y)
  if (sp > 0.6) {
    const ang = Math.atan2(p.vel.y, p.vel.x)
    const diff = angleDiff(p.facing, ang)
    p.facing += clamp(diff, -TURN_RATE * dt, TURN_RATE * dt)
  }
}

/** Turns a player toward a point (used when standing still). */
export function faceToward(p: Player, x: number, y: number, dt: number): void {
  const ang = Math.atan2(y - p.pos.y, x - p.pos.x)
  p.facing += clamp(angleDiff(p.facing, ang), -TURN_RATE * dt, TURN_RATE * dt)
}

/** Soft separation between nearby players so they never stack on the same spot. */
export function separate(players: Player[], dt: number): void {
  const R = 1.3
  for (let i = 0; i < players.length; i++) {
    const a = players[i]
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j]
      const dx = b.pos.x - a.pos.x
      const dy = b.pos.y - a.pos.y
      const d2 = dx * dx + dy * dy
      if (d2 > R * R || d2 < 1e-6) continue
      const d = Math.sqrt(d2)
      const push = ((R - d) / R) * 2.2 * dt
      const nx = dx / d
      const ny = dy / d
      a.pos.x -= nx * push
      a.pos.y -= ny * push
      b.pos.x += nx * push
      b.pos.y += ny * push
    }
  }
}
