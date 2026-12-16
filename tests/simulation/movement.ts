import type { MatchSession } from "../../src/match/MatchSession"
import type { Player } from "../../src/football/entities/Player"

/**
 * 0.12 movement audit: measures how the athletes move (not what the rhythm does), per outfield
 * player and per second of open play. Read-only: it samples the state after each frame.
 */
export interface MovementStats {
  playSec: number
  /** Destination jumps > 2.5 m between consecutive samples, per player-minute (free AI states). */
  targetJumpsPerMin: number
  /** Running reversals (heading turns > 100° within 0.3 s at > 2 m/s), per player-minute. */
  reversalsPerMin: number
  /** Behaviour switches (p.ai changes), per player-minute. */
  aiFlipsPerMin: number
  /** Changes of the set of pressers/chasers of a team, per team-minute. */
  presserSwapsPerMin: number
  /** The same, only while the ball stays with the same carrier (or stays loose): indecision. */
  presserSwapsSamePerMin: number
  /** Presses abandoned within 1 s with the same carrier, back to the shape (no hand-off), per team-minute. */
  abandonedPressPerMin: number
  /** Mean of the largest number of teammates running at the ball at the same time (per team, per sample). */
  ballRunners: number
  /** Share of samples with ≥ 3 teammates running at the ball. */
  ballRunners3: number
  /** Mean outfield teammate pairs closer than 3 m, per team. */
  crowdPairs: number
  /** Mean distance to the nearest teammate (m). */
  nearestMate: number
  /** Share of player-time running fast (> 5.5 m/s) more than 30 m from the ball in a formation/support state. */
  aimlessFast: number
  /** Share of player-time moving at all (> 0.45 m/s) more than 30 m from the ball. */
  farMoving: number
  /** Share of player-time standing still (< 0.45 m/s), all outfield players. */
  still: number
  /** Distance covered per player per minute (m). */
  metersPerMin: number
  /** Speed jitter: acceleration direction flips (> 120°) with |a| > 3 m/s², per player-minute. */
  jitterPerMin: number
  /** Defending team's outfield depth (x spread, m) and width (y spread, m). */
  defDepth: number
  defWidth: number
  /** Team with the ball: outfield width (y spread, m) and mean distance of the two closest teammates to the carrier (m). */
  attWidth: number
  supportDist: number
}

const FREE = new Set(["formation", "support"])
const RUNNING_AT_BALL = new Set(["formation", "support", "press", "chase", "contest", "recover"])

