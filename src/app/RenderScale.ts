import Phaser from "phaser"
import { GAME } from "../config/game.config"

/**
 * Three resolutions, kept apart (v0.7.1):
 * - layout: scenes lay out in logical pixels (short side 270), whatever the screen;
 * - render: the canvas renders at RS× the layout, and every scene camera zooms by RS;
 * - assets: textures drawn at run time (stadium, athletes, notes) are painted at RS× detail, so
 *   they meet the screen pixel for pixel.
 *
 * v0.7.1: RS follows the screen's real pixel density (devicePixelRatio) instead of a fixed 2×, up to
 * RENDER_MAX and inside a pixel budget for the canvas. On a 3× phone the canvas went from 540 px on
 * the short side, scaled up ~2.2× by the browser (soft, pixel-art look), to 810 px. AUTO steps down
 * to 2× if the frame rate stays low; LEVE stays 1×.
 */
export let RS = 2

/** Highest render scale (canvas pixels per layout pixel). */
export const RENDER_MAX = 3
/** Most canvas pixels allowed at the device scale (fill cost on phones). */
export const PIXEL_BUDGET = 1_600_000

/** Changes the render scale; the caller resizes the game afterwards (see GameApp.applyRenderScale). */
export function setRenderScale(n: number): void {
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

/**
 * Render scale that matches this screen: the physical pixels on the short side over the 270 layout
 * pixels, 2 or RENDER_MAX, inside the pixel budget. Whole steps only: textures painted at run time
 * keep whole-pixel sizes and the sprites drawn at 1/RS of their texture stay pixel-exact.
 */
export function deviceScale(): number {
  if (typeof window === "undefined") return 2
  const dpr = Math.max(1, window.devicePixelRatio || 1)
  const w = window.innerWidth || 480
  const h = window.innerHeight || 270
  const short = Math.min(w, h)
  const ratio = Math.max(w, h) / Math.max(1, short)
  const logicalLong = Math.max(GAME.minWidth, Math.min(GAME.maxWidth, Math.round(GAME.height * ratio)))
  const want = (short * dpr) / GAME.height
  const budget = Math.sqrt(PIXEL_BUDGET / (GAME.height * logicalLong))
  // nearest whole step: a canvas a little over the screen is scaled down (sharp); under it, it is
  // magnified (soft). The budget still caps it.
  return Math.max(2, Math.min(Math.round(want), Math.floor(Math.min(RENDER_MAX, budget) + 0.05)))
}

/** Render scale for a saved quality setting (AUTO after a low frame rate: 2×). */
export const scaleForQuality = (quality: string, autoLite?: boolean): number => (quality === "leve" ? 1 : quality === "auto" && autoLite ? 2 : deviceScale())
