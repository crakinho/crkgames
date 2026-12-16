import Phaser from "phaser"
import { newMotion, presentAthlete, type AthleteMotion } from "../../animation/AthletePresenter"
import { BallFx } from "../BallFx"
import { FIELD, HALF_W } from "../../config/field.config"
import { REVERSE } from "../../config/reverse.config"
import { RS } from "../../app/RenderScale"
import type { Player } from "../../football/entities/Player"
import type { MatchState } from "../../match/MatchState"
import type { TeamData } from "../../types/football"
import { buildPlayerTexture } from "../SpriteFactory"
import type { Projected } from "../WorldProjection"
import type { ChaseProjection } from "./ChaseProjection"
import { crowdTexture, STAND_TILE_HEIGHT, STAND_TILE_WIDTH } from "./CrowdTexture"
import { FONT } from "../../ui/theme/Typography"

/**
 * Late-afternoon palette (Visual Engine v0.1): mown stripes near the camera, a deeper green far
 * away (the low sun is behind the far stand), warm white lines.
 */
const GRASS = [0x78a347, 0x67923f]
const GRASS_FAR = [0x4b7238, 0x426632]
const APRON = [0x5c8439, 0x537a34]
const TRACK = 0x3b5a2f
const LINE = 0xfff2dc
/** Ad boards: [board, lettering] pairs in the game's own colors (lettering reads as blocks from afar). */
const ADS: [number, number][] = [[0x101a35, 0xffd029], [0xfff2dc, 0x101a35], [0xffd029, 0x101a35], [0xc8432b, 0xfff2dc], [0x1f3b73, 0xfff2dc]]
/** Mix of two colors (t = 0: a, 1: b). */
const mixC = (a: number, b: number, t: number): number => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}
const STRIPE = 5.25
/** Arcade goal: drawn bigger than the real frame (see REVERSE.goalScale). */
const GOAL_HALF = 3.66 * REVERSE.goalScale
const GOAL_H = 2.44 * REVERSE.goalScale
const GOAL_DEPTH = 2.2
const ART = REVERSE.artScale

interface View {
  p: Player
  sprite: Phaser.GameObjects.Sprite
  shadow: Phaser.GameObjects.Image
  /** Shirt number on the back (two pixel digits). */
  digits: Phaser.GameObjects.Image[]
  /** Presentation state (locomotion, facing, contact, keeper), shared logic in AthletePresenter. */
  m: AthleteMotion
}

/**
 * Full-screen pitch for the Reverse Highway, drawn every frame from the camera-relative
 * projection: mown stripes, markings, boards, the stands behind a goal and both goals.
 * The whole 105 × 68 m field exists; only what the camera sees is drawn. Same public
 * interface as WorldRenderer (update / mark / anticipate / players.spriteOf).
 */
/** v0.4: a screen coordinate snapped to the device pixel (the canvas renders at RS x the layout). */
const devPx = (v: number): number => Math.round(v * RS) / RS

export class ChaseWorldRenderer {
  private g: Phaser.GameObjects.Graphics
  private readonly landscape: boolean
  private grain: Phaser.GameObjects.TileSprite
  /** The crowd behind the far goal: a static strip repeated across the whole width (no frame swaps). */
  private stand: Phaser.GameObjects.TileSprite
  /** Game logo on a banner over the first rows behind the far goal. */
  private banner: Phaser.GameObjects.Image
  private bannerBack: Phaser.GameObjects.Graphics
  private sky: Phaser.GameObjects.Graphics
  private goals: Phaser.GameObjects.Graphics[] = []
  private views: View[] = []
  private ball: Phaser.GameObjects.Image
  private ballShadow: Phaser.GameObjects.Image
  private marker: Phaser.GameObjects.Image
  private label: Phaser.GameObjects.BitmapText
  private actIcon: Phaser.GameObjects.Image
  private ring: Phaser.GameObjects.Graphics
  private markedId = -1
  private labelUntil = 0
  private targetId = -1
  private action = ""
  private tint = 0xffffff
  private tmp: Projected = { x: 0, y: 0, s: 1 }
  private tmp2: Projected = { x: 0, y: 0, s: 1 }
  private tmp3: Projected = { x: 0, y: 0, s: 1 }
  readonly players = { spriteOf: (id: number) => this.views[id]?.sprite }

