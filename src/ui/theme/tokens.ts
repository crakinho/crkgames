/**
 * Design tokens shared by menus, HUD, highway and results: one sports graphic system.
 * Pixel values are in internal (270-short-side) pixels.
 */
export const TOKENS = {
  color: {
    ink: 0x101a35,
    graphite: 0x1a2648,
    graphiteLight: 0x24355f,
    lane: 0x0a1028,
    white: 0xfff2dc,
    yellow: 0xffd029,
    green: 0x20d065,
    blue: 0x2f7dff,
    red: 0xff3f8f,
    danger: 0xff3b4f,
    dim: 0x8a95b8,
  },
  /** Column colors, the same in every mode: PASSE blue, CONDUÇÃO yellow, CHUTE green, DRIBLE pink (the in-game arcade set). */
  lane: [0x2f7dff, 0xffc61f, 0x20d065, 0xff3f8f] as const,
  laneDark: [0x1d55b8, 0xc79400, 0x14904a, 0xc22a6c] as const,
  /** Bitmap fonts: big (5x7 with outline), plain (5x7 for light backgrounds), small (3x5, sparing use). */
  type: { title: 22, heading: 11, body: 11, caption: 8 },
  space: { xs: 2, s: 4, m: 8, l: 12, xl: 20 },
  shadow: { offset: 2, alpha: 0.35 },
  state: { pressedOffset: 2, flashMs: 90, focusMark: 0xffd029 },
  motion: { pulseMs: 240, popupMs: 520 },
} as const
