/**
 * Storage adapter: the game reads and writes saves through this, never `localStorage` directly,
 * so a packaged build (Capacitor Preferences, files) can swap the backend without touching the game.
 */
export interface KeyValueStore {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

/** Browser storage; private modes and full quotas fail quietly (the game keeps playing). */
export const webStore: KeyValueStore = {
  get(key) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null
    } catch {
      return null
    }
  },
  set(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value)
    } catch {
      /* quota or private mode */
    }
  },
  remove(key) {
    try {
      globalThis.localStorage?.removeItem(key)
    } catch {
      /* ignore */
    }
  },
}

/** In-memory storage (tests, and a fallback when nothing persists). */
export class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>()
  get(key: string) {
    return this.data.get(key) ?? null
  }
  set(key: string, value: string) {
    this.data.set(key, value)
  }
  remove(key: string) {
    this.data.delete(key)
  }
}
