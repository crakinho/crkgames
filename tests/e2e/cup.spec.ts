import { expect, test, type Page } from "@playwright/test"

/**
 * COPA, a short whole cup per orientation (debug mode, fixed cup seed):
 * - menu â†’ COPA â†’ team choice â†’ cup screen;
 * - group match 1 played on the pitch (a few seconds with the bot, then the debug key 0 ends the
 *   regular time) and its result recorded;
 * - leaving (page reload) and coming back: the cup goes on where it was;
 * - group matches 2 and 3: results handed to the cup screen (forced, to keep the test short);
 * - semifinal played on the pitch: level at full time (the score is set level if needed), extra
 *   time starts, the debug key 1 scores the golden goal;
 * - final played on the pitch: level, extra time without a goal, then the rhythm duel played by a
 *   bot with real key and mouse events until it is decided;
 * - champion screen.
 */

const active = (p: Page, key: string, timeout = 30_000) => p.waitForFunction((k) => (window as any).__P90__?.scene.isActive(k), key, { timeout })
const cupState = (p: Page) => p.evaluate(() => (window as any).__P90__.registry.get("services").cup.cup)

/** Bot for the lanes with real input events: A and S keys, left and right mouse buttons. */
async function installInput(p: Page) {
  await p.evaluate(() => {
    const w = window as any
    w.__mask = 0
    w.__laneDown = (l: number) => {
      if (l < 2) return window.dispatchEvent(new KeyboardEvent("keydown", { code: ["KeyA", "KeyS"][l] }))
      const bit = l === 2 ? 1 : 2
      const had = w.__mask
      w.__mask |= bit
      const cv = w.__P90__.canvas as HTMLCanvasElement
      const r = cv.getBoundingClientRect()
      cv.dispatchEvent(new PointerEvent(had ? "pointermove" : "pointerdown", { pointerType: "mouse", button: l === 2 ? 0 : 2, buttons: w.__mask, bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.3 }))
    }
    w.__laneUp = (l: number) => {
      if (l < 2) return window.dispatchEvent(new KeyboardEvent("keyup", { code: ["KeyA", "KeyS"][l] }))
      const bit = l === 2 ? 1 : 2
      w.__mask &= ~bit
      const cv = w.__P90__.canvas as HTMLCanvasElement
      const r = cv.getBoundingClientRect()
      cv.dispatchEvent(new PointerEvent(w.__mask ? "pointermove" : "pointerup", { pointerType: "mouse", button: l === 2 ? 0 : 2, buttons: w.__mask, bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.3 }))
    }
  })
}

/** Plays every pending note of the scene's rhythm engine on time (match or duel). */
async function startBot(p: Page, sceneKey: string) {
  await installInput(p)
  await p.evaluate((key) => {
    const w = window as any
    clearInterval(w.__bot)
    w.__duelBad ??= []
    let seen: unknown = null
    w.__bot = setInterval(() => {
      const sc = w.__P90__.scene.getScene(key)
      const s = sc?.session
      if (!s || !w.__P90__.scene.isActive(key)) return
      // duel: every note of the player's turns that is not a hit is kept (shown if the test fails)
      if (key === "Duel" && s !== seen) {
        seen = s
        const turn = sc.duel.turn
        const round = sc.duel.round
        s.bus.on("COMMAND_EVALUATED", ({ command, judgement, deltaMs }: any) => {
          if (turn === "player" && !["perfect", "great", "good"].includes(judgement)) w.__duelBad.push({ round, kind: command.kind, lane: command.lane, lane2: command.lane2, role: command.role, judgement, deltaMs: Math.round(deltaMs), at: Math.round(s.timeMs), ideal: Math.round(command.idealMs) })
        })
      }
      if (key === "Duel" && sc.duel.turn !== "player") return
      const now = s.renderTimeMs ?? s.timeMs
      for (const c of s.rhythm.queue.items)
        if (c.state === "pending" && !c._sent && !c.chordFirst && c.idealMs - now < 10) {
          c._sent = true
          w.__laneDown(c.lane)
          if (c.kind === "chord") setTimeout(() => w.__laneDown(c.lane2), 8)
          const ms = c.kind === "hold" ? c.idealMs + c.holdMs - now + 30 : 60
          setTimeout(() => {
            w.__laneUp(c.lane)
            if (c.kind === "chord") w.__laneUp(c.lane2)
          }, ms)
        }
    }, 4)
  }, sceneKey)
}

