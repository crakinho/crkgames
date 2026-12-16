import type { Lane } from "../types/commands"

/**
 * Column under a point of the Reverse Highway (logical coordinates), or null. The columns follow
 * the perspective: at each height the track spans cx ± half, half going from bottomHalf (at bottomY)
 * to hitHalf (at hitY), split in four. The surface reaches a little over the receivers (their rings)
 * and stops at bottomY, above the buttons.
 */
export function reverseLaneAt(t: { cx: number; hitY: number; bottomY: number; hitHalf: number; bottomHalf: number }, x: number, y: number): Lane | null {
  const span = t.bottomY - t.hitY
  if (span <= 0) return null
  const over = ((t.hitHalf * 2) / 4) * 0.5
  if (y < t.hitY - over || y > t.bottomY) return null
  const f = Math.min(1, (t.bottomY - y) / span)
  const half = t.bottomHalf + (t.hitHalf - t.bottomHalf) * f
  const u = (x - (t.cx - half)) / (half * 2)
  if (u < 0 || u >= 1) return null
  return Math.min(3, Math.floor(u * 4)) as Lane
}
