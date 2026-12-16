import Phaser from "phaser"
import { RS, viewH, viewW } from "../app/RenderScale"
import { REVERSE } from "../config/reverse.config"
import { orientationOf } from "../ui/layout/HudLayout"
import { fillTrap } from "../ui/draw/Shapes"

const NAVY = 0x101a35

/**
 * Menu backdrop in the in-game arcade direction: night sky, the crowd strip behind the goal, a
 * saturated striped pitch in perspective with the four neon columns running toward the viewer, and
 * the same navy fade as the match screen at the bottom. Static except for slow chevrons on the
 * columns. Any resize restarts the menu scene so its layout follows the new screen shape.
 */
export class MenuBackdrop {
  readonly portrait: boolean
  private readonly chevrons: Phaser.GameObjects.Graphics
  private t = 0
  private readonly w: number
  private readonly h: number
  private readonly horizon: number

  /** The stadium photo of the menus (absent: the drawn stadium below is used). */
  private readonly photo: boolean

  constructor(private readonly scene: Phaser.Scene, veil: "side" | "full" = "full") {
    const w = (this.w = viewW(scene))
    const h = (this.h = viewH(scene))
    this.portrait = orientationOf(scene.scale.width, scene.scale.height) === "portrait"
    const hz = (this.horizon = Math.round(h * (this.portrait ? 0.27 : 0.36)))
    this.photo = scene.textures.exists("menu_stadium")
    const restart = () => scene.scene.restart()
    scene.scale.once("resize", restart)
    scene.events.once("shutdown", () => scene.scale.off("resize", restart))
    this.chevrons = scene.add.graphics().setDepth(-9980)
    if (this.photo) {
      this.drawPhoto(veil)
      return
    }
    scene.textures.get("stand_tile").setFilter(RS === 1 ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST)

    const back = scene.make.container({}, false)
    const front = scene.make.container({}, false)
    const sky = scene.make.graphics({}, false)
    back.add(sky)
    // late-afternoon sky (same as the match): navy high up, dusk violet, warm orange at the stand
    const hm = Math.round(hz * 0.6)
    sky.fillGradientStyle(NAVY, NAVY, 0x5a3a66, 0x5a3a66, 1).fillRect(0, 0, w, hm)
    sky.fillGradientStyle(0x5a3a66, 0x5a3a66, 0xe0904f, 0xe0904f, 1).fillRect(0, hm, w, hz - hm)
    // floodlight glows over the stand
    // floodlight banks: a dark frame with rows of lamps and a soft wide haze (no round halos)
    const ly = Math.round(hz * 0.2)
    for (const fx of [0.1, 0.9]) {
      const lx = Math.round(w * fx)
      for (const [rw, rh, a] of [[70, 26, 0.05], [44, 16, 0.08], [26, 10, 0.12]] as const) sky.fillStyle(0xcfe0ff, a).fillEllipse(lx, ly + 2, rw, rh)
      sky.fillStyle(0x0a1028, 1).fillRect(lx - 9, ly - 3, 18, 8)
      sky.fillRect(lx - 1, ly + 5, 2, hz - ly - 5)
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) sky.fillStyle(0xfdfcf0, 1).fillRect(lx - 8 + c * 4, ly - 2 + r * 3, 3, 2)
    }
    // the crowd (static strip from edge to edge, as behind the far goal in the match)
    const k = (hz * 0.62) / 300
    sky.fillStyle(0x1b2a4a, 1).fillRect(0, hz - 300 * k * 0.55, w, 300 * k * 0.55)
    back.add(scene.make.tileSprite({ x: 0, y: hz, width: w, height: Math.round(300 * k), key: "stand_tile" }, false).setOrigin(0, 1).setTileScale(k, k))

