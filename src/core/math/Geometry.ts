import type { Vec2 } from "../../types/football"

export const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v)

/** Distance from point p to segment ab, and the projection parameter t in [0,1]. */
export function pointSegment(p: Vec2, a: Vec2, b: Vec2): { d: number; t: number } {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const l2 = abx * abx + aby * aby
  const t = l2 > 0 ? clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / l2, 0, 1) : 0
  const x = a.x + abx * t
  const y = a.y + aby * t
  return { d: Math.hypot(p.x - x, p.y - y), t }
}

/** Shortest signed difference between two angles. */
export const angleDiff = (a: number, b: number): number => {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}
