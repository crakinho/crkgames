import { MatchSession } from "../../src/match/MatchSession"
import { FIELD } from "../../src/config/field.config"
import type { DifficultyId } from "../../src/config/difficulty.config"
import type { AgentKind } from "./agents"
import { playMatch } from "./agents"

/** One audited match: physics, invalid states, AI behaviour, rhythm → action consistency and cost. */
export interface MatchAudit {
  label: string
  seed: number
  difficulty: DifficultyId
  agent: AgentKind
  variant: "reverse" | "groove" | "classic"
  /** Landscape: same logic as portrait since 0.7 (AUDIT_LEGACY_LANDSCAPE=1 reproduces 0.6, where the landscape track turned phrases off). */
  orientation: "portrait" | "landscape"
  finished: boolean
  score: [number, number]
  shots: [number, number]
  possessionChanges: number
  // physics / invalid states
  maxPlayerStep: number
  maxBallStep: number
  maxBallSpeed: number
  /** Ball moves over 1.2 m in one 1/60 s step while the ball is in play on both sides of the step (a jump). */
  liveJumps: number
  maxLiveBallStep: number
  /** Same, on the step where play restarts (kickoff, set piece placement: legitimate). */
  maxRestartBallStep: number
  /** Shots decided as no goal that reached the line and were cleared there (artificial save). */
  lineClears: number
  /** Keeper samples: average distance from his ideal spot (on the line between ball and goal centre, 1-6 m out). */
  keeperDrift: number
  ballOutInPlay: number
  ownerFar: number
  nan: number
  ballBelowGround: number
  /** Longest stretch in play with a dead loose ball (ms). */
  longestDeadBall: number
  /** Longest stretch outside open play (set piece, kickoff...) (ms). */
  longestStoppage: number
  // AI
  staticRatio: number
  clusterPairs: number
  jerksPerMin: number
  passOptions: number
  markGap: number
  keeperOutOfPlace: number
  // rhythm
  notes: number
  /** Judged notes by input type (sub = phrase step that is not the main note). */
  taps: number
  holds: number
  chords: number
  subs: number
  cancelled: number
  /** Plans really executed on the field per minute of ball in play. */
  effectivePerMin: number
  /** User possession lost per minute of play. */
  userLossesPerMin: number
  mainSuccess: number
  wastedSuccess: number
  notesPerMin: number
  successRate: number
  maxCombo: number
  // cost
  stepMsAvg: number
  stepMsP99: number
}

const L = FIELD.length
const W = FIELD.width

/** Open passing lane: no opponent within 1.6 m of the segment. */
function laneOpen(ax: number, ay: number, bx: number, by: number, opps: { pos: { x: number; y: number } }[]): boolean {
  const dx = bx - ax, dy = by - ay
  const len2 = dx * dx + dy * dy || 1
  for (const o of opps) {
    const t = Math.max(0, Math.min(1, ((o.pos.x - ax) * dx + (o.pos.y - ay) * dy) / len2))
    if (Math.hypot(ax + dx * t - o.pos.x, ay + dy * t - o.pos.y) < 1.6) return false
  }
  return true
}

