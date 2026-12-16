import { AudioClockSync, SYNC_DEFAULTS } from "../../src/audio/AudioClockSync"
import { MusicTransport } from "../../src/audio/music/MusicTransport"
import type { NoteEvent } from "../../src/audio/music/MusicDirector"
import type { Synth } from "../../src/audio/music/Synth"
import { BEAT_MS, setTempo } from "../../src/config/music.config"
import { GameClock } from "../../src/core/GameClock"
import { SeededRandom } from "../../src/core/SeededRandom"

/**
 * Offline model of the browser's two clocks, driving the real scheduler (MusicTransport, BeatClock,
 * GameClock, AudioClockSync) on a virtual timeline: frames at a device's frame times (with hitches),
 * the scheduler's 25 ms timer with jitter, an audio clock that drifts and only moves in render
 * quanta, and optional pause / audio suspension. The output is how far each beat of the music is
 * scheduled from the instant the match clock says it should sound.
 */
export interface Device {
  name: string
  /** Mean frame time and jitter (ms); a hitch of `hitchMs` every `hitchEveryMs`. */
  frameMs: number
  frameJitter: number
  hitchMs: number
  hitchEveryMs: number
  /** Audio render quantum (s) and clock drift against performance time (ppm). */
  quantum: number
  driftPpm: number
  /** getOutputTimestamp available. */
  outputTimestamp: boolean
  /** Output latency (ms), reported by the browser as outputLatency. */
  latencyMs: number
}

export const DEVICES: Device[] = [
  { name: "desktop 60 fps", frameMs: 16.7, frameJitter: 1.5, hitchMs: 0, hitchEveryMs: 0, quantum: 128 / 48000, driftPpm: 20, outputTimestamp: true, latencyMs: 20 },
  { name: "celular 37 fps", frameMs: 27, frameJitter: 6, hitchMs: 70, hitchEveryMs: 2000, quantum: 0.01, driftPpm: 150, outputTimestamp: true, latencyMs: 60 },
  { name: "celular sem outputTimestamp", frameMs: 27, frameJitter: 6, hitchMs: 70, hitchEveryMs: 2000, quantum: 0.01, driftPpm: 150, outputTimestamp: false, latencyMs: 60 },
  { name: "deriva extrema 1000 ppm", frameMs: 16.7, frameJitter: 1.5, hitchMs: 0, hitchEveryMs: 0, quantum: 128 / 48000, driftPpm: 1000, outputTimestamp: true, latencyMs: 20 },
  { name: "fone Bluetooth 200 ms", frameMs: 27, frameJitter: 6, hitchMs: 70, hitchEveryMs: 2000, quantum: 0.01, driftPpm: 150, outputTimestamp: true, latencyMs: 200 },
]

export interface Scenario {
  /** "antes": 0.9 wiring (frame time, currentTime); "depois": 0.10 (clock read now, audio master). */
  mode: "antes" | "depois"
  device: Device
  seconds: number
  seed: number
  /** Pause the match [from, to] (s). */
  pause?: [number, number]
  /** Audio context suspended [from, to] (s): the app went to the background. */
  suspend?: [number, number]
}

export interface SyncResult {
  mode: string
  device: string
  beats: number
  /** |scheduled − ideal| per beat (ms). */
  p50: number
  p95: number
  max: number
  /** Re-anchors of the music against the match clock. */
  snaps: number
  /** Beats dropped because their time had already passed. */
  late: number
  /** Largest jump of match time between two frames (ms). */
  maxFrameJump: number
  correctionMs: number
  rebases: number
}

const pct = (xs: number[], p: number) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(p * s.length))]
}

