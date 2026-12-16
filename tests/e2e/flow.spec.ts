import { expect, test, type Page } from "@playwright/test"

const SHOTS = "docs/screenshots"
/** The canvas renders at 2x the layout resolution (src/app/RenderScale.ts). */
const RS = 2

/** Clicks a point given in internal game pixels (the canvas is scaled to fit the screen). */
/** Current render scale: AUTO quality can drop to 1× mid-run when the frame rate is low (software WebGL here). */
const liveRS = (page: Page) => page.evaluate(() => (window as any).__P90__.scene.getScenes(true)[0].cameras.main.zoom as number)
async function tapGame(page: Page, x: number, y: number) {
  const box = (await page.locator("canvas").boundingBox())!
  const rs = await liveRS(page)
  const gw = (await page.evaluate(() => (window as any).__P90__.scale.width)) / rs
  const gh = (await page.evaluate(() => (window as any).__P90__.scale.height)) / rs
  await page.touchscreen.tap(box.x + (x * box.width) / gw, box.y + (y * box.height) / gh)
}
const scenes = (page: Page) => page.evaluate(() => (window as any).__P90__.scene.getScenes(true).map((s: any) => s.scene.key).join(","))
const gameW = async (page: Page) => (await page.evaluate(() => (window as any).__P90__.scale.width as number)) / (await liveRS(page))

/** Plays like a skilled human: presses the right key at each note's ideal time. */
async function startBot(page: Page) {
  await page.evaluate(() => {
    const w = window as any
    const s = w.__P90__.scene.getScene("Match").session
    // 0.11 computer controls: A, S, then the left and right mouse buttons on the game
    w.__laneDown = (l: number) => l < 2 ? window.dispatchEvent(new KeyboardEvent("keydown", { code: ["KeyA", "KeyS"][l] })) : w.__mouse(l, "pointerdown")
    w.__laneUp = (l: number) => l < 2 ? window.dispatchEvent(new KeyboardEvent("keyup", { code: ["KeyA", "KeyS"][l] })) : w.__mouse(l, "pointerup")
    w.__mouse = (l: number, type: string) => {
      const cv = w.__P90__.canvas as HTMLCanvasElement
      const r = cv.getBoundingClientRect()
      cv.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", button: l === 2 ? 0 : 2, bubbles: true, clientX: r.left + 20, clientY: r.top + r.height / 2 }))
    }
    w.__goals = 0
    s.bus.on("GOAL_SCORED", () => w.__goals++)
    clearInterval(w.__bot)
    w.__bot = setInterval(() => {
      for (const c of s.rhythm.queue.items)
        if (c.state === "pending" && !c._sent && c.idealMs - s.renderTimeMs < 10) {
          c._sent = true
          // `__giveAway`: let attacking notes go so the opponent gets the ball (to reach defensive actions)
          if (w.__giveAway && s.state.possession === 0) continue
          w.__laneDown(c.lane)
          // a mouse button is released like a finger: after a tap, or at the end of a hold
          if (c.lane >= 2) setTimeout(() => w.__laneUp(c.lane), c.kind === "hold" ? c.holdMs + 40 : 30)
        }
    }, 4)
  })
}

function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(String(e)))
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text())
  })
  return errors
}

