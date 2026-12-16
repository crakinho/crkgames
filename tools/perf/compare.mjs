// node tools/perf/compare.mjs <output-prefix> [leve alta auto]
// Fresh Chrome profile per quality. TRACE_GC=1 adds CDP overhead, use separately.
import { chromium } from "@playwright/test"
import { writeFileSync } from "node:fs"
import { createServer } from "vite"

const prefix = process.argv[2] || "perf"
const modes = process.argv.slice(3)
const seconds = Number(process.env.SECONDS_RUN || 12)
const server = await createServer({ server: { host: "127.0.0.1", port: 5297, strictPort: true } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--autoplay-policy=no-user-gesture-required", "--enable-precise-memory-info"],
  })
  for (const quality of modes.length ? modes : ["leve", "alta", "auto"]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = []
    page.on("pageerror", e => errors.push(String(e)))
    await page.addInitScript(quality => {
      localStorage.setItem("perfect90.settings.v1", JSON.stringify({ quality, autoLite: false }))
    }, quality)
    await page.goto("http://127.0.0.1:5297/?variant=reverse&diag=1&auto=1&seed=6")
    await page.waitForFunction(() => window.__P90__?.scene.getScene("Match")?.session?.lifecycle.state === "running")
    await page.waitForTimeout(2500)
    const gc = []
    const cdp = process.env.TRACE_GC === "1" && await page.context().newCDPSession(page)
    if (cdp) {
      cdp.on("Tracing.dataCollected", ({ value }) => {
        for (const e of value) {
          if (e.ph === "X" && ["MinorGC", "MajorGC"].includes(e.name)) gc.push([e.name, e.dur / 1000, e.pid, e.tid])
        }
      })
      await cdp.send("Tracing.start", { categories: "devtools.timeline,v8", transferMode: "ReportEvents" })
    }
    const result = await page.evaluate(measure, seconds)
    if (cdp) {
      const finished = new Promise(resolve => cdp.once("Tracing.tracingComplete", resolve))
      await cdp.send("Tracing.end")
      await finished
      result.gc = gc
    }
    writeFileSync(prefix + "-" + quality + ".json", JSON.stringify({ ...result, errors }))
    console.log(quality, result.fps, result.frame, result.cpu, result.slow, result.diag.desempenho.escalaRS)
    if (errors.length || (quality === "alta" && result.stats.some(row => row[0] !== 960))) {
      throw new Error(errors.join("\n") || "RS2 changed during benchmark")
    }
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}

async function measure(seconds) {
  const g = window.__P90__, s = g.scene.getScene("Match"), gl = g.renderer.gl
  const frames = [], cpu = [], world = [], draw = [], stats = []
  let t, last, calls = 0
  if (gl) for (const key of ["drawElements", "drawArrays"]) {
    const fn = gl[key]
    gl[key] = function (...args) { calls++; return fn.apply(this, args) }
  }
  // These counters belong to the first match. Timings overlap (quad is part of drawPitch).
  const totals = {}
  for (const [obj, key] of [[s.world, "drawPitch"], [s.world, "quad"], [s.world, "drawGoal"], [s.session.sim, "step"]]) {
    const original = obj[key], v = totals[key] = [0, 0]
    obj[key] = function (...args) {
      v[0]++
      const start = performance.now()
      original.apply(this, args)
      v[1] += performance.now() - start
    }
  }
  const update = s.world.update
  s.world.update = function (...args) {
    const start = performance.now()
    update.apply(this, args)
    world.push(performance.now() - start)
  }
  g.events.on("prestep", () => {
    t = performance.now()
    calls = 0
    if (last) frames.push(t - last)
    last = t
  })
  g.events.on("postrender", () => {
    cpu.push(performance.now() - t)
    draw.push(calls)
  })
  for (let i = 0; i < seconds || (seconds >= 240 && i < 360 && window.__P90_DIAG__().partidas < 2); i++) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    stats.push([
      g.canvas.width, s.session.rhythm.queue.items.length, s.time._active.length,
      s.events.eventNames().reduce((n, k) => n + s.events.listenerCount(k), 0),
      s.tweens.getTweens().length, g.sound.sounds.length, performance.memory.usedJSHeapSize,
      s.children.length, g.scene.getScenes(true).map(x => x.sys.settings.key),
    ])
  }
  function summary(a) {
    a.sort((x, y) => x - y)
    return [0.5, 0.95, 0.99].map(q => +a[Math.floor(q * a.length)]?.toFixed(3))
  }
  return {
    totals, fps: frames.length * 1000 / frames.reduce((a, b) => a + b, 0),
    frame: summary(frames), cpu: summary(cpu), world: summary(world), draw: summary(draw),
    slow: frames.filter(x => x > 50).length, stats, diag: window.__P90_DIAG__(),
  }
}
