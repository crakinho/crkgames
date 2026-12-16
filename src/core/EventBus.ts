type Handler<T> = (payload: T) => void

/** Small typed event bus. Each subscription returns its own unsubscribe function. */
export class EventBus<Events extends object> {
  private handlers = new Map<keyof Events, Set<Handler<never>>>()

  on<K extends keyof Events>(name: K, fn: Handler<Events[K]>): () => void {
    let set = this.handlers.get(name)
    if (!set) {
      set = new Set()
      this.handlers.set(name, set)
    }
    set.add(fn as Handler<never>)
    return () => this.off(name, fn)
  }

  off<K extends keyof Events>(name: K, fn: Handler<Events[K]>): void {
    this.handlers.get(name)?.delete(fn as Handler<never>)
  }

  emit<K extends keyof Events>(name: K, payload: Events[K]): void {
    const set = this.handlers.get(name)
    if (!set) return
    for (const fn of [...set]) (fn as Handler<Events[K]>)(payload)
  }

  clear(): void {
    this.handlers.clear()
  }

  count(): number {
    let n = 0
    for (const s of this.handlers.values()) n += s.size
    return n
  }
}
