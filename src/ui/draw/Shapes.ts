import type Phaser from "phaser"

/**
 * Curved and convex shapes as plain triangles. Phaser re-triangulates every path (fillPoints,
 * fillCircle, fillRoundedRect, fillEllipse) on every frame it renders a Graphics; triangles skip that.
 */
const FAN = Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2), Math.sin((i / 16) * Math.PI * 2)])

export function fillOval(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
  const rx = w / 2, ry = h / 2
  for (let i = 0; i < 16; i++) g.fillTriangle(x, y, x + FAN[i][0] * rx, y + FAN[i][1] * ry, x + FAN[i + 1][0] * rx, y + FAN[i + 1][1] * ry)
  return g
}

/** Trapezoid between two horizontal spans: (ax ± wa, ay) and (bx ± wb, by). */
export function fillTrap(g: Phaser.GameObjects.Graphics, ax: number, ay: number, wa: number, bx: number, by: number, wb: number): Phaser.GameObjects.Graphics {
  g.fillTriangle(ax - wa, ay, ax + wa, ay, bx + wb, by)
  g.fillTriangle(ax - wa, ay, bx + wb, by, bx - wb, by)
  return g
}

/** Horizontal pill (rounded rectangle with radius h/2). */
export function fillPill(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
  const r = Math.min(h / 2, w / 2)
  g.fillRect(x + r, y, w - 2 * r, h)
  // half fans at both ends
  for (let i = 4; i < 12; i++) g.fillTriangle(x + r, y + r, x + r + FAN[i][0] * r, y + r + FAN[i][1] * r, x + r + FAN[i + 1][0] * r, y + r + FAN[i + 1][1] * r)
  for (let i = 12; i < 20; i++) {
    const a = FAN[i % 16], b = FAN[(i + 1) % 16]
    g.fillTriangle(x + w - r, y + r, x + w - r + a[0] * r, y + r + a[1] * r, x + w - r + b[0] * r, y + r + b[1] * r)
  }
  return g
}

/** Convex polygon from a flat [x0, y0, x1, y1, ...] list (triangle fan from the first point). */
export function fillConvex(g: Phaser.GameObjects.Graphics, v: number[]): Phaser.GameObjects.Graphics {
  for (let i = 2; i + 3 < v.length; i += 2) g.fillTriangle(v[0], v[1], v[i], v[i + 1], v[i + 2], v[i + 3])
  return g
}
