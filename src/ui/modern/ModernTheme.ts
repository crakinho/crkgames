import Phaser from "phaser"
import { viewH, viewW } from "../../app/RenderScale"
import { version } from "../../../package.json"

/**
 * Modern Arcade UI v1.0: the tokens of the navigation screens (menu, team select, pause, results,
 * settings, statistics). The match HUD, the track and the lane colours keep their own palette.
 */
export const MA = {
  color: {
    base: 0x101a2d,
    surface: 0x263651,
    footer: 0x0d1728,
    /** Primary action and focus. */
    primary: 0xf4d34b,
    text: 0xf4f1e8,
    muted: 0xa5b4c7,
    /** Reference of the real pitch art (never painted over it). */
    field: 0x426c49,
    /** Destructive actions only. */
    danger: 0xe8a59e,
    /** Low-opacity separators and hover fills are this colour at the alphas below. */
    line: 0xffffff,
  },
  alpha: { line: 0.13, hover: 0.05, pressed: 0.1, track: 0.09, disabled: 0.4 },
  /** Decorative rhythm signature (never the real lane colours of the match). */
  signature: [0x539fdb, 0xf4d34b, 0x65ba79, 0xda7cae] as const,
  /** Type scale in CSS pixels (converted to the logical resolution by `metrics`). */
  type: { title: 36, score: 56, body: 15, label: 12, cta: 17, small: 11 },
  /** Smallest logical size per role, so text never gets unreadable on a big screen. */
  minType: { title: 14, score: 22, body: 7, label: 6, cta: 8, small: 5.5 },
  space: [4, 8, 12, 16, 24, 32] as const,
  radius: 3,
  touch: 44,
} as const

/** Version shown in the footers: the one of the package. */
export const APP_VERSION = `v${version}`

export interface Metrics {
  w: number
  h: number
  portrait: boolean
  /** Logical pixels per CSS pixel. */
  u: number
  /** Logical size for a CSS size (spacing, strokes). */
  px: (css: number) => number
  /** Smallest touch target (44 CSS px) in logical pixels. */
  hit: number
  size: { title: number; score: number; body: number; label: number; cta: number; small: number }
  /** Side margin (safe areas are already outside the canvas). */
  pad: number
}

/** Sizes of the current screen: everything is laid out from CSS sizes so it reads the same on any device. */
export function metrics(scene: Phaser.Scene): Metrics {
  const w = viewW(scene)
  const h = viewH(scene)
  const css = scene.scale.displaySize.width || scene.scale.width
  const u = w / Math.max(1, css)
  const px = (c: number) => Math.round(c * u * 2) / 2
  const s = (k: keyof typeof MA.type) => Math.max(MA.minType[k], Math.round(MA.type[k] * u * 2) / 2)
  const portrait = h > w
  return {
    w,
    h,
    portrait,
    u,
    px,
    hit: Math.max(18, Math.ceil(MA.touch * u)),
    size: { title: s("title"), score: s("score"), body: s("body"), label: s("label"), cta: s("cta"), small: s("small") },
    pad: Math.max(8, px(portrait ? 18 : 24)),
  }
}

/** Reduced motion setting (menus skip their tweens and the moving chevrons). */
export const reduced = (scene: Phaser.Scene): boolean => {
  const svc = scene.registry.get("services") as { settings?: { data: { reducedMotion: boolean } } } | undefined
  return !!svc?.settings?.data.reducedMotion
}

/** Four skewed bars: the decorative rhythm signature. */
export function drawSignature(g: Phaser.GameObjects.Graphics, x: number, y: number, barW: number, barH: number, gap: number): void {
  MA.signature.forEach((c, i) => {
    const x0 = x + i * (barW + gap)
    const sk = barH * 0.6
    g.fillStyle(c, 1).fillPoints([{ x: x0 + sk, y }, { x: x0 + barW + sk, y }, { x: x0 + barW, y: y + barH }, { x: x0, y: y + barH }] as Phaser.Math.Vector2[], true)
  })
}

/** A rectangle with a small radius (2 to 4 px in the spec): corners cut by one step. */
export function fillBox(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number, alpha = 1, r = 1): void {
  g.fillStyle(color, alpha)
  if (w <= 2 * r || h <= 2 * r) {
    g.fillRect(x, y, w, h)
    return
  }
  g.fillRect(x + r, y, w - 2 * r, h)
  g.fillRect(x, y + r, r, h - 2 * r)
  g.fillRect(x + w - r, y + r, r, h - 2 * r)
}

/** Yellow call-to-action plate: square corners with the bottom-right corner chamfered. */
export function ctaPoints(x: number, y: number, w: number, h: number): Phaser.Math.Vector2[] {
  const k = Math.min(h * 0.32, 8)
  return [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h - k }, { x: x + w - k, y: y + h }, { x, y: y + h }] as Phaser.Math.Vector2[]
}

/** Focus ring (visible for keyboard, controller and the initial focus). */
export function strokeFocus(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, lw: number): void {
  g.lineStyle(lw, MA.color.primary, 1).strokeRect(x - lw * 1.5, y - lw * 1.5, w + lw * 3, h + lw * 3)
}
