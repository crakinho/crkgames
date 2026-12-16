import Phaser from "phaser"
import { sharpAtlas } from "./Typography"

type Text = Phaser.GameObjects.BitmapText
type Camera = Phaser.Cameras.Scene2D.Camera
type Matrix = Phaser.GameObjects.Components.TransformMatrix
type Glyphs = Phaser.Types.GameObjects.BitmapText.BitmapTextCharacter[]
type RenderText = (renderer: unknown, text: Text, camera: Camera, parent?: Matrix) => void
type Sprite = { canvas: HTMLCanvasElement; glyphs: Glyphs; tint: number; bottomTint: number; density: number; x: number; y: number }
type Draw = { sprite: Sprite; a: number; b: number; c: number; d: number; x: number; y: number; alpha: number; camera: Camera }

const layers = new WeakMap<Phaser.Game, TextLayer>()
type Occluder = Phaser.GameObjects.Container | Phaser.GameObjects.Graphics
const occluders = new WeakMap<Phaser.Scene, Map<Occluder, () => boolean>>()

function coverText(object: Occluder, showing: () => boolean): void {
  const scene = object.scene
  const entries = occluders.get(scene) ?? new Map<Occluder, () => boolean>()
  occluders.set(scene, entries)
  entries.set(object, showing)
  object.once(Phaser.GameObjects.Events.DESTROY, () => entries.delete(object))
}

/** Earlier text belongs below this container's dimmer and stays in the Phaser render pass. */
export function textAboveDimmer(container: Phaser.GameObjects.Container): void {
  coverText(container, () => container.visible)
}

/** Keep the labels under a temporary banner in the same depth order as its graphics. */
export function textAboveBanner(graphics: Phaser.GameObjects.Graphics, showing: () => boolean): void {
  coverText(graphics, showing)
}

/**
 * Texts that change or move with every press (combo, judgement popup, button labels) stay in the
 * Phaser render pass. Any change in the layer repaints the whole screen-sized canvas, and a phone
 * then uploads and composites it again: with these texts in it, every press cost a dropped frame.
 */
const native = new WeakSet<Text>()
export function keepNativeText(...texts: (Text | undefined | null)[]): void {
  for (const t of texts) if (t) native.add(t)
}

const cssTint = (tint: number) => "#" + tint.toString(16).padStart(6, "0")
const maxPixels = 2560 * 1440

/**
 * Reuses the Phaser glyph layout and transforms. Only glyphs are composited at display
 * resolution. Phaser still renders every sprite, control, background and input hit area.
 */
export class TextLayer {
  private readonly canvas = document.createElement("canvas")
  private readonly ctx = this.canvas.getContext("2d")
  private readonly sprites = new WeakMap<Text, Sprite>()
  private next: Draw[] = []
  private current: Draw[] = []
  private count = 0
  private changed = true
  private sx = 1
  private sy = 1
  private cssWidth = 0
  private cssHeight = 0
  private gameWidth = 0
  private gameHeight = 0
  private dpr = 0
  private occluder: Occluder | undefined
  private settings = false

  constructor(private readonly game: Phaser.Game) {
    if (!this.ctx) return
    this.canvas.dataset.p90Typography = ""
    this.canvas.setAttribute("aria-hidden", "true")
    this.canvas.style.cssText = "position:fixed;pointer-events:none;image-rendering:auto;z-index:1"
    game.canvas.after(this.canvas)
    layers.set(game, this)
    hookBitmapText()
    const refresh = () => { this.dpr = 0 }
    game.scale.on(Phaser.Scale.Events.RESIZE, refresh)
    game.events.on(Phaser.Core.Events.PRE_RENDER, this.begin, this)
    game.events.on(Phaser.Core.Events.POST_RENDER, this.paint, this)
    game.events.once(Phaser.Core.Events.DESTROY, () => {
      game.scale.off(Phaser.Scale.Events.RESIZE, refresh)
      layers.delete(game)
      this.canvas.remove()
    })
  }

