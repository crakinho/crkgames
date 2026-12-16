import { FIELD, HALF_W } from "../../config/field.config"
import { LINES, type LineId } from "../../config/formation.config"
import { clamp } from "../../core/math/Geometry"
import type { MatchState } from "../../match/MatchState"
import type { TeamSide, Vec2 } from "../../types/football"
import type { Player } from "../entities/Player"
import { fromProgress, progress } from "./FieldZones"
import { LineFormation } from "./LineFormation"
import { choreoStyle } from "../../config/choreography.config"
import { ramp } from "../ai/Choreography"

/** Live state of one line, in the team's own frame (progress along x, lateral y). */
export interface LineState {
  id: LineId
  anchor: number
  center: number
  width: number
}

export interface TeamLines {
  formation: LineFormation
  lines: LineState[]
  /** Player making an overlapping run, and until when. */
  overlapId: number
  overlapUntil: number
  nextOverlapAt: number
}

export function createTeamLines(id: string): TeamLines {
  const formation = new LineFormation(id)
  const lines = formation.lines.map((l) => ({ id: l.id, anchor: l.depth * FIELD.length, center: HALF_W, width: l.width * FIELD.width }))
  return { formation, lines, overlapId: -1, overlapUntil: 0, nextOverlapAt: LINES.overlap.everyMs }
}

const approach = (v: number, target: number, maxStep: number): number => (Math.abs(target - v) <= maxStep ? target : v + Math.sign(target - v) * maxStep)

/**
 * Collective movement: lines slide sideways with the ball and up/down with possession,
 * threat and progression, keeping bounded gaps between them. A broken user shape
 * (low DefensiveIntegrity) stretches gaps and widths, opening real corridors.
 */
export function updateLines(state: MatchState, side: TeamSide, attacking: boolean, dtMs: number): void {
  const tl = state.lines![side]
  const dt = dtMs / 1000
  const L = FIELD.length
  const ballPr = progress(side, state.ball.pos.x)
  const ballY = side === 0 ? state.ball.pos.y : FIELD.width - state.ball.pos.y
  const broken = side === 0 && !attacking ? 1 - state.integrity / 100 : 0
  const style = choreoStyle(state.teams[side].data.id)
  // 0.12 team style: a compact block defends with shorter gaps (Itália)
  // and a vertical team stretches its lines toward the goal when attacking (Alemanha)
  const gap = (attacking ? LINES.gap.attack * (1 + style.depthPush * 0.05) : LINES.gap.defend * style.compact) * (1 + broken * LINES.brokenGap)
  const gapC = (g: number) => clamp(g, LINES.gap.min, LINES.gap.max * (1 + broken * LINES.brokenGap))
  // opponent's last line, seen from this team (attackers never stand beyond it)
  const opp = state.lines![side === 0 ? 1 : 0].lines[0]
  const oppLast = L - opp.anchor
  const targets: number[] = []
  if (attacking) {
    const def = clamp(ballPr * 0.65 + L * 0.12, L * 0.16, L * 0.58)
    let a = def
    for (let i = 0; i < tl.lines.length; i++) {
      if (i > 0) a += gapC(gap + (i === tl.lines.length - 1 ? 2 : 0))
      // 0.12 team style: the front line attacks the depth further (Alemanha), never beyond the last defender
      targets.push(i === tl.lines.length - 1 ? Math.min(Math.max(a, ballPr + 6) + style.depthPush, oppLast + 1) : a)
    }
  } else {
    // the middle line meets the ball; the last line protects the space behind it
    const mid = clamp(ballPr - 9, L * 0.22, L * 0.6)
    let def = clamp(mid - gapC(gap), 6, ballPr - 3)
    // ball near our box: the last line drops in front of the goal, between ball and goal
    if (ballPr < L * 0.3) def = Math.min(def, clamp(ballPr * 0.55, 7, ballPr - 4))
    targets.push(Math.max(6, def))
    for (let i = 1; i < tl.lines.length; i++) targets.push(Math.max(targets[i - 1] + LINES.gap.min, targets[i - 1] + gapC(gap)))
  }
  const nearBox = !attacking && ballPr < L * 0.3
  const shift = attacking ? LINES.lateralShift.attack : nearBox ? LINES.lateralShift.box : LINES.lateralShift.defend
  // 0.12 team style: width in attack (Holanda wider, Espanha a bit narrower), compact block in defence
  const wf = (attacking ? LINES.widthFactor.attack * style.width : (nearBox ? LINES.widthFactor.box : LINES.widthFactor.defend) * (0.5 + 0.5 * style.compact)) * (1 + broken * LINES.brokenWidth)
  const speed = (attacking ? LINES.anchorSpeed.attack : LINES.anchorSpeed.defend) * (side === 0 && !attacking ? state.defenseSpeedFactor : 1)
  tl.lines.forEach((l, i) => {
    const spec = tl.formation.lines[i]
    l.anchor = approach(l.anchor, clamp(targets[i], 5, L - 6), speed * dt)
    const w = Math.min(FIELD.width - 4, spec.width * FIELD.width * wf)
    l.width = approach(l.width, w, LINES.widthSpeed * dt)
    const c = clamp(HALF_W + (ballY - HALF_W) * shift, 2 + l.width / 2, FIELD.width - 2 - l.width / 2)
    l.center = approach(l.center, c, LINES.centerSpeed * dt)
  })
  updateOverlap(state, side, attacking, tl)
}

