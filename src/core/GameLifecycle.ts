import { GAME } from "../config/game.config"

export type LifecycleState = "running" | "paused" | "countdown"

/** Pause / resume with a fair countdown. Real time only; the match clock is stopped meanwhile. */
export class GameLifecycle {
  state: LifecycleState = "running"
  private resumeAt = 0

  pause(): boolean {
    if (this.state === "paused") return false
    this.state = "paused"
    return true
  }

  requestResume(realNow: number): void {
    if (this.state !== "paused") return
    this.state = "countdown"
    this.resumeAt = realNow + GAME.resumeCountdownMs
  }

  /** Returns true when the countdown just finished. */
  update(realNow: number): boolean {
    if (this.state === "countdown" && realNow >= this.resumeAt) {
      this.state = "running"
      return true
    }
    return false
  }

  countdownLeft(realNow: number): number {
    return this.state === "countdown" ? Math.max(0, this.resumeAt - realNow) : 0
  }
}
