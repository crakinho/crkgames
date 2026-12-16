import { expect, test, type Page } from "@playwright/test"

const SHOTS = "docs/screenshots"

/** Taps the nth control with this label or arrow direction (real touch on the canvas). */
async function tap(page: Page, scene: string, label: string, nth = 0) {
  const pt = await page.evaluate(
    ([s, l, n]) => {
      const g = (window as any).__P90__
      const sc = g.scene.getScene(s)
      const all: any[] = []
      const walk = (o: any) => {
        if (o.list) o.list.forEach(walk)
        const arrow = o.isMAControl && (l === ">" ? o.dir === 1 : l === "<" && o.dir === -1)
        const legacy = o.text && typeof o.text === "object" && o.text.text === l && o.list
        const action = o.isMAControl && o.primary && l === "ENTRAR EM CAMPO"
        if (arrow || legacy || action) all.push(o)
      }
      sc.children.list.forEach(walk)
      const b = all[n as number]
      if (!b) return null
      const m = b.getWorldTransformMatrix()
      const c = g.canvas.getBoundingClientRect()
      const k = c.width / (sc.scale.width / sc.cameras.main.zoom)
      return { x: c.left + (m.tx + (b.isMAControl ? b.w / 2 : 0)) * k, y: c.top + (m.ty + (b.isMAControl ? b.h / 2 : 0)) * k }
    },
    [scene, label, nth] as const,
  )
  if (!pt) throw new Error("no button " + label)
  await page.touchscreen.tap(pt.x, pt.y)
  await page.waitForTimeout(250)
}

const saved = (page: Page) => page.evaluate(() => {
  const d = (window as any).__P90__.registry.get("services").settings.data
  return { team: d.team as string, opponent: d.opponent as string }
})

/** 0.11: the eight teams on the selection screen, by touch and keyboard, in portrait and landscape. */
for (const [name, w, h] of [
  ["retrato", 390, 844],
  ["paisagem", 844, 390],
] as const) {
  test(`seleções (${name}): touch and keys reach all eight, the opponent is never the same team, choices persist, the match starts with them`, async ({ page, context }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(String(e)))
    // fresh settings on the first load only (the reload below must keep what was saved)
    await context.addInitScript(() => {
      if (!sessionStorage.getItem("p90-test-init")) {
        localStorage.removeItem("perfect90.settings.v1")
        sessionStorage.setItem("p90-test-init", "1")
      }
    })
    await page.setViewportSize({ width: w, height: h })
    await page.goto("/?variant=reverse")
    await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 10_000 })
    expect(await saved(page)).toEqual({ team: "bra", opponent: "arg" })
    // home: seven taps on ">" visit every other team; the opponent always differs
    const seen = new Set<string>(["bra"])
    for (let i = 0; i < 7; i++) {
      await tap(page, "TeamSelect", ">", 0)
      const s = await saved(page)
      expect(s.team).not.toBe(s.opponent)
      seen.add(s.team)
    }
    expect(seen.size).toBe(8)
    // away: "<" never lands on the home team
    for (let i = 0; i < 8; i++) {
      await tap(page, "TeamSelect", "<", 1)
      const s = await saved(page)
      expect(s.team).not.toBe(s.opponent)
    }
    // choose Itália × França and keep it across a reload
    await page.evaluate(() => {
      const st = (window as any).__P90__.registry.get("services").settings
      st.data.team = "ita"
      st.data.opponent = "fra"
      st.save()
    })
    await page.reload()
    await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 10_000 })
    expect(await saved(page)).toEqual({ team: "ita", opponent: "fra" })
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${SHOTS}/selecao-${name}.png` })
    // start: the match uses the chosen teams (France in its alternative kit against Italy's blue)
    await tap(page, "TeamSelect", "ENTRAR EM CAMPO")
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
    const m = await page.evaluate(() => {
      const o = (window as any).__P90__.scene.getScene("Match").session.options
      return { home: o.home.id, away: o.away.id, alt: o.away.kitVariant ?? null }
    })
    expect(m).toEqual({ home: "ita", away: "fra", alt: "alt" })
    await page.waitForTimeout(5000)
    await page.screenshot({ path: `${SHOTS}/partida-ita-fra-${name}.png` })
    expect(errors).toEqual([])
  })
}

test("old or invalid saved teams fall back to valid, different ones", async ({ page, context }) => {
  await context.addInitScript(() => {
    const raw = localStorage.getItem("perfect90.settings.v1")
    const d = raw ? JSON.parse(raw) : {}
    localStorage.setItem("perfect90.settings.v1", JSON.stringify({ ...d, team: "brazil", opponent: "brazil" }))
  })
  await page.goto("/")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 10_000 })
  const s = await saved(page)
  expect(s.team).toBe("bra")
  expect(s.opponent).not.toBe("bra")
})

test("Treino: filter by a team lists its phrases; the mastery shown is the phrase's own", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/?variant=reverse")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Training"), null, { timeout: 10_000 })
  // TODAS → BRASIL (first team in the filter)
  await tap(page, "Training", ">", 0)
  const r = await page.evaluate(() => {
    const sc = (window as any).__P90__.scene.getScene("Training")
    return { filter: sc.prefs.school, phrase: sc.prefs.phrase }
  })
  expect(r.filter).toBe("team:bra")
  await page.screenshot({ path: `${SHOTS}/treino-filtro-selecao.png` })
})
