import { CAMERA } from "../config/camera.config"
import { HALF_W } from "../config/field.config"
import { attackGoalX } from "../football/tactics/FieldZones"
import type { MatchState } from "../match/MatchState"
import type { WorldProjection } from "../rendering/WorldProjection"
import type { CameraTarget } from "./CameraController"

/** Contextual framing: follows the ball, the carrier, the shot, the set piece or the celebration. */
export function cameraTargetFor(state: MatchState, proj: WorldProjection): CameraTarget {
  const b = state.ball
  const sp = state.setPiece
  if (state.phase === "penalty" && sp) {
    const gx = attackGoalX(sp.side)
    const p = proj.project((sp.spot.x + gx) / 2, HALF_W)
    return { x: p.x + CAMERA.presets.penalty.offsetX, y: p.y + CAMERA.presets.penalty.offsetY, vx: 0, vy: 0, stiffness: CAMERA.presets.penalty.stiffness, precise: true }
  }
  if (state.phase === "goal") {
    const sc = state.player(state.lastScorerId)
    const p = sc ? proj.project(sc.pos.x, sc.pos.y) : proj.project(b.pos.x, b.pos.y)
    return { x: p.x, y: p.y, vx: 0, vy: 0, stiffness: CAMERA.presets.celebration.stiffness }
  }
  if (sp && sp.stage === "preparing") {
    const p = proj.project(sp.spot.x, sp.spot.y)
    return { x: p.x, y: p.y, vx: 0, vy: 0, stiffness: CAMERA.presets.setPiece.stiffness }
  }
  const carrier = state.carrier
  // danger at the user's goal: frame the attacker together with the goal under threat
  if (state.phase === "play" && (state.context === "CRITICAL_SAVE" || state.threat >= CAMERA.presets.danger.threat)) {
    const f = carrier ? carrier.pos : b.pos
    const p = proj.project(f.x, f.y)
    const g = proj.project(attackGoalX(1), HALF_W)
    const k = CAMERA.presets.danger.goalWeight
    return { x: p.x * (1 - k) + g.x * k, y: p.y * (1 - k) + g.y * k, vx: 0, vy: 0, stiffness: CAMERA.presets.danger.stiffness }
  }
  if (carrier) {
    const p = proj.project(carrier.pos.x, carrier.pos.y)
    const ahead = proj.project(carrier.pos.x + carrier.vel.x, carrier.pos.y + carrier.vel.y)
    // an imminent pass: lean toward where the receiver will meet the ball
    const R = CAMERA.presets.receiver
    const pass = state.plans.find((pl) => pl.kind === "pass" && pl.actorId === carrier.id && (pl.status === "planned" || pl.status === "waiting") && pl.idealMs - state.timeMs < R.withinMs)
    if (pass) {
      const r = proj.project(pass.target.x, pass.target.y)
      return { x: p.x + (r.x - p.x) * R.weight, y: p.y + (r.y - p.y) * R.weight, vx: 0, vy: 0 }
    }
    return { x: p.x, y: p.y, vx: (ahead.x - p.x) * 0.7, vy: (ahead.y - p.y) * 0.7 }
  }
  const p = proj.project(b.pos.x, b.pos.y, b.z * 0.4)
  const ahead = proj.project(b.pos.x + b.vx, b.pos.y + b.vy)
  let x = p.x
  if (b.flight?.kind === "shot") {
    const g = proj.project(attackGoalX(b.flight.fromSide), HALF_W)
    x = p.x * 0.75 + g.x * 0.25
  }
  return { x, y: p.y, vx: ahead.x - p.x, vy: ahead.y - p.y }
}

/** Discreet zoom for real opportunities: critical save, penalty, or the user's shot in a clear chance. */
export function cameraZoomFor(state: MatchState, reducedMotion: boolean): number {
  const z = reducedMotion ? CAMERA.zoom.reduced : CAMERA.zoom.chance
  if (state.phase === "penalty" || state.context === "CRITICAL_SAVE") return z
  const shot = state.plans.find((p) => p.kind === "shot" && p.side === 0 && (p.status === "planned" || p.status === "waiting") && p.idealMs - state.timeMs < 1500)
  return shot ? z : 1
}
