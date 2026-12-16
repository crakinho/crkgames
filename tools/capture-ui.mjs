// Captures the navigation screens and the match HUD at the reference viewports.
// Usage: node tools/capture-ui.mjs <out-dir> [base-url]
// Needs the dev server (npm run dev) or a preview server running. Uses the installed Edge/Chrome
// when PW_CHROMIUM_PATH is set.
import { chromium } from "@playwright/test"
import { mkdirSync } from "node:fs"
import { join } from "node:path"

const out = process.argv[2] ?? "captures"
const base = process.argv[3] ?? "http://localhost:5173/?variant=reverse"
const only = (process.env.SCREENS ?? "").split(",").filter(Boolean)
mkdirSync(out, { recursive: true })

const VIEWPORTS = [
  { name: "360x640", width: 360, height: 640, mobile: true },
  { name: "390x844", width: 390, height: 844, mobile: true },
  { name: "844x390", width: 844, height: 390, mobile: true },
  { name: "1280x720", width: 1280, height: 720, mobile: false },
]

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined })
const errors = []

const waitScene = (page, key) => page.waitForFunction((k) => window.__P90__?.scene?.isActive(k), key, { timeout: 30000 })
const go = (page, key, data) =>
  page.evaluate(([k, d]) => {
    const g = window.__P90__
    for (const s of g.scene.getScenes(true)) if (s.sys.settings.key !== k) g.scene.stop(s.sys.settings.key)
    g.scene.start(k, d)
  }, [key, data ?? {}])

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  page.on("pageerror", (e) => errors.push(`${vp.name} pageerror: ${e.message}`))
  page.on("console", (m) => m.type() === "error" && errors.push(`${vp.name} console: ${m.text()}`))
  await page.goto(base)
  await waitScene(page, "MainMenu")
  await page.waitForTimeout(800)
  const shot = async (name) => {
    if (only.length && !only.includes(name)) return
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(out, `${name}-${vp.name}.png`) })
  }
  await shot("menu")
  for (const [name, key, data] of [["equipes", "TeamSelect"], ["copa-equipes", "TeamSelect", { mode: "cup" }], ["config", "Settings"], ["estatisticas", "Statistics"]]) {
    const exists = await page.evaluate((k) => !!window.__P90__.scene.getScene(k), key)
    if (!exists) continue
    await go(page, key, data)
    await waitScene(page, key)
    await shot(name)
  }
  // a real match: HUD while running, the pause menu, then the result of a simulated match (no input)
  if (!only.length || only.some((n) => ["hud", "pausa", "resultado"].includes(n))) {
    await go(page, "Match", { home: "bra", away: "arg", difficulty: "normal", duration: 120, seed: 7 })
    await waitScene(page, "HUD")
    await page.waitForTimeout(6500)
    await shot("hud")
    await page.evaluate(() => window.__P90__.scene.getScene("Match").pause())
    await shot("pausa")
    // the restart confirmation, then the settings over the pause and back
    if (!only.length || only.includes("pausa-confirmar")) {
      await page.keyboard.press("ArrowDown")
      await page.keyboard.press("ArrowDown")
      await page.keyboard.press("Enter")
      await shot("pausa-confirmar")
      await page.keyboard.press("Enter")
      await page.waitForTimeout(300)
    }
    if (!only.length || only.includes("pausa-config")) {
      await page.evaluate(() => {
        const hud = window.__P90__.scene.getScene("HUD")
        hud.pauseMenu.settingsRow.activate()
      })
      await waitScene(page, "Settings")
      await shot("pausa-config")
      await page.keyboard.press("Escape")
      await page.waitForTimeout(400)
      const back = await page.evaluate(() => ({ settings: window.__P90__.scene.isActive("Settings"), paused: window.__P90__.scene.getScene("Match").session.lifecycle.state }))
      if (back.settings || back.paused !== "paused") errors.push(`${vp.name}: voltar das configurações para a pausa falhou ${JSON.stringify(back)}`)
    }
    await page.evaluate(() => {
      const m = window.__P90__.scene.getScene("Match")
      m.session.resume(performance.now())
    })
    await page.waitForTimeout(3600)
    await page.evaluate(() => {
      const m = window.__P90__.scene.getScene("Match")
      for (let i = 0; i < 400 && m.session.state.phase !== "finished"; i++) m.session.advance(500)
    })
    await waitScene(page, "Results").catch(() => errors.push(`${vp.name}: results not reached`))
    await page.waitForTimeout(800)
    await shot("resultado")
    // the same real match shown as a win and as a draw (only the score changes, to check the titles)
    for (const [a, b, name] of [[3, 1, "vitoria"], [2, 2, "empate"]]) {
      await page.evaluate(([a, b]) => {
        const s = window.__P90__.scene.getScene("Results")
        s.scene.restart({ ...s.res, summary: { ...s.res.summary, score: [a, b] } })
      }, [a, b])
      await page.waitForTimeout(700)
      await shot(`resultado-${name}`)
    }
    await go(page, "Statistics")
    await waitScene(page, "Statistics")
    await shot("estatisticas-cheia")
    for (const tab of ["ritmo", "historico"]) {
      await go(page, "Statistics", { tab })
      await waitScene(page, "Statistics")
      await shot(`estatisticas-${tab}`)
    }
    for (const tab of ["controles", "video", "acess"]) {
      await go(page, "Settings", { tab })
      await waitScene(page, "Settings")
      await shot(`config-${tab}`)
    }
  }
  await ctx.close()
}
await browser.close()
console.log(errors.length ? errors.join("\n") : "sem erros de console")
