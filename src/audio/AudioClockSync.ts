/**
 * The audio clock as the time reference (0.10).
 *
 * Inputs, frames and notes live on performance.now(); the music lives on AudioContext time. The
 * two are driven by different oscillators, so they drift apart slowly, and currentTime only moves
 * in render quanta (2.7 ms on desktop, 10–20 ms on some phones). This class measures the relation
 * between the two clocks and exposes a "master" time in milliseconds: performance time, disciplined
 * to follow the audio clock.
 *
 *  - Measurement: AudioContext.getOutputTimestamp() when the browser provides it (the context time
 *    leaving the speaker at a performance time: output latency included); otherwise currentTime
 *    minus outputLatency, through the top of a short window so the render-quantum sawtooth does not
 *    bias it.
 *  - Drift: the correction follows the measured drift at most `slewMsPerSec` (a few ms per second:
 *    nothing moves visibly on the highway, nothing is felt in the hands).
 *  - Discontinuities (the context was suspended, the device changed, the audio thread stalled) are
 *    never followed: the reference is re-based and master time stays continuous. The music, not the
 *    match, re-anchors in that case (BeatClock).
 *  - Without a running context the master time is performance time plus the last correction.
 */
export interface AudioClockLike {
  readonly currentTime: number
  readonly outputLatency?: number
  readonly baseLatency?: number
  readonly state: string
  getOutputTimestamp?: () => { contextTime?: number; performanceTime?: number }
}

export type SyncMethod = "output-timestamp" | "current-time" | "none"

export interface SyncOptions {
  /** Largest correction speed (ms of master time per second of real time). */
  slewMsPerSec: number
  /** A measured jump bigger than this (ms) is a discontinuity, not drift. */
  jumpMs: number
  /** Smoothing of the measured offset (0..1 per sample). */
  ema: number
  /** Window for the top of the currentTime sawtooth (ms). */
  windowMs: number
}

export const SYNC_DEFAULTS: SyncOptions = { slewMsPerSec: 4, jumpMs: 40, ema: 0.05, windowMs: 1000 }

export class AudioClockSync {
  method: SyncMethod = "none"
  private ctx: AudioClockLike | null = null
  /** Filtered audio − performance offset (ms). */
  private offset = NaN
  /** Offset at the last (re)base: the correction is how far it has moved since. */
  private base = NaN
  private corr = 0
  private lastPerf = NaN
  private firstPerf = NaN
  private firstOffset = NaN
  private win: { t: number; v: number }[] = []
  /** After a (re)base the estimate settles (the sawtooth window fills) before any correction. */
  private settleUntil = -Infinity
  readonly stats = { samples: 0, rebases: 0, maxCorrStepMs: 0 }

  constructor(
    readonly opts: SyncOptions = SYNC_DEFAULTS,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.map = this.map.bind(this)
  }

  attach(ctx: AudioClockLike | null): void {
    this.ctx = ctx
    this.lastPerf = NaN
  }

  get attached(): boolean {
    return !!this.ctx
  }

  /** Measures the audio clock (call every frame; cheap). */
  sample(perfNow: number): void {
    const ctx = this.ctx
    if (!ctx || ctx.state !== "running") {
      // suspended / closed: no reference; the next sample re-bases
      this.lastPerf = NaN
      this.win = []
      return
    }
    let raw: number
    const ts = ctx.getOutputTimestamp?.()
    if (ts && ts.contextTime && ts.performanceTime) {
      raw = ts.contextTime * 1000 - ts.performanceTime
      this.method = "output-timestamp"
    } else {
      // currentTime is the scheduling clock: what is heard now left it outputLatency ago
      const v = (ctx.currentTime - (ctx.outputLatency ?? ctx.baseLatency ?? 0)) * 1000 - perfNow
      this.win.push({ t: perfNow, v })
      while (this.win.length && this.win[0].t < perfNow - this.opts.windowMs) this.win.shift()
      raw = Math.max(...this.win.map((w) => w.v))
      this.method = "current-time"
    }
    this.stats.samples++
    if (Number.isNaN(this.lastPerf) || Number.isNaN(this.offset) || Math.abs(raw - this.offset) > this.opts.jumpMs) {
      if (!Number.isNaN(this.offset)) this.stats.rebases++
      this.offset = raw
      this.base = raw - this.corr
      this.win = this.method === "current-time" ? [{ t: perfNow, v: raw }] : []
      if (Number.isNaN(this.firstPerf)) {
        this.firstPerf = perfNow
        this.firstOffset = raw
      }
      this.settleUntil = perfNow + this.opts.windowMs
      this.lastPerf = perfNow
      return
    }
    if (perfNow < this.settleUntil) {
      this.offset = raw
      this.base = raw - this.corr
      if (this.stats.rebases === 0) this.firstOffset = raw
      this.lastPerf = perfNow
      return
    }
    this.offset += (raw - this.offset) * this.opts.ema
    const dt = Math.max(0, perfNow - this.lastPerf)
    const room = (this.opts.slewMsPerSec * dt) / 1000
    const step = Math.max(-room, Math.min(room, this.offset - this.base - this.corr))
    this.corr += step
    this.stats.maxCorrStepMs = Math.max(this.stats.maxCorrStepMs, Math.abs(step))
    this.lastPerf = perfNow
  }

  /** Master time (ms): performance time disciplined to the audio clock. Never goes backwards. */
  map(perfNow: number): number {
    return perfNow + this.corr
  }

  /** Correction applied so far (ms). */
  get correction(): number {
    return this.corr
  }

  /**
   * Audio context time (s) *heard* at a performance-time instant (NaN before the first sample): a
   * sound started at this context time comes out of the speaker at that instant.
   */
  audioAt(perfMs: number): number {
    // the context came back from a suspension since the last frame: re-base before answering (the
    // scheduler's timer can run before the next frame, and the old offset is seconds off)
    if (this.ctx && this.ctx.state === "running" && Number.isNaN(this.lastPerf)) this.sample(this.now())
    return (perfMs + this.offset) / 1000
  }

  /** Measured drift of the audio clock against performance time, parts per million (0 if unknown). */
  driftPpm(perfNow: number): number {
    const span = perfNow - this.firstPerf
    if (!(span > 5000) || this.stats.rebases) return 0
    return ((this.offset - this.firstOffset) / span) * 1e6
  }
}