export function auditMatch(label: string, seed: number, difficulty: DifficultyId, agent: AgentKind, variant: "reverse" | "groove" | "classic", durationSec = 180, orientation: "portrait" | "landscape" = "portrait"): MatchAudit {
  const a: MatchAudit = {
    label, seed, difficulty, agent, variant, orientation, finished: false, score: [0, 0], shots: [0, 0], possessionChanges: 0,
    maxPlayerStep: 0, maxBallStep: 0, maxBallSpeed: 0, liveJumps: 0, maxLiveBallStep: 0, maxRestartBallStep: 0, lineClears: 0, keeperDrift: 0,
    ballOutInPlay: 0, ownerFar: 0, nan: 0, ballBelowGround: 0, longestDeadBall: 0, longestStoppage: 0,
    staticRatio: 0, clusterPairs: 0, jerksPerMin: 0, passOptions: 0, markGap: 0, keeperOutOfPlace: 0,
    notes: 0, taps: 0, holds: 0, chords: 0, subs: 0, cancelled: 0, effectivePerMin: 0, userLossesPerMin: 0, mainSuccess: 0, wastedSuccess: 0, notesPerMin: 0, successRate: 0, maxCombo: 0, stepMsAvg: 0, stepMsP99: 0,
  }
  let hooked = false
  let lastT = 0
  let lastWall = 0
  const steps: number[] = []
  const prevPos = new Map<number, { x: number; y: number; vx: number; vy: number }>()
  let prevBall: { x: number; y: number } | null = null
  let deadSince = -1
  let stopSince = -1
  let samples = 0, staticN = 0, staticD = 0, clusterSum = 0, jerks = 0, optSum = 0, optN = 0, markSum = 0, markN = 0
  let playMs = 0
  let prevInPlay = false
  let userLosses = 0
  let keeperD = 0, keeperN = 0
  const executed = new Set<number>()
  const succeeded = new Map<number, number>()
  const s = playMatch(agent, seed, difficulty, durationSec, 1000 / 60, variant !== "classic", (ss: MatchSession) => {
    const st = ss.state
    if (!hooked) {
      hooked = true
      // 0.6: the landscape track turned phrases off; since 0.7 both orientations run the same phrases
      if (orientation === "landscape" && process.env.AUDIT_LEGACY_LANDSCAPE) (ss.director as unknown as { setPhrases(on: boolean): void }).setPhrases(false)
      let side = -1
      ss.bus.on("POSSESSION_CHANGED", ({ side: to }) => {
        a.possessionChanges++
        if (to === null) return
        if (side === 0 && to === 1) userLosses++
        side = to
      })
      ss.bus.on("COMMAND_CANCELLED", () => a.cancelled++)
      ss.bus.on("COMMAND_EVALUATED", ({ command, judgement }) => {
        a.notes++
        if (command.role === "sub") a.subs++
        else if (command.kind === "hold") a.holds++
        else if (command.kind === "chord") a.chords++
        else a.taps++
        if (command.role !== "sub" && (judgement === "perfect" || judgement === "great" || judgement === "good")) {
          a.mainSuccess++
          succeeded.set(command.planId, st.timeMs)
        }
      })
      // which plans were really executed on the field
      const d = ss.director as unknown as { execute: (p: { id: number }, ...r: unknown[]) => void; resolveDuel: (p: { id: number }, ...r: unknown[]) => void }
      const ex = d.execute.bind(d)
      d.execute = (p, ...r) => {
        executed.add(p.id)
        ex(p, ...r)
      }
      const du = d.resolveDuel.bind(d)
      d.resolveDuel = (p, ...r) => {
        executed.add(p.id)
        du(p, ...r)
      }
    }
    const now = st.timeMs
    const wall = performance.now()
    if (lastWall) steps.push(wall - lastWall)
    lastWall = wall
    const dt = now - lastT
    lastT = now
    const inPlay = st.phase === "play"
    if (inPlay) playMs += dt
    // stoppages
    if (!inPlay && st.phase !== "finished") {
      if (stopSince < 0) stopSince = now
      a.longestStoppage = Math.max(a.longestStoppage, now - stopSince)
    } else stopSince = -1
    const b = st.ball
    if (!Number.isFinite(b.pos.x) || !Number.isFinite(b.pos.y) || !Number.isFinite(b.z)) a.nan++
    if (b.z < -0.05) a.ballBelowGround++
    if (prevBall && inPlay && dt > 0) {
      const step = Math.hypot(b.pos.x - prevBall.x, b.pos.y - prevBall.y)
      a.maxBallStep = Math.max(a.maxBallStep, step)
      a.maxBallSpeed = Math.max(a.maxBallSpeed, (step / dt) * 1000)
      if (prevInPlay) {
        a.maxLiveBallStep = Math.max(a.maxLiveBallStep, step)
        if (step > 1.2) a.liveJumps++
      } else a.maxRestartBallStep = Math.max(a.maxRestartBallStep, step)
    }
    prevBall = { x: b.pos.x, y: b.pos.y }
    prevInPlay = inPlay
    if (inPlay && (b.pos.x < -4 || b.pos.x > L + 4 || b.pos.y < -4 || b.pos.y > W + 4)) a.ballOutInPlay++
    const owner = b.ownerId >= 0 ? st.player(b.ownerId) : undefined
    // in play only: at a set piece the ball waits on the spot while the taker steps back (legitimate)
    if (owner && inPlay && Math.hypot(owner.pos.x - b.pos.x, owner.pos.y - b.pos.y) > 2.2) a.ownerFar++
    const speed = b.speed
    if (inPlay && !owner && !b.flight && speed < 0.3) {
      if (deadSince < 0) deadSince = now
      a.longestDeadBall = Math.max(a.longestDeadBall, now - deadSince)
    } else deadSince = -1
    for (const p of st.players) {
      if (!Number.isFinite(p.pos.x) || !Number.isFinite(p.pos.y)) a.nan++
      const pv = prevPos.get(p.id)
      if (pv && inPlay) a.maxPlayerStep = Math.max(a.maxPlayerStep, Math.hypot(p.pos.x - pv.x, p.pos.y - pv.y))
    }
    // AI sampling every ~100 ms
    if (inPlay && Math.floor(now / 100) !== Math.floor((now - dt) / 100)) {
      samples++
      for (const side of [0, 1] as const) {
        const team = st.teamPlayers(side).filter((p) => !p.isKeeper)
        for (const p of team) {
          staticD++
          const v = Math.hypot(p.vel.x, p.vel.y)
          if (v < 0.15) staticN++
          const pv = prevPos.get(p.id)
          if (pv) {
            const pvv = Math.hypot(pv.vx, pv.vy)
            if (v > 2 && pvv > 2 && (p.vel.x * pv.vx + p.vel.y * pv.vy) / (v * pvv) < -0.7) jerks++
          }
        }
        for (let i = 0; i < team.length; i++) for (let j = i + 1; j < team.length; j++) if (Math.hypot(team[i].pos.x - team[j].pos.x, team[i].pos.y - team[j].pos.y) < 2) clusterSum++
      }
      if (owner) {
        const mates = st.teamPlayers(owner.side).filter((p) => p.id !== owner.id && !p.isKeeper)
        const opps = st.teamPlayers(owner.side === 0 ? 1 : 0)
        optSum += mates.filter((m) => Math.hypot(m.pos.x - owner.pos.x, m.pos.y - owner.pos.y) < 28 && laneOpen(owner.pos.x, owner.pos.y, m.pos.x, m.pos.y, opps)).length
        optN++
        // defending team: how far its closest 4 outfield players are from the nearest attacker
        const def = opps.filter((p) => !p.isKeeper)
        const atk = [owner, ...mates]
        const gaps = def.map((d) => Math.min(...atk.map((q) => Math.hypot(q.pos.x - d.pos.x, q.pos.y - d.pos.y)))).sort((x, y) => x - y).slice(0, 4)
        markSum += gaps.reduce((x, y) => x + y, 0) / gaps.length
        markN++
      }
      // keepers stay near their goal mouth unless the ball is close
      for (const k of st.players.filter((p) => p.isKeeper)) {
        const gx = k.side === 0 ? 0 : L
        const ballNear = Math.hypot(b.pos.x - gx, b.pos.y - W / 2) < 25
        if (!ballNear && (Math.abs(k.pos.x - gx) > 18 || Math.abs(k.pos.y - W / 2) > 14)) a.keeperOutOfPlace++
        // ideal spot: on the ball-goal line, 1 m out when the ball is far, up to 6 m as it comes closer
        const bd = Math.hypot(b.pos.x - gx, b.pos.y - W / 2) || 1
        const out = Math.max(1, Math.min(6, 6 - (bd - 10) * 0.12))
        const ix = gx + ((b.pos.x - gx) / bd) * out, iy = W / 2 + ((b.pos.y - W / 2) / bd) * out
        keeperD += Math.hypot(k.pos.x - ix, k.pos.y - iy)
        keeperN++
      }
    }
    for (const p of st.players) prevPos.set(p.id, { x: p.pos.x, y: p.pos.y, vx: p.vel.x, vy: p.vel.y })
    a.maxCombo = Math.max(a.maxCombo, ss.rhythm.combo.combo)
  }, variant === "reverse")
  a.finished = s.state.phase === "finished"
  a.score = [s.state.score[0], s.state.score[1]]
  a.shots = [s.state.stats[0].shots, s.state.stats[1].shots]
  for (const [planId] of succeeded) if (!executed.has(planId)) a.wastedSuccess++
  const min = Math.max(1e-6, playMs / 60000)
  a.effectivePerMin = executed.size / min
  a.userLossesPerMin = userLosses / min
  a.lineClears = (s.state.telemetry as { goalSources?: string[] }).goalSources?.filter((g) => g.startsWith("cleared")).length ?? 0
  a.keeperDrift = keeperN ? keeperD / keeperN : 0
  a.notesPerMin = a.notes / min
  const st = s.rhythm.stats
  const total = st.perfect + st.great + st.good + st.miss + st.wrong + st.fail
  a.successRate = total ? (st.perfect + st.great + st.good) / total : 0
  a.staticRatio = staticD ? staticN / staticD : 0
  a.clusterPairs = samples ? clusterSum / samples : 0
  a.jerksPerMin = jerks / min
  a.passOptions = optN ? optSum / optN : 0
  a.markGap = markN ? markSum / markN : 0
  steps.sort((x, y) => x - y)
  a.stepMsAvg = steps.reduce((x, y) => x + y, 0) / Math.max(1, steps.length)
  a.stepMsP99 = steps[Math.floor(steps.length * 0.99)] ?? 0
  return a
}