test("menu, team selection, match, goal, pause, results and rematch", async ({ page }) => {
  const errors = watchErrors(page)
  // fixed match (?seed): with a random one, about a third of 2-minute hard matches had no goal for
  // the bot inside the 90 s this test waits (measured in tests/simulation, 0.10)
  await page.goto("/?variant=groove&seed=7149")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${SHOTS}/01-menu.png` })

  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
  const w = await gameW(page)
  const cx = Math.round(w / 2)
  // 0.11 layout (landscape): cards side by side, arrows on the card edges, choosers below
  await tapGame(page, cx - 19, 62) // next team for the user: Argentina (the opponent moves on to Alemanha)
  await tapGame(page, cx + 19, 62) // opponent back to Brasil (skips Argentina, the user's team)
  await tapGame(page, cx - 150 + 2 * 88 + 42, 171) // difficulty: DIFÍCIL
  await tapGame(page, cx - 150 + 42, 193) // duration: 2 MIN
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${SHOTS}/02-team-select.png` })
  await tapGame(page, cx + 70, 250)
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
  expect(await scenes(page)).toContain("HUD")
  const setup = await page.evaluate(() => {
    const s = (window as any).__P90__.scene.getScene("Match").session
    return { home: s.state.teams[0].data.id, diff: s.rhythm.difficulty.id, players: s.state.players.length }
  })
  expect(setup).toEqual({ home: "arg", diff: "hard", players: 22 })
  expect(await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.state.teams[1].data.id)).toBe("bra")

  // touch and keyboard both reach the rhythm engine
  await page.waitForTimeout(2500)
  const before = await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.rhythm.stats.ghost)
  await page.keyboard.press("KeyS")
  await page.waitForTimeout(120)
  await tapGame(page, w - 40, 250)
  await page.waitForTimeout(200)
  const after = await page.evaluate(() => {
    const st = (window as any).__P90__.scene.getScene("Match").session.rhythm.stats
    return st.ghost + st.perfect + st.great + st.good + st.miss + st.wrong
  })
  expect(after).toBeGreaterThan(before)
  await page.screenshot({ path: `${SHOTS}/03-match.png` })

  await startBot(page)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${SHOTS}/04-match-play.png` })
  await page.waitForFunction(() => (window as any).__goals > 0, null, { timeout: 90_000 })
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${SHOTS}/05-goal.png` })

  // pause and fair resume
  await page.keyboard.press("Escape")
  await page.waitForTimeout(300)
  const paused = await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.lifecycle.state)
  expect(paused).toBe("paused")
  const t0 = await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.state.timeMs)
  await page.waitForTimeout(600)
  const t1 = await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.state.timeMs)
  expect(t1).toBe(t0)
  await page.screenshot({ path: `${SHOTS}/06-pause.png` })
  await tapGame(page, cx, 104)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${SHOTS}/07-countdown.png` })
  await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match").session.lifecycle.state === "running", null, { timeout: 5000 })

  // the match runs to the end and shows real statistics
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Results"), null, { timeout: 200_000 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${SHOTS}/08-results.png` })
  const summary = await page.evaluate(() => {
    const r = (window as any).__P90__.scene.getScene("Results").res.summary
    return { score: r.score, perfect: r.rhythm.perfect, shots: r.teams[0].shots }
  })
  expect(summary.perfect).toBeGreaterThan(10)
  expect(summary.score[0]).toBeGreaterThan(0)

  // rematch without reloading the page
  await tapGame(page, cx + 70, 240)
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
  await page.waitForTimeout(1500)
  expect(await scenes(page)).toContain("HUD")
  expect(errors).toEqual([])
})

test("special events with debug tools, and pause on focus loss", async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto("/?debug=1&variant=groove")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
  await page.waitForTimeout(3000)
  await page.screenshot({ path: `${SHOTS}/09-debug-overlay.png` })
  const kindAfter = async (key: string) => {
    await page.keyboard.press(key)
    await page.waitForTimeout(100)
    return page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.state.setPiece?.kind ?? null)
  }
  await page.keyboard.press("Backquote") // hide the overlay for clean shots
  expect(await kindAfter("Digit2")).toBe("corner")
  await page.waitForTimeout(2600)
  await page.screenshot({ path: `${SHOTS}/10-corner.png` })
  expect(await kindAfter("Digit3")).toBe("throwIn")
  await page.waitForTimeout(2300)
  await page.screenshot({ path: `${SHOTS}/11-throw-in.png` })
  expect(await kindAfter("Digit4")).toBe("goalKick")
  expect(await kindAfter("Digit5")).toBe("freeKick")
  expect(await kindAfter("Digit6")).toBe("penalty")
  await page.waitForTimeout(3200)
  await page.screenshot({ path: `${SHOTS}/12-penalty.png` })
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await page.waitForTimeout(200)
  expect(await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.lifecycle.state)).toBe("paused")
  expect(errors).toEqual([])
})

