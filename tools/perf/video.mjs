// 0.12: before/after videos of the same match (same seed, same bot), both orientations.
// node tools/perf/video.mjs <baseUrl> <label> [seconds]   (serve a build first: npm run preview)
// Writes docs/videos/<label>-<orientation>.webm. The bot hits every note for the first half and
// lets the attacking notes go in the second half, so the video shows attack, defense and transitions.
import { chromium } from "@playwright/test"
import { mkdirSync, writeFileSync } from "node:fs"

const base = process.argv[2] ?? "http://localhost:4173"
const label = process.argv[3] ?? "run"
const seconds = Number(process.argv[4] ?? 40)
mkdirSync("docs/videos", { recursive: true })
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required"] })
for (const [name, w, h, variant] of [["retrato", 390, 844, "reverse"], ["paisagem", 844, 390, "classic"]]) {
  // the game canvas (field, track and HUD are all drawn on it) is recorded by the page's own
  // MediaRecorder: no external encoder needed
  const ctx = await b.newContext({ viewport: { width: w, height: h } })
  const p = await ctx.newPage()
  await p.goto(`${base}/?variant=${variant}&seed=7`)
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
    setInterval(() => {
      for (const c of s.rhythm.queue.items) if (c.state === "pending" && !c._sent && !c.chordFirst && c.idealMs - s.renderTimeMs < 10) {
        c._sent = true
        if (w.__giveAway && s.state.possession === 0) continue
        lane(c.lane, true)
        if (c.kind === "chord") setTimeout(() => lane(c.lane2, true), 8)
        const ms = c.kind === "hold" ? c.idealMs + c.holdMs - s.renderTimeMs + 30 : 60
        setTimeout(() => { lane(c.lane, false); if (c.kind === "chord") lane(c.lane2, false) }, ms)
      }
    }, 4)
  })
  await p.evaluate(() => {
    const rec = new MediaRecorder(window.__P90__.canvas.captureStream(30), { mimeType: "video/webm;codecs=vp9", videoBitsPerSecond: 4_000_000 })
    window.__chunks = []
    rec.ondataavailable = (e) => window.__chunks.push(e.data)
    rec.start(1000)
    window.__rec = rec
  })
  await p.waitForTimeout((seconds / 2) * 1000)
  await p.evaluate(() => (window.__giveAway = true))
  await p.waitForTimeout((seconds / 2) * 1000)
  const b64 = await p.evaluate(() => new Promise((res) => {
    window.__rec.onstop = () => {
      const fr = new FileReader()
      fr.onload = () => res(String(fr.result).split(",")[1])
      fr.readAsDataURL(new Blob(window.__chunks, { type: "video/webm" }))
    }
    window.__rec.stop()
  }))
  writeFileSync(`docs/videos/${label}-${name}.webm`, Buffer.from(b64, "base64"))
  await ctx.close()
  console.log("video", `docs/videos/${label}-${name}.webm`)
}
await b.close()
