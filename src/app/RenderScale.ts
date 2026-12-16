import Phaser from "phaser"

/**
 * The canvas renders at RS× the internal layout resolution. Scenes lay out in logical pixels
 * (short side 270) and their cameras zoom by RS, so art drawn at 2× detail and shown at
 * scale 0.5 keeps every pixel, while the existing 1× art looks exactly as before.
 * LEVE quality (chosen in Settings, or automatically when the frame rate stays low) uses 1×:
 * a quarter of the pixels to fill.
 */
export let RS = 2

/** Changes the render scale; the caller resizes the game afterwards (see GameApp.applyRenderScale). */
export function setRenderScale(n: 1 | 2): void {
  RS = n
}

/** Logical (layout) width of the game. */
export const viewW = (scene: Phaser.Scene): number => Math.round(scene.scale.width / RS)
/** Logical (layout) height of the game. */
export const viewH = (scene: Phaser.Scene): number => Math.round(scene.scale.height / RS)

/** Logical layout space for a scene camera: top-left origin, zoom RS, no scroll. */
export function fitCamera(cam: Phaser.Cameras.Scene2D.Camera): void {
  cam.setOrigin(0, 0).setZoom(RS).setScroll(0, 0)
}

/** Render scale for a saved quality setting. */
export const scaleForQuality = (quality: string, autoLite?: boolean): 1 | 2 => (quality === "leve" || (quality === "auto" && autoLite) ? 1 : 2)
