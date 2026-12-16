import { expect, test } from "@playwright/test"

const SHOTS = "docs/screenshots"

/**
 * Arcade Rush with a SIMULATED controller: navigator.getGamepads is replaced in the page by a fake
 * standard-mapping pad, so the Gamepad API path (polling, triggers, Y, Menu, disconnection) runs in
 * the real game. This is not a physical controller test (none is available here).
 */
test("controller (simulated): menus with A, columns on the shoulder buttons, Y special, safe pause on disconnect", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(String(e)))
  await page.addInitScript(() => {
    const w = window as any
    const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false, touched: false }))
    w.__pad = { index: 0, id: "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)", connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons }
    w.__setBtn = (i: number, v: number) => {
      buttons[i] = { value: v, pressed: v > 0.5, touched: v > 0 }
      w.__pad.timestamp = performance.now()
    }
    w.__tap = (i: number, v = 1, ms = 80) => {
      w.__setBtn(i, v)
      setTimeout(() => w.__setBtn(i, 0), ms)
    }
    Object.defineProperty(navigator, "getGamepads", { value: () => [w.__pad], configurable: true })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/?variant=reverse")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  // menus: A confirms (JOGAR, then INICIAR)
  await page.evaluate(() => (window as any).__tap(0))
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("TeamSelect"), null, { timeout: 10_000 })
  await page.waitForTimeout(300)
  await page.evaluate(() => (window as any).__tap(0))
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Match"), null, { timeout: 10_000 })
  // play every note with the shoulder buttons (LT LB RB RT), triggers half-way past the threshold
  await page.evaluate(() => {
    const w = window as any
    const s = w.__P90__.scene.getScene("Match").session
    const btn = [6, 4, 5, 7]
    w.__judged = []
    s.bus.on("COMMAND_EVALUATED", ({ judgement }: any) => w.__judged.push(judgement))
    w.__specials = []
    s.bus.on("SPECIAL_ACTIVATED", ({ kind }: any) => w.__specials.push(kind))
    w.__bot = setInterval(() => {
      for (const c of s.rhythm.queue.items) {
        if (c.state !== "pending" || c._sent || c.idealMs - s.renderTimeMs > 6) continue
        c._sent = true
        const lanes = c.kind === "chord" && c.lane2 !== undefined ? [c.lane, c.lane2] : [c.lane]
        for (const l of lanes) w.__tap(btn[l], l === 0 || l === 3 ? 0.7 : 1, c.holdMs ? c.holdMs + 20 : 70)
      }
    }, 4)
  })
  await page.waitForFunction(() => (window as any).__judged.length >= 8, null, { timeout: 40_000 })
  const judged: string[] = await page.evaluate(() => (window as any).__judged)
  const ok = judged.filter((j) => j === "perfect" || j === "great" || j === "good").length
  expect(ok / judged.length).toBeGreaterThan(0.7)
  // the buttons show the controller's names
  const labels = await page.evaluate(() => (window as any).__P90__.scene.getScene("HUD").buttons.map((b: any) => b.key.text))
  expect(labels).toEqual(["LT", "LB", "RB", "RT"])
  await page.screenshot({ path: `${SHOTS}/80-gamepad-labels.png` })
  // Y: the special, once the meter is full and the play allows a move
  await page.evaluate(() => ((window as any).__P90__.scene.getScene("Match").session.special.energy = 100))
  await page.waitForFunction(() => {
    const s = (window as any).__P90__.scene.getScene("Match").session
    return s.special.ready && s.special.candidate() && s.renderTimeMs >= s.special.cooldownUntil && s.state.phase === "play"
  }, null, { timeout: 30_000, polling: 30 })
  for (let k = 0; k < 4; k++) {
    await page.evaluate(() => (window as any).__tap(3))
    const got = await page.waitForFunction(() => (window as any).__specials.length > 0, null, { timeout: 2500 }).then(() => true).catch(() => false)
    if (got) break
    await page.waitForFunction(() => {
      const s = (window as any).__P90__.scene.getScene("Match").session
      return s.special.ready && s.special.candidate() && s.state.phase === "play"
    }, null, { timeout: 20_000, polling: 30 })
  }
  expect(await page.evaluate(() => (window as any).__specials.length)).toBeGreaterThan(0)
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${SHOTS}/81-gamepad-special.png` })
  // disconnect mid-match: paused safely
  await page.evaluate(() => {
    const w = window as any
    w.__pad.connected = false
    const ev = new Event("gamepaddisconnected") as any
    ev.gamepad = w.__pad
    window.dispatchEvent(ev)
  })
  await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match").session.lifecycle.state === "paused", null, { timeout: 3000 })
  expect(errors).toEqual([])
})

test("options persist across a reload, PADRÕES restores them and keeps the team", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/?variant=reverse")
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  await page.evaluate(() => {
    const st = (window as any).__P90__.registry.get("services").settings
    st.set("vibrationIntensity", "forte")
    st.set("team", "arg")
    st.set("specialKey", "KeyG")
    st.setLatency("gamepad", 40)
  })
  await page.reload()
  await page.waitForFunction(() => (window as any).__P90__?.scene.isActive("MainMenu"), null, { timeout: 30_000 })
  const kept = await page.evaluate(() => (window as any).__P90__.registry.get("services").settings.data)
  expect(kept.vibrationIntensity).toBe("forte")
  expect(kept.specialKey).toBe("KeyG")
  expect(kept.latencyByDevice.gamepad).toBe(40)
  // PADRÕES: two taps on the options screen
  await page.evaluate(() => {
    const g = (window as any).__P90__
    g.scene.getScene("MainMenu").scene.start("Settings", { tab: "controle" })
  })
  await page.waitForFunction(() => (window as any).__P90__.scene.isActive("Settings"), null, { timeout: 5000 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${SHOTS}/82-settings-controle.png` })
  await page.evaluate(() => {
    const sc = (window as any).__P90__.scene.getScene("Settings")
    const find = (list: any[]): any => {
      for (const o of list) {
        if (o.opts?.label === "PADRÕES") return o
        if (o.list) {
          const r = find(o.list)
          if (r) return r
        }
      }
    }
    const b = find(sc.children.list)
    b.emit("pointerdown")
    b.emit("pointerup")
    b.emit("pointerdown")
    b.emit("pointerup")
  })
  await page.waitForTimeout(400)
  const after = await page.evaluate(() => (window as any).__P90__.registry.get("services").settings.data)
  expect(after.vibrationIntensity).toBe("normal")
  expect(after.specialKey).toBe("Space")
  expect(after.latencyByDevice.gamepad).toBe(0)
  expect(after.team).toBe("arg")
})