  constructor(scene: Phaser.Scene, private readonly proj: ChaseProjection, state: MatchState, teams: [TeamData, TeamData]) {
    this.landscape = proj.width >= proj.height
    this.g = scene.add.graphics().setDepth(-10000)
    this.grain = scene.add.tileSprite(0, 0, proj.width, proj.height, "grass_blades").setOrigin(0, 0).setDepth(-9999).setAlpha(this.landscape ? 0.28 : 0.5)
    this.sky = scene.add.graphics().setDepth(-9600)
    const crowd = this.landscape ? crowdTexture(scene) : "stand_tile"
    for (const k of ["stand_a", "stand_b", crowd, "uirev"]) scene.textures.get(k).setFilter(RS === 2 && k !== "uirev" ? Phaser.Textures.FilterMode.NEAREST : Phaser.Textures.FilterMode.LINEAR)
    this.stand = scene.add.tileSprite(0, 0, 16, 16, crowd).setOrigin(0, 1).setDepth(-9500).setVisible(false)
    this.bannerBack = scene.add.graphics().setDepth(-9490)
    this.banner = scene.add.image(0, 0, "logo").setOrigin(0.5, 1).setDepth(-9480).setVisible(false)
    for (let i = 0; i < 2; i++) this.goals.push(scene.add.graphics())
    for (const p of state.players) {
      const key = buildPlayerTexture(scene, teams[p.side], p.slot, true)
      scene.textures.get(key).setFilter(RS === 2 ? Phaser.Textures.FilterMode.NEAREST : Phaser.Textures.FilterMode.LINEAR)
      const sprite = scene.add.sprite(0, 0, key, "side_idle").setOrigin(0.5, REVERSE.feetRow / REVERSE.spritePx)
      const shadow = scene.add.image(0, 0, "ui", "shadow_player").setOrigin(0.5, 0.5)
      const digits = String(p.data.number).split("").map((d) => scene.add.image(0, 0, "uirev", `rnum_${d}`).setOrigin(0.5, 0.5).setVisible(false))
      shadow.setAlpha(0.85)
      this.views.push({ p, sprite, shadow, digits, m: newMotion(p) })
    }
    this.ballShadow = scene.add.image(0, 0, "ui", "shadow_ball").setOrigin(0.5, 0.5)
    this.ball = scene.add.image(0, 0, "ui", "ball_0").setOrigin(0.5, 0.85)
    this.marker = scene.add.image(0, 0, "ui", "marker_arrow").setOrigin(0.5, 1).setDepth(10000).setVisible(false)
    this.label = scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0.5, 1).setDepth(10001).setVisible(false)
    this.actIcon = scene.add.image(0, 0, "uirev", "ricon_pass").setOrigin(0.5, 1).setScale(0.3).setDepth(10000).setVisible(false)
    this.ring = scene.add.graphics().setDepth(-9000)
    this.burst = scene.add.graphics()
    this.fx = new BallFx(this.burst)
    // warm low sun from the left, a cool shade on the right: one static wash drawn once, over the
    // pitch and the stand, under the athletes, the ball and the HUD (no per-frame cost, no blur)
    this.light = scene.add.graphics().setDepth(-9300)
    const W = proj.width
    const H = proj.height
    this.light.fillGradientStyle(0xffb35c, 0xffb35c, 0xffb35c, 0xffb35c, 0.16, 0, 0.1, 0).fillRect(0, 0, W * 0.55, H)
    this.light.fillGradientStyle(0x1b2550, 0x1b2550, 0x1b2550, 0x1b2550, 0, 0.14, 0, 0.1).fillRect(W * 0.45, 0, W * 0.55, H)
    this.flags = scene.add.graphics().setDepth(-9470)
    this.flagColors = teams.flatMap(t => [t.kit.shirt, t.kit.trim].map(hex => {
      const color = Number("0x" + hex.slice(1))
      return this.landscape ? mixC(color, 0x647185, 0.63) : color
    }))
    this.stand.setTint(this.landscape ? 0xf4e7db : 0xffe2c4)
  }

  private burst: Phaser.GameObjects.Graphics
  private light: Phaser.GameObjects.Graphics
  private flags: Phaser.GameObjects.Graphics
  private flagColors: number[]

  mark(id: number, nowMs: number, showName: boolean, tint: number): void {
    if (id !== this.markedId && showName) this.labelUntil = nowMs + 1300
    this.markedId = id
    this.marker.setTint(tint)
  }

  /** Ball control (render-only): a short knee bend on the receiver. */
  touch(id: number, nowMs: number): void {
    const v = this.views[id]
    if (v) v.m.touchAt = nowMs
  }

  /** Ball strike (render-only): a short burst fixed where the ball is now (the contact point). */
  strike(state: MatchState, shot: boolean): void {
    const b = state.ball
    this.fx.flash(b.pos.x, b.pos.y, b.z, state.timeMs, shot)
  }

  /** Shot result (render-only, from SHOT_RESOLVED): a parry or the post flashes where the ball is. */
  shotResult(state: MatchState, outcome: string): void {
    if (outcome !== "parry" && outcome !== "post") return
    const b = state.ball
    this.fx.flash(b.pos.x, b.pos.y, b.z, state.timeMs, outcome === "post")
  }

  private fx!: BallFx

  /** Render-only wind-up pose for the athlete about to strike. */
  windup(id: number): void {
    this.windupId = id
  }

  anticipate(action: string | null, targetId: number, tint: number): void {
    this.action = action ?? ""
    this.targetId = action ? targetId : -1
    this.tint = tint
  }

  /** Reduced motion (settings): flags still, no crowd jump. Set by the scene. */
  reduced = false
  /** Real time for the flags' sway and the crowd's jump (presentation only). */
  private waveT = 0
  /** The crowd jumps in groups after a goal (whole stand strip, a couple of pixels). */
  private jump = 0

  update(state: MatchState, alpha: number, realNow: number): void {
    this.waveT = this.reduced ? 0 : realNow
    this.jump = state.phase === "goal" && !this.reduced ? Math.round(Math.abs(Math.sin(realNow / (this.landscape ? 170 : 110))) * (this.landscape ? 2 : 3)) : 0
    // Projection dimensions are immutable. Keep animated stands and actors live.
    const { camX, camY } = this.proj
    const moved = camX !== this.pitchX || camY !== this.pitchY
    if (moved) {
      this.pitchX = camX
      this.pitchY = camY
      this.drawPitch()
      this.drawGoal(this.goals[0], FIELD.length, 1)
      this.drawGoal(this.goals[1], 0, -1)
    }
    this.drawStands(moved)
    this.updatePlayers(state, alpha)
    this.updateBall(state, alpha)
    this.updateMarkers(state, realNow)
  }

  // ------------------------------------------------------------------ pitch
  private pitchX = NaN
  private pitchY = NaN
  // Phaser Graphics.fillPoints copies coordinates to its command buffer synchronously.
  private readonly corners: Projected[] = Array.from({ length: 4 }, () => ({ x: 0, y: 0, s: 0 }))
  private readonly polygon = this.corners as unknown as Phaser.Math.Vector2[]

  private quad(x1: number, y1: number, x2: number, y2: number, color: number, alpha = 1): void {
    const p = this.proj
    p.project(x1, y1, 0, this.corners[0])
    p.project(x1, y2, 0, this.corners[1])
    p.project(x2, y2, 0, this.corners[2])
    p.project(x2, y1, 0, this.corners[3])
    this.g.fillStyle(color, alpha).fillPoints(this.polygon, true)
  }

  private line(x1: number, y1: number, x2: number, y2: number): void {
    const p = this.proj
    const near = p.camX + 4
    if (x1 < near && x2 < near) return
    if (x1 < near) {
      const t = (near - x1) / (x2 - x1)
      y1 += (y2 - y1) * t
      x1 = near
    } else if (x2 < near) {
      const t = (near - x2) / (x1 - x2)
      y2 += (y1 - y2) * t
      x2 = near
    }
    const a = p.project(x1, y1, 0, this.tmp)
    const b = p.project(x2, y2, 0, this.tmp2)
    const s = Math.max(a.s, b.s)
    // v0.4: never thinner than two device pixels (hairlines crawl and flicker while the camera
    // moves); far lines fade instead of thinning. Few distinct styles: the batch stays intact
    const w = s > 1.05 ? 2 : 1
    const al = s > 0.55 ? 0.88 : s > 0.3 ? 0.62 : 0.42
    if (w * 10 + al !== this.lineW) {
      this.g.lineStyle(w, LINE, al)
      this.lineW = w * 10 + al
    }
    this.g.lineBetween(a.x, a.y, b.x, b.y)
  }

  /** Width of the last line style set on the pitch graphics (-1 = none). */
  private lineW = -1

  private arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 28): void {
    // as many segments as the arc's size on screen needs (a far circle is a few pixels wide)
    if (this.proj.dz(cx) < 1 - r) return
    const sp = this.proj.project(cx, cy, 0, this.tmp)
    const px0 = r * sp.s * REVERSE.pxPerMeterAtHit * Math.abs(a1 - a0)
    n = Math.max(6, Math.min(n, Math.round(px0 / 5)))
    let px = cx + Math.cos(a0) * r
    let py = cy + Math.sin(a0) * r
    for (let i = 1; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r
      this.line(px, py, x, y)
      px = x
      py = y
    }
  }

  private drawPitch(): void {
    const p = this.proj
    const g = this.g
    g.clear()
    this.lineW = -1
    const [x0, x1] = p.visibleX()
    const lo = Math.max(-12, Math.floor(x0 / STRIPE) * STRIPE)
    const hi = Math.min(FIELD.length + 12, x1 + 1)
    // ground beyond the apron, then grass with mown stripes and the apron as side strips
    // (no full-screen fill and no layer painted over another: overdraw kept to one)
    const xa0 = Math.max(lo, x0 - 1)
    this.quad(xa0, -40, hi, -4, TRACK, 1)
    this.quad(xa0, FIELD.width + 4, hi, FIELD.width + 40, TRACK, 1)
    for (let x = lo; x < hi; x += STRIPE) {
      const k = Math.floor((x + 100 * STRIPE) / STRIPE) % 2
      const xa = Math.max(x, x0 - 1)
      const xb = Math.min(x + STRIPE, hi)
      if (xb <= xa) continue
      const inside = x >= 0 && x < FIELD.length
      if (!inside) {
        this.quad(xa, -4, xb, FIELD.width + 4, APRON[1], 1)
        continue
      }
      this.quad(xa, -4, xb, 0, APRON[k], 1)
      this.quad(xa, FIELD.width, xb, FIELD.width + 4, APRON[k], 1)
      // aerial depth: the stripes deepen with the distance from the camera (stable in the world)
      const far = Math.max(0, Math.min(1, (p.dz(xa) - 14) / 70))
      // far stripes get only a few rows tall and alias while moving: their contrast fades out
      // with the distance (both tones meet halfway), so they cannot flicker against each other
      const base = far > 0 ? mixC(GRASS[k], GRASS_FAR[k], far) : GRASS[k]
      const calm = Math.max(0, Math.min(0.8, (p.dz(xa) - 40) / 60))
      this.quad(xa, 0, xb, FIELD.width, calm > 0 ? mixC(base, mixC(GRASS_FAR[0], GRASS_FAR[1], 0.5), calm) : base, 1)
    }
    // the far stand's long shadow over the last metres of the pitch (low sun behind it)
    const sh0 = Math.max(FIELD.length - 9, x0 - 1)
    if (hi > sh0) this.quad(sh0, -4, Math.min(hi, FIELD.length + 4), FIELD.width + 4, 0x1b2540, 0.22)
    // boards along both touchlines (1 m tall, in perspective, with block lettering)
    for (let x = Math.floor(lo / 8) * 8; x < hi; x += 8) {
      const [bc, lc] = ADS[Math.abs(Math.round(x / 8)) % ADS.length]
      for (const yb of [-4.2, FIELD.width + 4.2]) {
        const xa = Math.max(x, p.camX + 6)
        const xb = Math.min(x + 8, hi)
        if (xb <= xa) continue
        this.board(xa, yb, xb, yb, bc, lc)
      }
    }
    // boards behind the far goal line, facing the camera
    const back = FIELD.length + 4
    if (p.dz(back) > 6) for (let y = -12; y < FIELD.width + 12; y += 8) {
      const [bc, lc] = ADS[Math.abs(Math.round(y / 8) + 2) % ADS.length]
      this.board(back, y, back, y + 8, bc, lc)
    }
    // markings
    const W = FIELD.width
    const L = FIELD.length
    this.line(0, 0, L, 0)
    this.line(0, W, L, W)
    this.line(0, 0, 0, W)
    this.line(L, 0, L, W)
    this.line(L / 2, 0, L / 2, W)
    this.arc(L / 2, HALF_W, 9.15, 0, Math.PI * 2, 40)
    for (const [gx, d] of [[0, 1], [L, -1]] as const) {
      const box = 16.5
      const bw = 20.16
      this.line(gx, HALF_W - bw, gx + d * box, HALF_W - bw)
      this.line(gx + d * box, HALF_W - bw, gx + d * box, HALF_W + bw)
      this.line(gx + d * box, HALF_W + bw, gx, HALF_W + bw)
      this.line(gx, HALF_W - 9.16, gx + d * 5.5, HALF_W - 9.16)
      this.line(gx + d * 5.5, HALF_W - 9.16, gx + d * 5.5, HALF_W + 9.16)
      this.line(gx + d * 5.5, HALF_W + 9.16, gx, HALF_W + 9.16)
      const spot = gx + d * 11
      const ang = Math.acos(5.5 / 9.15)
      if (d > 0) this.arc(spot, HALF_W, 9.15, -ang, ang, 16)
      else this.arc(spot, HALF_W, 9.15, Math.PI - ang, Math.PI + ang, 16)
      const s = p.project(spot, HALF_W, 0, this.tmp)
      if (p.dz(spot) > 4) g.fillStyle(LINE, 1).fillRect(Math.round(s.x) - 1, Math.round(s.y), 2, 1)
    }
    for (const [cx, cy] of [[0, 0], [0, W], [L, 0], [L, W]]) this.arc(cx, cy, 1, 0, Math.PI * 2, 8)
    this.grain.setTilePosition(devPx(p.camY * 3), devPx(-p.camX * 3))
  }

  /** One ad board from (x1, y1) to (x2, y2) on the ground, 1 m tall, with three letter blocks. */
  private board(x1: number, y1: number, x2: number, y2: number, bc: number, lc: number): void {
    const p = this.proj
    const g = this.g
    const dx = x2 - x1, dy = y2 - y1
    p.project(x1, y1, 0, this.corners[0])
    p.project(x2, y2, 0, this.corners[1])
    p.project(x2, y2, 1, this.corners[2])
    p.project(x1, y1, 1, this.corners[3])
    g.fillStyle(bc, 1).fillPoints(this.polygon, true)
    const left = x1 + dx * 0.16, right = x1 + dx * 0.84
    const near = y1 + dy * 0.16, far = y1 + dy * 0.84
    p.project(left, near, 0.3, this.corners[0])
    p.project(right, far, 0.3, this.corners[1])
    p.project(right, far, 0.7, this.corners[2])
    p.project(left, near, 0.7, this.corners[3])
    g.fillStyle(lc, 1).fillPoints(this.polygon, true)
    this.lineW = -1
  }

  // ------------------------------------------------------------------ stands
  private drawStands(moved: boolean): void {
    const p = this.proj
    // the stand behind the far goal (kiln model rendered to pixel art, 10 px per meter)
    const x = FIELD.length + REVERSE.standBack
    const dz = p.dz(x)
    const base = p.project(x, HALF_W, 0, this.tmp)
    // continuous scale: no steps while the camera moves
    const k = Math.max(0.05, p.F / Math.max(1, dz) / 10)
    const top = base.y - STAND_TILE_HEIGHT * k
    this.sky.clear()
    // late-afternoon sky: deep blue up high, warm orange at the horizon behind the stand
    const skyBottom = Math.max(0, Math.min(p.height, top + 140 * k))
    const mid = skyBottom * 0.55
    this.sky.fillGradientStyle(0x27305e, 0x27305e, 0x8a4f6e, 0x8a4f6e, 1).fillRect(0, 0, p.width, mid)
    this.sky.fillGradientStyle(0x8a4f6e, 0x8a4f6e, 0xf2a25a, 0xf2a25a, 1).fillRect(0, mid, p.width, Math.max(0, skyBottom - mid))
    const visible = base.y > -4 && top < p.height
    this.stand.setVisible(visible)
    this.banner.setVisible(visible)
    this.bannerBack.clear()
    this.flags.clear()
    if (visible) {
      // floodlight towers at both ends of the stand: silhouettes against the sky
      for (const side of [-1, 1]) {
        const tp = p.project(x, HALF_W + side * 46, 0, this.tmp2)
        const ph = 380 * k
        const pw = Math.max(1, 5 * k)
        this.sky.fillStyle(0x161c36, 1).fillRect(tp.x - pw / 2, tp.y - ph, pw, ph)
        const bw = 44 * k
        const bh = 22 * k
        this.sky.fillStyle(0x161c36, 1).fillRect(tp.x - bw / 2, tp.y - ph - bh, bw, bh)
        this.sky.fillStyle(0xfff2dc, 0.9)
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) this.sky.fillRect(tp.x - bw / 2 + (3 + i * 10.5) * k, tp.y - ph - bh + (3 + j * 10) * k, 7.5 * k, 6.5 * k)
      }
      // Flags sway in groups. Portrait uses its original dimensions and colors.
      const t = this.waveT
      const wide = this.landscape
      for (let i = 0; i < (wide ? 7 : 9); i++) {
        const fx = p.project(x, HALF_W - (wide ? 39 : 40) + i * (wide ? 13 : 10), 0, this.tmp2).x
        const fy = top + (wide ? 148 : 18) * k
        const sway = Math.sin(t / (wide ? 510 : 420) + i * 1.7) * (wide ? 1.5 : 3) * k
        const c = this.flagColors[i % this.flagColors.length]
        this.flags.fillStyle(0x161c36, 1).fillRect(fx, fy - 2 * k, Math.max(1, 1.5 * k), (wide ? 24 : 34) * k)
        const flag = this.corners
        flag[0].x = fx
        flag[0].y = fy
        flag[1].x = fx + (wide ? 16 : 22) * k + sway
        flag[1].y = fy + (wide ? 2 : 3) * k + sway * 0.4
        flag[2].x = flag[1].x
        flag[2].y = flag[1].y + (wide ? 9 : 12) * k
        flag[3].x = fx
        flag[3].y = fy + (wide ? 10 : 14) * k
        this.flags.fillStyle(c, wide ? 0.9 : 1).fillPoints(this.polygon, true)
      }
    }
    // grass grain only over the pitch, never under the sky and the stand
    const gy = visible ? Math.max(0, Math.round(p.project(FIELD.length + 4.6, -20, 0, this.tmp2).y)) : 0
    if (Math.abs(this.grain.y - gy) > 1) this.grain.setPosition(0, gy).setSize(p.width, Math.max(1, p.height - gy))
    if (!visible) return
    // banner: 9 m wide, hung just above the boards behind the goal
    const bp = p.project(FIELD.length + 5, HALF_W, 2.4, this.tmp2)
    const bk = (p.F / Math.max(1, p.dz(FIELD.length + 5))) * 9 / 240
    this.banner.setScale(bk).setPosition(bp.x, bp.y)
    const bw = 250 * bk, bh = 84 * bk
    this.bannerBack.fillStyle(0x0d1430, 0.92).fillRect(bp.x - bw / 2, bp.y - bh, bw, bh)
    this.bannerBack.fillStyle(0xffc61f, 1).fillRect(bp.x - bw / 2, bp.y - 1.5 * bk * 4, bw, 1.5 * bk * 4)
    // static crowd from edge to edge; the strip stays centred on the goal so it does not slide sideways
    const sh = STAND_TILE_HEIGHT * k
    this.stand.setPosition(0, base.y).setSize(p.width, Math.max(1, sh)).setTileScale(k, k)
    this.stand.tilePositionX = (-base.x / k) % STAND_TILE_WIDTH
    this.stand.tilePositionY = this.jump
    if (!moved) return // The concourse belongs to the retained pitch graphics.
    // dark concourse between the boards and the stand
    const a = p.project(FIELD.length + 4.6, -20, 0, this.tmp2)
    this.g.fillStyle(0x1b2a4a, 1).fillRect(0, Math.round(base.y), p.width, Math.max(0, Math.round(a.y - base.y)))
  }

  // ------------------------------------------------------------------ goals
  private drawGoal(g: Phaser.GameObjects.Graphics, gx: number, dir: 1 | -1): void {
    const p = this.proj
    g.clear()
    const back = gx + dir * GOAL_DEPTH
    if (p.dz(Math.min(gx, back)) < 3) return g.setVisible(false) as unknown as void
    const P = (x: number, y: number, z: number) => p.project(x, y, z, { x: 0, y: 0, s: 0 })
    const L1 = P(gx, HALF_W - GOAL_HALF, 0)
    const R1 = P(gx, HALF_W + GOAL_HALF, 0)
    if (L1.y < -40 || L1.y > p.height + 60) return g.setVisible(false) as unknown as void
    g.setVisible(true)
    g.setDepth(Math.round(L1.y) + (dir > 0 ? -2 : 2))
    const L2 = P(gx, HALF_W - GOAL_HALF, GOAL_H)
    const R2 = P(gx, HALF_W + GOAL_HALF, GOAL_H)
    const BL1 = P(back, HALF_W - GOAL_HALF, 0)
    const BR1 = P(back, HALF_W + GOAL_HALF, 0)
    const BL2 = P(back, HALF_W - GOAL_HALF, GOAL_H * 0.85)
    const BR2 = P(back, HALF_W + GOAL_HALF, GOAL_H * 0.85)
    const V = (a: Projected) => a as unknown as Phaser.Math.Vector2
    // shadow of the frame on the grass
    g.fillStyle(0x1c232b, 0.16).fillPoints([L1, R1, BR1, BL1].map(V), true)
    // net: back wall and side walls, light fill + diamond mesh
    g.fillStyle(0xf4efde, 0.2).fillPoints([BL1, BR1, BR2, BL2].map(V), true)
    g.fillStyle(0xf4efde, 0.12).fillPoints([L1, BL1, BL2, L2].map(V), true).fillPoints([R1, BR1, BR2, R2].map(V), true)
    g.fillStyle(0xf4efde, 0.1).fillPoints([L2, R2, BR2, BL2].map(V), true)
    const mesh = (a1: Projected, b1: Projected, a2: Projected, b2: Projected, n: number) => {
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const s = Math.min(1, t + 0.5 / n)
        g.lineBetween(a1.x + (b1.x - a1.x) * t, a1.y + (b1.y - a1.y) * t, a2.x + (b2.x - a2.x) * s, a2.y + (b2.y - a2.y) * s)
        g.lineBetween(a1.x + (b1.x - a1.x) * s, a1.y + (b1.y - a1.y) * s, a2.x + (b2.x - a2.x) * t, a2.y + (b2.y - a2.y) * t)
      }
    }
    g.lineStyle(1, 0xffffff, 0.4)
    mesh(BL1, BR1, BL2, BR2, 14)
    for (let i = 1; i < 4; i++) {
      const t = i / 4
      g.lineBetween(BL1.x + (BL2.x - BL1.x) * t, BL1.y + (BL2.y - BL1.y) * t, BR1.x + (BR2.x - BR1.x) * t, BR1.y + (BR2.y - BR1.y) * t)
    }
    g.lineStyle(1, 0xffffff, 0.55)
    g.lineBetween(L2.x, L2.y, BL2.x, BL2.y)
    g.lineBetween(R2.x, R2.y, BR2.x, BR2.y)
    g.lineBetween(L1.x, L1.y, BL1.x, BL1.y)
    g.lineBetween(R1.x, R1.y, BR1.x, BR1.y)
    g.lineBetween(BL1.x, BL1.y, BL2.x, BL2.y)
    g.lineBetween(BR1.x, BR1.y, BR2.x, BR2.y)
    // posts and crossbar: round white tubes (dark rim, white body, light core)
    const w = Math.max(2, Math.round(L1.s * 2.4))
    const tube = (ax: number, ay: number, bx: number, by: number) => {
      g.lineStyle(w + 2, 0x1c232b, 0.85).lineBetween(ax, ay, bx, by)
      g.lineStyle(w, 0xe9e4d6, 1).lineBetween(ax, ay, bx, by)
      g.lineStyle(Math.max(1, w - 2), 0xffffff, 1).lineBetween(ax - 0.5, ay - 0.5, bx - 0.5, by - 0.5)
    }
    tube(L1.x, L1.y, L2.x, L2.y)
    tube(R1.x, R1.y, R2.x, R2.y)
    tube(L2.x, L2.y, R2.x, R2.y)
  }

  // ------------------------------------------------------------------ athletes and ball
  /** Athlete about to strike a shot / pass (render-only wind-up pose), -1 = none. */
  windupId = -1
  private lastNow = -1

  private updatePlayers(state: MatchState, alpha: number): void {
    const p = this.proj
    const now = state.timeMs
    const dtS = this.lastNow < 0 ? 0 : Math.max(0, Math.min(0.1, (now - this.lastNow) / 1000))
    this.lastNow = now
    const ball = state.ball
    for (const v of this.views) {
      const pl = v.p
      const x = pl.prev.x + (pl.pos.x - pl.prev.x) * alpha
      const y = pl.prev.y + (pl.pos.y - pl.prev.y) * alpha
      const pr = p.project(x, y, 0, this.tmp)
      // v0.4: snapped to the device pixel (1/RS), not to the logical one: half the step, no shimmer
      const sx = devPx(pr.x)
      const sy = devPx(pr.y)
      const visible = p.dz(x) > 6 && sx > -30 && sx < p.width + 30 && sy > -10 && sy < p.height + 50
      v.sprite.setVisible(visible)
      v.shadow.setVisible(visible)
      for (const d of v.digits) d.setVisible(false)
      if (!visible) continue
      const ahead = p.project(x + Math.cos(pl.facing), y + Math.sin(pl.facing), 0, this.tmp2)
      const screenFacing = Math.atan2(ahead.y - pr.y, ahead.x - pr.x)
      const bp = p.project(ball.pos.x, ball.pos.y, 0, this.tmp2)
      const vx2 = p.project(x + pl.vel.x * 0.1, y + pl.vel.y * 0.1, 0, this.tmp3).x - pr.x
      const f = presentAthlete(v.m, pl, {
        now,
        dtS,
        screenFacing,
        toBall: Math.atan2(bp.y - pr.y, bp.x - pr.x),
        ballDistM: Math.hypot(ball.pos.x - x, ball.pos.y - y),
        screenVx: vx2,
        windup: this.windupId === pl.id,
        owner: ball.ownerId === pl.id,
        reduced: this.reduced,
      })
      if (v.sprite.frame.name !== f.frame) v.sprite.setFrame(f.frame)
      v.sprite.setFlipX(f.flipX)
      const k = p.spriteScale(x)
      const lift = f.lift * k
      v.sprite.setScale(k * ART * f.sx, k * ART * f.sy).setRotation(f.rot).setPosition(sx, sy + lift).setDepth(sy)
      // contact shadow plus a short cast toward the right (low warm sun from the left)
      v.shadow.setScale(k * 1.45, k).setPosition(devPx(sx + 2 * k), sy).setDepth(sy - 2000)
      // shirt number: big on the back, smaller on the chest
      const backView = f.frame.startsWith("back_")
      const frontView = f.frame.startsWith("front_")
      if ((backView || frontView) && k >= 0.55) {
        const n = v.digits.length
        const ds = k * ART * (backView ? 1 : 0.62)
        const dy = backView ? -23 * k : -25.5 * k
        v.digits.forEach((d, i) => d.setVisible(true).setScale(ds).setPosition(sx + (i - (n - 1) / 2) * 7.5 * ds, sy + lift + dy).setDepth(sy + 0.2))
      }
    }
  }

  private updateBall(state: MatchState, alpha: number): void {
    const p = this.proj
    const b = state.ball
    const hidden = (b.state === "dead" && state.setPiece?.stage === "preparing") || p.dz(b.pos.x) < 5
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
    const q = p.project(x, y, z, this.tmp2)
    // continuous size (no 1/8 steps popping as the ball travels in depth)
    const k = Math.min(1.5, Math.max(0.75, g.s))
    const frame = `ball_${Math.floor(b.roll * 2.2) % 4}`
    if (this.ball.frame.name !== frame) this.ball.setFrame(frame)
    this.ball.setScale(k).setPosition(devPx(q.x), devPx(q.y)).setDepth(g.y + 0.5 + (z > 0.3 ? 3 : 0))
    // strike flash fixed at the contact point and a short trail behind fast shots (shared BallFx),
    // above the athletes but under the HUD; nothing on the command track
    this.fx.draw(state, (wx, wy, wz, out) => p.project(wx, wy, wz, out), g.y + 4, this.reduced)
    // the shadow stays on the ground under the ball; it fades and shrinks with the height, and
    // slides a touch away from the low sun on the left (short projection, coherent with the athletes)
    this.ballShadow
      .setScale(k * Math.max(0.5, 1 - z * 0.12))
      .setAlpha(Math.max(0.35, 1 - z * 0.15))
      .setPosition(devPx(g.x + Math.min(6, z * 1.2) * k), devPx(g.y))
      .setDepth(g.y - 2000)
  }

  private updateMarkers(state: MatchState, realNow: number): void {
    const sp = this.markedId >= 0 ? this.views[this.markedId]?.sprite : undefined
    const show = !!sp && sp.visible && state.phase !== "goal" && state.phase !== "finished"
    this.marker.setVisible(show)
    this.actIcon.setVisible(show && !!this.action)
    if (show && sp) {
      const top = sp.y - 26 * (sp.scaleY / ART)
      const bob = Math.round(Math.sin(realNow / 140))
      this.marker.setPosition(sp.x, top - 1 + bob)
      if (this.action) this.actIcon.setFrame(`ricon_${this.action}`).setTint(this.tint).setPosition(sp.x + 12 * (sp.scaleX / ART), top + 3)
      const pl = state.player(this.markedId)!
      const nameOn = state.timeMs < this.labelUntil
      this.label.setVisible(nameOn)
      if (nameOn) {
        if (this.label.text !== pl.name) this.label.setText(pl.name)
        this.label.setPosition(sp.x, top - 5)
      }
    } else this.label.setVisible(false)
    this.ring.clear()
    const t = this.targetId >= 0 && state.phase === "play" ? this.views[this.targetId]?.sprite : undefined
    if (t && t.visible) {
      const k = 0.55 + 0.25 * Math.sin(realNow / 120)
      this.ring.setDepth(t.y - 1000)
      const ts = t.scaleX / ART
      this.ring.lineStyle(3, this.tint, k * 0.35).strokeEllipse(t.x, t.y, 18 * ts, 7 * ts)
      this.ring.lineStyle(1.2, this.tint, k).strokeEllipse(t.x, t.y, 18 * ts, 7 * ts)
    }
  }
}