test("portrait: perspective highway, goal and rotation mid-match", async ({ page }) => {
  test.setTimeout(330_000)
  const errors = watchErrors(page)
  await page.setViewportSize({ width: 412, height: 915 })
  await page.goto("/?variant=groove")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${SHOTS}/20-portrait-menu.png` })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/21-portrait-team-select.png` })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
  const size = (await page.evaluate(() => [(window as any).__P90__.scale.width, (window as any).__P90__.scale.height])).map((v: number) => v / RS)
  expect(size[0]).toBe(270)
  expect(size[1]).toBeGreaterThan(400)
  await startBot(page)
  await page.waitForTimeout(3500)
  await page.screenshot({ path: `${SHOTS}/22-portrait-match.png` })
  // touch on a bottom button reaches the engine
  const before = await page.evaluate(() => {
    const st = (window as any).__P90__.scene.getScene("Match").session.rhythm.stats
    return st.ghost + st.perfect + st.great + st.good + st.miss + st.wrong
  })
  const h = size[1]
  await tapGame(page, 30, h - 28)
  await page.waitForTimeout(150)
  const after = await page.evaluate(() => {
    const st = (window as any).__P90__.scene.getScene("Match").session.rhythm.stats
    return st.ghost + st.perfect + st.great + st.good + st.miss + st.wrong
  })
  expect(after).toBeGreaterThan(before)
  // 0.7: the defending AI covers and cuts lanes, so a flawless bot needs a little longer to score
  await page.waitForFunction(() => (window as any).__goals > 0, null, { timeout: 220_000 })
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${SHOTS}/23-portrait-goal.png` })
  // rotate to landscape: the match keeps its state, pauses, and the HUD is rebuilt
  const score = await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.state.score.join("-"))
  await page.setViewportSize({ width: 915, height: 412 })
  await page.waitForTimeout(1200)
  expect((await page.evaluate(() => (window as any).__P90__.scale.height)) / (await liveRS(page))).toBe(270)
  expect(await scenes(page)).toContain("HUD")
  expect(await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.state.score.join("-"))).toBe(score)
  expect(await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.lifecycle.state)).toBe("paused")
  await page.screenshot({ path: `${SHOTS}/24-rotated-to-landscape.png` })
  expect(errors).toEqual([])
})

for (const vp of [
  { name: "small-phone", width: 640, height: 360 },
  { name: "wide-phone", width: 915, height: 412 },
  { name: "tablet", width: 1180, height: 820 },
  { name: "portrait-phone", width: 390, height: 844 },
]) {
  test(`layout adapts: ${vp.name}`, async ({ page }) => {
    const errors = watchErrors(page)
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await page.goto("/?variant=groove")
    await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
    await startBot(page)
    await page.waitForTimeout(4000)
    const portrait = vp.height > vp.width
    const long = (await page.evaluate((p) => (p ? (window as any).__P90__.scale.height : (window as any).__P90__.scale.width), portrait)) / RS
    const ratio = portrait ? vp.height / vp.width : vp.width / vp.height
    const expected = Math.max(400, Math.min(620, Math.round(270 * ratio)))
    expect(Math.abs(long - expected)).toBeLessThanOrEqual(2)
    await page.screenshot({ path: `${SHOTS}/13-${vp.name}.png` })
    // live resize keeps the game running
    await page.setViewportSize({ width: vp.height, height: vp.width })
    await page.waitForTimeout(800)
    expect(await scenes(page)).toContain("HUD")
    expect(errors).toEqual([])
  })
}

async function waitContext(page: Page, ctx: string, timeout = 60_000) {
  await page.waitForFunction((c) => (window as any).__P90__.scene.getScene("Match").session.state.context === c, ctx, { timeout })
}
/** Forces a broken defense (error streak at the hard threshold) the next time the opponent has the ball. */
async function breakDefense(page: Page) {
  await page.evaluate(() => {
    const w = window as any
    const s = w.__P90__.scene.getScene("Match").session
    clearInterval(w.__breaker)
    w.__breaker = setInterval(() => {
      if (s.state.possession === 1 && s.state.phase === "play" && s.state.context !== "CRITICAL_SAVE") s.state.errorStreak = Math.max(s.state.errorStreak, 6)
    }, 50)
  })
}

for (const o of [
  { name: "portrait", width: 412, height: 915, prefix: "30" },
  { name: "landscape", width: 915, height: 412, prefix: "40" },
]) {
  test(`contexts in ${o.name}: attack, defense, critical save and all eight actions`, async ({ page }) => {
    test.setTimeout(330_000)
    const errors = watchErrors(page)
    await page.setViewportSize({ width: o.width, height: o.height })
    // 5-minute match: enough situations for every action to show up
    await page.addInitScript(() => localStorage.setItem("perfect90.settings.v1", JSON.stringify({ duration: 300, tutorialSeen: true })))
    await page.goto("/?variant=groove")
    await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
    await startBot(page)
    await waitContext(page, "ATTACK")
    await page.waitForTimeout(700)
    await page.screenshot({ path: `${SHOTS}/${o.prefix}-${o.name}-attack.png` })
    await waitContext(page, "DEFENSE")
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${SHOTS}/${o.prefix}-${o.name}-defense.png` })
    // the HUD shows the defensive meaning of the four columns
    await page.waitForFunction(() => (window as any).__P90__.scene.getScene("HUD").buttons.map((b: any) => b.action).join() === "mark,press,slide,duel", null, { timeout: 10_000 })
    await breakDefense(page)
    await waitContext(page, "CRITICAL_SAVE", 90_000)
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${SHOTS}/${o.prefix}-${o.name}-critical-save.png` })
    const save = await page.evaluate(() => new Promise<string>((res) => {
      const s = (window as any).__P90__.scene.getScene("Match").session
      s.bus.on("CRITICAL_SAVE", (e: any) => e.stage === "resolved" && res(e.result))
    }))
    expect(save).toBe("catch") // the bot plays the save PERFEITO
    await page.evaluate(() => clearInterval((window as any).__breaker))
    // keep playing until every one of the eight actions has appeared as a note
    const missing = async () =>
      page.evaluate(() => {
        const a = (window as any).__P90__.scene.getScene("Match")?.session?.state.telemetry.actions ?? {}
        return ["pass", "carry", "shot", "dribble", "mark", "press", "slide", "duel"].filter((k) => !(a[k] > 0))
      })
    // a perfect bot keeps the ball for long spells (goals need a perfect build-up): once only defensive
    // actions are missing, it lets attacking notes go so the opponent attacks
    for (let i = 0; i < 150 && (await missing()).length; i++) {
      const m = await missing()
      await page.evaluate((def) => ((window as any).__giveAway = def), m.every((k) => ["mark", "press", "slide", "duel"].includes(k)))
      await page.waitForTimeout(1000)
    }
    expect(await missing()).toEqual([])
    expect(errors).toEqual([])
  })
}

test("guided latency calibration: visual step, then audio step", async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto("/?variant=groove")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.keyboard.press("Enter") // a user gesture unlocks audio
  await page.evaluate(() => (window as any).__P90__.scene.getScene("TeamSelect").scene.start("Settings"))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/14-settings.png` })
  const w = await gameW(page)
  // a player who is consistently 60 ms late, on both steps
  const tapAlong = () =>
    page.evaluate(() => {
      const sc = (window as any).__P90__.scene.getScene("Calibration")
      let last = -1
      const iv = setInterval(() => {
        const beat = sc.nextBeat
        if (beat !== last) {
          last = beat
          setTimeout(() => {
            // the real offset of this tap (timers run late on a busy headless main thread)
            ;((window as any).__lag ??= []).push(performance.now() - beat)
            window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }))
          }, Math.max(0, beat + 60 - performance.now()))
        }
        if (!sc.running) clearInterval(iv)
      }, 20)
    })
  const finished = () => page.waitForFunction(() => !(window as any).__P90__.scene.getScene("Calibration").running, null, { timeout: 20_000 })
  await page.evaluate(() => (window as any).__P90__.scene.getScene("Settings").scene.start("Calibration", { mode: "visual" }))
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Calibration"), null, { timeout: 5000 })
  await tapAlong()
  await finished()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${SHOTS}/15-calibration.png` })
  const visual = await page.evaluate(() => (window as any).__P90__.scene.getScene("Calibration").measured)
  // the calibration must find the delay the taps really had: 60 ms plus the timer's own lateness
  const real = await page.evaluate(() => {
    const l = ((window as any).__lag as number[]).slice(-8).sort((a, b) => a - b)
    return (l[3] + l[4]) / 2
  })
  expect(real).toBeGreaterThanOrEqual(55)
  expect(Math.abs(visual - real)).toBeLessThanOrEqual(15)
  await tapGame(page, Math.round(w / 2), 232)
  await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Calibration").running, null, { timeout: 5000 })
  // the taps came from the keyboard: the latency is saved for that device
  const saved = await page.evaluate(() => (window as any).__P90__.registry.get("services").settings.data.latencyByDevice.keyboard)
  expect(saved).toBe(visual)
  await tapAlong()
  await finished()
  await tapGame(page, Math.round(w / 2), 232)
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Settings"), null, { timeout: 5000 })
  const audio = await page.evaluate(() => (window as any).__P90__.registry.get("services").settings.data.audioOffsetMs)
  expect(Math.abs(audio)).toBeLessThanOrEqual(80)
  expect(errors).toEqual([])
})

test("Football Groove: music is scheduled, follows pause, and the classic mode stays available", async ({ page }) => {
  const errors = watchErrors(page)
  await page.setViewportSize({ width: 412, height: 915 })
  await page.goto("/?debug=1&variant=groove")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
  await startBot(page)
  await page.waitForTimeout(6000)
  const m = () => page.evaluate(() => {
    const sc = (window as any).__P90__.scene.getScene("Match")
    return { scheduled: sc.music?.scheduled ?? -1, ctx: (window as any).__P90__.sound.context?.state, lines: !!sc.session.state.lines }
  })
  const a = await m()
  expect(a.lines).toBe(true)
  expect(a.ctx).toBe("running")
  expect(a.scheduled).toBeGreaterThan(20)
  await page.screenshot({ path: `${SHOTS}/50-groove-debug-lines.png` })
  await page.keyboard.press("Escape")
  await page.waitForTimeout(400)
  const p1 = (await m()).scheduled
  await page.waitForTimeout(1500)
  expect((await m()).scheduled).toBe(p1) // paused: nothing new is scheduled
  await page.keyboard.press("Escape")
  await page.waitForTimeout(4500)
  expect((await m()).scheduled).toBeGreaterThan(p1)
  // classic simulation by flag
  await page.goto("/?groove=0")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
  const classic = await page.evaluate(() => {
    const sc = (window as any).__P90__.scene.getScene("Match")
    return { lines: sc.session.state.lines, music: sc.music }
  })
  expect(classic).toEqual({ lines: null, music: null })
  expect(errors).toEqual([])
})

/** Plays like a skilled human on the Reverse Highway: both fingers on chords, holds kept to the tail. */
async function startReverseBot(page: Page) {
  await page.evaluate(() => {
    const w = window as any
    const s = w.__P90__.scene.getScene("Match").session
    // 0.11 computer controls: A, S, then the left and right mouse buttons on the game
    w.__laneDown = (l: number) => l < 2 ? window.dispatchEvent(new KeyboardEvent("keydown", { code: ["KeyA", "KeyS"][l] })) : w.__mouse(l, "pointerdown")
    w.__laneUp = (l: number) => l < 2 ? window.dispatchEvent(new KeyboardEvent("keyup", { code: ["KeyA", "KeyS"][l] })) : w.__mouse(l, "pointerup")
    w.__mouse = (l: number, type: string) => {
      const cv = w.__P90__.canvas as HTMLCanvasElement
      const r = cv.getBoundingClientRect()
      cv.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", button: l === 2 ? 0 : 2, bubbles: true, clientX: r.left + 20, clientY: r.top + r.height / 2 }))
    }
    const down = (l: number) => w.__laneDown(l)
    const up = (l: number) => w.__laneUp(l)
    clearInterval(w.__bot)
    w.__bot = setInterval(() => {
      if (w.__botOff) return
      for (const c of s.rhythm.queue.items)
        if (c.state === "pending" && !c._sent && !c.chordFirst && c.idealMs - s.renderTimeMs < 10) {
          c._sent = true
          down(c.lane)
          if (c.kind === "chord") setTimeout(() => down(c.lane2), 8)
          const ms = c.kind === "hold" ? c.idealMs + c.holdMs - s.renderTimeMs + 30 : 60
          setTimeout(() => {
            up(c.lane)
            if (c.kind === "chord") up(c.lane2)
          }, ms)
        }
    }, 4)
  })
}

for (const o of [{ name: "portrait", width: 390, height: 844 }, { name: "landscape", width: 844, height: 390 }]) test(`Reverse Highway (${o.name}): tempo per difficulty, holds, chords and phrases with real multitouch`, async ({ page }) => {
  test.setTimeout(330_000)
  const errors = watchErrors(page)
  await page.setViewportSize({ width: o.width, height: o.height })
  await page.goto("/?variant=reverse")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
  // NORMAL (Arcade Rush 0.8): 122 BPM, eighth-note grid, athletes at 1.45×
  const tempo = await page.evaluate(() => {
    const s = (window as any).__P90__.scene.getScene("Match").session
    return { unit: s.director.grid.unitMs, diff: s.rhythm.difficulty.id, speed: s.state.players[5].maxSpeed / s.state.players[5].data.speed }
  })
  expect(tempo.diff).toBe("normal")
  expect(tempo.unit).toBeCloseTo(60000 / 122 / 2, 3)
  expect(tempo.speed).toBeCloseTo(1.45, 5)
  await startReverseBot(page)
  // every input type of the level appears and the bot plays them without errors
  await page.waitForFunction(() => {
    const t = (window as any).__P90__.scene.getScene("Match").session.state.telemetry
    return t.kinds.hold > 0 && t.kinds.chord > 0 && t.kinds.burst > 0 && t.holds.complete > 0
  }, null, { timeout: 150_000, polling: 250 })

  // real multitouch: two touch points at once on the two buttons of a chord
  const cdp = await page.context().newCDPSession(page)
  const btn = async (lane: number) =>
    page.evaluate((l) => {
      const g = (window as any).__P90__
      const b = g.scene.getScene("HUD").buttons[l]
      const c = g.canvas.getBoundingClientRect()
      const k = c.width / (g.scale.width / b.scene.cameras.main.zoom)
      return { x: c.left + (b.x + b.w / 2) * k, y: c.top + (b.y + b.h / 2) * k }
    }, lane)
  /** Waits for the next note of `kind`, stops the bot for it and returns how long until it is due. */
  const next = (kind: string) =>
    page.evaluate((k) => {
      const w = window as any
      const s = w.__P90__.scene.getScene("Match").session
      return new Promise<{ id: number; lane: number; lane2: number; wait: number; holdMs: number }>((res) => {
        const iv = setInterval(() => {
          const c = s.rhythm.queue.items.find((c: any) => c.state === "pending" && c.kind === k && c.idealMs - s.renderTimeMs > 400)
          if (!c) return
          clearInterval(iv)
          c._sent = true
          res({ id: c.id, lane: c.lane, lane2: c.lane2 ?? -1, wait: c.idealMs - s.renderTimeMs, holdMs: c.holdMs ?? 0 })
        }, 10)
      })
    }, kind)
  const touch = (type: "touchStart" | "touchEnd", pts: { x: number; y: number }[], ids: number[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : pts.map((p, i) => ({ x: p.x, y: p.y, id: ids[i] })) })
  // judgements and hold results by note id, straight from the event bus
  await page.evaluate(() => {
    const w = window as any
    const bus = w.__P90__.scene.getScene("Match").session.bus
    w.__res = {}
    bus.on("COMMAND_EVALUATED", ({ command, judgement }: any) => (w.__res[command.id] = { ...(w.__res[command.id] ?? {}), j: judgement, state: "judged" }))
    bus.on("COMMAND_CANCELLED", ({ command }: any) => (w.__res[command.id] = { ...(w.__res[command.id] ?? {}), state: "cancelled" }))
    bus.on("HOLD_ENDED", ({ command, result }: any) => (w.__res[command.id] = { ...(w.__res[command.id] ?? {}), hold: result }))
  })
  const judged = (id: number, needHold = false) =>
    page.waitForFunction(([i, h]) => {
      const r = (window as any).__res[i as number]
      // a hold whose head was missed (late touch under load) never starts, so it never "ends"
      const headMissed = r && r.j && !["perfect", "great", "good"].includes(r.j)
      return r && (r.state === "cancelled" || !h || r.hold || headMissed) ? r : false
    }, [id, needHold] as const, { timeout: 15_000, polling: 20 }).then((x) => x.jsonValue() as Promise<{ j?: string; hold?: string; state: string }>).catch(async (e) => {
      // diagnostics: what happened to the note, the session and the render scale
      const d = await page.evaluate((i) => {
        const g = (window as any).__P90__
        const s = g.scene.getScene("Match").session
        const c = s.rhythm.queue.get(i)
        return { res: (window as any).__res[i], note: c && { state: c.state, kind: c.kind, holding: c.holding, holdResult: c.holdResult, judgement: c.judgement, cancel: c.cancelReason, dueIn: c.idealMs - s.renderTimeMs }, life: s.lifecycle.state, phase: s.state.phase, zoom: g.scene.getScenes(true)[0].cameras.main.zoom }
      }, id)
      throw new Error("note not resolved: " + JSON.stringify(d) + " " + e)
    })

  const ghost = () => page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.rhythm.stats.ghost as number)
  const ghost0 = await ghost()
  const chord = await next("chord")
  const [a, b] = [await btn(chord.lane), await btn(chord.lane2)]
  await page.waitForTimeout(Math.max(0, chord.wait - 35))
  await touch("touchStart", [a, b], [1, 2])
  await page.waitForTimeout(80)
  await touch("touchEnd", [], [])
  const cj = await judged(chord.id)
  // a chord the play cancelled (possession change, whistle) leaves both touches without a note: only then may they count as stray
  if (cj.state !== "cancelled") {
    expect(["perfect", "great", "good"]).toContain(cj.j)
    expect(await ghost()).toBe(ghost0)
  }

  // touch hold kept to the tail, then one released early
  const hold = await next("hold")
  const hb = await btn(hold.lane)
  await page.waitForTimeout(Math.max(0, hold.wait - 35))
  await touch("touchStart", [hb], [3])
  await page.waitForTimeout(hold.holdMs + 120)
  await touch("touchEnd", [], [])
  const hj = await judged(hold.id, true)
  if (hj.state !== "cancelled" && ["perfect", "great", "good"].includes(hj.j ?? "")) expect(hj.hold).toBe("complete")
  const early = await next("hold")
  const eb = await btn(early.lane)
  await page.waitForTimeout(Math.max(0, early.wait - 35))
  await touch("touchStart", [eb], [4])
  await page.waitForTimeout(Math.round(early.holdMs * 0.3))
  await touch("touchEnd", [], [])
  const ej = await judged(early.id, true)
  if (ej.state !== "cancelled" && ["perfect", "great", "good"].includes(ej.j ?? "")) expect(ej.hold).toBe("broken")
  // at least the chord or the holds were really played (not all cancelled by the play)
  expect([cj, hj, ej].some((r) => r.state === "judged")).toBe(true)
  await page.screenshot({ path: `${SHOTS}/60-reverse-input-types-${o.name}.png` })
  // the arrangement keeps playing at the level's tempo
  expect(await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").music?.scheduled ?? -1)).toBeGreaterThan(50)
  expect(errors).toEqual([])
})

test("quality: LEVE renders at 1×, ALTA at 2×, the choice is kept", async ({ page }) => {
  const errors = watchErrors(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/?variant=reverse")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("perfect90.settings.v1") || "{}")
    s.quality = "leve"
    localStorage.setItem("perfect90.settings.v1", JSON.stringify(s))
  })
  await page.reload()
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  expect(await page.evaluate(() => (window as any).__P90__.canvas.width)).toBe(270)
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("perfect90.settings.v1") || "{}")
    s.quality = "alta"
    localStorage.setItem("perfect90.settings.v1", JSON.stringify(s))
  })
  await page.reload()
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  expect(await page.evaluate(() => (window as any).__P90__.canvas.width)).toBe(540)
  // a match starts and runs at either scale
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${SHOTS}/61-quality-alta.png` })
  expect(errors).toEqual([])
})

