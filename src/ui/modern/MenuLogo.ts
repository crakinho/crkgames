import Phaser from "phaser"

/** Size of the approved logo artwork; every position below is in its pixels. */
const SRC = { w: 2152, h: 495 }
/** The game ships the artwork at half resolution. */
const TEX_SCALE = 0.5
/** Rotating ball over the ball of the artwork: x, y, width, height. */
const BALL = { x: 1875, y: 30, w: 200, h: 200 }
/** The four coloured bars (light masks): x, y, width, height, and when each lights up (ms). */
const KEYS = [
  { x: 188, y: 368, w: 154, h: 78, delay: 0 },
  { x: 312, y: 377, w: 134, h: 68, delay: 230 },
  { x: 423, y: 377, w: 136, h: 68, delay: 460 },
  { x: 538, y: 377, w: 138, h: 70, delay: 690 },
]
/** Approved timing: shine sweep, bar pulse and ball roll periods (ms). */
const SWEEP_MS = 5000
const PULSE_MS = 2400
const ROLL_MS = 3600

/** CSS ease-in-out, cubic-bezier(0.42, 0, 0.58, 1). */
function easeInOut(x: number): number {
  const bx = (t: number) => 3 * (1 - t) * (1 - t) * t * 0.42 + 3 * (1 - t) * t * t * 0.58 + t * t * t
  const by = (t: number) => 3 * (1 - t) * t * t + t * t * t
  let lo = 0
  let hi = 1
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    if (bx(mid) < x) lo = mid
    else hi = mid
  }
  return by((lo + hi) / 2)
}

/** A CSS keyframe track: [progress 0..1, value], eased between each pair of keyframes. */
function keyframes(p: number, frames: readonly (readonly [number, number])[]): number {
  for (let i = 1; i < frames.length; i++) {
    const [p1, v1] = frames[i]
    if (p <= p1) {
      const [p0, v0] = frames[i - 1]
      const f = p1 > p0 ? (p - p0) / (p1 - p0) : 1
      return v0 + (v1 - v0) * easeInOut(f)
    }
  }
  return frames[frames.length - 1][1]
}

const SWEEP_POS = [[0, 1], [0.12, 1], [0.55, 0], [1, 0]] as const
const SWEEP_ALPHA = [[0, 0], [0.12, 0], [0.18, 0.8], [0.55, 0.8], [0.6, 0], [1, 0]] as const
const PULSE = [[0, 0], [0.06, 0.62], [0.15, 0], [1, 0]] as const
const ROLL = [[0, 0], [0.5, 14], [1, 0]] as const

/**
 * The PERFECT 90 logo of the main menu with its approved animation, by code: a light sweeping
 * across the whole logo (clipped to its shape), the four coloured bars lighting up one after the
 * other, and a slight roll of the ball. The lettering never moves. With reduced motion the logo is
 * still. The shine is only drawn (and masked) while it crosses the logo.
 */
export class MenuLogo {
  private readonly logo: Phaser.GameObjects.Image
  private readonly ball: Phaser.GameObjects.Image
  private readonly keys: Phaser.GameObjects.Image[]
  private readonly band: Phaser.GameObjects.Image | null
  private readonly maskImg: Phaser.GameObjects.Image | null
  private s = 1
  private x = 0
  private y = 0
  private readonly t0: number

