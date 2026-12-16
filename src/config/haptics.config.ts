import type { SpecialKind } from "./special.config"

/**
 * Vibration patterns. `phone`: navigator.vibrate pattern (on, off, on... in ms) — phones only allow
 * on/off, so strength is the length of the pulses. `pad`: controller rumble pulses (ms, strong and
 * weak motor 0..1). `priority`: a pattern never cuts a more important one still playing.
 */
export interface HapticPattern {
  phone: number[]
  pad: { ms: number; strong: number; weak: number; gap?: number }[]
  priority: number
}

const P = (phone: number[], pad: HapticPattern["pad"], priority: number): HapticPattern => ({ phone, pad, priority })

export const HAPTICS = {
  /** Strength: multiplies phone pulse lengths and controller magnitudes. */
  intensity: { leve: { phone: 0.6, pad: 0.5 }, normal: { phone: 1, pad: 0.8 }, forte: { phone: 1.5, pad: 1 } },
  /** Below this gap (ms) a new low-priority pattern is dropped. */
  minGapMs: 70,
  patterns: {
    perfect: P([18], [{ ms: 40, strong: 0.25, weak: 0.7 }], 1),
    good: P([9], [{ ms: 30, strong: 0, weak: 0.45 }], 1),
    miss: P([14, 45, 14], [{ ms: 35, strong: 0.5, weak: 0, gap: 45 }, { ms: 35, strong: 0.5, weak: 0 }], 1),
    chord: P([16, 30, 16], [{ ms: 35, strong: 0.45, weak: 0.6, gap: 30 }, { ms: 35, strong: 0.45, weak: 0.6 }], 1),
    holdStart: P([20], [{ ms: 45, strong: 0.3, weak: 0.6 }], 1),
    holdTick: P([6], [{ ms: 22, strong: 0, weak: 0.3 }], 0),
    holdDone: P([35], [{ ms: 90, strong: 0.6, weak: 0.8 }], 2),
    holdBroken: P([10, 30, 10], [{ ms: 30, strong: 0.35, weak: 0, gap: 30 }, { ms: 30, strong: 0.35, weak: 0 }], 1),
    combo: P([20, 40, 20, 40, 32], [{ ms: 40, strong: 0.2, weak: 0.6, gap: 40 }, { ms: 40, strong: 0.3, weak: 0.7, gap: 40 }, { ms: 70, strong: 0.5, weak: 0.9 }], 2),
    /** Three rising pulses. */
    specialReady: P([12, 55, 20, 55, 32], [{ ms: 40, strong: 0.15, weak: 0.4, gap: 55 }, { ms: 50, strong: 0.35, weak: 0.6, gap: 55 }, { ms: 70, strong: 0.6, weak: 0.9 }], 2),
    post: P([45, 30, 15], [{ ms: 90, strong: 0.9, weak: 0.4, gap: 30 }, { ms: 40, strong: 0.3, weak: 0.2 }], 3),
    critical: P([25, 60, 25], [{ ms: 50, strong: 0.5, weak: 0.3, gap: 60 }, { ms: 50, strong: 0.5, weak: 0.3 }], 3),
    goalFor: P([80, 60, 80, 60, 160], [{ ms: 120, strong: 0.6, weak: 1, gap: 60 }, { ms: 120, strong: 0.6, weak: 1, gap: 60 }, { ms: 260, strong: 1, weak: 1 }], 4),
    goalAgainst: P([140, 80, 60], [{ ms: 220, strong: 1, weak: 0.2, gap: 80 }, { ms: 80, strong: 0.4, weak: 0 }], 4),
    test: P([18, 120, 12, 55, 20, 55, 32], [{ ms: 40, strong: 0.25, weak: 0.7, gap: 120 }, { ms: 40, strong: 0.15, weak: 0.4, gap: 55 }, { ms: 50, strong: 0.35, weak: 0.6, gap: 55 }, { ms: 70, strong: 0.6, weak: 0.9 }], 4),
  } as Record<string, HapticPattern>,
  /** Each special has its own signature. */
  special: {
    "power-shot": P([70], [{ ms: 160, strong: 1, weak: 0.5 }], 3),
    cross: P([25, 40, 25], [{ ms: 50, strong: 0.3, weak: 0.7, gap: 40 }, { ms: 50, strong: 0.3, weak: 0.7 }], 3),
    "super-run": P([15, 30, 15, 30, 45], [{ ms: 30, strong: 0.3, weak: 0.6, gap: 30 }, { ms: 30, strong: 0.5, weak: 0.7, gap: 30 }, { ms: 80, strong: 0.8, weak: 0.9 }], 3),
    "vision-pass": P([20, 30, 35], [{ ms: 40, strong: 0.2, weak: 0.6, gap: 30 }, { ms: 70, strong: 0.4, weak: 0.9 }], 3),
    "total-press": P([30, 30, 30, 30, 30], [{ ms: 40, strong: 0.6, weak: 0.3, gap: 30 }, { ms: 40, strong: 0.6, weak: 0.3, gap: 30 }, { ms: 40, strong: 0.6, weak: 0.3 }], 3),
    "monster-save": P([90], [{ ms: 180, strong: 1, weak: 0.8 }], 3),
  } as Record<SpecialKind, HapticPattern>,
}
