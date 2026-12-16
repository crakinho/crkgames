// COPA screenshots, portrait and landscape: team choice, groups, round results, bracket, duel, champion.
// node tools/perf/cup-shots.mjs <baseUrl> [outDir]
// Match results are handed to the cup screen directly (the matches themselves are covered by the
// e2e test); the duel screenshot is a real duel turn on the rhythm engine.
import { chromium } from "@playwright/test"
import { mkdirSync } from "node:fs"

const base = process.argv[2] ?? "http://localhost:4173"
const out = process.argv[3] ?? "docs/screenshots/copa"
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined })

const active = (p, key) => p.waitForFunction((k) => window.__P90__?.scene.isActive(k), key, { timeout: 30000 })
const cup = (p) => p.evaluate(() => window.__P90__.registry.get("services").cup.cup)
const toCup = (p, data) => p.evaluate((d) => {
  const g = window.__P90__
  for (const s of g.scene.getScenes(true)) if (s.sys.settings.key !== "Cup") s.scene.stop()
  g.scene.start("Cup", d)
}, data)

for (const [name, w, h] of [["retrato", 390, 844], ["paisagem", 844, 390]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } })
  const p = await ctx.newPage()
  const errors = []
  p.on("pageerror", (e) => errors.push(String(e)))
  await p.goto(`${base}/?variant=reverse&cupseed=2024`)
  await active(p, "MainMenu")
  await p.evaluate(() => localStorage.removeItem("perfect90.cup.v1"))
  await p.reload()
  await active(p, "MainMenu")
  await p.screenshot({ path: `${out}/menu-${name}.png` })
  await p.keyboard.press("ArrowDown")
  await p.keyboard.press("Enter")
  await active(p, "TeamSelect")
  await p.waitForTimeout(300)
  await p.screenshot({ path: `${out}/selecao-${name}.png` })
  await p.keyboard.press("Enter")
  await active(p, "Cup")
  await p.waitForTimeout(300)
  await p.screenshot({ path: `${out}/grupos-inicio-${name}.png` })
  // group stage: the player wins its three matches 2-0
  for (let r = 0; r < 3; r++) {
    const c = await cup(p)
    const m = c.matches.find((x) => !x.score && (x.home === c.team || x.away === c.team))
    await toCup(p, { outcome: { matchId: m.id, score: [2, 0], extraTime: false, goldenGoal: false } })
    await active(p, "Cup")
    await p.waitForTimeout(300)
    if (r === 0) await p.screenshot({ path: `${out}/rodada-${name}.png` })
  }
  await toCup(p, { view: "grupos" })
  await p.waitForTimeout(300)
  await p.screenshot({ path: `${out}/grupos-${name}.png` })
  await toCup(p, { view: "chave" })
  await p.waitForTimeout(300)
  await p.screenshot({ path: `${out}/chave-${name}.png` })
  // semifinal level after extra time → the duel
  let c = await cup(p)
  let m = c.matches.find((x) => !x.score && (x.home === c.team || x.away === c.team))
  await toCup(p, { outcome: { matchId: m.id, score: [1, 1], extraTime: true, goldenGoal: false } })
  await active(p, "Duel")
  await p.waitForTimeout(2600)
  await p.screenshot({ path: `${out}/duelo-${name}.png` })
  await toCup(p, { duel: { matchId: m.id, winnerSide: 0, hits: [3, 2], rounds: 3, lot: false } })
  await active(p, "Cup")
  // final won by a golden goal
  c = await cup(p)
  m = c.matches.find((x) => !x.score && (x.home === c.team || x.away === c.team))
  await toCup(p, { outcome: { matchId: m.id, score: [2, 1], extraTime: true, goldenGoal: true } })
  await active(p, "Cup")
  await toCup(p, { view: "chave" })
  await p.waitForTimeout(300)
  await p.screenshot({ path: `${out}/chave-final-${name}.png` })
  await p.keyboard.press("Enter")
  await active(p, "Champion")
  await p.waitForTimeout(600)
  await p.screenshot({ path: `${out}/campeao-${name}.png` })
  console.log(name, errors.length ? errors : "sem erros de página")
  await ctx.close()
}
await b.close()
