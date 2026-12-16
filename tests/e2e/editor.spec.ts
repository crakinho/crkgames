import { expect, test } from "@playwright/test"

const SHOTS = "docs/screenshots"

/**
 * Internal phrase editor (?editor=1): never reachable from the game; edits, validates, keeps
 * drafts, exports/imports, and sends a phrase to Treino (?treino=previa) where it plays.
 */
test("editor: hidden from the game, edit with validation, hold by drag, draft + export/import, test in Treino", async ({ page, context }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(String(e)))
  await page.setViewportSize({ width: 1280, height: 860 })

  // the game build never mentions the editor in the first screen
  await page.goto("/")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  expect(await page.locator("#ed").count()).toBe(0)

  await page.goto("/?editor=1")
  await page.waitForSelector(".grid")
  expect(await page.locator("#list div").count()).toBe(60)
  await page.screenshot({ path: `${SHOTS}/editor-desktop.png`, fullPage: true })

  // new phrase: name gives the id; a hold drawn by dragging; validation stays green
  await page.click("#new")
  await page.fill("#name", "Tabela Teste")
  await page.press("#name", "Tab")
  await expect(page.locator("main")).toContainText("id: tabela-teste")
  await page.click('button.tool[data-t="hold"]')
  const from = await page.locator('.cell[data-step="6"][data-row="C"]').boundingBox()
  const to = await page.locator('.cell[data-step="7"][data-row="C"]').boundingBox()
  await page.mouse.move(from!.x + 5, from!.y + 5)
  await page.mouse.down()
  await page.mouse.move(to!.x + 5, to!.y + 5, { steps: 4 })
  await page.mouse.up()
  await expect(page.locator("#text")).toHaveValue(/C~1/)
  await expect(page.locator(".box").first()).toContainText("Pronta para o catálogo")

  // an unplayable chord is caught with the catalog's own rule
  await page.click('button.diff[data-d="h"]')
  await page.click('button.tool[data-t="tap"]')
  await page.click('.cell[data-step="0"][data-row="C"]')
  await expect(page.locator(".box").first()).toContainText("polegar")
  await page.screenshot({ path: `${SHOTS}/editor-validacao.png`, fullPage: true })
  await page.click('.cell[data-step="0"][data-row="C"]')
  await expect(page.locator(".box").first()).toContainText("Pronta para o catálogo")

  // draft kept on the device; export, then import the same file back
  await page.click("#save")
  await expect(page.locator("#status")).toContainText("tabela-teste")
  const dl = page.waitForEvent("download")
  await page.click("#exp")
  const file = await (await dl).path()
  await page.reload()
  await page.waitForSelector(".grid")
  expect(await page.locator("#list div").count()).toBe(61)
  await page.setInputFiles("#file", file!)
  await expect(page.locator("#status")).toContainText("1 frase(s) importada(s)")

  // editing a catalog phrase raises its version
  await page.fill("#q", "pivô")
  await page.click("#list div")
  await expect(page.locator("main")).toContainText("versão 1 (catálogo v1)")
  await page.click('.cell[data-step="1"][data-row="D"]')
  await expect(page.locator("main")).toContainText("versão 2 (catálogo v1)")

  // test in Treino: opens the game straight into Treino with the phrase, and VER plays it clean
  await page.fill("#q", "tabela teste")
  await page.click("#list div")
  const popup = context.waitForEvent("page")
  await page.click("#test")
  const game = await popup
  await game.setViewportSize({ width: 844, height: 390 })
  await game.waitForFunction(() => (window as any).__P90__?.scene.isActive("Training"), null, { timeout: 30_000 })
  const name = await game.evaluate(() => (window as any).__P90__.scene.getScene("Training").phrase.name)
  expect(name).toMatch(/TABELA TESTE.*PRÉVIA/)
  await game.screenshot({ path: `${SHOTS}/editor-previa-treino.png` })
  expect(errors).toEqual([])
})

test("editor in portrait (phone width) stays usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/?editor=1")
  await page.waitForSelector(".grid")
  const box = await page.locator("main").boundingBox()
  expect(box!.width).toBeGreaterThan(360)
  await page.screenshot({ path: `${SHOTS}/editor-retrato.png`, fullPage: true })
})
