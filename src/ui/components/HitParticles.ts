import type Phaser from "phaser"
import { fillOval } from "../draw/Shapes"

/**
 * Pixel-art hit feedback drawn into an existing Graphics: square particles, rings, flashes and
 * crosses from a fixed pool (no allocation per frame). Each judgement has its own signature, so
 * the result reads at the target without looking at the label.
 */
interface Particle {
  alive: boolean
  x: number
  y: number
  vx: number
  vy: number
  g: number
  size: number
  color: number
  born: number
  life: number
}
interface Mark {
  alive: boolean
  kind: "ring" | "cross" | "bar" | "flash"
  x: number
  y: number
  x2: number
  r: number
  color: number
  born: number
  life: number
}

const POOL = 120
const MARKS = 16

export type HitKind = "perfect" | "great" | "good" | "miss" | "error" | "holdDone" | "holdBroken" | "chord" | "holdTick" | "special"

export class HitParticles {
  private readonly ps: Particle[] = Array.from({ length: POOL }, () => ({ alive: false, x: 0, y: 0, vx: 0, vy: 0, g: 0, size: 2, color: 0, born: 0, life: 0 }))
  private readonly marks: Mark[] = Array.from({ length: MARKS }, () => ({ alive: false, kind: "ring" as const, x: 0, y: 0, x2: 0, r: 0, color: 0, born: 0, life: 0 }))
  private seed = 1

  private rand(): number {
    // tiny LCG: visual only, keeps the simulation's random stream untouched
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  private particle(now: number, x: number, y: number, vx: number, vy: number, g: number, size: number, color: number, life: number): void {
    const p = this.ps.find((q) => !q.alive) ?? this.ps.reduce((a, b) => (a.born < b.born ? a : b))
    Object.assign(p, { alive: true, x, y, vx, vy, g, size, color, born: now, life })
  }

  private mark(now: number, kind: Mark["kind"], x: number, y: number, r: number, color: number, life: number, x2 = x): void {
    const m = this.marks.find((q) => !q.alive) ?? this.marks.reduce((a, b) => (a.born < b.born ? a : b))
    Object.assign(m, { alive: true, kind, x, y, x2, r, color, born: now, life })
  }

  /** `r`: target radius (px); `color`: lane color; `light`: lane highlight. */
  spawn(kind: HitKind, now: number, x: number, y: number, r: number, color: number, light: number, x2 = x, reduced = false): void {
    const burst = (n: number, speed: number, size: number, life: number) => {
      if (reduced) n = Math.ceil(n / 3)
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (this.rand() - 0.5) * Math.PI * 1.3
        const v = speed * (0.55 + this.rand() * 0.6)
        this.particle(now, x + (this.rand() - 0.5) * r * 0.6, y, Math.cos(a) * v, Math.sin(a) * v, 260, size, i % 3 === 0 ? 0xffffff : i % 2 ? light : color, life)
      }
    }
    switch (kind) {
      case "perfect":
        burst(12, 150, 2, 420)
        this.mark(now, "ring", x, y, r, 0xffffff, 260)
        if (!reduced) this.mark(now, "flash", x, y, r, light, 120)
        break
      case "great":
        burst(7, 115, 2, 340)
        this.mark(now, "ring", x, y, r * 0.85, light, 220)
        break
      case "good":
        burst(4, 80, 2, 260)
        break
      case "miss":
        // a grey puff that drops: on the button, but late or early
        for (let i = 0; i < (reduced ? 2 : 5); i++) this.particle(now, x + (this.rand() - 0.5) * r, y - this.rand() * 4, (this.rand() - 0.5) * 30, 20 + this.rand() * 30, 120, 2, 0x8a93a8, 380)
        break
      case "error":
        this.mark(now, "cross", x, y, r * 0.55, 0xff3b4f, 300)
        break
      case "holdDone":
        // sparks rising from the target along the finished tail
        for (let i = 0; i < (reduced ? 3 : 9); i++) this.particle(now, x + (this.rand() - 0.5) * r * 0.8, y, (this.rand() - 0.5) * 20, -(90 + this.rand() * 120), -40, 2, i % 2 ? 0xffffff : light, 480)
        this.mark(now, "ring", x, y, r * 1.1, light, 300)
        break
      case "holdBroken":
        for (let i = 0; i < (reduced ? 2 : 4); i++) this.particle(now, x + (this.rand() - 0.5) * r, y - 6, (this.rand() - 0.5) * 40, 30, 200, 2, 0x5a6378, 300)
        break
      case "holdTick":
        // a held column ticks with the beat: two small sparks rise from the target
        for (let i = 0; i < (reduced ? 1 : 3); i++) this.particle(now, x + (this.rand() - 0.5) * r * 0.7, y - 2, (this.rand() - 0.5) * 18, -(50 + this.rand() * 50), 0, 2, i ? light : 0xffffff, 300)
        break
      case "special":
        // gold burst and a wide ring: the special meter got a big charge
        burst(14, 170, 2, 520)
        this.mark(now, "ring", x, y, r * 1.35, color, 380)
        if (!reduced) this.mark(now, "flash", x, y, r * 1.2, light, 160)
        break
      case "chord":
        this.mark(now, "bar", x, y, r * 0.35, 0xffffff, 240, x2)
        burst(6, 120, 2, 360)
        break
    }
  }

  /** Simulates and draws; the caller clears `g` each frame. */
  draw(g: Phaser.GameObjects.Graphics, now: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000)
    for (const p of this.ps) {
      if (!p.alive) continue
      const age = now - p.born
      if (age >= p.life) {
        p.alive = false
        continue
      }
      p.vy += p.g * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      const k = 1 - age / p.life
      g.fillStyle(p.color, Math.min(1, k * 1.4)).fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size)
    }
    for (const m of this.marks) {
      if (!m.alive) continue
      const age = now - m.born
      if (age >= m.life) {
        m.alive = false
        continue
      }
      const t = age / m.life
      const a = 1 - t
      if (m.kind === "ring") {
        const rr = m.r * (1 + t * 0.7)
        g.lineStyle(2, m.color, a)
        g.strokeEllipse(m.x, m.y, rr * 2, rr * 1.28, 18)
      } else if (m.kind === "flash") {
        fillOval(g.fillStyle(m.color, a * 0.55), m.x, m.y, m.r * 2.2, m.r * 1.4)
      } else if (m.kind === "cross") {
        const s = m.r * (1 + t * 0.2)
        g.lineStyle(3, m.color, a)
        g.lineBetween(m.x - s, m.y - s * 0.7, m.x + s, m.y + s * 0.7)
        g.lineBetween(m.x - s, m.y + s * 0.7, m.x + s, m.y - s * 0.7)
      } else if (m.kind === "bar") {
        g.fillStyle(m.color, a * 0.8).fillRect(Math.min(m.x, m.x2), m.y - m.r / 2, Math.abs(m.x2 - m.x), m.r)
      }
    }
  }

  clear(): void {
    for (const p of this.ps) p.alive = false
    for (const m of this.marks) m.alive = false
  }
}
