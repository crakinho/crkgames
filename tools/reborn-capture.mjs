// Captures a real match (automatic player) in portrait and landscape phone sizes.
// Usage: node tools/reborn-capture.mjs <out-dir> [base-url]
// P90_DPR sets the device pixel ratio (default 2). Needs the dev server. Uses the installed Chrome when PW_CHROMIUM_PATH is set.
import { chromium } from "@playwright/test"
import { mkdirSync } from "node:fs"

const out = process.argv[2] ?? "captures"
const base = process.argv[3] ?? "http://localhost:5173/"
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required"] })
for (const [name, width, height] of [["retrato", 390, 844], ["paisagem", 844, 390]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(process.env.P90_DPR ?? 2), isMobile: true, hasTouch: true })
  await page.goto(`${base}?variant=reverse&diag=1&auto=1`)
  await page.waitForFunction(() => window.__P90__?.scene?.isActive("Match"), null, { timeout: 40000 })
  const hide = () => document.querySelectorAll("div").forEach((e) => e.textContent?.startsWith("DIAGN") && (e.style.display = "none"))
  for (const [i, wait] of [[1, 9000], [2, 7000], [3, 7000]]) {
    await page.waitForTimeout(wait)
    await page.evaluate(hide)
    await page.screenshot({ path: `${out}/${name}-${i}.png` })
  }
  await page.close()
}
await browser.close()
console.log("ok")