  private begin(): void {
    const g = this.game
    const { width, height } = g.scale.displaySize
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    this.count = 0
    this.changed = false
    if (width !== this.cssWidth || height !== this.cssHeight || dpr !== this.dpr ||
        g.canvas.width !== this.gameWidth || g.canvas.height !== this.gameHeight) {
      const rect = g.canvas.getBoundingClientRect()
      const density = Math.min(dpr, Math.sqrt(maxPixels / Math.max(1, rect.width * rect.height)))
      this.canvas.width = Math.max(1, Math.round(rect.width * density))
      this.canvas.height = Math.max(1, Math.round(rect.height * density))
      Object.assign(this.canvas.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" })
      this.sx = this.canvas.width / g.canvas.width
      this.sy = this.canvas.height / g.canvas.height
      this.cssWidth = width
      this.cssHeight = height
      this.gameWidth = g.canvas.width
      this.gameHeight = g.canvas.height
      this.dpr = dpr
      this.changed = true
    }
    this.settings = g.scene.isActive("Settings")
    this.occluder = undefined
    const scene = this.settings ? g.scene.getScene("Settings") : g.scene.getScenes(true).at(-1)
    const entries = scene && occluders.get(scene)
    if (!entries) return
    for (const [object, showing] of entries) {
      if (showing() && (!this.occluder || object.depth >= this.occluder.depth)) this.occluder = object
    }
  }

  draw(text: Text, camera: Camera, parent?: Matrix): boolean {
    if (!text.text) return true
    if (native.has(text)) return false
    if (text.scene.sys.settings.key === "Match" || (this.settings && text.scene.sys.settings.key !== "Settings")) return false
    const sheet = sharpAtlas(text.texture)
    if (!sheet || text.mask || camera.mask || camera.fadeEffect.isRunning || camera.fadeEffect.isComplete ||
        text.dropShadowX || text.dropShadowY ||
        text.tintTopLeft !== text.tintTopRight || text.tintBottomLeft !== text.tintBottomRight) return false
    let root: Text | Phaser.GameObjects.Container = text
    for (let container = text.parentContainer; container; container = container.parentContainer) {
      if (container.mask) return false
      root = container
    }
    if (this.occluder?.scene === text.scene && root !== this.occluder && root.depth < this.occluder.depth) return false
    const calc = Phaser.GameObjects.GetCalcMatrix(text, camera, parent).calc
    const glyphs = text.getTextBounds(false).characters
    const density = Math.max(2, Math.min(8, Math.ceil(Math.max(Math.hypot(calc.a * this.sx, calc.b * this.sy), Math.hypot(calc.c * this.sx, calc.d * this.sy)))))
    let sprite = this.sprites.get(text)
    if (sprite?.glyphs !== glyphs || sprite.tint !== text.tintTopLeft ||
        sprite.bottomTint !== text.tintBottomLeft || sprite.density !== density) {
      sprite = this.rasterize(text, sheet, glyphs, density, sprite?.canvas)
      if (!sprite) return true
      this.sprites.set(text, sprite)
    }
    camera.addToRenderList(text)
    const a = calc.a * this.sx, b = calc.b * this.sy, c = calc.c * this.sx, d = calc.d * this.sy
    const dx = sprite.x - text.displayOriginX, dy = sprite.y - text.displayOriginY
    const x = calc.e * this.sx + a * dx + c * dy, y = calc.f * this.sy + b * dx + d * dy
    const alpha = camera.alpha * text.alphaTopLeft
    const old = this.current[this.count]
    const item = this.next[this.count] ?? (this.next[this.count] = { sprite, camera, a, b, c, d, x, y, alpha })
    item.sprite = sprite
    item.camera = camera
    item.a = a
    item.b = b
    item.c = c
    item.d = d
    item.x = x
    item.y = y
    item.alpha = alpha
    this.count++
    this.changed ||= !old || old.sprite !== sprite || old.camera !== camera ||
      old.a !== a || old.b !== b || old.c !== c || old.d !== d || old.x !== x || old.y !== y || old.alpha !== alpha
    return true
  }

  private rasterize(text: Text, sheet: HTMLCanvasElement, glyphs: Glyphs, density: number, canvas = document.createElement("canvas")): Sprite | undefined {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
    for (const g of glyphs) {
      if (g.code === 32 || !g.w || !g.h) continue
      left = Math.min(left, g.x)
      top = Math.min(top, g.y)
      right = Math.max(right, g.x + g.w)
      bottom = Math.max(bottom, g.y + g.h)
    }
    if (!Number.isFinite(left)) return undefined
    canvas.width = Math.ceil((right - left) * density)
    canvas.height = Math.ceil((bottom - top) * density)
    const ctx = canvas.getContext("2d")!
    ctx.setTransform(density, 0, 0, density, -left * density, -top * density)
    ctx.imageSmoothingQuality = "medium"
    for (const g of glyphs) {
      if (g.code === 32 || !g.w || !g.h) continue
      const { x, y, width, height } = g.glyph
      ctx.drawImage(sheet, x * 2, y * 2, width * 2, height * 2, g.x, g.y, g.w, g.h)
    }
    const tint = text.tintTopLeft, bottomTint = text.tintBottomLeft
    if (tint !== 0xffffff || bottomTint !== 0xffffff) {
      ctx.resetTransform()
      ctx.globalCompositeOperation = "source-in"
      if (tint === bottomTint) ctx.fillStyle = cssTint(tint)
      else {
        const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height)
        gradient.addColorStop(0, cssTint(tint))
        gradient.addColorStop(1, cssTint(bottomTint))
        ctx.fillStyle = gradient
      }
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    return { canvas, glyphs, tint, bottomTint, density, x: left, y: top }
  }

  private paint(): void {
    const ctx = this.ctx!
    this.next.length = this.count
    if (this.changed || this.current.length !== this.count) {
      ctx.resetTransform()
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
      let camera: Camera | undefined
      for (const d of this.next) {
        if (camera !== d.camera) {
          if (camera) ctx.restore()
          camera = d.camera
          ctx.resetTransform()
          ctx.save()
          ctx.beginPath()
          ctx.rect(camera.x * this.sx, camera.y * this.sy, camera.width * this.sx, camera.height * this.sy)
          ctx.clip()
        }
        ctx.globalAlpha = d.alpha
        ctx.setTransform(d.a, d.b, d.c, d.d, d.x, d.y)
        ctx.drawImage(d.sprite.canvas, 0, 0, d.sprite.canvas.width / d.sprite.density, d.sprite.canvas.height / d.sprite.density)
      }
      if (camera) ctx.restore()
    }
    const previous = this.current
    this.current = this.next
    this.next = previous
  }
}

let hooked = false
function hookBitmapText(): void {
  if (hooked) return
  hooked = true
  // Renderer callbacks are runtime methods in Phaser 3.90, but absent from BitmapText's typings.
  const prototype = Phaser.GameObjects.BitmapText.prototype as unknown as Record<"renderCanvas" | "renderWebGL", RenderText>
  for (const key of ["renderCanvas", "renderWebGL"] as const) {
    const original = prototype[key]
    prototype[key] = function (renderer, text, camera, parent) {
      if (!layers.get(text.scene.game)?.draw(text, camera, parent)) original.call(this, renderer, text, camera, parent)
    }
  }
}
