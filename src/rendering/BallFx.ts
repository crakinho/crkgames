import type Phaser from "phaser"
import type { MatchState } from "../match/MatchState"
import type { Projected } from "./WorldProjection"

type Project = (x: number, y: number, z: number, out: Projected) => Projected

/**
 * Ball presentation effects (Visual v0.3), shared by both renderers. Render-only, on match time:
 * - strike flash fixed at the real contact point in world coordinates (it does not travel with the
 *   ball), bigger for a shot; also used for a keeper parry and the post;
 * - a short trail (3 samples, ~100 ms) only behind fast shots — never on an ordinary pass.
 */
export class BallFx {
  private at = { x: 0, y: 0, z: 0 }
  private t0 = -1e9
  private big = false
  private trail: { x: number; y: number; z: number; t: number }[] = []
  private lastSample = -1e9
  private tmp: Projected = { x: 0, y: 0, s: 1 }

  constructor(private readonly g: Phaser.GameObjects.Graphics) {}

  /** Flash at a world point (the ball when the contact happens). */
  flash(x: number, y: number, z: number, nowMs: number, big: boolean): void {
    this.at = { x, y, z }
    this.t0 = nowMs
    this.big = big
  }

  draw(state: MatchState, project: Project, depth: number, reduced: boolean): void {
    const g = this.g
    g.clear()
    if (reduced) return
    const now = state.timeMs
    const b = state.ball
    // trail: fast shots only (ball in a shot flight above ~17 m/s), 3 samples ~40 ms apart
    const fast = b.flight?.kind === "shot" && b.ownerId < 0 && Math.hypot(b.vx, b.vy) > 17
    if (fast && now - this.lastSample >= 40) {
      this.trail.unshift({ x: b.pos.x, y: b.pos.y, z: b.z, t: now })
      this.trail.length = Math.min(this.trail.length, 3)
      this.lastSample = now
    }
    if (!fast) this.trail.length = 0
    g.setDepth(depth)
    this.trail.forEach((s, i) => {
      const age = now - s.t
      if (age > 120) return
      const q = project(s.x, s.y, s.z, this.tmp)
      const r = Math.max(1, 2.2 * q.s * (1 - i * 0.25))
      g.fillStyle(0xfff2dc, 0.35 * (1 - age / 120) * (1 - i * 0.25)).fillCircle(q.x, q.y - 2 * q.s, r)
    })
    const st = now - this.t0
    if (st >= 0 && st < 140) {
      const q = project(this.at.x, this.at.y, this.at.z, this.tmp)
      const k = Math.max(0.6, q.s)
      const t = st / 140
      const r0 = (this.big ? 5 : 3) * k
      const r1 = r0 + (this.big ? 9 : 5) * k * t
      g.lineStyle(Math.max(1, Math.round(k)), 0xfff2dc, 1 - t)
      for (let n = 0; n < 6; n++) {
        const a = (n / 6) * Math.PI * 2 + 0.3
        g.lineBetween(q.x + Math.cos(a) * r0, q.y - 2 * k + Math.sin(a) * r0 * 0.7, q.x + Math.cos(a) * r1, q.y - 2 * k + Math.sin(a) * r1 * 0.7)
      }
    }
  }
}
