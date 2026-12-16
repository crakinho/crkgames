import { FIELD, HALF_W } from "../../config/field.config"
import { attackDir, type TeamSide, type Vec2 } from "../../types/football"

/** x of the goal a side attacks. */
export const attackGoalX = (side: TeamSide): number => (side === 0 ? FIELD.length : 0)
export const ownGoalX = (side: TeamSide): number => (side === 0 ? 0 : FIELD.length)
export const attackGoal = (side: TeamSide): Vec2 => ({ x: attackGoalX(side), y: HALF_W })
export const ownGoal = (side: TeamSide): Vec2 => ({ x: ownGoalX(side), y: HALF_W })

/** Progress toward the attacked goal, 0 at own goal line and 105 at the target goal line. */
export const progress = (side: TeamSide, x: number): number => (side === 0 ? x : FIELD.length - x)
export const fromProgress = (side: TeamSide, p: number): number => (side === 0 ? p : FIELD.length - p)

export function inPenaltyArea(p: Vec2, goalX: number): boolean {
  const depth = Math.abs(p.x - goalX)
  return depth <= FIELD.penaltyDepth && Math.abs(p.y - HALF_W) <= FIELD.penaltyWidth / 2 && p.x >= 0 && p.x <= FIELD.length
}

export function inField(p: Vec2): boolean {
  return p.x >= 0 && p.x <= FIELD.length && p.y >= 0 && p.y <= FIELD.width
}

export const thirdOf = (side: TeamSide, x: number): "defense" | "middle" | "attack" => {
  const pr = progress(side, x)
  return pr < FIELD.length / 3 ? "defense" : pr < (FIELD.length * 2) / 3 ? "middle" : "attack"
}

/** Shot angle quality 0..1 from a point toward the goal a side attacks. */
export function shotAngle(side: TeamSide, p: Vec2): number {
  const gx = attackGoalX(side)
  const dx = Math.abs(gx - p.x) + 0.01
  const a1 = Math.atan2(HALF_W - FIELD.goalWidth / 2 - p.y, dx)
  const a2 = Math.atan2(HALF_W + FIELD.goalWidth / 2 - p.y, dx)
  return Math.min(1, Math.abs(a2 - a1) / 0.6)
}

export const dirOf = attackDir