  constructor(private readonly scene: Phaser.Scene, parent: Phaser.GameObjects.Container, private readonly still: boolean) {
    for (const k of ["logo90", "logo90_ball", "logo90_key0", "logo90_key1", "logo90_key2", "logo90_key3"]) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR)
    this.logo = scene.add.image(0, 0, "logo90").setOrigin(0, 0)
    this.ball = scene.add.image(0, 0, "logo90_ball").setOrigin(0.5, 0.5)
    this.keys = KEYS.map((_, i) => scene.add.image(0, 0, `logo90_key${i}`).setOrigin(0, 0).setAlpha(0))
    parent.add([this.logo, this.ball, ...this.keys])
    // the shine needs a mask in the logo's shape (WebGL); without it the logo simply has no shine
    const webgl = scene.sys.game.renderer.type === Phaser.WEBGL
    if (!still && webgl) {
      this.band = scene.add.image(0, 0, this.bandTexture()).setOrigin(0.5, 0.5).setVisible(false)
      this.maskImg = scene.make.image({ key: "logo90", add: false }).setOrigin(0, 0)
      this.band.setMask(this.maskImg.createBitmapMask())
      parent.add(this.band)
      scene.events.once("shutdown", () => {
        this.band?.clearMask(true)
        this.maskImg?.destroy()
      })
    } else {
      this.band = null
      this.maskImg = null
    }
    this.t0 = scene.time.now
  }

  /**
   * The white band of the sweep, as the approved CSS draws it: a 110° linear gradient over a
   * background three logos wide, white 0 → 0.8 → 0 between 46% and 54% of its length. Drawn once,
   * at the resolution of the logo texture; only the part around the band is kept.
   */
  private bandTexture(): string {
    const key = "logo90_band"
    if (this.scene.textures.exists(key)) return key
    const W = SRC.w * TEX_SCALE
    const H = Math.round(SRC.h * TEX_SCALE)
    const a = Phaser.Math.DegToRad(110)
    const dx = Math.sin(a)
    const dy = -Math.cos(a)
    const L = 3 * W * Math.abs(dx) + H * Math.abs(dy)
    const BW = 2 * Math.ceil((0.05 * L) / dx + (H / 2) * (dy / dx)) + 4
    const tex = this.scene.textures.createCanvas(key, BW, H)!
    const ctx = tex.getContext()
    const cx = BW / 2
    const cy = H / 2
    for (let y = 0; y < H; y++) {
      const at = (t: number) => cx + ((t - 0.5) * L - (y + 0.5 - cy) * dy) / dx
      const g = ctx.createLinearGradient(at(0.46), 0, at(0.54), 0)
      g.addColorStop(0, "rgba(255,255,255,0)")
      g.addColorStop(0.5, "rgba(255,255,255,0.8)")
      g.addColorStop(1, "rgba(255,255,255,0)")
      ctx.fillStyle = g
      ctx.fillRect(0, y, BW, 1)
    }
    tex.refresh()
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR)
    return key
  }

  /** Aspect ratio of the artwork (width / height). */
  static get aspect(): number {
    return SRC.w / SRC.h
  }

  /** Places the logo at (x, y), as wide as `w` but no taller than `maxH`. Returns its height. */
  layout(x: number, y: number, w: number, maxH: number): number {
    const s = Math.min(w / SRC.w, maxH / SRC.h)
    this.s = s
    this.x = Math.round(x)
    this.y = Math.round(y)
    const k = s / TEX_SCALE
    this.logo.setPosition(this.x, this.y).setScale(k)
    this.ball.setPosition(this.x + (BALL.x + BALL.w / 2) * s, this.y + (BALL.y + BALL.h / 2) * s).setScale(k)
    KEYS.forEach((kd, i) => this.keys[i].setPosition(this.x + kd.x * s, this.y + kd.y * s).setScale(k))
    this.maskImg?.setPosition(this.x, this.y).setScale(k)
    this.band?.setScale(k)
    this.update(this.scene.time.now)
    return SRC.h * s
  }

  get height(): number {
    return SRC.h * this.s
  }

  update(now: number): void {
    if (this.still) return
    const t = now - this.t0
    // the ball rolls a little, back and forth
    this.ball.setAngle(keyframes((t % ROLL_MS) / ROLL_MS, ROLL))
    // the bars light up one after the other
    KEYS.forEach((kd, i) => this.keys[i].setAlpha(t < kd.delay ? 0 : keyframes(((t - kd.delay) % PULSE_MS) / PULSE_MS, PULSE)))
    // the shine crosses the whole logo, then rests
    if (this.band) {
      const p = (t % SWEEP_MS) / SWEEP_MS
      const alpha = keyframes(p, SWEEP_ALPHA)
      if (alpha <= 0.001) {
        this.band.setVisible(false)
        return
      }
      const pos = keyframes(p, SWEEP_POS)
      const cx = (1.5 * SRC.w - 2 * SRC.w * pos) * this.s
      this.band.setVisible(true).setAlpha(alpha).setPosition(this.x + cx, this.y + (SRC.h / 2) * this.s)
    }
  }
}
