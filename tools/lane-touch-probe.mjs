// Lane-surface probe (v0.7.1): real touch events (DevTools protocol) on a 3x phone page. Touches the
// visible columns of the Reverse Highway and checks, from the match event bus, what each touch did:
// one press per touch on the right column, holds kept while the finger stays, two fingers at once,
// a finger keeping its column while it slides, touchcancel, the pause and the bottom buttons.
// Usage: node tools/lane-touch-probe.mjs [out.json] [portrait|landscape]
import { chromium } from "@playwright/test"
import { writeFileSync } from "node:fs"

const out = process.argv[2] ?? "lane-touch.json"
const land = process.argv[3] === "landscape"
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required"] })
const ctx = await browser.newContext({ viewport: land ? { width: 844, height: 390 } : { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)
await page.goto("http://localhost:5173/?variant=reverse")
await page.waitForFunction(() => window.__P90__?.scene?.isActive("MainMenu"), null, { timeout: 30000 })
await page.waitForTimeout(800)
const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) })
await touch("touchStart", [[5, 5, 0]])
await touch("touchEnd", [])
await page.evaluate(() => {
  const g = window.__P90__
  g.scene.getScenes(true).forEach((s) => s.scene.stop())
  g.scene.start("Match", { home: "bra", away: "arg", difficulty: "normal", duration: 180 })
})
await page.waitForTimeout(6000)
const info = await page.evaluate(() => {
  const g = window.__P90__
  const m = g.scene.getScene("Match")
  m.session.resume(performance.now())
  const w = window
  w.__ev = []
  m.session.bus.on("INPUT_PRESSED", (e) => w.__ev.push(["down", e.lane]))
  m.session.bus.on("INPUT_RELEASED", (e) => w.__ev.push(["up", e.lane]))
  const hud = g.scene.getScene("HUD")
  const r = g.canvas.getBoundingClientRect()
  const k = r.width / hud.L.w
  return { k, left: r.left, top: r.top, t: hud.L.track, buttons: hud.L.buttons, pause: { x: hud.pauseBtn.x + 14, y: hud.pauseBtn.y + 12 }, canvas: [g.canvas.width, g.canvas.height] }
})
await page.waitForTimeout(2500)
const { k, t } = info
const cl = (x, y) => [info.left + x * k, info.top + y * k]
/** Client point at column `col`, height fraction f (0 = bottom edge, 1 = receivers). */
const at = (col, f) => {
  const half = t.bottomHalf + (t.hitHalf - t.bottomHalf) * f
  return cl(t.cx - half + ((half * 2) / 4) * (col + 0.5), t.bottomY - (t.bottomY - t.hitY) * f)
}
const take = async () => page.evaluate(() => window.__ev.splice(0))
const results = {}
const wait = (ms) => page.waitForTimeout(ms)

// 1. one tap per column, at three heights
for (const f of [0.15, 0.5, 0.92]) {
  const got = []
  for (let c = 0; c < 4; c++) {
    const [x, y] = at(c, f)
    await touch("touchStart", [[x, y, 1]])
    await wait(60)
    await touch("touchEnd", [])
    await wait(140)
    got.push(await take())
  }
  results[`tap f=${f}`] = got
}
// 2. hold: no release while the finger stays
{
  const [x, y] = at(1, 0.5)
  await touch("touchStart", [[x, y, 2]])
  await wait(700)
  const during = await take()
  await touch("touchEnd", [])
  await wait(100)
  results.hold = { during, after: await take() }
}
// 3. two fingers at once (columns 0 and 3), released together
{
  const a = at(0, 0.4)
  const b = at(3, 0.4)
  await touch("touchStart", [[...a, 3], [...b, 4]])
  await wait(300)
  const down = await take()
  await touch("touchEnd", [])
  await wait(100)
  results.twoFingers = { down, up: await take() }
}
// 4. a finger slides from column 0 into column 2: it keeps column 0
{
  const a = at(0, 0.5)
  const b = at(2, 0.5)
  await touch("touchStart", [[...a, 5]])
  await wait(100)
  for (let i = 1; i <= 6; i++) {
    await touch("touchMove", [[a[0] + ((b[0] - a[0]) * i) / 6, a[1], 5]])
    await wait(30)
  }
  await wait(100)
  const moving = await take()
  await touch("touchEnd", [])
  await wait(100)
  results.slide = { moving, end: await take() }
}
// 5. touchcancel releases the held column
{
  const [x, y] = at(2, 0.5)
  await touch("touchStart", [[x, y, 6]])
  await wait(200)
  await touch("touchCancel", [])
  await wait(100)
  results.cancel = await take()
}
// 6. the bottom buttons keep working, one press each
{
  const got = []
  for (const bt of info.buttons) {
    const [x, y] = cl(bt.x + bt.w / 2, bt.y + bt.h / 2)
    await touch("touchStart", [[x, y, 7]])
    await wait(60)
    await touch("touchEnd", [])
    await wait(140)
    got.push(await take())
  }
  results.buttons = got
}
// 7. outside the track (left margin, top of the screen): nothing
{
  const pts = [cl(3, (t.hitY + t.bottomY) / 2), cl(t.cx, 20)]
  for (const p of pts) {
    await touch("touchStart", [[...p, 8]])
    await wait(60)
    await touch("touchEnd", [])
    await wait(100)
  }
  results.outside = await take()
}
// 8. pause: the pause button opens the menu, a touch on the track while paused presses nothing
{
  const [x, y] = cl(info.pause.x, info.pause.y)
  await touch("touchStart", [[x, y, 9]])
  await touch("touchEnd", [])
  await wait(400)
  const paused = await page.evaluate(() => window.__P90__.scene.getScene("Match").session.lifecycle.state)
  const [tx, ty] = at(1, 0.3)
  await touch("touchStart", [[tx, ty, 10]])
  await touch("touchEnd", [])
  await wait(200)
  results.pause = { state: paused, events: await take() }
}
results.canvas = info.canvas
writeFileSync(out, JSON.stringify(results, null, 1))
console.log(JSON.stringify(results))
await browser.close()
