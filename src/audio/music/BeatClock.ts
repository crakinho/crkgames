/**
 * Explicit mapping between the monotonic match clock (inputs, notes; ms) and the audio clock
 * (AudioContext.currentTime; s). Re-estimated on every scheduler tick: small jitter is smoothed,
 * any real jump (pause, suspended context, device change) re-anchors at once, so the music never
 * drifts away from the highway.
 */
export class BeatClock {
  private offsetMs = 0
  private anchored = false
  /** Re-anchors after the first (jumps of the match clock against the audio clock). */
  snaps = 0

  constructor(readonly snapMs = 25, readonly smoothing = 0.08) {}

  /** `matchNow` in ms, `audioNow` in s. Returns the current offset (match − audio, ms). */
  update(matchNow: number, audioNow: number): number {
    const o = matchNow - audioNow * 1000
    if (!this.anchored || Math.abs(o - this.offsetMs) > this.snapMs) {
      if (this.anchored) this.snaps++
      this.offsetMs = o
      this.anchored = true
    } else this.offsetMs += (o - this.offsetMs) * this.smoothing
    return this.offsetMs
  }

  reset(): void {
    this.anchored = false
  }

  /** Audio time (s) at which a match-time event must start so it is heard on time. */
  toAudio(matchT: number, outputLatencyMs: number, userOffsetMs: number): number {
    return (matchT - this.offsetMs - outputLatencyMs - userOffsetMs) / 1000
  }

  get offset(): number {
    return this.offsetMs
  }
}