    const g = scene.make.graphics({}, false)
    back.add(g)
    // ad boards along the far line
    g.fillStyle(NAVY, 1).fillRect(0, hz, w, 5)
    g.fillStyle(REVERSE.lanes[1], 1).fillRect(0, hz + 4, w, 1)
    // pitch in perspective: stripes that widen toward the viewer
    const top = hz + 5
    const N = 12
    for (let i = 0; i < N; i++) {
      const y0 = top + (h - top) * (i / N) ** 1.7
      const y1 = top + (h - top) * ((i + 1) / N) ** 1.7
      // afternoon grass: deeper far away, the #719B43 direction near the viewer
      const f = i / (N - 1)
      const c = i % 2 ? [0x426632, 0x67923f] : [0x4b7238, 0x78a347]
      const mixed = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(c[0]), Phaser.Display.Color.ValueToColor(c[1]), 100, Math.round(f * 100))
      g.fillStyle(Phaser.Display.Color.GetColor(mixed.r, mixed.g, mixed.b), 1).fillRect(0, Math.floor(y0), w, Math.ceil(y1 - y0) + 1)
    }
    // touchlines converging to the far line, halfway line and centre circle
    const cx = w / 2
    const farHalf = w * (this.portrait ? 0.34 : 0.3)
    const nearHalf = w * (this.portrait ? 0.95 : 0.8)
    g.lineStyle(1, 0xfff2dc, 0.75)
    g.lineBetween(cx - farHalf, top, cx - nearHalf, h)
    g.lineBetween(cx + farHalf, top, cx + nearHalf, h)
    g.lineBetween(cx - farHalf, top + 1, cx + farHalf, top + 1)
    const midY = top + (h - top) * 0.5 ** 1.7
    const midHalf = farHalf + (nearHalf - farHalf) * ((midY - top) / (h - top))
    g.lineBetween(cx - midHalf, midY, cx + midHalf, midY)
    g.strokeEllipse(cx, midY, w * 0.32, (h - top) * 0.09, 28)
    // the four neon columns, as in the match, faint so the menu stays readable
    for (let i = 0; i < 4; i++) {
      const a = this.colX(i, 0), b = this.colX(i + 1, 0), c = this.colX(i, 1), d = this.colX(i + 1, 1)
      g.fillStyle(REVERSE.lanes[i], 0.1)
      fillTrap(g, (a + b) / 2, top, (b - a) / 2, (c + d) / 2, h, (d - c) / 2)
      g.lineStyle(1, REVERSE.laneLight[i], 0.35)
      g.lineBetween(a, top, c, h)
    }
    g.lineBetween(this.colX(4, 0), top, this.colX(4, 1), h)
    // the navy fade of the match screen: the eye goes to the buttons
    const fade = scene.make.graphics({}, false)
    front.add(fade)
    const f0 = Math.round(h * (this.portrait ? 0.5 : 0.55))
    const f1 = Math.round(f0 + (h - f0) * 0.45)
    fade.fillGradientStyle(NAVY, NAVY, NAVY, NAVY, 0, 0, 0.7, 0.7).fillRect(0, f0, w, f1 - f0)
    fade.fillGradientStyle(NAVY, NAVY, NAVY, NAVY, 0.7, 0.7, 0.92, 0.92).fillRect(0, f1, w, h - f1)
    // a light veil over the whole scene so panels and text keep their contrast
    fade.fillStyle(NAVY, 0.22).fillRect(0, 0, w, h)
    // everything above is static: bake it into two full-screen textures (one quad each per frame
    // instead of dozens of gradient, stripe and line draws; it halved the menu frame rate on
    // software rendering). Baked at the render scale so the pixels stay sharp.
    this.bake(back, -10000)
    this.bake(front, -9970)
  }

  /**
   * The stadium at dusk (illustration), covering the screen, under a dark layer that keeps the
   * menus legible: from the left in landscape ("side": the menu column), from the bottom in
   * portrait, or a fuller veil for the screens with more text ("full").
   */
  private drawPhoto(veil: "side" | "full"): void {
    const { scene, w, h } = this
    const tex = scene.textures.get("menu_stadium")
    // smooth when scaled down (the game default is nearest, for the sprites)
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR)
    const src = tex.getSourceImage() as { width: number; height: number }
    const k = Math.max(w / src.width, h / src.height)
    // portrait crops the sides: keep the goal and the floodlights of the far stand in view
    const fx = this.portrait ? 0.6 : 0.5
    const fy = this.portrait ? 0.5 : 0.55
    const x = Math.round(Math.min(0, Math.max(w - src.width * k, w * 0.5 - src.width * k * fx)))
    const y = Math.round(Math.min(0, Math.max(h - src.height * k, h * 0.5 - src.height * k * fy)))
    scene.add.image(x, y, "menu_stadium").setOrigin(0, 0).setScale(k).setDepth(-10000)
    const NAVY_MA = 0x101a2d
    const g = scene.add.graphics().setDepth(-9970)
    const full = veil === "full"
    if (this.portrait) {
      // light at the top (sky and stand), dark where the menu sits
      const a0 = full ? 0.55 : 0.2
      const m = Math.round(h * (full ? 0.25 : 0.32))
      g.fillStyle(NAVY_MA, a0).fillRect(0, 0, w, m)
      g.fillGradientStyle(NAVY_MA, NAVY_MA, NAVY_MA, NAVY_MA, a0, a0, 0.9, 0.9).fillRect(0, m, w, Math.round(h * 0.3))
      g.fillStyle(NAVY_MA, 0.9).fillRect(0, m + Math.round(h * 0.3), w, h)
    } else {
      // dark side fade under the menu column, the stadium opens toward the right
      const solid = Math.round(w * (full ? 0.5 : 0.3))
      const fade = Math.round(w * (full ? 0.5 : 0.4))
      const end = full ? 0.8 : 0.12
      g.fillStyle(NAVY_MA, 0.92).fillRect(0, 0, solid, h)
      g.fillGradientStyle(NAVY_MA, NAVY_MA, NAVY_MA, NAVY_MA, 0.92, end, 0.92, end).fillRect(solid, 0, fade, h)
      if (solid + fade < w) g.fillStyle(NAVY_MA, end).fillRect(solid + fade, 0, w - solid - fade, h)
    }
  }

  private bake(c: Phaser.GameObjects.Container, depth: number): void {
    const rt = this.scene.add.renderTexture(0, 0, this.w * RS, this.h * RS).setOrigin(0, 0).setScale(1 / RS).setDepth(depth)
    c.setScale(RS)
    rt.draw(c)
    c.destroy()
  }

  /** x of column edge `i` (0..4) at depth f (0 = far line, 1 = bottom of the screen). */
  private colX(i: number, f: number): number {
    const half = (this.portrait ? 0.16 : 0.1) * this.w + (this.portrait ? 0.34 : 0.22) * this.w * f
    return this.w / 2 - half + (i / 4) * half * 2
  }

  update(delta: number): void {
    if (this.photo) return
    this.t += delta / 1000
    const g = this.chevrons
    g.clear()
    const top = this.horizon + 5
    // chevrons travel down the columns, one per beat-ish, slowly
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 3; k++) {
        const f = ((this.t * 0.18 + k / 3 + i * 0.07) % 1) ** 1.7
        const y = top + (this.h - top) * f
        const xl = this.colX(i, f), xr = this.colX(i + 1, f)
        const xm = (xl + xr) / 2
        const s = 2 + f * 6
        g.lineStyle(1, REVERSE.laneLight[i], 0.15 + 0.25 * f)
        g.lineBetween(xm - (xr - xl) * 0.3, y - s, xm, y)
        g.lineBetween(xm, y, xm + (xr - xl) * 0.3, y - s)
      }
  }
}
