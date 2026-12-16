/**
 * App lifecycle adapter: when the game must pause (tab hidden, window blurred, app sent to the
 * background). The web uses visibilitychange / blur / pagehide; a packaged build plugs the native
 * app state in here. Returns an unsubscribe function.
 */
export interface LifecycleAdapter {
  onSuspend(fn: (reason: "hidden" | "blur" | "pagehide") => void): () => void
}

export const webLifecycle: LifecycleAdapter = {
  onSuspend(fn) {
    if (typeof window === "undefined" || typeof document === "undefined") return () => {}
    const blur = () => fn("blur")
    const vis = () => {
      if (document.hidden) fn("hidden")
    }
    const hide = () => fn("pagehide")
    window.addEventListener("blur", blur)
    document.addEventListener("visibilitychange", vis)
    window.addEventListener("pagehide", hide)
    return () => {
      window.removeEventListener("blur", blur)
      document.removeEventListener("visibilitychange", vis)
      window.removeEventListener("pagehide", hide)
    }
  },
}

/** Manual lifecycle (tests): call suspend() to simulate the app going to the background. */
export class ManualLifecycle implements LifecycleAdapter {
  private fns = new Set<(r: "hidden" | "blur" | "pagehide") => void>()
  onSuspend(fn: (r: "hidden" | "blur" | "pagehide") => void) {
    this.fns.add(fn)
    return () => this.fns.delete(fn)
  }
  suspend(r: "hidden" | "blur" | "pagehide" = "hidden"): void {
    for (const f of this.fns) f(r)
  }
}
