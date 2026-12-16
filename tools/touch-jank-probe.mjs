// Touch-jank probe: a phone-sized page with real touch events (DevTools protocol), CPU throttled,
// taps the column buttons during a match and compares the frames right after a tap with the others.
// Usage: node tools/touch-jank-probe.mjs [out.json] [throttle=6] [extra-query]
// P90_DPR sets the device pixel ratio (default 2), P90_BASE the server (default the dev server).
// P90_SETTINGS='{"haptics":false}' is merged into the saved settings. P90_PROFILE=1 also samples the CPU.
import { chromium } from "@playwright/test"
import { writeFileSync } from "node:fs"

const out = process.argv[2] ?? "touch-probe.json"
const throttle = Number(process.argv[3] ?? 6)
const extra = process.argv[4] ?? ""
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required"] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: Number(process.env.P90_DPR ?? 2), isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)
if (process.env.P90_SETTINGS) {
  await page.addInitScript((s) => {
    const key = "perfect90.settings.v1"
    let cur = {}
    try {
      cur = JSON.parse(localStorage.getItem(key) ?? "{}") ?? {}
    } catch {}
    localStorage.setItem(key, JSON.stringify({ ...cur, ...JSON.parse(s) }))
  }, process.env.P90_SETTINGS)
}
await page.goto(`${process.env.P90_BASE ?? "http://localhost:5173/"}?variant=reverse${extra}`)
await page.waitForFunction(() => window.__P90__?.scene?.isActive("MainMenu"), null, { timeout: 30000 })
await page.waitForTimeout(800)
// a first touch unlocks audio like a player's tap
await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 195, y: 400 }] })
await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
await page.evaluate(() => {
  const g = window.__P90__
  g.scene.getScenes(true).forEach((s) => s.scene.stop())
  g.scene.start("Match", { home: "bra", away: "arg", difficulty: "normal", duration: 180 })
})
await page.waitForTimeout(6000)
await page.evaluate(() => window.__P90__.scene.getScene("Match").session.resume(performance.now()))
await page.waitForTimeout(2500)
const btns = await page.evaluate(() => {
  const g = window.__P90__
  const hud = g.scene.getScene("HUD")
  const k = g.canvas.getBoundingClientRect().width / hud.L.w
  return hud.L.buttons.map((b) => ({ x: (b.x + b.w / 2) * k, y: (b.y + b.h / 2) * k }))
})
await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle })
await page.evaluate(() => {
  const w = window
  w.__frames = []
  w.__taps = []
  let last = performance.now()
  const loop = (t) => {
    w.__frames.push({ t, gap: t - last })
    last = t
    w.__raf = requestAnimationFrame(loop)
  }
  w.__raf = requestAnimationFrame(loop)
  // repaints of the screen text layer (each one is a full-screen canvas upload on a phone)
  w.__paints = 0
  const layer = document.querySelector("canvas[data-p90-typography]")
  const c2 = layer?.getContext("2d")
  if (c2) {
    const clear = c2.clearRect.bind(c2)
    c2.clearRect = (...a) => {
      w.__paints++
      clear(...a)
    }
  }
  window.addEventListener("touchstart", (e) => w.__taps.push(e.timeStamp), { capture: true, passive: true })
})
const profile = process.env.P90_PROFILE === "1"
if (profile) {
  await cdp.send("Profiler.enable")
  await cdp.send("Profiler.setSamplingInterval", { interval: 200 })
  await cdp.send("Profiler.start")
}
for (let i = 0; i < 40; i++) {
  const b = btns[i % 2]
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x, y: b.y, id: 1 }] })
  await page.waitForTimeout(70)
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await page.waitForTimeout(330 + (i % 3) * 40)
}
let prof = null
if (profile) prof = (await cdp.send("Profiler.stop")).profile
const data = await page.evaluate(() => ({ frames: window.__frames, taps: window.__taps, paints: window.__paints }))
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
const near = []
const far = []
for (const f of data.frames.slice(1)) {
  const d = Math.min(...data.taps.map((t) => (f.t >= t ? f.t - t : 1e9)))
  if (d < 120) near.push(f.gap)
  else if (d > 200) far.push(f.gap)
}
const st = (v) => {
  v = [...v].sort((a, b) => a - b)
  return { n: v.length, med: +v[Math.floor(v.length / 2)].toFixed(1), p95: +v[Math.floor(v.length * 0.95)].toFixed(1), max: +v[v.length - 1].toFixed(1), over25: v.filter((x) => x > 25).length }
}
const res = { throttle, extra, settings: process.env.P90_SETTINGS ?? null, taps: data.taps.length, textLayerRepaints: data.paints, near: st(near), far: st(far) }
// top self time in the profile (by function and url)
if (prof) {
  const self = new Map()
  const byId = new Map(prof.nodes.map((n) => [n.id, n]))
  const dt = prof.timeDeltas
  prof.samples.forEach((id, i) => {
    const n = byId.get(id)
    const key = `${n.callFrame.functionName || "(anon)"} ${(n.callFrame.url || "").split("/").pop()}:${n.callFrame.lineNumber}`
    self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000)
  })
  res.top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${v.toFixed(0)}ms ${k}`)
}
writeFileSync(out, JSON.stringify(res, null, 1))
console.log(JSON.stringify(res, null, 1))
await browser.close()
