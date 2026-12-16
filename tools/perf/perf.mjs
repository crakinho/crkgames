// Browser performance probe: npm run perf -- <baseUrl> <label> [variant]  (serve the build first: npm run preview)
// Desktop landscape (1280x720) and mobile portrait (390x844, touch, 4x CPU throttling), 40 s of play each.
import { chromium } from "@playwright/test"
import { writeFileSync, mkdirSync } from "node:fs"

const base = process.argv[2] ?? "http://localhost:4173"
const label = process.argv[3] ?? "run"
const variant = process.argv[4] ?? "reverse"
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required", "--enable-precise-memory-info", "--js-flags=--expose-gc"] })
const out = {}
for (const [name, w, h, throttle, touch] of [["desktop-landscape", 1280, 720, 1, false], ["mobile-portrait", 390, 844, 4, true]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 3 : 1 })
  const p = await ctx.newPage()
  const errors = []
  p.on("pageerror", (e) => errors.push(String(e)))
  const cdp = await ctx.newCDPSession(p)
  await cdp.send("Performance.enable")
  if (throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle })
  const t0 = Date.now()
  await p.goto(`${base}/?variant=${variant}`)
  await p.waitForFunction(() => window.__P90__?.scene.isActive("MainMenu"), null, { timeout: 90000 })
  const loadMs = Date.now() - t0
  await p.keyboard.press("Enter"); await p.waitForTimeout(500); await p.keyboard.press("Enter")
  await p.waitForFunction(() => window.__P90__.scene.isActive("Match"), null, { timeout: 30000 })
  await p.waitForTimeout(3000)
  // bot: plays every note (both fingers on chords, holds to the tail)
  await p.evaluate(() => {
    const s = window.__P90__.scene.getScene("Match").session
    // 0.11: A and S are columns 1-2, the left and right mouse buttons columns 3-4 (pointer events
    // carry the mask of buttons held, as a real mouse does)
    const keys = ["KeyA", "KeyS"]
    const canvas = window.__P90__.canvas
    let mask = 0
    const mouse = (l, isDown) => {
      const bit = l === 2 ? 1 : 2
      const had = mask
      mask = isDown ? mask | bit : mask & ~bit
      const type = isDown ? (had ? "pointermove" : "pointerdown") : mask ? "pointermove" : "pointerup"
      const r = canvas.getBoundingClientRect()
      canvas.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", button: l === 2 ? 0 : 2, buttons: mask, bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.3 }))
    }
    const down = (l) => (l < 2 ? window.dispatchEvent(new KeyboardEvent("keydown", { code: keys[l] })) : mouse(l, true))
    const up = (l) => (l < 2 ? window.dispatchEvent(new KeyboardEvent("keyup", { code: keys[l] })) : mouse(l, false))
    setInterval(() => {
      for (const c of s.rhythm.queue.items) if (c.state === "pending" && !c._sent && !c.chordFirst && c.idealMs - s.renderTimeMs < 10) {
        c._sent = true
        down(c.lane)
        if (c.kind === "chord") setTimeout(() => down(c.lane2), 8)
        const ms = c.kind === "hold" ? c.idealMs + c.holdMs - s.renderTimeMs + 30 : 60
        setTimeout(() => { up(c.lane); if (c.kind === "chord") up(c.lane2) }, ms)
      }
    }, 4)
  })
  const heap = async () => (await cdp.send("Performance.getMetrics")).metrics.reduce((o, m) => ((o[m.name] = m.value), o), {})
  const m0 = await heap()
  const objs0 = await p.evaluate(() => { const g = window.__P90__; return ["Match", "HUD"].reduce((n, k) => n + g.scene.getScene(k).children.list.length, 0) })
  // frame timing over 40 s
  const frames = await p.evaluate(() => new Promise((res) => {
    const ts = []
    const start = performance.now()
    const loop = (t) => { ts.push(t); if (t - start < 40000) requestAnimationFrame(loop); else res(ts) }
    requestAnimationFrame(loop)
  }))
  const m1 = await heap()
  const objs1 = await p.evaluate(() => { const g = window.__P90__; return ["Match", "HUD"].reduce((n, k) => n + g.scene.getScene(k).children.list.length, 0) })
  // input -> handled -> next frame latency (20 samples between notes)
  const lat = await p.evaluate(async () => {
    const s = window.__P90__.scene.getScene("Match").session
    const res = []
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 150))
      const t0 = performance.now()
      let t1 = 0
      const off = s.bus.on("INPUT_PRESSED", () => (t1 = performance.now()))
      // 0.11: column 1 (A); D/F no longer play
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA" }))
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA" }))
      const t2 = await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame((t) => r(t))))
      off?.()
      res.push([t1 - t0, t2 - t0])
    }
    return res
  })
  const dts = frames.slice(1).map((t, i) => t - frames[i]).sort((x, y) => x - y)
  const q = (k) => dts[Math.floor(dts.length * k)]
  out[name] = {
    loadMs,
    fpsAvg: +(1000 / (dts.reduce((x, y) => x + y, 0) / dts.length)).toFixed(1),
    frameMsP50: +q(0.5).toFixed(2), frameMsP95: +q(0.95).toFixed(2), frameMsP99: +q(0.99).toFixed(2),
    longFrames50ms: dts.filter((d) => d > 50).length,
    frames: dts.length,
    heapMB0: +(m0.JSHeapUsedSize / 1048576).toFixed(1), heapMB1: +(m1.JSHeapUsedSize / 1048576).toFixed(1),
    displayObjects0: objs0, displayObjects1: objs1,
    inputHandledMs: +(lat.reduce((x, l) => x + l[0], 0) / lat.length).toFixed(2),
    inputToFrameMs: +(lat.reduce((x, l) => x + l[1], 0) / lat.length).toFixed(2),
    canvasEnd: await p.evaluate(() => [window.__P90__.canvas.width, window.__P90__.canvas.height]),
    autoLite: await p.evaluate(() => JSON.parse(localStorage.getItem("perfect90.settings.v1") || "{}").autoLite ?? false),
    errors,
  }
  console.log(name, JSON.stringify(out[name]))
  await ctx.close()
}
await b.close()
mkdirSync("docs/audit", { recursive: true })
writeFileSync(`docs/audit/perf-${label}.json`, JSON.stringify(out, null, 1))
