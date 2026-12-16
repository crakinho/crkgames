/** Fixed-step accumulator. `alpha` is the interpolation factor for rendering. */
export class SimulationClock {
  simMs = 0
  private targetMs = 0

  constructor(readonly stepMs: number) {}

  setTarget(ms: number): void {
    this.targetMs = ms
  }

  /** True while another fixed step fits before the target time. */
  hasStep(): boolean {
    return this.simMs + this.stepMs <= this.targetMs
  }

  step(): number {
    this.simMs += this.stepMs
    return this.stepMs / 1000
  }

  get alpha(): number {
    return Math.min(1, Math.max(0, (this.targetMs - this.simMs) / this.stepMs))
  }
}
