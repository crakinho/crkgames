import type { RhythmCommand } from "../types/commands"

/** Pending and recently resolved commands. Old entries are recycled to avoid unbounded growth. */
export class CommandQueue {
  readonly items: RhythmCommand[] = []
  private nextId = 1

  newId(): number {
    return this.nextId++
  }

  add(c: RhythmCommand): void {
    this.items.push(c)
  }

  get(id: number): RhythmCommand | undefined {
    return this.items.find((c) => c.id === id)
  }

  pending(): RhythmCommand[] {
    return this.items.filter((c) => c.state === "pending")
  }

  /** Drops resolved commands older than `keepMs`. */
  prune(nowMs: number, keepMs = 1500): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const c = this.items[i]
      if (c.state !== "pending" && (c.resolvedMs ?? 0) < nowMs - keepMs) this.items.splice(i, 1)
    }
  }

  clear(): void {
    this.items.length = 0
  }
}
