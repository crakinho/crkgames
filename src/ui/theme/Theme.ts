import Phaser from "phaser"
import { PALETTE } from "../../config/visual.config"

export const THEME = {
  ink: PALETTE.ink,
  graphite: PALETTE.graphite,
  white: PALETTE.white,
  yellow: PALETTE.yellow,
  green: PALETTE.green,
  blue: PALETTE.blue,
  red: PALETTE.red,
  dim: PALETTE.dim,
  panel: 0x1a2648,
  panelLight: 0x24355f,
  /** Neon edge of panels and unselected chips (PASSE blue, the arcade outline). */
  edge: 0x2f7dff,
  /** Functional action colors stay fixed (not the presentation yellow / white). */
  action: { pass: PALETTE.green, dribble: 0xffc61f, shot: PALETTE.red, tackle: PALETTE.blue } as Record<string, number>,
  actionDark: { pass: 0x14904a, dribble: 0xc79400, shot: 0xc22a6c, tackle: 0x1d55b8 } as Record<string, number>,
  judgement: { perfect: PALETTE.yellow, great: PALETTE.green, good: PALETTE.blue, miss: 0xf2a65a, wrong: PALETTE.red, fail: 0xc25a7a } as Record<string, number>,
}

/**
 * Hard-edged sports panel: dark outline, flat fill, a light top edge and a darker base.
 * Corners are cut by one pixel (no rounded "toy" look).
 */
export function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number, dark?: number, light?: number): void {
  g.fillStyle(THEME.ink, 1)
  g.fillRect(x + 1, y, w - 2, h)
  g.fillRect(x, y + 1, w, h - 2)
  // dark (navy) panels get the arcade neon edge, as the in-game plates
  const lum = ((fill >> 16) & 255) * 0.3 + ((fill >> 8) & 255) * 0.59 + (fill & 255) * 0.11
  if (lum < 80 && w > 8 && h > 8) {
    // edge as four strips (not a full fill under the face: big panels cost twice the pixels)
    g.fillStyle(THEME.edge, 0.85)
    g.fillRect(x + 1, y + 1, w - 2, 1).fillRect(x + 1, y + h - 2, w - 2, 1)
    g.fillRect(x + 1, y + 2, 1, h - 4).fillRect(x + w - 2, y + 2, 1, h - 4)
    g.fillStyle(fill, 1)
    g.fillRect(x + 2, y + 2, w - 4, h - 4)
  } else {
    g.fillStyle(fill, 1)
    g.fillRect(x + 1, y + 1, w - 2, h - 2)
  }
  if (light !== undefined) {
    g.fillStyle(light, 1)
    g.fillRect(x + 2, y + 1, w - 4, 1)
  }
  if (dark !== undefined) {
    g.fillStyle(dark, 1)
    g.fillRect(x + 1, y + h - 3, w - 2, 2)
  }
}

export const darken = (c: number, k: number): number => {
  const r = ((c >> 16) & 255) * k
  const g = ((c >> 8) & 255) * k
  const b = (c & 255) * k
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)
}

export const lighten = (c: number, k: number): number => {
  const f = (v: number) => Math.round(v + (255 - v) * k)
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255)
}
