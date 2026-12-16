import type { DifficultyId } from "../../src/config/difficulty.config"
import type { RhythmCommand } from "../../src/types/commands"
import { playMatch } from "./agents"

/**
 * Pace probe: how fast the football and the track feel, measured the same way on every version.
 * All rates are per minute of ball in play (phase "play").
 */
export interface Pace {
  notesPerMin: number
  groupsPerMin: number
  /** Average flight of a completed pass, ms. */
  passMs: number
  /** Average ball speed while travelling between players (pass/shot flights), m/s. */
  flightSpeed: number
  /** Average speed of the 20 outfield players while the ball is in play, m/s. */
  playerSpeed: number
  /** Speed of the fastest 10% of player samples, m/s. */
  sprintSpeed: number
  /** Carrier speed with the ball at his feet, m/s. */
  carrierSpeed: number
  possessionChangesPerMin: number
  shotsPerMin: number
  /** Share of ball-in-play time inside a gap of more than 1.5 s between notes. */
  idleShare: number
  /** Share of the match spent with the ball in play. */
  playShare: number
  goals: [number, number]
}

export function measurePace(difficulty: DifficultyId, seed: number, agent: "perfect" | "good" = "good", durationSec = 180): Pace {
  let playMs = 0
  let totalMs = 0
  let last = 0
  const notes: RhythmCommand[] = []
  const passStarts = new Map<number, number>()
  const passMs: number[] = []
  let flightDist = 0
  let flightMs = 0
  let pSum = 0
  let pN = 0
  const pSamples: number[] = []
  let cSum = 0
  let cN = 0
  let poss = 0
  let shots = 0
  let lastBall: { x: number; y: number } | null = null
  const lastPos = new Map<number, { x: number; y: number }>()
  let hooked = false
  const s = playMatch(agent, seed, difficulty, durationSec, 1000 / 60, true, (ss) => {
    if (!hooked) {
      hooked = true
      ss.bus.on("COMMAND_CREATED", ({ command }) => notes.push(command))
      // a completed pass closes the latest pass started (only one ball)
      ss.bus.on("PASS_STARTED", () => passStarts.set(0, ss.state.timeMs))
      ss.bus.on("PASS_COMPLETED", () => {
        const t0 = passStarts.get(0)
        if (t0 !== undefined && ss.state.timeMs - t0 < 6000) passMs.push(ss.state.timeMs - t0)
        passStarts.delete(0)
      })
      ss.bus.on("POSSESSION_CHANGED", ({ side }) => {
        if (side !== null) poss++
      })
      ss.bus.on("SHOT_EXECUTED", () => shots++)
    }
    const st = ss.state
    const now = st.timeMs
    const dt = now - last
    totalMs += dt
    const inPlay = st.phase === "play"
    if (inPlay) {
      playMs += dt
      const b = st.ball.pos
      if (st.ball.flight && lastBall && dt > 0) {
        flightDist += Math.hypot(b.x - lastBall.x, b.y - lastBall.y)
        flightMs += dt
      }
      for (const p of st.players) {
        if (p.role === "GK") continue
        const lp = lastPos.get(p.id)
        if (lp && dt > 0) {
          const v = Math.hypot(p.pos.x - lp.x, p.pos.y - lp.y) / (dt / 1000)
          if (v < 15) {
            pSum += v
            pN++
            if (pN % 7 === 0) pSamples.push(v)
            if (p.id === st.carrierId && !st.ball.flight) {
              cSum += v
              cN++
            }
          }
        }
      }
    }
    lastBall = { x: st.ball.pos.x, y: st.ball.pos.y }
    for (const p of st.players) lastPos.set(p.id, { x: p.pos.x, y: p.pos.y })
    last = now
  }, true)
  const min = Math.max(0.01, playMs / 60000)
  const live = notes.filter((c) => c.state !== "cancelled" || c.judgement !== undefined).map((c) => c.idealMs).sort((a, b) => a - b)
  let idle = 0
  for (let i = 1; i < live.length; i++) {
    const g = live[i] - live[i - 1]
    if (g > 1500) idle += g - 1500
  }
  pSamples.sort((a, b) => a - b)
  const t = s.state.telemetry
  return {
    notesPerMin: t.notes.length / min,
    groupsPerMin: t.groups.length / min,
    passMs: passMs.length ? passMs.reduce((a, b) => a + b, 0) / passMs.length : 0,
    flightSpeed: flightMs ? flightDist / (flightMs / 1000) : 0,
    playerSpeed: pN ? pSum / pN : 0,
    sprintSpeed: pSamples.length ? pSamples[Math.floor(pSamples.length * 0.9)] : 0,
    carrierSpeed: cN ? cSum / cN : 0,
    possessionChangesPerMin: poss / min,
    shotsPerMin: shots / min,
    idleShare: Math.min(1, idle / Math.max(1, totalMs)),
    playShare: playMs / Math.max(1, totalMs),
    goals: [s.state.score[0], s.state.score[1]],
  }
}

/** Average of several seeds, rounded for reports. */
export function paceTable(seeds = [5, 17, 29], agent: "perfect" | "good" = "good", durationSec = 180) {
  const out: Record<string, Record<string, number | string>> = {}
  for (const d of ["easy", "normal", "hard"] as DifficultyId[]) {
    const runs = seeds.map((sd) => measurePace(d, sd, agent, durationSec))
    const avg = (k: keyof Pace) => runs.reduce((a, r) => a + (r[k] as number), 0) / runs.length
    out[d] = {
      notesPerMin: Math.round(avg("notesPerMin")),
      groupsPerMin: Math.round(avg("groupsPerMin")),
      passMs: Math.round(avg("passMs")),
      flightSpeed: +avg("flightSpeed").toFixed(1),
      playerSpeed: +avg("playerSpeed").toFixed(2),
      sprintSpeed: +avg("sprintSpeed").toFixed(2),
      carrierSpeed: +avg("carrierSpeed").toFixed(2),
      possPerMin: +avg("possessionChangesPerMin").toFixed(2),
      shotsPerMin: +avg("shotsPerMin").toFixed(2),
      idle: +(avg("idleShare") * 100).toFixed(1),
      play: +(avg("playShare") * 100).toFixed(1),
      goals: runs.map((r) => r.goals.join("-")).join(" "),
    }
  }
  return out
}
