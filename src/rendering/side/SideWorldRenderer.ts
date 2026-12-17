import Phaser from "phaser"
import { BallFx } from "../BallFx"
import type { Player } from "../../football/entities/Player"
import type { MatchState } from "../../match/MatchState"
import type { TeamData } from "../../types/football"
import { FONT } from "../../ui/theme/Typography"
import type { Projected } from "../WorldProjection"
import { ATHLETE_UNITS, buildTeamArt, releaseUnusedArt, type AthleteArt, type PoseName } from "./CartoonAthletes"
import type { SideProjection } from "./SideProjection"
import { buildGoal, buildProps, buildStadium, propsKey } from "./SideStadium"

interface View {
  p: Player
  art: AthleteArt
  body: Phaser.GameObjects.Image
  head: Phaser.GameObjects.Image
  shadow: Phaser.GameObjects.Image
  slot: number
  /** Facing on screen: 1 = right, -1 = left (with hysteresis). */
  face: 1 | -1
  /** Continuous run phase in cycles. */
  gait: number
  touchAt: number
  pose: PoseName | ""
  headFrame: string
}

const RUN_POSES = ["run0", "run1", "run2", "run3", "run4", "run5"] as const

const DEF = new Set(["mark", "press", "cover", "intercept"])
const devPx = (v: number, rs: number): number => Math.round(v * rs) / rs

/**
 * Reborn v0.7.0: the match in a fixed 2D side view. It reads the football engine's state (players,
 * ball, animation states set by the engine) and only draws it: nothing here changes the match.
 * Same public interface as the earlier renderers (update / mark / anticipate / windup / touch /
 * strike / shotResult / players.spriteOf), so MatchScene, highlights and debug keep working.
 *
 * Per frame: positions, frame picks and the camera pan. Every picture (stadium, pitch, goals,
 * athletes' poses, heads, ball) was prepared while loading.
 */
export class SideWorldRenderer {
  private views: View[] = []
  private ball: Phaser.GameObjects.Image
  private ballShadow: Phaser.GameObjects.Image
  private marker: Phaser.GameObjects.Image
  private label: Phaser.GameObjects.BitmapText
  private actIcon: Phaser.GameObjects.Image
  private ring: Phaser.GameObjects.Graphics
  private burst: Phaser.GameObjects.Graphics
  private fx: BallFx
  private cheer: Phaser.GameObjects.Image[]
  private cheerY: number
  private readonly props: string
  private markedId = -1
  private labelUntil = 0
  private targetId = -1
  private action = ""
  private tint = 0xffffff
  private windupId = -1
  private lastNow = -1
  private camX = 0
  private camV = 0
  private tmp: Projected = { x: 0, y: 0, s: 1 }
  private tmp2: Projected = { x: 0, y: 0, s: 1 }
  readonly players = { spriteOf: (id: number) => this.views[id]?.body }
  /** Reduced motion (settings): no breathing, no crowd bounce. Set by the scene. */
  reduced = false

  private readonly gaitCyclesPerMetre: number

