// Runs the ?diag=1&auto=1 diagnostics in Chrome for a number of real seconds and saves the report.
// Usage: node tools/audio-diag-run.mjs <out.json> [seconds=230] [base-url] [extra-query]
// Needs the dev server. Uses the installed Chrome when PW_CHROMIUM_PATH is set. The page gets one
// click first (browsers start audio only after a gesture), and the tab stays in front.
// P90_THROTTLE=4 slows the page's CPU 4x (a phone-like main thread) through the DevTools protocol.
// P90_SETTINGS='{"quality":"alta","musicIdentity":"arcade"}' is merged into the saved settings before the page loads.
import { chromium } from "@playwright/test"
import { writeFileSync } from "node:fs"

const out = process.argv[2] ?? "diag.json"
const seconds = Number(process.argv[3] ?? 230)
const base = process.argv[4] ?? "http://localhost:5173/"
const extra = process.argv[5] ?? ""
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required"] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
const throttle = Number(process.env.P90_THROTTLE ?? 0)
if (throttle > 1) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: throttle })
if (process.env.P90_SETTINGS) {
  await page.addInitScript((extra) => {
    const key = "perfect90.settings.v1"
    let cur = {}
    try {
      cur = JSON.parse(localStorage.getItem(key) ?? "{}") ?? {}
    } catch {}
    localStorage.setItem(key, JSON.stringify({ ...cur, ...JSON.parse(extra) }))
  }, process.env.P90_SETTINGS)
}
page.on("pageerror", (e) => errors.push("pageerror: " + e.message))
page.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text()))
await page.goto(`${base}?variant=reverse&diag=1&auto=1${extra}`)
await page.waitForFunction(() => window.__P90__?.scene?.isActive("MainMenu"), null, { timeout: 30000 })
await page.mouse.click(640, 700)
await page.waitForTimeout(seconds * 1000)
const report = await page.evaluate(() => window.__P90_DIAG__?.())
writeFileSync(out, JSON.stringify({ ...report, errosDaPagina: errors }, null, 1))
console.log(JSON.stringify({ resumo: report?.resumo, partidas: report?.partidas, erros: errors.slice(0, 5) }, null, 1))
await browser.close()
