/**
 * Vibration adapter: the phone motor behind one small interface (navigator.vibrate on the web; a
 * native haptics plugin in a packaged build). The game asks for patterns; the adapter decides how.
 */
export interface VibrationAdapter {
  readonly available: boolean
  /** Pattern of on/off milliseconds (on, off, on...). False when nothing vibrated. */
  vibrate(pattern: number | number[]): boolean
  stop(): void
}

export const webVibration: VibrationAdapter = {
  get available() {
    return typeof navigator !== "undefined" && typeof navigator.vibrate === "function"
  },
  vibrate(pattern) {
    try {
      return typeof navigator !== "undefined" && typeof navigator.vibrate === "function" ? navigator.vibrate(pattern) !== false : false
    } catch {
      return false
    }
  },
  stop() {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(0)
    } catch {
      /* ignore */
    }
  },
}

/** Records instead of vibrating (tests; and "vibration off" keeps the same code path). */
export class RecordingVibration implements VibrationAdapter {
  readonly calls: (number | number[])[] = []
  available = true
  vibrate(pattern: number | number[]): boolean {
    this.calls.push(pattern)
    return true
  }
  stop(): void {
    this.calls.push(0)
  }
}
