import Phaser from "phaser"
import { RS } from "../app/RenderScale"
import type { MatchState } from "../match/MatchState"
import type { Projected, WorldProjection } from "./WorldProjection"

/** Ball sprite (rolling frames, height) and its shadow on the grass. */
export class BallRenderer {
  private ball: Phaser.GameObjects.Image
  private shadow: Phaser.GameObjects.Image
  private tmp: Projected = { x: 0, y: 0, s: 1 }
  private tmp2: Projected = { x: 0, y: 0, s: 1 }

  constructor(scene: Phaser.Scene, private readonly proj: WorldProjection) {
    this.shadow = scene.add.image(0, 0, "ui", "shadow_ball").setOrigin(0.5, 0.5)
    this.ball = scene.add.image(0, 0, "ui", "ball_0").setOrigin(0.5, 0.85)
  }

  update(state: MatchState, alpha: number): void {
    const b = state.ball
    const hidden = b.state === "dead" && state.setPiece?.stage === "preparing"
    this.ball.setVisible(!hidden)
    this.shadow.setVisible(!hidden)
    if (hidden) return
    const x = b.prev.x + (b.pos.x - b.prev.x) * alpha
    const y = b.prev.y + (b.pos.y - b.prev.y) * alpha
    const z = b.prevZ + (b.z - b.prevZ) * alpha
    const g = this.proj.project(x, y, 0, this.tmp)
    const p = this.proj.project(x, y, z, this.tmp2)
    const frame = `ball_${Math.floor(b.roll * 2.2) % 4}`
    if (this.ball.frame.name !== frame) this.ball.setFrame(frame)
    this.ball.setPosition(Math.round(p.x * RS) / RS, Math.round(p.y * RS) / RS)
    // above ground the ball draws in front of players at the same depth
    this.ball.setDepth(g.y + 0.5 + (z > 0.3 ? 2 : 0))
    this.shadow.setPosition(Math.round(g.x * RS) / RS, Math.round(g.y * RS) / RS)
    this.shadow.setDepth(g.y - 999)
    this.shadow.setScale(Math.max(0.5, 1 - z * 0.12))
    // contact shadow: dark on the ground, fainter as the ball rises (height stays the simulation's)
    this.shadow.setAlpha(Math.max(0.35, 1 - z * 0.15))
  }
}
