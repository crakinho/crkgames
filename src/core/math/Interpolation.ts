export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const smoothstep = (t: number): number => t * t * (3 - 2 * t)
export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3

/** Critically damped spring step (frame-rate independent). Returns [value, velocity]. */
export function spring(value: number, vel: number, target: number, stiffness: number, dt: number): [number, number] {
  const omega = stiffness
  const x = value - target
  const exp = Math.exp(-omega * dt)
  const temp = (vel + omega * x) * dt
  const nv = (vel - omega * temp) * exp
  const nx = target + (x + temp) * exp
  return [nx, nv]
}
