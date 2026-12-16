// Audio / input / render sync probe: npm run sync -- <baseUrl> <label>   (serve the build first: npm run preview)
// Measures in a real browser, Reverse Highway portrait, 45 s of play:
//  - clock: drift and jitter of (match clock − AudioContext clock) sampled every frame, and the
//    output timestamp mapping (getOutputTimestamp) when the browser provides it;
//  - music: share of music events scheduled late (clamped to "now" by the transport);
//  - render: |render time − ideal time| on the first frame a note reaches its target;
//  - input: touches sent with the browser's input pipeline (CDP) on the frame a note reaches the
//    target, and the timing error the game judged for them (end-to-end in this environment).
import { chromium } from "@playwright/test"
import { writeFileSync, mkdirSync } from "node:fs"

const url = process.argv[2] ?? "http://localhost:4173"
const label = process.argv[3] ?? "sync"
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required"] })
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
const p = await ctx.newPage()
const cdp = await ctx.newCDPSession(p)
await p.goto(url + "/?variant=reverse")
await p.waitForFunction(() => window.__P90__?.scene.isActive("MainMenu"), null, { timeout: 60000 })
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("perfect90.settings.v1") || "{}"); s.quality = "leve"; s.duration = 120; localStorage.setItem("perfect90.settings.v1", JSON.stringify(s)) })
await p.reload()
await p.waitForFunction(() => window.__P90__?.scene.isActive("MainMenu"), null, { timeout: 60000 })
await p.mouse.click(195, 400) // a user gesture for the AudioContext
await p.keyboard.press("Enter"); await p.waitForTimeout(400); await p.keyboard.press("Enter")
await p.waitForFunction(() => window.__P90__.scene.isActive("Match"))
await p.waitForTimeout(2500)
await p.evaluate(() => {
  const g = window.__P90__
  const sc = g.scene.getScene("Match")
  const s = sc.session
  const hud = g.scene.getScene("HUD")
  const actx = sc.sound.context
  const w = window
  w.__sync = { clock: [], out: [], render: [], judged: [], targets: [], late: 0, events: 0, audioState: actx?.state ?? "none" }
  // music events scheduled late: wrap the synth if the transport exposes it
  const synth = sc.music?.synth
  if (synth) {
    const play = synth.play.bind(synth)
    synth.play = (e, t, d) => { w.__sync.events++; if (actx && t <= actx.currentTime + 0.001) w.__sync.late++; return play(e, t, d) }
  }
  s.bus.on("COMMAND_EVALUATED", ({ command, judgement, deltaMs }) => { if (command._probe) w.__sync.judged.push({ judgement, deltaMs }) })
  const seen = new Set()
  const tick = () => {
    if (actx) {
      w.__sync.clock.push(s.renderTimeMs - actx.currentTime * 1000)
      if (actx.getOutputTimestamp) { const o = actx.getOutputTimestamp(); if (o.performanceTime) w.__sync.out.push(performance.now() - o.performanceTime - (actx.currentTime - o.contextTime) * 1000) }
    }
    for (const c of s.rhythm.queue.items) {
      if (c.state !== "pending" || seen.has(c.id) || c.role === "sub") continue
      if (s.renderTimeMs >= c.idealMs) {
        seen.add(c.id)
        w.__sync.render.push(s.renderTimeMs - c.idealMs)
        if (c.kind === "tap" || c.kind === undefined) {
          const btn = hud.buttons[c.lane]
          const cam = hud.cameras.main
          const k = g.canvas.getBoundingClientRect().width / (g.scale.width / cam.zoom)
          w.__sync.targets.push({ id: c.id, x: btn.x * k + (btn.w ?? 80) * k / 2, y: btn.y * k + (btn.h ?? 60) * k / 2 })
          c._probe = true
        }
      }
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})
// touch the button of each tap note as soon as it reaches the target (real CDP touches)
const t0 = Date.now()
while (Date.now() - t0 < 45000) {
  const targets = await p.evaluate(() => window.__sync.targets.splice(0))
  for (const t of targets) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: t.x, y: t.y, id: 1 }] })
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  }
  // the rest of the notes (holds, chords, steps) are played by keyboard so the match flows
  await p.evaluate(() => {
    const s = window.__P90__.scene.getScene("Match").session
    // 0.11: A and S for columns 1-2, the left/right mouse buttons (pointer mask) for columns 3-4
    if (!window.__lane) {
      const keys = ["KeyA", "KeyS"]
      const canvas = window.__P90__.canvas
      let mask = 0
      window.__lane = (l, isDown) => {
        if (l < 2) return window.dispatchEvent(new KeyboardEvent(isDown ? "keydown" : "keyup", { code: keys[l] }))
        const bit = l === 2 ? 1 : 2
        const had = mask
        mask = isDown ? mask | bit : mask & ~bit
        const type = isDown ? (had ? "pointermove" : "pointerdown") : mask ? "pointermove" : "pointerup"
        const r = canvas.getBoundingClientRect()
        canvas.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", button: l === 2 ? 0 : 2, buttons: mask, bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.3 }))
      }
    }
    for (const c of s.rhythm.queue.items) if (c.state === "pending" && !c._probe && !c._k && c.idealMs - s.renderTimeMs < 8) {
      c._k = true
      window.__lane(c.lane, true)
      if (c.kind === "chord") window.__lane(c.lane2, true)
      const ms = c.kind === "hold" ? c.idealMs + c.holdMs - s.renderTimeMs + 30 : 50
      setTimeout(() => { window.__lane(c.lane, false); if (c.kind === "chord") window.__lane(c.lane2, false) }, ms)
    }
  })
  await p.waitForTimeout(4)
}
const r = await p.evaluate(() => window.__sync)
await b.close()
const stats = (a) => {
  if (!a.length) return null
  const s = [...a].sort((x, y) => x - y)
  const mean = a.reduce((x, y) => x + y, 0) / a.length
  return { n: a.length, mean: +mean.toFixed(2), p50: +s[a.length >> 1].toFixed(2), p95: +s[Math.floor(a.length * 0.95)].toFixed(2), min: +s[0].toFixed(2), max: +s[a.length - 1].toFixed(2) }
}
// clock: drift = change of the offset over the run; jitter = spread around the mean
const c = r.clock
const drift = c.length > 20 ? (c.slice(-10).reduce((x, y) => x + y, 0) / 10) - (c.slice(0, 10).reduce((x, y) => x + y, 0) / 10) : null
const centred = c.map((v) => v - c.reduce((x, y) => x + y, 0) / Math.max(1, c.length))
const out = {
  label,
  audioContext: r.audioState,
  clockOffset: { driftMsOver45s: drift === null ? null : +drift.toFixed(2), jitter: stats(centred.map(Math.abs)) },
  outputTimestampGapMs: stats(r.out),
  music: { events: r.events, lateShare: r.events ? +(r.late / r.events).toFixed(4) : null },
  renderAtTargetMs: stats(r.render),
  touch: { judged: r.judged.length, deltaMs: stats(r.judged.map((j) => j.deltaMs)), judgements: r.judged.reduce((m, j) => ((m[j.judgement] = (m[j.judgement] ?? 0) + 1), m), {}) },
}
mkdirSync("docs/audit", { recursive: true })
writeFileSync(`docs/audit/sync-${label}.json`, JSON.stringify(out, null, 1))
console.log(JSON.stringify(out))