const stopBot = (p: Page) => p.evaluate(() => clearInterval((window as any).__bot))

/** Waits until the match is in open play (not a kickoff or set piece) and the ball is not in a shot. */
async function openPlay(p: Page) {
  await p.waitForFunction(() => {
    const s = (window as any).__P90__.scene.getScene("Match")?.session?.state
    return s && s.phase === "play" && !(s.ball.flight && s.ball.flight.kind === "shot")
  }, null, { timeout: 60_000, polling: 50 })
}

/**
 * Debug key 0 (end of the current period), pressed again every 2 s until `until` holds: the end of
 * time waits for open play, so a key that lands as a set piece starts may need a second press.
 */
async function endPeriod(p: Page, until: () => boolean, label: string) {
  for (let i = 0; i < 15; i++) {
    await p.keyboard.press("0")
    try {
      await p.waitForFunction(until, null, { timeout: 2000, polling: 50 })
      return
    } catch {
      /* press again */
    }
  }
  const st = await p.evaluate(() => {
    const s = (window as any).__P90__.scene.getScene("Match")?.session?.state
    return s && { phase: s.phase, clock: s.clockMs, dur: s.durationMs, extra: s.extraTimeMs, gg: s.goldenGoal, score: s.score, scenes: (window as any).__P90__.scene.getScenes(true).map((x: any) => x.sys.settings.key) }
  })
  throw new Error(`${label}: o perÃ­odo nÃ£o terminou: ${JSON.stringify(st)}`)
}

const toCup = (p: Page, data: object) =>
  p.evaluate((d) => {
    const g = (window as any).__P90__
    for (const s of g.scene.getScenes(true)) if (s.sys.settings.key !== "Cup") s.scene.stop()
    g.scene.start("Cup", d)
  }, data)

