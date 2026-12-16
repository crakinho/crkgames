// Frame profile of a real match on a phone-sized page (automatic player, CPU throttled).
// Usage: node tools/frame-profile.mjs <out.json> [throttle=4] [seconds=20] [portrait|landscape] [extra-query]
// Reports frame times (rAF), the main-thread work per frame and the functions that cost the most
// (self time and inclusive time, from the DevTools CPU profiler).
import { chromium } from "@playwright/test"
import { writeFileSync } from "node:fs"

const out = process.argv[2] ?? "frame-profile.json"
const throttle = Number(process.argv[3] ?? 4)
const seconds = Number(process.argv[4] ?? 20)
const landscape = process.argv[5] === "landscape"
const extra = process.argv[6] ?? ""
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required"] })
const ctx = await browser.newContext({ viewport: landscape ? { width: 844, height: 390 } : { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)
await page.goto(`http://localhost:5173/?variant=reverse&diag=1&auto=1${extra}`)
await page.waitForFunction(() => window.__P90__?.scene?.getScene("Match")?.session?.state.phase === "play", null, { timeout: 40000 })
await page.waitForTimeout(3000)
await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle })
await page.evaluate(() => {
  const w = window
  const g = w.__P90__
  w.__fr = []
  w.__long = []
  w.__w0 = g.scale.width
  w.__t0 = performance.now()
  w.__work = []
  let last = performance.now()
  const loop = (t) => {
    if (t - last > 100) w.__long.push({ at: Math.round(t - w.__t0), ms: Math.round(t - last), phase: g.scene.getScene("Match")?.session?.state.phase, w: g.scale.width })
    w.__fr.push(t - last)
    last = t
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  const orig = g.loop.callback
  g.loop.callback = (a, b) => {
    const s = performance.now()
    orig(a, b)
    w.__work.push(performance.now() - s)
  }
})
await cdp.send("Profiler.enable")
await cdp.send("Profiler.setSamplingInterval", { interval: 250 })
await cdp.send("Profiler.start")
await page.waitForTimeout(seconds * 1000)
const { profile } = await cdp.send("Profiler.stop")
const data = await page.evaluate(() => ({ fr: window.__fr.slice(2), work: window.__work.slice(2), long: window.__long, w0: window.__w0, w1: window.__P90__.scale.width, objs: window.__P90__.scene.getScenes(true).map((s) => `${s.sys.settings.key}:${s.children.list.length}`) }))
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
const st = (v) => {
  v = [...v].sort((a, b) => a - b)
  const q = (p) => +v[Math.min(v.length - 1, Math.floor(v.length * p))].toFixed(2)
  return { n: v.length, med: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) }
}
const frames = st(data.fr)
const fps = +(1000 / (data.fr.reduce((a, b) => a + b, 0) / data.fr.length)).toFixed(1)
// self and inclusive time per function
const byId = new Map(profile.nodes.map((n) => [n.id, n]))
const parent = new Map()
for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
const name = (n) => `${n.callFrame.functionName || "(anon)"} ${(n.callFrame.url || "").split("/").pop().split("?")[0]}:${n.callFrame.lineNumber + 1}`
const self = new Map()
const incl = new Map()
profile.samples.forEach((id, i) => {
  const ms = (profile.timeDeltas[i] ?? 0) / 1000
  const n = byId.get(id)
  self.set(name(n), (self.get(name(n)) ?? 0) + ms)
  const seen = new Set()
  for (let x = id; x !== undefined; x = parent.get(x)) {
    const k = name(byId.get(x))
    if (seen.has(k)) continue
    seen.add(k)
    incl.set(k, (incl.get(k) ?? 0) + ms)
  }
})
const top = (m, n, f = () => true) => [...m.entries()].filter(([k]) => f(k)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v.toFixed(0)}ms ${k}`)
const ours = (k) => /\.ts:/.test(k)
const res = { throttle, seconds, landscape, extra, fps, frames, work: st(data.work), objects: data.objs, longFrames: data.long, canvasWidth: [data.w0, data.w1], selfTop: top(self, 22), oursInclusive: top(incl, 30, ours) }
writeFileSync(out, JSON.stringify(res, null, 1))
console.log(JSON.stringify(res, null, 1))
await browser.close()