  constructor(private readonly scene: Phaser.Scene, readonly proj: SideProjection, state: MatchState, teams: [TeamData, TeamData], private readonly rs: number) {
    this.gaitCyclesPerMetre = proj.ppm * ATHLETE_UNITS / (proj.athletePx * 60)
    const keep = new Set<string>()
    const { cheer } = buildStadium(scene, proj, rs, teams, keep)
    this.cheer = cheer
    this.cheerY = cheer[0]?.y ?? 0
    for (const end of [0, 1] as const) {
      const g = buildGoal(scene, proj, rs, end, keep)
      // athletes nearer the camera than the middle of the goal mouth pass in front of it
      g.setDepth(proj.project(end ? 105 : 0, 34).y + 0.3)
    }
    const ballPx = Math.max(8, proj.athletePx * 0.16)
    buildProps(scene, ballPx, rs)
    this.props = propsKey(ballPx, rs)
    keep.add(this.props)
    const art = [buildTeamArt(scene, teams[0], 0, proj.athletePx, rs, keep), buildTeamArt(scene, teams[1], 1, proj.athletePx, rs, keep)]
    releaseUnusedArt(scene, keep)
    for (const p of state.players) {
      const a = art[p.side][p.slot] ?? art[p.side][0]
      const shadow = scene.add.image(0, 0, this.props, "shadow").setOrigin(0.5, 0.5)
      const body = scene.add.image(0, 0, a.bodyKey, a.bodyFrame("idle"))
      const head = scene.add.image(0, 0, a.headKey, `h${p.slot}_0`).setOrigin(0.5, 0.5)
      this.views.push({ p, art: a, body, head, shadow, slot: p.slot, face: p.side === 0 ? 1 : -1, gait: (p.id * 0.37) % 1, touchAt: -1e9, pose: "", headFrame: "" })
    }
    this.ballShadow = scene.add.image(0, 0, this.props, "bshadow").setOrigin(0.5, 0.5)
    this.ball = scene.add.image(0, 0, this.props, "ball0").setOrigin(0.5, 0.5)
    this.marker = scene.add.image(0, 0, this.props, "arrow").setOrigin(0.5, 1).setDepth(10000).setVisible(false)
    this.label = scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0.5, 1).setDepth(10001).setVisible(false)
    this.actIcon = scene.add.image(0, 0, "uirev", "ricon_pass").setOrigin(0.5, 1).setScale(0.3).setDepth(10000).setVisible(false)
    this.ring = scene.add.graphics().setDepth(-9000)
    this.burst = scene.add.graphics().setDepth(9500)
    this.fx = new BallFx(this.burst)
    // the command track's area: the pitch picture melts into the track's dark navy (screen-fixed,
    // drawn once)
    const bottom = scene.add.graphics().setScrollFactor(0).setDepth(15000)
    const fb = proj.fieldBottom
    const fade = Math.round(proj.viewH * 0.06)
    bottom.fillGradientStyle(0x102b43, 0x102b43, 0x102b43, 0x102b43, 0, 0, 1, 1).fillRect(0, fb - fade, proj.viewW, fade)
    bottom.fillStyle(0x102b43, 1).fillRect(0, fb, proj.viewW, proj.viewH - fb + 2)
    this.snapCamera(state)
  }

  // -------------------------------------------------------------------------------- interface
  mark(id: number, nowMs: number, showName: boolean, tint: number): void {
    if (id !== this.markedId && showName) this.labelUntil = nowMs + 1300
    this.markedId = id
    this.marker.setTint(tint)
  }

  touch(id: number, nowMs: number): void {
    const v = this.views[id]
    if (v) v.touchAt = nowMs
  }

  strike(state: MatchState, shot: boolean): void {
    const b = state.ball
    this.fx.flash(b.pos.x, b.pos.y, b.z, state.timeMs, shot)
  }

  shotResult(state: MatchState, outcome: string): void {
    if (outcome !== "parry" && outcome !== "post") return
    const b = state.ball
    this.fx.flash(b.pos.x, b.pos.y, b.z, state.timeMs, outcome === "post")
  }

  windup(id: number): void {
    this.windupId = id
  }

  anticipate(action: string | null, targetId: number, tint: number): void {
    this.action = action ?? ""
    this.targetId = action ? targetId : -1
    this.tint = tint
  }

  // ---------------------------------------------------------------------------------- camera
  private ballX(state: MatchState, alpha = 1): number {
    const b = state.ball
    return this.proj.project(b.prev.x + (b.pos.x - b.prev.x) * alpha, b.prev.y + (b.pos.y - b.prev.y) * alpha, 0, this.tmp).x
  }

  private camTarget(state: MatchState, alpha: number): number {
    const p = this.proj
    // the ball near the middle of the view, a little room ahead of the team with the ball
    const owner = state.ball.ownerId >= 0 ? state.player(state.ball.ownerId) : undefined
    const lead = owner ? (owner.side === 0 ? 1 : -1) * p.viewW * 0.07 : 0
    return Math.max(p.camMin, Math.min(p.camMax, this.ballX(state, alpha) - p.viewW / 2 + lead))
  }

  private snapCamera(state: MatchState): void {
    this.camX = this.camTarget(state, 1)
    this.camV = 0
    this.applyCamera()
  }

  private applyCamera(): void {
    this.proj.camX = this.camX
    this.scene.cameras.main.setScroll(devPx(this.camX, this.rs), 0)
  }

  /** Critically damped follow: no jumps, no overshoot; long trips (kick-off) glide across. */
  private follow(state: MatchState, alpha: number, dt: number): void {
    if (dt <= 0) return
    const target = this.camTarget(state, alpha)
    const w = 3.2
    const x = this.camX - target
    const a = -2 * w * this.camV - w * w * x
    this.camV += a * dt
    this.camX += this.camV * dt
    const p = this.proj
    if (this.camX < p.camMin || this.camX > p.camMax) {
      this.camX = Math.max(p.camMin, Math.min(p.camMax, this.camX))
      this.camV = 0
    }
    this.applyCamera()
  }

  // ---------------------------------------------------------------------------------- frame
  update(state: MatchState, alpha: number, realNow: number): void {
    const now = state.timeMs
    const dtS = this.lastNow < 0 ? 0 : Math.max(0, Math.min(0.1, (now - this.lastNow) / 1000))
    this.lastNow = now
    this.follow(state, alpha, dtS)
    this.updatePlayers(state, alpha, dtS, realNow)
    this.updateBall(state, alpha)
    this.updateMarkers(state, realNow)
    const goal = state.phase === "goal"
    for (const c of this.cheer) {
      if (c.visible !== goal) c.setVisible(goal)
      if (goal) c.y = this.cheerY - (this.reduced ? 0 : Math.round(Math.abs(Math.sin(realNow / 150)) * 2))
    }
  }

  private poseOf(v: View, state: MatchState, dtS: number, realNow: number): { pose: PoseName; lift: number; sy: number } {
    const p = v.p
    const now = state.timeMs
    const speed = p.speed()
    const t = now - p.animStart
    const ball = state.ball
    // facing: the run's direction, actions keep it, a standing athlete watches the ball
    const vx = p.vel.x
    if (Math.abs(vx) > 0.6) v.face = vx > 0 ? 1 : -1
    else if (speed < 0.4 && (p.anim === "idle" || p.anim === "ready" || p.anim === "guard")) {
      const dx = ball.pos.x - p.pos.x
      if (Math.abs(dx) > 1.2) v.face = dx > 0 ? 1 : -1
    }
    let lift = 0
    let sy = 1
    const anim = this.windupId === p.id && (p.anim === "idle" || p.anim === "run" || p.anim === "runBall") ? "windup" : p.anim
    switch (anim) {
      case "pass":
        return { pose: t < 90 ? "pass0" : "pass1", lift, sy }
      case "shoot":
        return { pose: t < 110 ? "shoot0" : "shoot1", lift, sy }
      case "windup":
        return { pose: "shoot0", lift, sy }
      case "header":
        lift = -Math.sin(Math.min(1, t / 420) * Math.PI) * 6
        return { pose: "header", lift, sy }
      case "dive": {
        if (now < p.animStart) return { pose: "ready", lift, sy }
        // a dive across the goal mouth: the keeper flies up and lands
        lift = -(4 + 8 * Math.sin(Math.min(1, t / 380) * Math.PI))
        v.face = p.side === 0 ? 1 : -1
        return { pose: "dive", lift, sy }
      }
      case "slide":
      case "tackle":
        return { pose: "slide", lift, sy }
      case "fall":
        return { pose: "fall", lift, sy }
      case "celebrate":
      case "throw":
        lift = this.reduced ? 0 : -Math.abs(Math.sin(realNow / 170)) * 5
        return { pose: "celebrate", lift, sy }
      case "skill":
        return { pose: "skill", lift, sy }
      case "duel":
        return { pose: "lunge", lift, sy }
      case "ready":
        return { pose: "ready", lift, sy }
      case "guard":
        return { pose: "guard", lift, sy }
      case "receive":
        if (t < 160) return { pose: "trap", lift, sy }
        break
    }
    if (now - v.touchAt >= 0 && now - v.touchAt < 150) return { pose: "trap", lift, sy }
    // Each supporting foot travels 20 pose units across two of the six frame intervals.
    // Integrate phase so a change in speed cannot move an already planted foot to another frame.
    if (speed > 0.55) {
      if (speed < 1.55) {
        const nearSupports = v.gait < 0.5
        v.gait = nearSupports ? 1 / 6 : 4 / 6
        return { pose: nearSupports ? "settleNear" : "settleFar", lift, sy }
      }
      v.gait = (v.gait + speed * dtS * this.gaitCyclesPerMetre) % 1
      return { pose: RUN_POSES[Math.floor(v.gait * RUN_POSES.length)], lift, sy }
    }
    if (p.isKeeper && Math.abs(ball.pos.x - p.pos.x) < 30 && ball.ownerId !== p.id) return { pose: "ready", lift, sy }
    if (DEF.has(p.intent) && Math.hypot(ball.pos.x - p.pos.x, ball.pos.y - p.pos.y) < 12) return { pose: "guard", lift, sy }
    if (!this.reduced) sy = 1 + 0.012 * Math.sin(realNow / 420 + p.id)
    return { pose: "idle", lift, sy }
  }

  private updatePlayers(state: MatchState, alpha: number, dtS: number, realNow: number): void {
    const pr = this.proj
    const rs = this.rs
    const left = this.camX - 80
    const right = this.camX + pr.viewW + 80
    for (const v of this.views) {
      const pl = v.p
      const x = pl.prev.x + (pl.pos.x - pl.prev.x) * alpha
      const y = pl.prev.y + (pl.pos.y - pl.prev.y) * alpha
      const g = pr.project(x, y, 0, this.tmp)
      const visible = g.x > left && g.x < right
      if (v.body.visible !== visible) {
        v.body.setVisible(visible)
        v.head.setVisible(visible)
        v.shadow.setVisible(visible)
      }
      // the pose state still advances off-screen (the run cycle stays continuous)
      const { pose, lift, sy } = this.poseOf(v, state, dtS, realNow)
      if (!visible) continue
      const k = pr.spriteScale(y)
      const sc = k / rs
      const fx = v.face
      const bx = devPx(g.x, rs)
      const by = devPx(g.y + lift * v.art.unit * k, rs)
      if (v.pose !== pose) {
        v.body.setFrame(v.art.bodyFrame(pose))
        v.pose = pose
      }
      v.body.setFlipX(fx < 0).setScale(sc, sc * sy).setPosition(bx, by).setDepth(g.y)
      // the head rides on the neck of the pose
      const h = v.art.head[pose]
      const u = v.art.unit * k
      const shout = pose === "celebrate" || pose === "shoot1" || pose === "header" ? 1 : 0
      const hf = `h${v.slot}_${shout}`
      if (v.headFrame !== hf) {
        v.head.setFrame(hf)
        v.headFrame = hf
      }
      v.head
        .setFlipX(fx < 0)
        .setScale(sc)
        .setRotation(h.rot * fx)
        .setPosition(bx + h.x * u * fx, by + h.y * u * sy)
        .setDepth(g.y + 0.1)
      v.shadow
        .setScale(sc * (pose === "slide" || pose === "dive" || pose === "fall" ? 1.5 : 1) * 0.62, sc * 0.62)
        .setPosition(devPx(g.x + 3 * k, rs), devPx(g.y, rs))
        .setDepth(g.y - 2000)
    }
  }

  private updateBall(state: MatchState, alpha: number): void {
    const p = this.proj
    const b = state.ball
    const hidden = b.state === "dead" && state.setPiece?.stage === "preparing"
    this.ball.setVisible(!hidden)
    this.ballShadow.setVisible(!hidden)
    if (hidden) {
      this.burst.clear()
      return
    }
    const x = b.prev.x + (b.pos.x - b.prev.x) * alpha
    const y = b.prev.y + (b.pos.y - b.prev.y) * alpha
    const z = b.prevZ + (b.z - b.prevZ) * alpha
    const g = p.project(x, y, 0, this.tmp)
    const q = p.project(x, y, Math.max(0, z), this.tmp2)
    const k = p.spriteScale(y)
    const frame = `ball${Math.floor(b.roll * 2.2) % 4}`
    if (this.ball.frame.name !== frame) this.ball.setFrame(frame)
    const r = this.rs
    const ballR = p.athletePx * 0.08 * k
    this.ball.setScale(k / r).setPosition(devPx(q.x, r), devPx(q.y - ballR, r)).setDepth(g.y + 0.5)
    this.fx.draw(state, (wx, wy, wz, out) => p.project(wx, wy, wz, out), g.y + 4, this.reduced)
    this.ballShadow
      .setScale((k / r) * Math.max(0.45, 1 - z * 0.12) * 0.6)
      .setAlpha(Math.max(0.3, 1 - z * 0.15))
      .setPosition(devPx(g.x + Math.min(6, z * 1.5), r), devPx(g.y, r))
      .setDepth(g.y - 2000)
  }

  private updateMarkers(state: MatchState, realNow: number): void {
    const v = this.markedId >= 0 ? this.views[this.markedId] : undefined
    const show = !!v && v.body.visible && state.phase !== "goal" && state.phase !== "finished"
    this.marker.setVisible(show)
    this.actIcon.setVisible(show && !!this.action)
    if (show && v) {
      const k = this.proj.spriteScale(v.p.pos.y)
      const top = v.body.y - this.proj.athletePx * k * 1.06
      const bob = this.reduced ? 0 : Math.round(Math.sin(realNow / 140) * 2)
      this.marker.setScale((0.62 * k) / this.rs).setPosition(v.body.x, top + bob)
      if (this.action) this.actIcon.setFrame(`ricon_${this.action}`).setTint(this.tint).setPosition(v.body.x + 16 * k, top - 2)
      const nameOn = state.timeMs < this.labelUntil
      this.label.setVisible(nameOn)
      if (nameOn) {
        if (this.label.text !== v.p.name) this.label.setText(v.p.name)
        this.label.setPosition(v.body.x, top - 16 * k + bob)
      }
    } else this.label.setVisible(false)
    this.ring.clear()
    const t = this.targetId >= 0 && state.phase === "play" ? this.views[this.targetId] : undefined
    if (t && t.body.visible) {
      const k = 0.55 + 0.25 * Math.sin(realNow / 120)
      const s = this.proj.spriteScale(t.p.pos.y) * this.proj.athletePx
      this.ring.setDepth(t.body.y - 1000)
      this.ring.lineStyle(3, this.tint, k * 0.35).strokeEllipse(t.shadow.x, t.shadow.y, s * 0.62, s * 0.2)
      this.ring.lineStyle(1.4, this.tint, k).strokeEllipse(t.shadow.x, t.shadow.y, s * 0.62, s * 0.2)
    }
  }
}
