import Phaser from "phaser"
import type { MatchSession } from "../match/MatchSession"
import type { MusicTransport } from "../audio/music/MusicTransport"
import type { Lane } from "../types/commands"
import { TEAMS } from "../data"
import { outputBus } from "../audio/OutputBus"
import type { AudioManager } from "../audio/AudioManager"
import { RS } from "../app/RenderScale"

/**
 * v0.6 local diagnostics (?diag=1, a separate chunk the normal game never loads). Samples the audio
 * engine and the frame loop while the game runs, keeps a per-second series and the anomalies, and
 * exports them as JSON or CSV. No personal data: only engine counters and match time.
 *
 *   ?diag=1           panel + recording while you play
 *   ?diag=1&auto=1    plus an automatic player: consecutive Normal matches without reloading
 *                     (needs one click/tap on the page first: browsers only start audio after a gesture)
 *   &auto=1&miss=0.15 the automatic player misses that share of notes (more varied matches)
 *   &vol=max          every volume at 100% for this session only (in memory, never saved): headroom test
 *
 * What is measured each second: active synth voices (sources still sounding), sources started,
 * voices left out by the polyphony cap, gain automations scheduled, duplicate effects dropped,
 * Phaser sounds alive, peak level of the summed output (music + crowd + effects, before the safety
 * curve) and samples at or above full scale (would clip without it), AudioContext state and latencies, music scheduler steps that came
 * too late (main thread stalls), frame time (mean / worst), long tasks and JS heap (when the
 * browser exposes it). Events: kickoff, goals, pauses, specials, end of match, scene changes.
 */
interface Sample {
  t: number
  scene: string
  minute: number
  voices: number
  voicesStarted: number
  voicesDropped: number
  levelEvents: number
  sfxDeduped: number
  phaserSounds: number
  peak: number
  clips: number
  ctx: string
  baseLatencyMs: number
  outputLatencyMs: number
  lateSteps: number
  clampedSteps: number
  /** v0.6.6: events left out by the per-step budget of the transport (texture first), in this second. */
  cappedEvents: number
  /** v0.6.6: musical identity of the match music ("-" outside a match). */
  trilha: string
  frameMs: number
  worstFrameMs: number
  longTasks: number
  heapMB: number
  /** v0.6.2 timing/performance (PC × mobile): Phaser's measured FPS, render scale, canvas and screen. */
  fps: number
  rs: number
  canvasW: number
  canvasH: number
  cssW: number
  cssH: number
  dpr: number
}
interface Anomaly {
  t: number
  minute: number
  kind: string
  value: number
}
interface Mark {
  t: number
  minute: number
  event: string
}

const LIMITS = { voices: 72, phaserSounds: 48, frameMs: 50, clip: 1 }

