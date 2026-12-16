import { expect, test } from "@playwright/test"

/**
 * 0.14 landscape (layout A): centred track with the receivers at 40% of the height. Across the
 * usual landscape shapes the receivers, buttons and special button stay on screen, the climb of
 * the notes is longer than in 0.13.1 (receivers at 50%) and the page raises no error.
 */
const SHAPES = [
  ["16x9", 1280, 720],
  ["16x10", 1280, 800],
  ["ultrawide", 2560, 1080],
  ["celular", 844, 390],
] as const

for (const [name, w, h] of SHAPES) {
  test(`horizontal A (${name})`, async ({ page }) => {
    test.setTimeout(120_000)
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(String(e)))
    await page.setViewportSize({ width: w, height: h })
    await page.goto("/?variant=reverse&seed=9101")
    await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 60_000 })
    await page.evaluate(() => {
      const g = (window as any).__P90__
      for (const s of g.scene.getScenes(true)) s.scene.stop()
      g.scene.start("TeamSelect", {})
    })
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 10_000 })
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match")?.session?.state.phase === "play", null, { timeout: 30_000 })
    await page.waitForTimeout(2500)
    const geo = await page.evaluate(() => {
      const hud = (window as any).__P90__.scene.getScene("HUD")
      const L = hud.L
      return { vw: L.w, vh: L.h, hitY: L.track.hitY, bottomY: L.track.bottomY, hitHalf: L.track.hitHalf, cx: L.track.cx, buttons: L.buttons, special: L.special }
    })
    // the climb: receivers at 40%, notes born above the buttons
    const climb = geo.bottomY - geo.hitY
    const old = geo.bottomY + Math.round(geo.vh * 0.02) - Math.round(geo.vh * 0.5)
    expect(geo.hitY / geo.vh).toBeCloseTo(0.4, 1)
    expect(climb).toBeGreaterThan(old)
    // nothing clipped
    for (const b of geo.buttons) {
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.x + b.w).toBeLessThanOrEqual(geo.vw)
      expect(b.y + b.h).toBeLessThanOrEqual(geo.vh)
    }
    expect(geo.cx - geo.hitHalf).toBeGreaterThanOrEqual(0)
    expect(geo.cx + geo.hitHalf).toBeLessThanOrEqual(geo.vw)
    if (geo.special) expect(geo.special.x + geo.special.r).toBeLessThanOrEqual(geo.vw)
    await page.screenshot({ path: `docs/screenshots/v014/horizontal-A-${name}.png` })
    console.log(`${name}: ${JSON.stringify({ climb, oldClimb: old, vh: geo.vh })}`)
    expect(errors).toEqual([])
  })
}
