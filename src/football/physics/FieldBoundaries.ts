import { FIELD, HALF_W } from "../../config/field.config"

export type LineCross = { line: "touch"; y: number } | { line: "goal"; x: number; inside: boolean; post: boolean }

const POST_HALF = FIELD.goalWidth / 2

/** Checks whether the ball (center) fully crossed a boundary line this step. */
export function checkLines(x: number, y: number, z: number): LineCross | null {
  const r = FIELD.ballRadius
  if (x < -r || x > FIELD.length + r) {
    const off = Math.abs(y - HALF_W)
    const inside = off < POST_HALF - r && z < FIELD.goalHeight - r
    const post = !inside && off < POST_HALF + r * 2 && off > POST_HALF - r * 2 && z < FIELD.goalHeight
    return { line: "goal", x: x < 0 ? 0 : FIELD.length, inside, post }
  }
  if (y < -r || y > FIELD.width + r) return { line: "touch", y: y < 0 ? 0 : FIELD.width }
  return null
}

export const goalLineY = (spread: number): [number, number] => [HALF_W - POST_HALF * spread, HALF_W + POST_HALF * spread]
