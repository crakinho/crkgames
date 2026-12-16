import type { Vec2 } from "../../types/football"

export const v2 = (x = 0, y = 0): Vec2 => ({ x, y })
export const copy = (a: Vec2): Vec2 => ({ x: a.x, y: a.y })
export const set = (out: Vec2, x: number, y: number): Vec2 => {
  out.x = x
  out.y = y
  return out
}
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s })
export const len = (a: Vec2): number => Math.hypot(a.x, a.y)
export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y)
export const dist2 = (a: Vec2, b: Vec2): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
export const norm = (a: Vec2): Vec2 => {
  const l = Math.hypot(a.x, a.y)
  return l > 1e-6 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 }
}
export const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
export const fromAngle = (r: number, l = 1): Vec2 => ({ x: Math.cos(r) * l, y: Math.sin(r) * l })
export const angleOf = (a: Vec2): number => Math.atan2(a.y, a.x)
