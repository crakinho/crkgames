/** Minimal finite state machine with entry callbacks and a time-in-state counter. */
export class StateMachine<S extends string> {
  private current: S
  private since = 0

  constructor(initial: S, private readonly onEnter?: (to: S, from: S) => void) {
    this.current = initial
  }

  get state(): S {
    return this.current
  }

  get enteredAt(): number {
    return this.since
  }

  is(...states: S[]): boolean {
    return states.includes(this.current)
  }

  go(to: S, now: number): void {
    if (to === this.current) return
    const from = this.current
    this.current = to
    this.since = now
    this.onEnter?.(to, from)
  }
}
