import { expect, test, type Page } from "@playwright/test"

const SHOTS = "docs/screenshots"

/** Treino (0.10) with simulated touches on the real buttons, in portrait and landscape. */
for (const [name, w, h] of [
  ["retrato", 390, 844],
  ["paisagem", 844, 390],
] as const) {
  test(`Treino (${name}): menu, choose a phrase, VER plays it alone, TREINAR with touches, SAIR keeps the choice`, async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(String(e)))
    await page.setViewportSize({ width: w, height: h })
    await page.goto("/?variant=reverse")
    await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
    // menu → TREINO (keyboard focus: third button, after JOGAR and COPA)
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Training"), null, { timeout: 10_000 })
    // next phrase, normal, 100%
    const first = await phrase(page)
    await clickText(page, ">", 1)
    const second = await phrase(page)
    expect(second).not.toBe(first)
    await page.screenshot({ path: `${SHOTS}/treino-setup-${name}.png` })
    // VER: the phrase plays itself (every note perfect, nobody touching)
    await clickText(page, "VER")
    await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Training").session?.results.length >= 1, null, { timeout: 30_000 })
    const demo = await page.evaluate(() => (window as any).__P90__.scene.getScene("Training").session.results[0])
    expect(demo.misses).toBe(0)
    expect(demo.completed).toBe(true)
    await page.screenshot({ path: `${SHOTS}/treino-demo-${name}.png` })
    // SAIR → setup, same phrase still chosen
    await clickText(page, "SAIR")
    await page.waitForFunction(() => !(window as any).__P90__.scene.getScene("Training").session, null, { timeout: 10_000 })
    expect(await phrase(page)).toBe(second)
    // TREINAR: touches on the real buttons at each note's time (CDP touch events)
    await clickText(page, "TREINAR")
    await page.waitForFunction(() => !!(window as any).__P90__.scene.getScene("Training").session, null, { timeout: 10_000 })
    const cdp = await page.context().newCDPSession(page)
    const played = new Set<number>()
    const t0 = Date.now()
    while (Date.now() - t0 < 25_000) {
      const r = await page.evaluate(() => {
        const sc = (window as any).__P90__.scene.getScene("Training")
        const s = sc.session
        if (s.results.length >= 1) return { done: true, notes: [] as { id: number; lanes: number[]; in: number; hold: number }[] }
        const c = sc.game.canvas.getBoundingClientRect()
        const k = c.width / (sc.scale.width / sc.cameras.main.zoom)
        const pos = (l: number) => {
          const b = sc.buttons[l]
          return { x: c.left + (b.x + b.w / 2) * k, y: c.top + (b.y + b.h / 2) * k }
        }
        const now = performance.now() - sc.realStart
        const notes = s.rhythm.queue.items
          .filter((n: any) => n.state === "pending" && n.idealMs - now < 120)
          .map((n: any) => ({ id: n.id, lanes: n.kind === "chord" && n.lane2 !== undefined ? [n.lane, n.lane2] : [n.lane], in: n.idealMs - now, hold: n.holdMs ?? 0, pts: [] as unknown[] }))
        for (const n of notes) (n as any).pts = n.lanes.map(pos)
        return { done: false, notes }
      })
      if (r.done) break
      for (const n of r.notes as any[]) {
        if (played.has(n.id)) continue
        played.add(n.id)
        await page.waitForTimeout(Math.max(0, n.in - 15))
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: n.pts.map((p: any, i: number) => ({ x: p.x, y: p.y, id: 10 + i })) })
        await page.waitForTimeout(n.hold ? n.hold + 30 : 50)
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
      }
      await page.waitForTimeout(10)
    }
    const loop = await page.evaluate(() => (window as any).__P90__.scene.getScene("Training").session.results[0])
    expect(loop).toBeTruthy()
    // touch on a busy headless renderer is not a human thumb: most notes land, the loop is measured
    expect(loop.hits).toBeGreaterThanOrEqual(Math.ceil(loop.notes * 0.6))
    await page.screenshot({ path: `${SHOTS}/treino-loop-${name}.png` })
    // settings survive a reload (device storage)
    await page.reload()
    await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
    await page.evaluate(() => (window as any).__P90__.scene.getScene("MainMenu").scene.start("Training"))
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Training"), null, { timeout: 10_000 })
    expect(await phrase(page)).toBe(second)
    expect(errors).toEqual([])
  })
}

const phrase = (page: Page) => page.evaluate(() => (window as any).__P90__.scene.getScene("Training").prefs.phrase as string)

/** Clicks the nth game button showing this label (PixelButton). */
async function clickText(page: Page, label: string, nth = 0) {
  const pt = await page.evaluate(
    ([l, n]) => {
      const g = (window as any).__P90__
      const sc = g.scene.getScene("Training")
      const all: any[] = []
      const walk = (o: any) => {
        if (o.list) o.list.forEach(walk)
        if (o.text && typeof o.text === "object" && o.text.text === l && o.list) all.push(o)
      }
      sc.children.list.forEach(walk)
      const b = all[n as number]
      if (!b) return null
      const m = b.getWorldTransformMatrix()
      const c = g.canvas.getBoundingClientRect()
      const k = c.width / (sc.scale.width / sc.cameras.main.zoom)
      return { x: c.left + m.tx * k, y: c.top + m.ty * k }
    },
    [label, nth] as const,
  )
  if (!pt) throw new Error("no button " + label)
  await page.touchscreen.tap(pt.x, pt.y)
  await page.waitForTimeout(300)
}
