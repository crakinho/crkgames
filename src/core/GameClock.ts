import { GAME } from "../config/game.config"

/**
 * Maps real (monotonic) time to match time. Match time only advances while running,
 * so pauses never shift note timings. Input timestamps are converted with `toMatch`.
 */
export class GameClock {
  private matchMs = 0
  private anchorReal = -1
  private running = false

  /**
   * `ref` maps real timestamps (performance.now, input timestamps) to the reference time: the
   * audio-disciplined master time when a sound card is there (AudioClockSync.map), else identity.
   */
  constructor(private readonly maxFrameMs: number = GAME.maxFrameMs, private readonly ref: (real: number) => number = (r) => r) {}

  get now(): number {
    return this.matchMs
  }

  get isRunning(): boolean {
    return this.running
  }

  start(realNow: number): void {
    this.anchorReal = this.ref(realNow)
    this.running = true
  }

  stop(): void {
    this.running = false
  }

  /** Advances to the given real time; returns the match ms elapsed. */
  advance(real: number): number {
    const realNow = this.ref(real)
    if (!this.running) {
      this.anchorReal = realNow
      return 0
    }
    if (this.anchorReal < 0) this.anchorReal = realNow
    let delta = realNow - this.anchorReal
    this.anchorReal = realNow
    if (delta < 0) delta = 0
    if (delta > this.maxFrameMs) delta = this.maxFrameMs
    this.matchMs += delta
    return delta
  }

  /** Converts a real timestamp (same clock as `advance`) to match time. */
  toMatch(realTs: number): number {
    return this.matchMs + (this.ref(realTs) - this.anchorReal)
  }

  /**
   * Match time at a real instant between frames, without advancing (the music scheduler wakes on
   * its own timer: it must not read the time of the last frame, which can be a frame old).
   */
  peek(realNow: number): number {
    if (!this.running || this.anchorReal < 0) return this.matchMs
    return this.matchMs + Math.max(0, Math.min(this.maxFrameMs, this.ref(realNow) - this.anchorReal))
  }

  /** Test helper: advance match time directly. */
  advanceBy(ms: number): void {
    this.matchMs += ms
  }
}