/** The 100-match plan: every variant, difficulty and kind of player. */
export function auditPlan(): { variant: "reverse" | "groove" | "classic"; difficulty: DifficultyId; agent: AgentKind; seed: number; orientation: "portrait" | "landscape" }[] {
  const out: ReturnType<typeof auditPlan> = []
  let seed = 1000
  const agents: AgentKind[] = ["perfect", "good", "good", "intermediate", "intermediate", "random", "absent", "spam"]
  for (const variant of ["reverse", "groove", "classic"] as const) {
    const per = variant === "reverse" ? 20 : variant === "groove" ? 8 : 6
    for (const difficulty of ["easy", "normal", "hard"] as DifficultyId[]) {
      for (let i = 0; i < per; i++) out.push({ variant, difficulty, agent: agents[i % agents.length], seed: seed++, orientation: "portrait" })
    }
  }
  const main = out.slice(0, 100)
  // + the Reverse Highway in landscape (its own track): 10 per difficulty, the same agent mix
  let s2 = 5000
  for (const difficulty of ["easy", "normal", "hard"] as DifficultyId[])
    for (let i = 0; i < 10; i++) main.push({ variant: "reverse", difficulty, agent: agents[i % agents.length], seed: s2++, orientation: "landscape" })
  return main
}

/** Aggregates: averages and the worst values. */
export function summarize(rows: MatchAudit[]) {
  const avg = (f: (r: MatchAudit) => number, rs = rows) => rs.reduce((x, r) => x + f(r), 0) / Math.max(1, rs.length)
  const max = (f: (r: MatchAudit) => number) => Math.max(...rows.map(f))
  const by = (k: keyof MatchAudit) => [...new Set(rows.map((r) => r[k] as string))]
  const group = (k: keyof MatchAudit) =>
    Object.fromEntries(by(k).map((v) => {
      const rs = rows.filter((r) => r[k] === v)
      return [v, groupStats(rs)]
    }))
  const groupStats = (rs: MatchAudit[]) => ({
    n: rs.length,
    goalsFor: +avg((r) => r.score[0], rs).toFixed(2),
    goalsAgainst: +avg((r) => r.score[1], rs).toFixed(2),
    success: +avg((r) => r.successRate, rs).toFixed(3),
    notesPerMin: +avg((r) => r.notesPerMin, rs).toFixed(1),
    // input types per minute of ball in play
    tapsPerMin: +avg((r) => r.taps / Math.max(1e-6, r.notes / Math.max(1e-6, r.notesPerMin)), rs).toFixed(1),
    holdsPerMin: +avg((r) => r.holds / Math.max(1e-6, r.notes / Math.max(1e-6, r.notesPerMin)), rs).toFixed(1),
    chordsPerMin: +avg((r) => r.chords / Math.max(1e-6, r.notes / Math.max(1e-6, r.notesPerMin)), rs).toFixed(1),
    subsPerMin: +avg((r) => r.subs / Math.max(1e-6, r.notes / Math.max(1e-6, r.notesPerMin)), rs).toFixed(1),
    effectivePerMin: +avg((r) => r.effectivePerMin, rs).toFixed(1),
    wasted: +avg((r) => r.wastedSuccess, rs).toFixed(2),
    userLossesPerMin: +avg((r) => r.userLossesPerMin, rs).toFixed(2),
    cancelled: +avg((r) => r.cancelled, rs).toFixed(1),
  })
  // density table: notes per minute of ball in play by mode × orientation × difficulty, from the agents that play every note
  const density: Record<string, ReturnType<typeof groupStats>> = {}
  for (const r of rows) {
    const k = `${r.variant}-${r.orientation}-${r.difficulty}`
    if (!density[k]) density[k] = groupStats(rows.filter((q) => `${q.variant}-${q.orientation}-${q.difficulty}` === k && (q.agent === "perfect" || q.agent === "good")))
  }
  return {
    matches: rows.length,
    unfinished: rows.filter((r) => !r.finished).length,
    nan: rows.reduce((x, r) => x + r.nan, 0),
    ballOutInPlay: rows.reduce((x, r) => x + r.ballOutInPlay, 0),
    ownerFar: rows.reduce((x, r) => x + r.ownerFar, 0),
    ballBelowGround: rows.reduce((x, r) => x + r.ballBelowGround, 0),
    maxPlayerStep: +max((r) => r.maxPlayerStep).toFixed(3),
    maxBallStep: +max((r) => r.maxBallStep).toFixed(3),
    maxBallSpeed: +max((r) => r.maxBallSpeed).toFixed(1),
    maxLiveBallStep: +max((r) => r.maxLiveBallStep).toFixed(3),
    liveJumps: rows.reduce((x, r) => x + r.liveJumps, 0),
    maxRestartBallStep: +max((r) => r.maxRestartBallStep).toFixed(3),
    lineClears: rows.reduce((x, r) => x + r.lineClears, 0),
    keeperDrift: +avg((r) => r.keeperDrift).toFixed(2),
    longestDeadBall: max((r) => r.longestDeadBall),
    longestStoppage: max((r) => r.longestStoppage),
    staticRatio: +avg((r) => r.staticRatio).toFixed(3),
    clusterPairs: +avg((r) => r.clusterPairs).toFixed(2),
    jerksPerMin: +avg((r) => r.jerksPerMin).toFixed(2),
    passOptions: +avg((r) => r.passOptions).toFixed(2),
    markGap: +avg((r) => r.markGap).toFixed(2),
    keeperOutOfPlace: rows.reduce((x, r) => x + r.keeperOutOfPlace, 0),
    wastedSuccessPerMatch: +avg((r) => r.wastedSuccess).toFixed(2),
    wastedShare: +(rows.reduce((x, r) => x + r.wastedSuccess, 0) / Math.max(1, rows.reduce((x, r) => x + r.mainSuccess, 0))).toFixed(3),
    possessionChanges: +avg((r) => r.possessionChanges).toFixed(1),
    stepMsAvg: +avg((r) => r.stepMsAvg).toFixed(3),
    stepMsP99: +max((r) => r.stepMsP99).toFixed(2),
    byAgent: group("agent"),
    byVariant: group("variant"),
    byDifficulty: group("difficulty"),
    byOrientation: group("orientation"),
    byVariantOrientation: Object.fromEntries([...new Set(rows.map((r) => `${r.variant}-${r.orientation}`))].map((k) => [k, groupStats(rows.filter((r) => `${r.variant}-${r.orientation}` === k))])),
    byAgentVariant: Object.fromEntries([...new Set(rows.map((r) => `${r.agent}-${r.variant}-${r.orientation}`))].sort().map((k) => [k, groupStats(rows.filter((r) => `${r.agent}-${r.variant}-${r.orientation}` === k))])),
    density,
  }
}
