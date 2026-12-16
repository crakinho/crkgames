import Phaser from "phaser"
import { RS } from "../../app/RenderScale"

/**
 * v0.7.0: a Graphics drawing kept as a picture. Phaser re-processes every Graphics command on every
 * rendered frame (paths are re-triangulated, lines rebuilt), even when nothing changed: the static
 * HUD shapes (track lanes, the momentum bar) cost as much per frame as moving ones. Here the shapes
 * are drawn once into an off-screen Graphics, baked into a texture at render resolution, and only
 * that texture is drawn each frame. Call `bake` again after redrawing (layout, a new value).
 */
export class BakedGraphics {
  /** Draw here, in logical coordinates, then call bake(). Never on the display list. */
  readonly g: Phaser.GameObjects.Graphics
  private rt: Phaser.GameObjects.RenderTexture | null = null
  private depth: number
  private alpha = 1
  private visible = true

  constructor(private readonly scene: Phaser.Scene, depth: number) {
    this.g = scene.make.graphics({}, false)
    this.depth = depth
    // the off-screen Graphics is not on the display list: the scene would not destroy it
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.g.destroy()
      this.rt = null
    })
  }

  /** Bakes what `g` holds inside the logical rectangle (x, y, w, h). */
  bake(x: number, y: number, w: number, h: number): void {
    const W = Math.max(1, Math.ceil(w * RS))
    const H = Math.max(1, Math.ceil(h * RS))
    if (!this.rt || this.rt.width !== W || this.rt.height !== H) {
      this.rt?.destroy()
      this.rt = this.scene.add.renderTexture(0, 0, W, H).setOrigin(0, 0).setDepth(this.depth).setAlpha(this.alpha).setVisible(this.visible)
    }
    this.rt.setPosition(x, y).setScale(1 / RS)
    this.rt.clear()
    this.g.setScale(RS)
    this.rt.draw(this.g, -x * RS, -y * RS)
    this.g.setScale(1)
  }

  setAlpha(a: number): this {
    if (a !== this.alpha) {
      this.alpha = a
      this.rt?.setAlpha(a)
    }
    return this
  }

  setVisible(v: boolean): this {
    this.visible = v
    this.rt?.setVisible(v)
    return this
  }

  destroy(): void {
    this.rt?.destroy()
    this.g.destroy()
  }
}
