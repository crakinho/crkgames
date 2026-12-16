import { expect, test, type Page } from "@playwright/test"

/**
 * Perfect Shot in the browser: a bot plays the notes on time and confirms the bar on the beat with
 * the same CHUTE column (real key events). The bar must open, be judged and leave no page error.
 */
async function startMatch(p: Page) {
  await p.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 60_000 })
  await p.evaluate(() => {
    const g = (window as any).__P90__
    for (const s of g.scene.getScenes(true)) s.scene.stop()
    g.scene.start("TeamSelect", {})
  })
  await p.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 10_000 })
  // the focused default is INICIAR (Normal difficulty)
  await p.keyboard.press("Enter")
  await p.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 10_000 })
}

async function bot(p: Page) {
  await p.evaluate(() => {
    const w = window as any
    w.__bar = []
    // columns 1-2 on the A and S keys, CHUTE and DRIBLE on the left and right mouse buttons
    w.__mask = 0
    const mouse = (l: number, press: boolean) => {
      const bit = l === 2 ? 1 : 2
      const had = w.__mask
      w.__mask = press ? had | bit : had & ~bit
      const cv = w.__P90__.canvas as HTMLCanvasElement
      const r = cv.getBoundingClientRect()
      const type = press ? (had ? "pointermove" : "pointerdown") : w.__mask ? "pointermove" : "pointerup"
      cv.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", button: l === 2 ? 0 : 2, buttons: w.__mask, bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.3 }))
    }
    const down = (l: number) => (l < 2 ? window.dispatchEvent(new KeyboardEvent("keydown", { code: ["KeyA", "KeyS"][l] })) : mouse(l, true))
    const up = (l: number) => (l < 2 ? window.dispatchEvent(new KeyboardEvent("keyup", { code: ["KeyA", "KeyS"][l] })) : mouse(l, false))
    w.__bot = setInterval(() => {
      const s = w.__P90__.scene.getScene("Match")?.session
      if (!s) return
      if (!s.__h) {
        s.__h = 1
        s.bus.on("SHOT_BAR_OPENED", (e: any) => w.__bar.push({ k: "open", ...e }))
        s.bus.on("SHOT_BAR_RESOLVED", (e: any) => w.__bar.push({ k: "res", ...e }))
      }
      const now = s.renderTimeMs
      for (const c of s.rhythm.queue.items)
        if (c.state === "pending" && !c._sent && !c.chordFirst && c.idealMs - now < 10) {
          c._sent = true
          down(c.lane)
          if (c.kind === "chord") down(c.lane2)
          setTimeout(() => {
            up(c.lane)
            if (c.kind === "chord") up(c.lane2)
          }, c.kind === "hold" ? c.idealMs + c.holdMs - now + 30 : 60)
        }
      const b = s.state.shotBar
      if (b && !b._sent && b.centerMs - now < 10) {
        b._sent = true
        down(b.lane)
        setTimeout(() => up(b.lane), 60)
      }
    }, 4)
  })
}

for (const [name, w, h] of [
  ["retrato", 390, 844],
  ["paisagem", 1280, 720],
] as const) {
  test(`Chute Perfeito (${name}): the bar opens over CHUTE, the confirm is judged`, async ({ page }) => {
    test.setTimeout(240_000)
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(String(e)))
    await page.setViewportSize({ width: w, height: h })
    await page.goto("/?variant=reverse&debug=1&seed=9101")
    await startMatch(page)
    await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match")?.session?.state.phase === "play", null, { timeout: 30_000 })
    await bot(page)
    await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match")?.session?.state.shotBar, null, { timeout: 180_000, polling: 20 })
    // the marker is moving towards the middle of the zone
    await page.waitForTimeout(150)
    await page.screenshot({ path: `docs/screenshots/v014/chute-perfeito-${name}.png` })
    await page.waitForFunction(() => (window as any).__bar.some((x: any) => x.k === "res"), null, { timeout: 10_000 })
    await page.waitForTimeout(120)
    await page.screenshot({ path: `docs/screenshots/v014/chute-perfeito-${name}-resultado.png` })
    const bars = await page.evaluate(() => (window as any).__bar)
    const res = bars.find((x: any) => x.k === "res")
    expect(["perfeito", "excelente", "bom", "regular", "impreciso", "cancelado"]).toContain(res.tier)
    // a bot on time lands in the zone (frame timing in a headless browser allows some slack)
    if (res.tier !== "cancelado") expect(Math.abs(res.offsetMs)).toBeLessThan(bars[0].halfMs)
    expect(errors).toEqual([])
  })
}
