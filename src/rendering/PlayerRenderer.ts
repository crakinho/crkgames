import Phaser from "phaser"
import { newMotion, presentAthlete, type AthleteMotion } from "../animation/AthletePresenter"
import type { Player } from "../football/entities/Player"
import type { MatchState } from "../match/MatchState"
import type { TeamData } from "../types/football"
import { buildPlayerTexture } from "./SpriteFactory"
import { REVERSE } from "../config/reverse.config"
import { RS } from "../app/RenderScale"
import type { Projected, WorldProjection } from "./WorldProjection"

interface View {
  p: Player
  sprite: Phaser.GameObjects.Sprite
  shadow: Phaser.GameObjects.Image
  /** Presentation state (locomotion, facing, contact, keeper): AthletePresenter. */
  m: AthleteMotion
}

/** One sprite + shadow per athlete, created once and updated every frame (never recreated). */
export class PlayerRenderer {
  private views: View[] = []
  private tmp: Projected = { x: 0, y: 0, s: 1 }
  private tmp2: Projected = { x: 0, y: 0, s: 1 }

  /** Reverse Highway in landscape: the big 2x athletes (arcade kits), shown smaller to fit the wide view. */
  private readonly art: number

  constructor(scene: Phaser.Scene, private readonly proj: WorldProjection, state: MatchState, teams: [TeamData, TeamData], hd = false) {
    this.art = hd ? REVERSE.landscapeArtScale : 1
    for (const p of state.players) {
      const key = buildPlayerTexture(scene, teams[p.side], p.slot, hd)
      const sprite = scene.add.sprite(0, 0, key, "side_idle").setOrigin(0.5, hd ? REVERSE.feetRow / REVERSE.spritePx : 25 / 26)
      const shadow = scene.add.image(0, 0, "ui", "shadow_player").setOrigin(0.5, 0.5)
      this.views.push({ p, sprite, shadow, m: newMotion(p) })
    }
  }

  reduced = false

  /** Ball control (render-only): reception cushion. */
  touch(id: number, nowMs: number): void {
    const v = this.views[id]
    if (v) v.m.touchAt = nowMs
  }

  /** Athlete about to strike a shot / pass (render-only wind-up pose), -1 = none. */
  windupId = -1
  private lastNow = -1
  private dtS = 0

  update(state: MatchState, alpha: number, view: Phaser.Geom.Rectangle): void {
    const now = state.timeMs
    // match time, so the run cycle freezes on pause
    this.dtS = this.lastNow < 0 ? 0 : Math.max(0, Math.min(0.1, (now - this.lastNow) / 1000))
    this.lastNow = now
    for (const v of this.views) {
      const p = v.p
      const x = p.prev.x + (p.pos.x - p.prev.x) * alpha
      const y = p.prev.y + (p.pos.y - p.prev.y) * alpha
      const pr = this.proj.project(x, y, 0, this.tmp)
      // v0.4: device-pixel snap (1/RS) instead of the logical pixel: half the step while moving
      const sx = Math.round(pr.x * RS) / RS
      const sy = Math.round(pr.y * RS) / RS
      const visible = sx > view.x - 30 && sx < view.right + 30 && sy > view.y - 10 && sy < view.bottom + 40
      v.sprite.setVisible(visible)
      v.shadow.setVisible(visible)
      if (!visible) continue
      const ahead = this.proj.project(x + Math.cos(p.facing), y + Math.sin(p.facing), 0, this.tmp2)
      const screenFacing = Math.atan2(ahead.y - pr.y, ahead.x - pr.x)
      const b = state.ball
      const bp = this.proj.project(b.pos.x, b.pos.y, 0, this.tmp2)
      const toBall = Math.atan2(bp.y - pr.y, bp.x - pr.x)
      const vx = this.proj.project(x + p.vel.x * 0.1, y + p.vel.y * 0.1, 0, this.tmp2).x - pr.x
      const f = presentAthlete(v.m, p, {
        now,
        dtS: this.dtS,
        screenFacing,
        toBall,
        ballDistM: Math.hypot(b.pos.x - x, b.pos.y - y),
        screenVx: vx,
        windup: this.windupId === p.id,
        owner: b.ownerId === p.id,
        reduced: this.reduced,
      })
      if (v.sprite.frame.name !== f.frame) v.sprite.setFrame(f.frame)
      v.sprite.setFlipX(f.flipX)
      const k = this.proj.spriteScale(x, y)
      // classic sprites are half the size of the big ones: half the lift in sprite pixels
      const lift = f.lift * (this.art === 1 ? 0.5 : 1) * k
      v.sprite.setScale(k * this.art * f.sx, k * this.art * f.sy).setRotation(f.rot)
      v.shadow.setScale(k)
      v.sprite.setPosition(sx, sy + lift)
      v.sprite.setDepth(pr.y)
      v.shadow.setPosition(sx, sy)
      v.shadow.setDepth(pr.y - 1000)
    }
  }

  spriteOf(id: number): Phaser.GameObjects.Sprite | undefined {
    return this.views[id]?.sprite
  }

  destroy(): void {
    for (const v of this.views) {
      v.sprite.destroy()
      v.shadow.destroy()
    }
    this.views = []
  }
}