test("held columns never stay stuck: pause, focus loss and rotation end a hold without penalty", async ({ page }) => {
  test.setTimeout(240_000)
  const errors = watchErrors(page)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto("/?variant=reverse")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 15_000 })
  await page.keyboard.press("Enter")
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 15_000 })
  await startReverseBot(page)
  /** The bot starts the next hold and keeps the column down (no release): the test ends it from outside. */
  const holdOpen = () =>
    page.evaluate(() => {
      const w = window as any
      const s = w.__P90__.scene.getScene("Match").session
      return new Promise<{ id: number; streak: number }>((res) => {
        const iv = setInterval(() => {
          const c = s.rhythm.queue.items.find((c: any) => c.kind === "hold" && c.holding)
          if (!c) {
            // keep the bot from releasing the next hold: mark it as played by us
            const n = s.rhythm.queue.items.find((c: any) => c.kind === "hold" && c.state === "pending" && !c._sent && c.idealMs - s.renderTimeMs < 10)
            if (n) {
              n._sent = true
              w.__laneDown(n.lane)
            }
            return
          }
          if (c.idealMs + c.holdMs - s.renderTimeMs < 250) return
          clearInterval(iv)
          res({ id: c.id, streak: s.state.errorStreak })
        }, 4)
      })
    })
  const result = (id: number) =>
    page.waitForFunction((i) => {
      const s = (window as any).__P90__.scene.getScene("Match").session
      const c = s.rhythm.queue.get(i)
      return c && !c.holding ? { result: c.holdResult ?? "none", streak: s.state.errorStreak, paused: s.lifecycle.state } : false
    }, id, { timeout: 10_000, polling: 20 }).then((x) => x.jsonValue() as Promise<{ result: string; streak: number; paused: string }>)
  const resume = async () => {
    await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.resume?.(performance.now()))
    await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match").session.lifecycle.state === "running", null, { timeout: 15_000 })
  }
  // focus loss in the middle of a hold
  let h = await holdOpen()
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  let r = await result(h.id)
  expect(r.result).toBe("system")
  expect(r.streak).toBe(h.streak)
  for (const l of [0, 1, 2, 3]) await page.evaluate((x) => (window as any).__laneUp(x), l)
  await resume()
  // rotation in the middle of a hold: the presentation is rebuilt, the hold ends neutrally
  h = await holdOpen()
  await page.setViewportSize({ width: 390, height: 844 })
  r = await result(h.id)
  expect(r.result).toBe("system")
  expect(r.streak).toBe(h.streak)
  for (const l of [0, 1, 2, 3]) await page.evaluate((x) => (window as any).__laneUp(x), l)
  await page.waitForTimeout(500)
  await resume()
  // the same phrases keep coming in portrait after the rotation
  expect(await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").session.director["phrasesOn"])).toBe(true)
  expect(errors).toEqual([])
})
