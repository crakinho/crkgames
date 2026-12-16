// 0.12 §21: real screenshots of the three UI proposals (and of the approved HUD), both orientations.
// node tools/perf/ui-proposals.mjs <baseUrl> [outDir]   (serve a build: npm run preview)
// Plays the Reverse Highway match with a perfect bot and freezes it at three moments: a play
// announced (preview), a play in progress, and its conclusion. Writes <outDir>/<ui>-<orientation>-<moment>.png
import { chromium } from "@playwright/test"
import { mkdirSync } from "node:fs"

const base = process.argv[2] ?? "http://localhost:4173"
const out = process.argv[3] ?? "docs/screenshots/0.12-propostas"
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined })

async function start(p, ui, seed) {
  await p.goto(`${base}/?variant=reverse&seed=${seed}${ui ? `&ui=${ui}` : ""}`)
  await p.waitForFunction(() => window.__P90__?.scene.isActive("MainMenu"), null, { timeout: 60000 })
  await p.keyboard.press("Enter"); await p.waitForTimeout(400); await p.keyboard.press("Enter")
  await p.waitForFunction(() => window.__P90__.scene.isActive("Match"), null, { timeout: 30000 })
  await p.evaluate(() => {
    const w = window
    const s = w.__P90__.scene.getScene("Match").session
    const canvas = w.__P90__.canvas
    let mask = 0
    const lane = (l, down) => {
      if (l < 2) return window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code: ["KeyA", "KeyS"][l] }))
      const bit = l === 2 ? 1 : 2
      const had = mask
      mask = down ? mask | bit : mask & ~bit
      const type = down ? (had ? "pointermove" : "pointerdown") : mask ? "pointermove" : "pointerup"
      const r = canvas.getBoundingClientRect()
      canvas.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", button: l === 2 ? 0 : 2, buttons: mask, bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.3 }))
    }
    w.__bot = setInterval(() => {
      for (const c of s.rhythm.queue.items) if (c.state === "pending" && !c._sent && !c.chordFirst && c.idealMs - s.renderTimeMs < 10) {
        c._sent = true
        lane(c.lane, true)
        if (c.kind === "chord") setTimeout(() => lane(c.lane2, true), 8)
        const ms = c.kind === "hold" ? c.idealMs + c.holdMs - s.renderTimeMs + 30 : 60
        setTimeout(() => { lane(c.lane, false); if (c.kind === "chord") lane(c.lane2, false) }, ms)
      }
    }, 4)
  })
}

/** Waits for a moment, then pauses the match (the HUD keeps drawing the frozen readings). */
async function freeze(p, moment) {
  await p.waitForFunction((m) => {
    const g = window.__P90__
    const s = g.scene.getScene("Match").session
    const now = s.renderTimeMs
    const ok = m === "previa" ? !!s.plays.preview(now) && s.plays.preview(now).beatsToGo > 0.6 && s.plays.preview(now).steps.length >= 3
      : m === "progresso" ? (s.plays.progress()?.done ?? 0) >= 2 && s.plays.progress().done < s.plays.progress().total
      : !!s.plays.conclusion(now) && now - s.plays.conclusion(now).atMs > 150
    if (!ok) return false
    const hud = g.scene.getScene("HUD")
    if (hud.signals) hud.signals.frozen = { preview: s.plays.preview(now), progress: s.plays.progress(), conclusion: s.plays.conclusion(now), now }
    g.scene.pause("Match")
    return true
  }, moment, { timeout: 120000, polling: 16 })
  await p.waitForTimeout(250)
}

async function resume(p) {
  await p.evaluate(() => {
    const g = window.__P90__
    const hud = g.scene.getScene("HUD")
    if (hud.signals) hud.signals.frozen = null
    g.scene.resume("Match")
  })
}

for (const [name, w, h] of [["retrato", 390, 844], ["paisagem", 844, 390]]) {
  for (const ui of ["atual", "a", "b", "c"]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } })
    const p = await ctx.newPage()
    await start(p, ui === "atual" ? "off" : ui, 7)
    for (const moment of ["previa", "progresso", "conclusao"]) {
      try {
        await freeze(p, moment)
        await p.screenshot({ path: `${out}/${ui}-${name}-${moment}.png` })
        console.log("shot", `${out}/${ui}-${name}-${moment}.png`)
        await resume(p)
      } catch (e) {
        console.log("miss", ui, name, moment, String(e).slice(0, 120))
      }
    }
    await ctx.close()
  }
}
await b.close()
