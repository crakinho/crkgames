import Phaser from "phaser"
import type { MatchState } from "../match/MatchState"
import type { TeamData } from "../types/football"
import { BallRenderer } from "./BallRenderer"
import { BallFx } from "./BallFx"
import { buildPitchTexture } from "./FieldRenderer"
import { PlayerRenderer } from "./PlayerRenderer"
import { buildStadium, type StadiumParts } from "./StadiumRenderer"
import type { WorldProjection } from "./WorldProjection"
import { FONT } from "../ui/theme/Typography"

/**
 * Everything drawn in world space. Reads MatchState only; depth = ground position on screen,
 * so nearer objects (larger y) always draw over farther ones.
 */
export class WorldRenderer {
  readonly players: PlayerRenderer
  readonly ball: BallRenderer
  readonly stadium: StadiumParts
  private marker: Phaser.GameObjects.Image
  private label: Phaser.GameObjects.BitmapText
  private markedId = -1
  private labelUntil = 0
  /** Action icon over the actor and a ring under the target of the imminent note. */
  private actIcon: Phaser.GameObjects.Image
  private ring: Phaser.GameObjects.Graphics
  private targetId = -1
  private action = ""
  private tint = 0xffffff

  constructor(private readonly scene: Phaser.Scene, proj: WorldProjection, state: MatchState, teams: [TeamData, TeamData], hd = false) {
    const pitch = buildPitchTexture(scene, proj)
    // arcade skin: a multiply tint pushes the pastel grass toward the saturated Reverse Highway green
    const pitchImg = scene.add.image(0, 0, pitch).setOrigin(0, 0).setDepth(-5000)
    if (hd) pitchImg.setTint(0xb8f0a0)
    this.stadium = buildStadium(scene, proj)
    this.players = new PlayerRenderer(scene, proj, state, teams, hd)
    this.ball = new BallRenderer(scene, proj)
    this.marker = scene.add.image(0, 0, "ui", "marker_arrow").setOrigin(0.5, 1).setDepth(10000).setVisible(false)
    this.label = scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0.5, 1).setDepth(10001).setVisible(false)
    this.actIcon = scene.add.image(0, 0, "ui2", "ic9_pass").setOrigin(0.5, 1).setDepth(10000).setVisible(false)
    this.ring = scene.add.graphics().setDepth(-4000)
    this.fxG = scene.add.graphics()
    this.fx = new BallFx(this.fxG)
    this.proj = proj
  }

  private readonly proj: WorldProjection

  /** Reduced motion (settings): no squash, lean, flash or trail. Set by the scene. */
  set reduced(r: boolean) {
    this.players.reduced = r
    this.fxReduced = r
  }

  private fxReduced = false
  private fx: BallFx
  private fxG: Phaser.GameObjects.Graphics

  /** Ball control (render-only): reception cushion on the receiver. */
  touch(id: number, nowMs: number): void {
    this.players.touch(id, nowMs)
  }

  /** Ball strike (render-only): flash fixed at the real contact point. */
  strike(state: MatchState, shot: boolean): void {
    const b = state.ball
    this.fx.flash(b.pos.x, b.pos.y, b.z, state.timeMs, shot)
  }

  /** Shot result (render-only): a parry or the post flashes where the ball is. */
  shotResult(state: MatchState, outcome: string): void {
    if (outcome !== "parry" && outcome !== "post") return
    const b = state.ball
    this.fx.flash(b.pos.x, b.pos.y, b.z, state.timeMs, outcome === "post")
  }

  /** Imminent action only: icon over the actor, ring at the receiver / opponent concerned. */
  /** Render-only wind-up pose for the athlete about to strike. */
  windup(id: number): void {
    this.players.windupId = id
  }

  anticipate(action: string | null, targetId: number, tint: number): void {
    this.action = action ?? ""
    this.targetId = action ? targetId : -1
    this.tint = tint
  }

  /** Highlights the athlete involved in the next command; shows the name for a moment. */
  mark(id: number, nowMs: number, showName: boolean, tint: number): void {
    if (id !== this.markedId && showName) this.labelUntil = nowMs + 1300
    this.markedId = id
    this.marker.setTint(tint)
  }

  update(state: MatchState, alpha: number, realNow: number): void {
    const view = this.scene.cameras.main.worldView
    this.players.update(state, alpha, view)
    this.ball.update(state, alpha)
    const bp = this.proj.project(state.ball.pos.x, state.ball.pos.y, 0)
    this.fx.draw(state, (x, y, z, out) => this.proj.project(x, y, z, out), bp.y + 4, this.fxReduced)
    const excitement = Math.abs(state.momentum - 50) / 50
    this.stadium.setExcitement(state.phase === "goal" ? 1 : excitement * 0.8, realNow)
    const sp = this.markedId >= 0 ? this.players.spriteOf(this.markedId) : undefined
    const show = !!sp && sp.visible && state.phase !== "goal" && state.phase !== "finished"
    this.marker.setVisible(show)
    if (show && sp) {
      const bob = Math.round(Math.sin(realNow / 140))
      this.marker.setPosition(sp.x, sp.y - 26 + bob)
      const p = state.player(this.markedId)!
      const nameOn = state.timeMs < this.labelUntil
      this.label.setVisible(nameOn)
      if (nameOn) {
        if (this.label.text !== p.name) this.label.setText(p.name)
        this.label.setPosition(sp.x, sp.y - 30)
      }
    } else this.label.setVisible(false)
    this.actIcon.setVisible(show && !!this.action)
    if (show && sp && this.action) {
      this.actIcon.setFrame(`ic9_${this.action}`).setTint(this.tint)
      this.actIcon.setPosition(sp.x + 9, sp.y - 24)
    }
    this.ring.clear()
    const tsp = this.targetId >= 0 && state.phase === "play" ? this.players.spriteOf(this.targetId) : undefined
    if (tsp && tsp.visible) {
      const k = 0.55 + 0.25 * Math.sin(realNow / 120)
      this.ring.lineStyle(1, this.tint, k)
      this.ring.strokeEllipse(tsp.x, tsp.y, 16, 6)
    }
  }
}
