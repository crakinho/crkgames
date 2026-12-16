import { expect, test, type Page } from "@playwright/test"
import { writeFileSync } from "node:fs"

/**
 * Audio clock in the real browser (0.10): the match runs on master time disciplined to the
 * AudioContext; the music must not re-anchor in steady play, nothing may be scheduled in the past,
 * and pause, orientation change and app suspension must not make the match clock jump.
 * Headless Chromium has a real AudioContext (fake output device); autoplay is allowed by a flag.
 */
test.use({
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: ["--autoplay-policy=no-user-gesture-required"],
  },
})

type Probe = { t: number; match: number; state: string; ctx: string; method: string; corr: number; rebases: number; samples: number; scheduled: number; late: number; clamped: number; snaps: number }

const probe = (page: Page): Promise<Probe> =>
  page.evaluate(() => {
    const g = (window as any).__P90__
    const svc = g.registry.get("services")
    const sc = g.scene.getScene("Match")
    const m = sc.music
    return {
      t: performance.now(),
      match: sc.session.renderTimeMs,
      state: sc.session.lifecycle.state,
      ctx: g.sound.context.state,
      method: svc.audioSync.method,
      corr: svc.audioSync.correction,
      rebases: svc.audioSync.stats.rebases,
      samples: svc.audioSync.stats.samples,
      scheduled: m?.scheduled ?? -1,
      late: m?.late ?? -1,
      clamped: m?.clamped ?? -1,
      snaps: m?.clock.snaps ?? -1,
    }
  })

/** Watches the match clock every animation frame; returns the biggest jump between frames (ms). */
async function watchJumps(page: Page, ms: number): Promise<number> {
  return page.evaluate(
    (ms) =>
      new Promise<number>((done) => {
        const sc = (window as any).__P90__.scene.getScene("Match")
        let last = sc.session.renderTimeMs
        let max = 0
        const t0 = performance.now()
        const f = () => {
          const now = sc.session.renderTimeMs
          max = Math.max(max, now - last)
          last = now
          if (performance.now() - t0 < ms) requestAnimationFrame(f)
          else done(max)
        }
        requestAnimationFrame(f)
      }),
    ms,
  )
}

const resume = (page: Page) => page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.resume(performance.now()))
const running = (page: Page) => page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match").session.lifecycle.state === "running", null, { timeout: 15_000 })

test("audio clock: steady play, pause/resume, orientation change and suspension in a real match", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(String(e)))
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto("/?variant=reverse")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.mouse.click(10, 10)
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 10_000 })
  await page.waitForTimeout(300)
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 10_000 })
  await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match").music?.scheduled > 20, null, { timeout: 15_000 })
  const rows: Record<string, unknown>[] = []
  const mark = async (stage: string, extra: Record<string, unknown> = {}) => {
    const p = await probe(page)
    rows.push({ stage, ...p, ...extra })
    return p
  }

  // 1) steady play, 10 s
  const a0 = await mark("início")
  expect(a0.method).not.toBe("none")
  const jumpSteady = await watchJumps(page, 10_000)
  const a1 = await mark("10 s de jogo", { maxFrameJump: Math.round(jumpSteady) })
  expect(a1.late).toBe(0)
  expect(a1.snaps - a0.snaps).toBe(0)
  expect(a1.scheduled).toBeGreaterThan(a0.scheduled + 50)

  // 2) pause 2 s, resume (countdown), 4 s of play
  await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").pause())
  const pz = await mark("pausado")
  expect(pz.state).toBe("paused")
  await page.waitForTimeout(2000)
  const pz2 = await probe(page)
  expect(pz2.match).toBe(pz.match)
  await resume(page)
  await running(page)
  const jumpResume = await watchJumps(page, 4000)
  const b1 = await mark("após pausa", { maxFrameJump: Math.round(jumpResume) })
  expect(b1.late).toBe(0)
  expect(b1.snaps - a1.snaps).toBe(0)
  // the music is back (how many voices depends on the moment of play: a kickoff or set piece is sparse)
  expect(b1.scheduled).toBeGreaterThan(pz.scheduled)
  expect(jumpResume).toBeLessThan(260)

  // 3) orientation change: the game pauses and rebuilds; resume
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match").session.lifecycle.state === "paused", null, { timeout: 5000 })
  await page.waitForTimeout(600)
  await resume(page)
  await running(page)
  const jumpRotate = await watchJumps(page, 4000)
  const c1 = await mark("após girar (retrato)", { maxFrameJump: Math.round(jumpRotate) })
  expect(c1.late).toBe(0)
  expect(c1.snaps - b1.snaps).toBe(0)
  expect(jumpRotate).toBeLessThan(260)
  await page.screenshot({ path: "docs/screenshots/audio-apos-girar-retrato.png" })

  // 4) app to the background: page hidden (the game pauses) and the audio context suspended 3 s
  await page.evaluate(async () => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true })
    Object.defineProperty(document, "hidden", { value: true, configurable: true })
    document.dispatchEvent(new Event("visibilitychange"))
    // in a real background nothing can resume the audio; Phaser resumes it on focus/visible events,
    // which headless Chromium may send under load, so resume is held until the app "comes back"
    const ctx = (window as any).__P90__.sound.context
    ;(window as any).__heldResume = ctx.resume.bind(ctx)
    ctx.resume = () => Promise.resolve()
    await ctx.suspend()
  })
  const s0 = await mark("em segundo plano")
  expect(s0.state).toBe("paused")
  expect(s0.ctx).toBe("suspended")
  await page.waitForTimeout(3000)
  await page.evaluate(async () => {
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true })
    Object.defineProperty(document, "hidden", { value: false, configurable: true })
    document.dispatchEvent(new Event("visibilitychange"))
    const ctx = (window as any).__P90__.sound.context
    ctx.resume = (window as any).__heldResume
    await ctx.resume()
  })
  await resume(page)
  await running(page)
  const jumpSuspend = await watchJumps(page, 5000)
  const d1 = await mark("volta do segundo plano", { maxFrameJump: Math.round(jumpSuspend) })
  expect(d1.ctx).toBe("running")
  expect(d1.late).toBe(0)
  expect(d1.rebases).toBeGreaterThan(s0.rebases)
  // the music is back (how many voices depends on the moment of play: a set piece is sparse)
  expect(d1.scheduled).toBeGreaterThan(s0.scheduled)
  expect(Math.abs(d1.corr - s0.corr)).toBeLessThan(25)
  expect(jumpSuspend).toBeLessThan(260)

  writeFileSync("docs/audit/audio-browser-0.11.0.json", JSON.stringify(rows, null, 2))
  console.table(rows)
  expect(errors).toEqual([])
})

test("calibration (audio step): every click after the first is handed to the audio clock ahead of its beat", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto("/")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.mouse.click(10, 10)
  await page.evaluate(() => {
    const g = (window as any).__P90__
    g.scene.getScenes(true).forEach((s: any) => g.scene.stop(s.sys.settings.key))
    g.scene.start("Calibration", { mode: "audio" })
  })
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Calibration"), null, { timeout: 10_000 })
  await page.waitForTimeout(4000)
  const r = await page.evaluate(() => {
    const sc = (window as any).__P90__.scene.getScene("Calibration")
    return { beats: sc.beats.length, ahead: sc.scheduledAhead }
  })
  expect(r.beats).toBeGreaterThan(5)
  expect(r.ahead).toBeGreaterThanOrEqual(r.beats - 1)
})