function updateOverlap(state: MatchState, side: TeamSide, attacking: boolean, tl: TeamLines): void {
  const now = state.timeMs
  if (!attacking) {
    tl.overlapId = -1
    return
  }
  if (now < tl.nextOverlapAt) return
  tl.nextOverlapAt = now + LINES.overlap.everyMs * choreoStyle(state.teams[side].data.id).overlapEvery
  // the wide player of the middle line on the ball side goes past the line ahead
  const ballY = side === 0 ? state.ball.pos.y : FIELD.width - state.ball.pos.y
  const right = ballY > HALF_W
  const mid = tl.formation.lines.find((l) => l.id === "mid")
  if (!mid) return
  const slot = right ? mid.slots[0] : mid.slots[mid.slots.length - 1]
  const p = state.teamPlayers(side)[slot]
  if (!p || p.id === state.carrierId) return
  tl.overlapId = p.id
  tl.overlapUntil = now + LINES.overlap.durationMs
}

/** Reference position of a player from its line anchor and slot (world coordinates). */
export function lineTarget(state: MatchState, p: Player, attacking: boolean): Vec2 {
  const side = p.side
  const tl = state.lines![side]
  const ref = tl.formation.slotOf[p.slot]
  if (!ref) return { x: p.pos.x, y: p.pos.y }
  const l = tl.lines.find((x) => x.id === ref.line)!
  // 0.12: a fixed personal offset per athlete keeps the block from moving in robotic sync. It used to
  // be a sine of time, which kept every athlete creeping around his spot forever (movement without
  // purpose). Brasil's athletes roam more around their slot (mobility).
  const roam = choreoStyle(state.teams[side].data.id).roam
  const o = p.id * 1.37
  let x = l.anchor + (attacking && Math.abs(ref.lateral) > 0.9 ? LINES.wideStagger : 0) + Math.sin(o) * LINES.wobble.x * roam * (attacking ? 1.6 : 1)
  let y = l.center + (ref.lateral * l.width) / 2 + Math.cos(o * 0.8) * LINES.wobble.y * roam * (attacking ? 1.6 : 1)
  // the overlap ramps in and out (the choreography's reference also slides)
  if (tl.overlapId === p.id && state.timeMs < tl.overlapUntil) x += LINES.overlap.distance * ramp(state.timeMs, tl.overlapUntil - LINES.overlap.durationMs, tl.overlapUntil)
  x = clamp(x, 4, FIELD.length - 4)
  y = clamp(y, 2.5, FIELD.width - 2.5)
  return { x: fromProgress(side, x), y: side === 0 ? y : FIELD.width - y }
}