export function movementCollector() {
  let lastT = -1
  let playMs = 0
  let targetJumps = 0, reversals = 0, aiFlips = 0, presserSwaps = 0, jitter = 0
  let runnersSum = 0, runners3 = 0, crowdSum = 0, mateSum = 0, mateN = 0, samples = 0, teamSamples = 0
  let aimless = 0, farMov = 0, still = 0, pTime = 0, meters = 0
  let depthSum = 0, widthSum = 0, defN = 0
  const prev = new Map<number, { tx: number; ty: number; vx: number; vy: number; ai: string; ax: number; ay: number }>()
  const heading = new Map<number, { t: number; ang: number }[]>()
  const lastPress: [string, string] = ["", ""]
  const lastOwner: [number, number] = [-2, -2]
  let presserSwapsSame = 0
  let shortPress = 0
  let attWidthSum = 0, supportSum = 0, attN = 0
  const shape = [0, 1].map(() => ({ attWidth: 0, attDepth: 0, support: 0, attN: 0, defDepth: 0, defWidth: 0, defN: 0, meters: 0 }))
  const pressStart = new Map<number, { t: number; owner: number }>()

  function onStep(s: MatchSession) {
    const st = s.state
    const now = st.timeMs
    if (lastT < 0) {
      lastT = now
      return
    }
    const dtMs = now - lastT
    lastT = now
    if (st.phase !== "play" || dtMs <= 0) {
      prev.clear()
      heading.clear()
      return
    }
    const dt = dtMs / 1000
    playMs += dtMs
    samples++
    const ball = st.ball.pos
    for (const side of [0, 1] as const) {
      const team = st.teamPlayers(side).filter((p: Player) => !p.isKeeper)
      teamSamples++
      let runners = 0
      const pressSet: number[] = []
      for (const p of team) {
        const sp = p.speed()
        const dx = ball.x - p.pos.x, dy = ball.y - p.pos.y
        const db = Math.hypot(dx, dy)
        pTime += dt
        meters += sp * dt
        if (sp < 0.45) still += dt
        if (db > 30 && sp > 0.45) farMov += dt
        if (db > 30 && sp > 5.5 && FREE.has(p.ai)) aimless += dt
        if (RUNNING_AT_BALL.has(p.ai) && sp > 3.5 && db < 25 && db > 0.5 && (p.vel.x * dx + p.vel.y * dy) / (sp * db) > 0.8) runners++
        if (p.ai === "press" || p.ai === "chase") pressSet.push(p.id)
        // a press (or chase) abandoned within 1 s while the ball stays with the same carrier, and not
        // handed to a planned action (contest/receive/duel): the athlete changed his mind
        const was = pressStart.get(p.id)
        const pressing = p.ai === "press" || p.ai === "chase"
        if (pressing && !was) pressStart.set(p.id, { t: now, owner: st.ball.ownerId })
        if (!pressing && was) {
          if (now - was.t < 1000 && was.owner === st.ball.ownerId && (p.ai === "formation" || p.ai === "support")) shortPress++
          pressStart.delete(p.id)
        }
        const q = prev.get(p.id)
        const ax = q ? (p.vel.x - q.vx) / dt : 0
        const ay = q ? (p.vel.y - q.vy) / dt : 0
        if (q) {
          if (FREE.has(p.ai) && FREE.has(q.ai) && Math.hypot(p.target.x - q.tx, p.target.y - q.ty) > 2.5) targetJumps++
          if (p.ai !== q.ai) aiFlips++
          const a1 = Math.hypot(ax, ay), a0 = Math.hypot(q.ax, q.ay)
          if (a1 > 3 && a0 > 3 && (ax * q.ax + ay * q.ay) / (a1 * a0) < -0.5) jitter++
        }
        prev.set(p.id, { tx: p.target.x, ty: p.target.y, vx: p.vel.x, vy: p.vel.y, ai: p.ai, ax, ay })
        // reversals: heading now vs heading up to 0.3 s ago, both at running speed
        const hs = heading.get(p.id) ?? []
        if (sp > 2) {
          const ang = Math.atan2(p.vel.y, p.vel.x)
          const old = hs.find((h) => now - h.t <= 300)
          if (old) {
            let d = Math.abs(ang - old.ang)
            if (d > Math.PI) d = 2 * Math.PI - d
            if (d > (100 * Math.PI) / 180) {
              reversals++
              hs.length = 0
            }
          }
          hs.push({ t: now, ang })
          while (hs.length && now - hs[0].t > 300) hs.shift()
        } else hs.length = 0
        heading.set(p.id, hs)
        // nearest teammate
        let nm = 1e9
        for (const o of team) if (o !== p) nm = Math.min(nm, Math.hypot(o.pos.x - p.pos.x, o.pos.y - p.pos.y))
        mateSum += nm
        mateN++
      }
      let pairs = 0
      for (let i = 0; i < team.length; i++) for (let j = i + 1; j < team.length; j++) if (Math.hypot(team[i].pos.x - team[j].pos.x, team[i].pos.y - team[j].pos.y) < 3) pairs++
      crowdSum += pairs
      runnersSum += runners
      if (runners >= 3) runners3++
      const key = pressSet.sort((a, b) => a - b).join(",")
      if (key !== lastPress[side] && lastPress[side] !== "" && key !== "") {
        presserSwaps++
        // the same carrier (or the same loose ball) and someone else presses: real indecision
        if (st.ball.ownerId === lastOwner[side]) presserSwapsSame++
      }
      if (key !== "") lastPress[side] = key
      lastOwner[side] = st.ball.ownerId
      const defending = st.possession !== side && st.ball.ownerId >= 0
      const carrier = st.ball.ownerId >= 0 ? st.player(st.ball.ownerId) : undefined
      const sh = shape[side]
      if (carrier && carrier.side === side && !carrier.isKeeper) {
        const ys = team.map((p) => p.pos.y)
        attWidthSum += Math.max(...ys) - Math.min(...ys)
        sh.attWidth += Math.max(...ys) - Math.min(...ys)
        const axs = team.map((p) => p.pos.x)
        sh.attDepth += Math.max(...axs) - Math.min(...axs)
        const ds = team.filter((p) => p.id !== carrier.id).map((p) => Math.hypot(p.pos.x - carrier.pos.x, p.pos.y - carrier.pos.y)).sort((a, b) => a - b)
        supportSum += (ds[0] + ds[1]) / 2
        sh.support += (ds[0] + ds[1]) / 2
        attN++
        sh.attN++
      }
      if (defending) {
        const xs = team.map((p) => p.pos.x), ys = team.map((p) => p.pos.y)
        depthSum += Math.max(...xs) - Math.min(...xs)
        widthSum += Math.max(...ys) - Math.min(...ys)
        sh.defDepth += Math.max(...xs) - Math.min(...xs)
        sh.defWidth += Math.max(...ys) - Math.min(...ys)
        defN++
        sh.defN++
      }
      for (const p of team) sh.meters += p.speed() * dt
    }
  }

  function stats(): MovementStats {
    const pMin = pTime / 60
    const tMin = playMs / 60000 / 1 * 2
    const r = (x: number, k = 3) => +x.toFixed(k)
    return {
      playSec: r(playMs / 1000, 1),
      targetJumpsPerMin: r(targetJumps / pMin),
      reversalsPerMin: r(reversals / pMin),
      aiFlipsPerMin: r(aiFlips / pMin),
      presserSwapsPerMin: r(presserSwaps / tMin),
      presserSwapsSamePerMin: r(presserSwapsSame / tMin),
      abandonedPressPerMin: r(shortPress / tMin),
      ballRunners: r(runnersSum / teamSamples),
      ballRunners3: r(runners3 / teamSamples),
      crowdPairs: r(crowdSum / teamSamples),
      nearestMate: r(mateSum / mateN, 2),
      aimlessFast: r(aimless / pTime),
      farMoving: r(farMov / pTime),
      still: r(still / pTime),
      metersPerMin: r(meters / pMin, 1),
      jitterPerMin: r(jitter / pMin),
      defDepth: r(depthSum / Math.max(1, defN), 2),
      defWidth: r(widthSum / Math.max(1, defN), 2),
      attWidth: r(attWidthSum / Math.max(1, attN), 2),
      supportDist: r(supportSum / Math.max(1, attN), 2),
    }
  }
  /** Shape of one side's team (its signature), so each team can be read apart from its opponent. */
  function side(s: 0 | 1): TeamShape {
    const h = shape[s]
    const r = (x: number) => +x.toFixed(2)
    return { attWidth: r(h.attWidth / Math.max(1, h.attN)), attDepth: r(h.attDepth / Math.max(1, h.attN)), supportDist: r(h.support / Math.max(1, h.attN)), defDepth: r(h.defDepth / Math.max(1, h.defN)), defWidth: r(h.defWidth / Math.max(1, h.defN)), metersPerMin: r(h.meters / 10 / Math.max(1e-6, playMs / 60000)) }
  }
  return { onStep, stats, side }
}

export interface TeamShape {
  attWidth: number
  /** Team with the ball: outfield depth (x spread, m). */
  attDepth: number
  supportDist: number
  defDepth: number
  defWidth: number
  /** Metres per outfield athlete per minute of play. */
  metersPerMin: number
}

/** Mean of each numeric field over several runs. */
export function meanStats<T extends object>(list: T[]): T {
  const out = {} as Record<string, number>
  for (const k of Object.keys(list[0])) out[k] = +(list.reduce((a, s) => a + (s as unknown as Record<string, number>)[k], 0) / list.length).toFixed(3)
  return out as unknown as T
}
