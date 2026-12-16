/** Deterministic PRNG (mulberry32). The whole simulation draws from one instance per match. */
export class SeededRandom {
  private s: number

  constructor(readonly seed: number) {
    this.s = seed >>> 0 || 1
  }

  next(): number {
    let t = (this.s += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next()
  }

  int(min: number, maxInclusive: number): number {
    return Math.floor(this.range(min, maxInclusive + 1))
  }

  chance(p: number): boolean {
    return this.next() < p
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)]
  }

  weighted<T>(items: readonly [T, number][]): T {
    const total = items.reduce((a, [, w]) => a + Math.max(0, w), 0)
    let r = this.next() * total
    for (const [v, w] of items) {
      r -= Math.max(0, w)
      if (r <= 0) return v
    }
    return items[items.length - 1][0]
  }
}
