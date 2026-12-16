/**
 * Input/audio latency offset in ms, subtracted from press timestamps before judging.
 * Exposed in the settings screen; a guided calibration test can later write this value.
 */
export class LatencyCalibration {
  constructor(public offsetMs = 0) {}

  apply(tMs: number): number {
    return tMs - this.offsetMs
  }

  /** Average deviation of a series of test taps (positive = player is late). */
  static fromSamples(deltas: number[]): number {
    if (!deltas.length) return 0
    const sorted = [...deltas].sort((a, b) => a - b)
    const trimmed = sorted.slice(Math.floor(sorted.length * 0.2), Math.ceil(sorted.length * 0.8))
    return Math.round(trimmed.reduce((a, b) => a + b, 0) / trimmed.length)
  }
}