export function runSync(sc: Scenario, bpm = 122): SyncResult {
  setTempo(bpm)
  const d = sc.device
  const rng = new SeededRandom(sc.seed)
  const rate = 1 + d.driftPpm * 1e-6
  const a0 = 12.345 // audio clock at perf 0 (s)
  let suspendedFor = 0 // audio frozen time accumulated (s)
  let perf = 1000
  let susp = false
  const audioExact = (p: number) => a0 + ((p * rate) / 1000) - suspendedFor
  const ctx = {
    get currentTime() {
      return Math.floor(audioExact(perf) / d.quantum) * d.quantum
    },
    get state() {
      return susp ? "suspended" : "running"
    },
    outputLatency: d.latencyMs / 1000,
    baseLatency: 0,
    // the context time leaving the speaker now: output latency behind the scheduling clock
    getOutputTimestamp: d.outputTimestamp ? () => ({ contextTime: audioExact(perf - 8) - d.latencyMs / 1000, performanceTime: perf - 8 }) : undefined,
  }
  const sync = new AudioClockSync(SYNC_DEFAULTS, () => perf)
  sync.attach(ctx)
  const after = sc.mode === "depois"
  const clock = new GameClock(250, after ? sync.map : undefined)
  const plays: number[] = []
  const synth = {
    ctx,
    setLevels() {},
    // a pause silences what was already scheduled ahead (the real Synth fades its bus)
    silence() {
      const now = ctx.currentTime
      for (let i = plays.length - 1; i >= 0 && plays[i] > now; i--) plays.splice(i, 1)
    },
    dispose() {},
    play(e: NoteEvent, t: number) {
      if (e.inst === "hat") plays.push(t)
    },
  } as unknown as Synth
  let paused = false
  const t = new MusicTransport(synth, {
    matchNow: () => (after ? clock.peek(perf) : clock.now),
    audioNow: after ? () => sync.audioAt(perf) : undefined,
    running: () => !paused,
    snapshot: () => ({ level: 0, combo: 0, errorStreak: 0, mode: "critical" }),
    pending: () => [],
    cues: () => false,
    audioOffsetMs: () => 0,
    levels: () => ({ master: 1, music: 1, crowd: 0 }),
  })
  // truth: the match clock sampled continuously (every 1 ms) → audio time when each beat is due
  const ideal = new Map<number, number>()
  clock.start(perf)
  let nextFrame = perf
  let nextTick = perf
  let nextHitch = d.hitchEveryMs ? perf + d.hitchEveryMs : Infinity
  let lastMatch = 0
  let maxJump = 0
  const end = perf + sc.seconds * 1000
  const shadow = new GameClock(1e9, after ? sync.map : undefined)
  shadow.start(perf)
  let wasPaused = false
  while (perf < end) {
    perf += 1
    const s = (perf - 1000) / 1000
    const wantPause = !!sc.pause && s >= sc.pause[0] && s < sc.pause[1]
    const wantSusp = !!sc.suspend && s >= sc.suspend[0] && s < sc.suspend[1]
    if (wantSusp) suspendedFor += (1 * rate) / 1000
    susp = wantSusp
    if (wantPause !== wasPaused) {
      if (wantPause) {
        // the truth is the game's own clock: both stop at the same match instant
        clock.advance(perf)
        clock.stop()
        shadow.advance(perf)
        shadow.stop()
      } else {
        clock.start(perf)
        shadow.start(perf)
      }
      wasPaused = wantPause
    }
    paused = wantPause || wantSusp
    const prevM = shadow.now
    shadow.advance(perf)
    const m = shadow.now
    // a beat crossed during this millisecond: its audio instant, interpolated inside the millisecond
    const b = Math.floor(m / BEAT_MS)
    if (!wantSusp && m > prevM && b * BEAT_MS > prevM && !ideal.has(b)) {
      const f = (m - b * BEAT_MS) / (m - prevM)
      // the sample that is heard at that instant was scheduled output-latency earlier
      ideal.set(b, audioExact(perf - f) - d.latencyMs / 1000)
    }
    if (perf >= nextFrame) {
      sync.sample(perf)
      const before = clock.now
      clock.advance(perf)
      if (!wantPause) maxJump = Math.max(maxJump, clock.now - before)
      lastMatch = clock.now
      let ft = d.frameMs + (rng.next() * 2 - 1) * d.frameJitter
      if (perf >= nextHitch) {
        ft += d.hitchMs
        nextHitch += d.hitchEveryMs
      }
      nextFrame = perf + ft
    }
    if (perf >= nextTick) {
      t.tick()
      nextTick = perf + 25 + (rng.next() * 2 - 1) * 3
    }
  }
  void lastMatch
  // match each scheduled beat with the nearest ideal one
  const errs: number[] = []
  const idealList = [...ideal.values()].sort((a, b) => a - b)
  let j = 0
  // beats scheduled ahead past the end of the run have no instant to compare with
  const lastIdeal = idealList[idealList.length - 1] ?? 0
  for (const p of plays) {
    if (p > lastIdeal + BEAT_MS / 2000) continue
    while (j + 1 < idealList.length && Math.abs(idealList[j + 1] - p) < Math.abs(idealList[j] - p)) j++
    if (idealList.length) errs.push(Math.abs(idealList[j] - p) * 1000)
  }
  const r = (x: number) => Math.round(x * 100) / 100
  return { mode: sc.mode, device: d.name, beats: errs.length, p50: r(pct(errs, 0.5)), p95: r(pct(errs, 0.95)), max: r(Math.max(0, ...errs)), snaps: t.clock.snaps, late: t.late, maxFrameJump: r(maxJump), correctionMs: r(sync.correction), rebases: sync.stats.rebases }
}