for (const [name, w, h] of [
  ["retrato", 390, 844],
  ["paisagem", 844, 390],
] as const) {
  test(`COPA (${name}): a short whole cup with a golden goal, a rhythm duel, leaving and coming back`, async ({ page }) => {
    test.setTimeout(420_000)
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(String(e)))
    await page.setViewportSize({ width: w, height: h })
    await page.goto("/?variant=reverse&debug=1&cupseed=31")
    await active(page, "MainMenu")
    await page.evaluate(() => {
      localStorage.removeItem("perfect90.cup.v1")
      localStorage.removeItem("perfect90.cupRecords.v1")
    })
    await page.reload()
    await active(page, "MainMenu")
    // menu â†’ COPA (second button) â†’ team choice in cup mode â†’ cup screen
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await active(page, "TeamSelect")
    expect(await page.evaluate(() => (window as any).__P90__.scene.getScene("TeamSelect").cupMode)).toBe(true)
    await page.keyboard.press("Enter")
    await active(page, "Cup")
    let c = await cupState(page)
    expect(c.groups.flat()).toHaveLength(8)
    expect(c.seed).toBe(31)

    // group match 1, on the pitch
    await page.keyboard.press("Enter")
    await active(page, "Match")
    const m1 = await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").cfg)
    expect(m1.cup.knockout).toBe(false)
    expect(m1.duration).toBe(c.duration)
    await startBot(page, "Match")
    await page.waitForTimeout(4000)
    await openPlay(page)
    await endPeriod(page, () => (window as any).__P90__.scene.getScene("Match").session.state.phase === "finished", "jogo 1")
    await active(page, "Cup", 30_000)
    await stopBot(page)
    c = await cupState(page)
    const played1 = c.matches.find((m: any) => m.id === m1.cup.matchId)
    expect(played1.score).toBeTruthy()
    // the rest of round 1 was simulated with it
    expect(c.matches.filter((m: any) => m.round === 1).every((m: any) => m.score)).toBe(true)
    expect(c.lastRound).toBe(1)

    // leave and come back: the cup goes on where it was
    await page.reload()
    await active(page, "MainMenu")
    const label = await page.evaluate(() => (window as any).__P90__.scene.getScene("MainMenu").buttons[1].text.text)
    expect(label).toBe("COPA: CONTINUAR")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await active(page, "Cup")
    const back = await cupState(page)
    expect(back.matches).toEqual(c.matches)

    // group matches 2 and 3: forced wins (keeps the test short), so the player reaches the semifinal
    for (let r = 2; r <= 3; r++) {
      c = await cupState(page)
      const m = c.matches.find((x: any) => !x.score && (x.home === c.team || x.away === c.team))
      await toCup(page, { outcome: { matchId: m.id, score: [3, 0], extraTime: false, goldenGoal: false } })
      await active(page, "Cup")
      await page.waitForTimeout(150)
    }
    c = await cupState(page)
    expect(c.stage).toBe("semi")
    expect(c.eliminated).toBe(false)

    // semifinal on the pitch: level at full time â†’ extra time â†’ golden goal (debug key 1)
    await page.keyboard.press("Enter")
    await active(page, "Match")
    const semi = await page.evaluate(() => (window as any).__P90__.scene.getScene("Match").cfg)
    expect(semi.cup.knockout).toBe(true)
    await startBot(page, "Match")
    await page.waitForTimeout(3000)
    await openPlay(page)
    await page.evaluate(() => {
      const s = (window as any).__P90__.scene.getScene("Match").session.state
      if (s.score[0] !== s.score[1]) s.score = [0, 0]
    })
    await endPeriod(page, () => (window as any).__P90__.scene.getScene("Match").session.state.goldenGoal, "semifinal")
    await page.waitForTimeout(800)
    await page.keyboard.press("1")
    await page.waitForFunction(() => (window as any).__P90__.scene.getScene("Match").session.state.goldenGoalScored, null, { timeout: 10_000 })
    await active(page, "Cup", 30_000)
    await stopBot(page)
    c = await cupState(page)
    const s1 = c.matches.find((m: any) => m.id === semi.cup.matchId)
    expect(s1.decision).toEqual({ extraTime: true, goldenGoal: true })
    expect(s1.winner).toBe(c.team)
    expect(c.stage).toBe("final")

    // final on the pitch: level, extra time with no goal â†’ rhythm duel
    await page.keyboard.press("Enter")
    await active(page, "Match")
    await startBot(page, "Match")
    await page.waitForTimeout(3000)
    await openPlay(page)
    await page.evaluate(() => {
      const s = (window as any).__P90__.scene.getScene("Match").session.state
      if (s.score[0] !== s.score[1]) s.score = [0, 0]
    })
    await endPeriod(page, () => (window as any).__P90__.scene.getScene("Match").session.state.goldenGoal, "final")
    // straight to the end of the extra time (a goal in it would end the match before the duel)
    await endPeriod(page, () => (window as any).__P90__.scene.getScene("Match").session.state.phase === "finished", "final, prorrogaÃ§Ã£o")
    await active(page, "Duel", 30_000)
    await stopBot(page)
    c = await cupState(page)
    expect(c.pendingDuel).toBeTruthy()
    // the duel: the bot plays the player's turns with real key and mouse events
    await startBot(page, "Duel")
    await page.waitForFunction(() => {
      const d = (window as any).__P90__.scene.getScene("Duel")
      return d?.duel?.turn === "cpu" || (window as any).__P90__.scene.isActive("Cup")
    }, null, { timeout: 60_000 })
    await active(page, "Cup", 240_000)
    await stopBot(page)
    c = await cupState(page)
    expect(c.pendingDuel).toBeUndefined()
    expect(c.stage).toBe("done")
    const fin = c.matches.find((m: any) => m.stage === "final")
    expect(fin.decision.extraTime).toBe(true)
    expect(fin.decision.goldenGoal).toBe(false)
    expect(fin.decision.duel.rounds).toBeGreaterThan(0)
    // a perfect bot never fails its phrase: it wins the duel
    const bad = await page.evaluate(() => (window as any).__duelBad)
    expect(bad, `notas do bot no duelo que nÃ£o foram acerto: ${JSON.stringify(bad)}`).toEqual([])
    expect(fin.winner).toBe(c.team)
    expect(fin.decision.duel.hits[0]).toBe(fin.decision.duel.rounds)

    // champion screen; the title is counted
    await page.keyboard.press("Enter")
    await active(page, "Champion")
    await page.waitForTimeout(500)
    const titles = await page.evaluate(() => (window as any).__P90__.registry.get("services").cup.titlesOf((window as any).__P90__.registry.get("services").settings.data.team))
    expect(titles).toBe(1)
    expect(await cupState(page)).toBeNull()
    expect(errors).toEqual([])
  })
}