export function startAudioDiagnostics(): void {
  const q = new URLSearchParams(location.search)
  const auto = q.get("auto") === "1"
  const miss = Math.max(0, Math.min(0.9, Number(q.get("miss") ?? 0) || 0))
  const volMax = q.get("vol") === "max"
  const t0 = performance.now()
  const samples: Sample[] = []
  const anomalies: Anomaly[] = []
  const marks: Mark[] = []
  let running = true
  let matches = 0

  const game = (): Phaser.Game | null => (window as unknown as { __P90__?: Phaser.Game }).__P90__ ?? null
  const match = () => {
    const g = game()
    const sc = g?.scene.getScene("Match") as unknown as { session?: MatchSession; music?: MusicTransport | null; sys?: Phaser.Scenes.Systems } | undefined
    return sc && sc.sys?.isActive() ? sc : null
  }
  // the minute on the scoreboard (the clock stops during goals and set pieces)
  const minuteOf = (s: MatchSession | undefined) => (s ? Math.floor(s.state.minute) : -1)
  const sec = () => +((performance.now() - t0) / 1000).toFixed(2)

  // ---- output tap: an analyser on the shared output stage, before its safety curve (what the
  // game sums; silent: the analyser goes to a muted gain)
  let analyser: AnalyserNode | null = null
  const buf = new Float32Array(2048)
  const ensureTap = () => {
    const sm = game()?.sound
    if (analyser || !(sm instanceof Phaser.Sound.WebAudioSoundManager)) return
    const ctx = sm.context
    analyser = ctx.createAnalyser()
    analyser.fftSize = 2048
    const mute = ctx.createGain()
    mute.gain.value = 0
    outputBus(ctx).connect(analyser)
    analyser.connect(mute).connect(ctx.destination)
  }
  // ---- per frame: peak and clipping over the whole stream (2048 samples ≈ 43 ms > one frame)
  let peak = 0
  let clips = 0
  let frames = 0
  let frameSum = 0
  let worst = 0
  let lastFrame = performance.now()
  // v0.6.2: every frame time during a match, in 0.25 ms bins (median / p95 / p99 without keeping
  // the frames), and the real time each note takes from its birth on the track to the hit line
  const frameHist = new Uint32Array(801)
  const travelHist = new Uint32Array(8001)
  const born = new Map<number, number>()
  let bornOf: MatchSession | null = null
  const frame = () => {
    if (!running) return
    const now = performance.now()
    const dt = now - lastFrame
    lastFrame = now
    frames++
    frameSum += dt
    worst = Math.max(worst, dt)
    const live = match()?.session
    if (live && live.lifecycle.state === "running" && live.state.phase !== "finished") {
      frameHist[Math.min(800, Math.round(dt * 4))]++
      if (bornOf !== live) {
        born.clear()
        bornOf = live
      }
      const lead = live.rhythm.difficulty.leadMs
      const tm = live.nowAt(now)
      for (const c of live.rhythm.queue.pending()) {
        const left = c.idealMs - tm
        // not on the track yet: wait for it. Then only notes seen at the very start of the track
        // (born there, not created mid-way) count
        if (left > lead) continue
        if (!born.has(c.id)) born.set(c.id, left > lead - 40 ? now : -1)
        else if (left <= 0) {
          const b0 = born.get(c.id)!
          if (b0 > 0) travelHist[Math.min(8000, Math.round(now - b0))]++
          born.set(c.id, -2)
        }
      }
      if (born.size > 400) for (const [id, v] of born) if (v === -2 || v === -1) born.delete(id)
    }
    if (analyser) {
      analyser.getFloatTimeDomainData(buf)
      for (let i = 0; i < buf.length; i++) {
        const a = Math.abs(buf[i])
        if (a > peak) peak = a
        if (a >= 0.999) clips++
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  let longTasks = 0
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        longTasks++
        if (e.duration > 100) anomalies.push({ t: sec(), minute: minuteOf(match()?.session), kind: "tarefa-longa-ms", value: Math.round(e.duration) })
      }
    }).observe({ type: "longtask", buffered: false })
  } catch {
    /* not supported */
  }

  // ---- match events
  let hooked: MatchSession | null = null
  let lastScene = ""
  const hook = (s: MatchSession) => {
    if (hooked === s) return
    hooked = s
    matches++
    const mark = (event: string) => marks.push({ t: sec(), minute: minuteOf(s), event })
    mark(`partida ${matches}`)
    s.bus.on("GOAL_SCORED", ({ side }) => mark(side === 0 ? "gol (usuário)" : "gol (CPU)"))
    s.bus.on("MATCH_PAUSED", ({ paused }) => mark(paused ? "pausa" : "retomada"))
    s.bus.on("KICKOFF", () => mark("saída de bola"))
    s.bus.on("SPECIAL_ACTIVATED", ({ kind }) => mark("especial " + kind))
    s.bus.on("MATCH_FINISHED", () => mark("fim de jogo"))
  }

  // ---- v0.6.2: the track as the player sees it (recorded again whenever layout or scale changes)
  interface TrackShot {
    t: number
    orientacao: string
    qualidade: string
    rs: number
    canvas: string
    css: string
    dpr: number
    leadMs: number
    janelaMs: { perfeito: number; otimo: number; max: number }
    hitY: number
    bottomY: number
    alturaLogica: number
    distanciaLogica: number
    proporcaoDaTela: number
    distanciaCssPx: number
    distanciaFisicaPx: number
    velocidadeCssPxPorS: number
    velocidadeFisicaPxPorS: number
  }
  const tracks: TrackShot[] = []
  let trackSig = ""
  const trackShot = (g: Phaser.Game | null, s: MatchSession | undefined, smp: Sample) => {
    const hud = g?.scene.getScene("HUD") as unknown as { track?: { t?: { kind?: string; hitY: number; bottomY: number } }; sys?: Phaser.Scenes.Systems } | undefined
    const tr = hud?.sys?.isActive() ? hud.track?.t : undefined
    if (!g || !s || !tr || !smp.canvasH || !smp.cssH) return
    const sig = [tr.hitY, tr.bottomY, smp.rs, smp.canvasW, smp.canvasH, smp.cssW, smp.cssH, smp.dpr].join("|")
    if (sig === trackSig) return
    trackSig = sig
    const d = s.rhythm.difficulty
    const logicalH = smp.canvasH / smp.rs
    const dist = tr.bottomY - tr.hitY
    // logical px → canvas px (camera zoom RS) → CSS px (canvas scaled to the window) → device px
    const cssPerLogical = smp.rs * (smp.cssH / smp.canvasH)
    const st = (g.registry.get("services") as { settings?: { data: { quality?: string; autoLite?: boolean } } } | undefined)?.settings?.data
    tracks.push({
      t: smp.t,
      orientacao: smp.cssH >= smp.cssW ? "vertical" : "horizontal",
      qualidade: `${st?.quality ?? "?"}${st?.autoLite ? " (auto leve)" : ""}`,
      rs: smp.rs,
      canvas: `${smp.canvasW}x${smp.canvasH}`,
      css: `${smp.cssW}x${smp.cssH}`,
      dpr: smp.dpr,
      leadMs: d.leadMs,
      janelaMs: { perfeito: d.perfectMs, otimo: d.greatMs, max: d.maxMs },
      hitY: +tr.hitY.toFixed(1),
      bottomY: +tr.bottomY.toFixed(1),
      alturaLogica: logicalH,
      distanciaLogica: +dist.toFixed(1),
      proporcaoDaTela: +(dist / logicalH).toFixed(3),
      distanciaCssPx: Math.round(dist * cssPerLogical),
      distanciaFisicaPx: Math.round(dist * cssPerLogical * smp.dpr),
      velocidadeCssPxPorS: Math.round((dist * cssPerLogical) / (d.leadMs / 1000)),
      velocidadeFisicaPxPorS: Math.round((dist * cssPerLogical * smp.dpr) / (d.leadMs / 1000)),
    })
    marks.push({ t: smp.t, minute: minuteOf(s), event: `pista ${tracks.at(-1)!.orientacao} ${tracks.at(-1)!.distanciaCssPx} px css em ${d.leadMs} ms · RS ${smp.rs}` })
  }
  /** Percentiles of a histogram with bins of `binMs`. */
  const pct = (h: Uint32Array, binMs: number, ps: number[]) => {
    let n = 0
    for (let i = 0; i < h.length; i++) n += h[i]
    const out: Record<string, number> = { n }
    for (const p of ps) {
      const want = Math.ceil(n * p)
      let acc = 0
      let i = 0
      for (; i < h.length && acc + h[i] < want; i++) acc += h[i]
      out["p" + Math.round(p * 100)] = n ? +(i * binMs).toFixed(2) : 0
    }
    return out
  }

  // ---- per second: the series and the anomalies
  let lastLate = 0
  let lastCapped = 0
  let lastStarted = 0
  let lastDropped = 0
  let lastLevels = 0
  let lastDedup = 0
  const tick = () => {
    if (!running) return
    ensureTap()
    const g = game()
    const active = g ? g.scene.getScenes(true).map((x) => x.sys.settings.key).join("+") : ""
    if (active !== lastScene) {
      marks.push({ t: sec(), minute: minuteOf(match()?.session), event: "cena " + active })
      lastScene = active
    }
    const m = match()
    if (m?.session) hook(m.session)
    if (volMax) {
      const st = (g?.registry.get("services") as { settings?: { data: Record<string, unknown> } } | undefined)?.settings?.data
      if (st) for (const k of ["masterVolume", "musicVolume", "crowdVolume", "sfxVolume"]) st[k] = 1
    }
    const sm = g?.sound
    const ctx = sm instanceof Phaser.Sound.WebAudioSoundManager ? sm.context : null
    const synth = m?.music?.synth ?? null
    const late = m?.music?.late ?? 0
    const capped = m?.music?.capped ?? 0
    const started = synth?.started ?? 0
    const audio = (g?.registry.get("services") as { audio?: AudioManager } | undefined)?.audio
    const dropped = synth?.dropped ?? 0
    const levels = synth?.levelEvents ?? 0
    const dedup = audio?.deduped ?? 0
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0
    const smp: Sample = {
      t: sec(),
      scene: active,
      minute: minuteOf(m?.session),
      voices: synth?.liveCount() ?? 0,
      voicesStarted: Math.max(0, started - lastStarted),
      voicesDropped: Math.max(0, dropped - lastDropped),
      levelEvents: Math.max(0, levels - lastLevels),
      sfxDeduped: Math.max(0, dedup - lastDedup),
      phaserSounds: (sm as unknown as { sounds?: unknown[] })?.sounds?.length ?? 0,
      peak: +peak.toFixed(3),
      clips,
      ctx: ctx?.state ?? "-",
      baseLatencyMs: Math.round((ctx?.baseLatency ?? 0) * 1000),
      outputLatencyMs: Math.round(((ctx as (AudioContext & { outputLatency?: number }) | null)?.outputLatency ?? 0) * 1000),
      lateSteps: Math.max(0, late - lastLate),
      clampedSteps: m?.music?.clamped ?? 0,
      cappedEvents: Math.max(0, capped - lastCapped),
      trilha: m?.music?.identity ?? "-",
      frameMs: frames ? +(frameSum / frames).toFixed(1) : 0,
      worstFrameMs: Math.round(worst),
      longTasks,
      heapMB: +(heap / 1048576).toFixed(1),
      fps: Math.round(g?.loop.actualFps ?? 0),
      rs: RS,
      canvasW: g?.scale.width ?? 0,
      canvasH: g?.scale.height ?? 0,
      cssW: g?.canvas?.clientWidth ?? 0,
      cssH: g?.canvas?.clientHeight ?? 0,
      dpr: window.devicePixelRatio || 1,
    }
    trackShot(g, m?.session, smp)
    lastLate = late
    lastCapped = capped
    lastStarted = started
    lastDropped = dropped
    lastLevels = levels
    lastDedup = dedup
    samples.push(smp)
    if (samples.length > 7200) samples.shift()
    const an = (kind: string, value: number) => anomalies.push({ t: smp.t, minute: smp.minute, kind, value })
    if (smp.clips >= LIMITS.clip) an("clipping-amostras", smp.clips)
    if (smp.voices > LIMITS.voices) an("vozes-ativas", smp.voices)
    if (smp.phaserSounds > LIMITS.phaserSounds) an("sons-phaser", smp.phaserSounds)
    if (smp.worstFrameMs > LIMITS.frameMs) an("quadro-lento-ms", smp.worstFrameMs)
    if (smp.lateSteps > 0) an("passos-musicais-atrasados", smp.lateSteps)
    if (m && ctx && ctx.state !== "running") an("audiocontext-" + ctx.state, 1)
    peak = 0
    clips = 0
    frames = 0
    frameSum = 0
    worst = 0
    longTasks = 0
    render()
  }
  const timer = setInterval(tick, 1000)

  // ---- automatic player (optional): presses every note on time (or misses a share), plays
  // consecutive matches without reloading
  let autoTimer: ReturnType<typeof setInterval> | null = null
  if (auto) {
    const scheduled = new Set<number>()
    const ups: { at: number; lane: Lane }[] = []
    let k = 0
    autoTimer = setInterval(() => {
      const g = game()
      if (!g || !running) return
      const keys = g.scene.getScenes(true).map((x) => x.sys.settings.key)
      if (!keys.includes("Match") && !keys.includes("Results")) {
        if (keys.includes("MainMenu") || keys.includes("TeamSelect")) g.scene.getScenes(true)[0].scene.start("Match", { home: TEAMS[matches % TEAMS.length].id, away: TEAMS[(matches + 1) % TEAMS.length].id, difficulty: "normal", duration: 180 })
        return
      }
      if (keys.includes("Results")) {
        const r = g.scene.getScene("Results") as unknown as { scene: Phaser.Scenes.ScenePlugin }
        r.scene.start("Match", { home: TEAMS[matches % TEAMS.length].id, away: TEAMS[(matches + 1) % TEAMS.length].id, difficulty: "normal", duration: 180 })
        scheduled.clear()
        return
      }
      const s = match()?.session
      if (!s) return
      const now = performance.now()
      for (const u of [...ups]) if (u.at <= now) {
        s.releaseReal(u.lane, u.at)
        ups.splice(ups.indexOf(u), 1)
      }
      const tMatch = s.nowAt(now)
      for (const c of s.rhythm.queue.pending()) {
        if (scheduled.has(c.id) || c.idealMs > tMatch + 20) continue
        scheduled.add(c.id)
        // deterministic misses: every n-th note (no randomness)
        if (miss > 0 && k++ % Math.max(2, Math.round(1 / miss)) === 0) continue
        s.pressReal(c.lane, now)
        if (c.kind === "chord" && c.lane2 !== undefined) s.pressReal(c.lane2, now + 5)
        const hold = c.kind === "hold" && c.holdMs ? c.holdMs + 30 : 60
        ups.push({ at: now + hold, lane: c.lane })
        if (c.kind === "chord" && c.lane2 !== undefined) ups.push({ at: now + hold, lane: c.lane2 })
      }
      const bar = s.state.shotBar
      if (bar && !scheduled.has(-bar.planId) && tMatch >= bar.centerMs - 10) {
        scheduled.add(-bar.planId)
        s.pressReal(bar.lane, now)
        ups.push({ at: now + 60, lane: bar.lane })
      }
    }, 8)
  }

  // ---- panel
  const box = document.createElement("div")
  box.style.cssText = "position:fixed;left:6px;top:6px;z-index:99999;background:rgba(10,12,20,.86);color:#e8f0ff;font:11px/1.35 monospace;padding:8px 10px;border-radius:8px;max-width:320px;pointer-events:auto"
  const info = document.createElement("div")
  const btn = (label: string, fn: () => void) => {
    const b = document.createElement("button")
    b.textContent = label
    b.style.cssText = "margin:6px 6px 0 0;font:11px monospace;padding:3px 8px;cursor:pointer"
    b.onclick = (e) => {
      e.stopPropagation()
      fn()
    }
    box.appendChild(b)
  }
  box.appendChild(info)
  const report = () => {
    const by: Record<string, number> = {}
    for (const a of anomalies) by[a.kind] = (by[a.kind] ?? 0) + 1
    const peakMax = samples.reduce((m, s) => Math.max(m, s.peak), 0)
    const voicesMax = samples.reduce((m, s) => Math.max(m, s.voices), 0)
    const first = samples.find((s) => s.scene.includes("Match"))
    const last = [...samples].reverse().find((s) => s.scene.includes("Match"))
    return {
      versao: "v0.6.6-diag",
      inicio: new Date(Date.now() - (performance.now() - t0)).toISOString(),
      duracaoS: Math.round((performance.now() - t0) / 1000),
      partidas: matches,
      automatico: auto,
      volumeMaximo: volMax,
      resumo: {
        picoMax: +peakMax.toFixed(3),
        segundosComClipping: samples.filter((s) => s.clips > 0).length,
        vozesMax: voicesMax,
        vozesCortadas: samples.reduce((a, s) => a + s.voicesDropped, 0),
        // v0.6.6: same count, named for what it is (texture layers waiting for room), and the per-step budget
        descartesTextura: samples.reduce((a, s) => a + s.voicesDropped, 0),
        descartesPorPasso: samples.reduce((a, s) => a + s.cappedEvents, 0),
        trilhas: [...new Set(samples.map((s) => s.trilha).filter((x) => x !== "-"))],
        automacoesVolume: samples.reduce((a, s) => a + s.levelEvents, 0),
        efeitosDuplicados: samples.reduce((a, s) => a + s.sfxDeduped, 0),
        vozesInicio: first?.voices ?? 0,
        vozesFim: last?.voices ?? 0,
        sonsPhaserMax: samples.reduce((m, s) => Math.max(m, s.phaserSounds), 0),
        passosAtrasados: samples.reduce((a, s) => a + s.lateSteps, 0),
        quadroPiorMs: samples.reduce((m, s) => Math.max(m, s.worstFrameMs), 0),
        heapInicioMB: samples[0]?.heapMB ?? 0,
        heapFimMB: samples.at(-1)?.heapMB ?? 0,
        anomaliasPorTipo: by,
      },
      // v0.6.2 timing/performance: only frames while a match runs (pause and menus left out)
      desempenho: (() => {
        const q = pct(frameHist, 0.25, [0.5, 0.95, 0.99])
        const inMatch = samples.filter((s) => s.scene.includes("Match") && s.fps > 0)
        const fpsSorted = inMatch.map((s) => s.fps).sort((a, b) => a - b)
        return {
          quadros: q.n,
          quadroMedianaMs: q.p50,
          quadroP95Ms: q.p95,
          quadroP99Ms: q.p99,
          fpsMedianoPhaser: fpsSorted.length ? fpsSorted[Math.floor(fpsSorted.length / 2)] : 0,
          fpsMinimoPhaser: fpsSorted[0] ?? 0,
          frequenciaEstimadaHz: q.p50 ? Math.round(1000 / q.p50) : 0,
          escalaRS: [...new Set(samples.map((s) => s.rs))],
        }
      })(),
      percursoDaNota: (() => {
        const q = pct(travelHist, 1, [0.05, 0.5, 0.95])
        return { notas: q.n, realMsP5: q.p5, realMsMediana: q.p50, realMsP95: q.p95 }
      })(),
      pista: tracks,
      eventos: marks,
      anomalias: anomalies,
      serie: samples,
    }
  }
  const download = (name: string, text: string, type: string) => {
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([text], { type }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  btn("JSON", () => download("p90-diagnostico.json", JSON.stringify(report(), null, 1), "application/json"))
  btn("CSV", () => {
    const cols = Object.keys(samples[0] ?? { t: 0 }) as (keyof Sample)[]
    download("p90-diagnostico.csv", [cols.join(";"), ...samples.map((s) => cols.map((c) => String(s[c])).join(";"))].join("\n"), "text/csv")
  })
  btn("Parar", () => {
    running = false
    clearInterval(timer)
    if (autoTimer) clearInterval(autoTimer)
    info.textContent = "parado — exporte o relatório"
  })
  document.body.appendChild(box)
  const render = () => {
    const s = samples.at(-1)
    if (!s) return
    info.innerHTML = `<b>DIAGNÓSTICO</b> ${auto ? "(auto)" : ""} ${Math.round(s.t / 60)} min · ${matches} partida(s)<br>min ${s.minute} · ${s.scene}<br>trilha ${s.trilha} · vozes ${s.voices} · sons ${s.phaserSounds} · pico ${s.peak} · clip ${s.clips}<br>ctx ${s.ctx} · atrasos ${s.lateSteps} · quadro ${s.frameMs}/${s.worstFrameMs} ms<br>heap ${s.heapMB} MB · anomalias ${anomalies.length}<br>fps ${s.fps} · RS ${s.rs} · tela ${s.cssW}x${s.cssH} @${s.dpr}x${tracks.length ? ` · pista ${tracks.at(-1)!.distanciaCssPx} px/${tracks.at(-1)!.leadMs} ms` : ""}`
  }
  ;(window as unknown as { __P90_DIAG__: () => unknown }).__P90_DIAG__ = report
}
