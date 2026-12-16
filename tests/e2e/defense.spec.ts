import { expect, test } from "@playwright/test"

const SHOTS = "docs/screenshots"

/**
 * 0.11 P2: a defensive note that can win the ball back carries a pixel ball on its corner, shown
 * from the moment the note appears (the player sees the chance before hitting it). Portrait runs the
 * Reverse Highway, landscape the classic track.
 */
for (const [name, w, h, variant] of [
  ["retrato", 390, 844, "reverse"],
  ["paisagem", 844, 390, "classic"],
] as const) {
  test(`chance de roubar (${name}): defensive notes with a chance show the ball mark early; the others do not`, async ({ page }) => {
    test.setTimeout(150_000)
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(String(e)))
    await page.setViewportSize({ width: w, height: h })
    await page.goto(`/?variant=${variant}&seed=3`)
    await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
    await page.keyboard.press("Enter")
    await page.waitForTimeout(500)
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
    // wait for a pending chance note between 25% and 75% of its lead, then freeze the match
    await page.evaluate(() => {
      const g = (window as any).__P90__
      const s = g.scene.getScene("Match").session
      const lead = s.rhythm.difficulty.leadMs
      const iv = setInterval(() => {
        const now = s.state.timeMs
        const c = s.rhythm.queue.items.find((c: any) => c.state === "pending" && c.chance && (c.idealMs - now) / lead < 0.75 && (c.idealMs - now) / lead > 0.25)
        if (!c) return
        clearInterval(iv)
        for (const sc of g.scene.getScenes(true)) if (sc.scene.key === "Match" || sc.scene.key === "HUD") sc.scene.pause()
        ;(window as any).__chance = c.id
      }, 5)
    })
    await page.waitForFunction(() => (window as any).__chance !== undefined, null, { timeout: 120_000, polling: 100 })
    await page.waitForTimeout(150)
    const r = await page.evaluate(() => {
      const g = (window as any).__P90__
      const s = g.scene.getScene("Match").session
      const now = s.state.timeMs
      const lead = s.rhythm.difficulty.leadMs
      const visible = (c: any) => c.state === "pending" && c.role !== "sub" && c.idealMs - now < lead && c.idealMs - now > 0
      const pending = s.rhythm.queue.items.filter(visible)
      let balls = 0
      // getScenes(false): the match and HUD are paused, and paused scenes are not "active"
      for (const sc of g.scene.getScenes(false)) {
        const walk = (o: any) => {
          if (o.list) o.list.forEach(walk)
          if (o.texture?.key === "nchance" && o.visible) balls++
        }
        sc.children.list.forEach(walk)
      }
      return { balls, chance: pending.filter((c: any) => c.chance).length, plain: pending.filter((c: any) => !c.chance).length }
    })
    expect(r.chance).toBeGreaterThanOrEqual(1)
    expect(r.balls).toBeGreaterThanOrEqual(1)
    expect(r.balls).toBeLessThanOrEqual(r.chance)
    await page.screenshot({ path: `${SHOTS}/chance-${name}.png` })
    expect(errors).toEqual([])
  })
}
