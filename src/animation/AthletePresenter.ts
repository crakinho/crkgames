import type { Player } from "../football/entities/Player"
import type { AnimState } from "../types/football"
import { ANIMATIONS, type ViewDir } from "./AnimationRegistry"

/**
 * Football presentation (Visual v0.3), shared by the Reverse Highway renderer (ChaseWorldRenderer)
 * and the classic one (PlayerRenderer). Render-only: it reads the athlete's state (speed, facing,
 * intent, animation, locks) and the match clock, and picks frame, flip, lift, squash and lean from
 * the existing frames. It never writes to the simulation.
 *
 * - Locomotion: stand / walk / trot / run from the speed with hysteresis; the cycle follows the
 *   ground covered (no foot sliding) and is never reset by a change of possession or direction.
 * - Facing: smoothed, with hysteresis between side / front / back views (no flicker on turns).
 * - At rest the athlete turns to the ball; defenders near the ball stand on guard, the keeper ready.
 * - Contact: pass = short swing, shot = long follow-through (AnimationRegistry); ball control = a
 *   brief cushion that settles back through a mid-stride pose.
 * - Keeper: ready stance before a planned dive, a short arc during it, a recovery after; guard pose
 *   (ball protected) while holding it.
 */
export interface AthleteMotion {
  face: number
  view: ViewDir
  flip: boolean
  speedS: number
  /** Locomotion class: 0 stand, 1 walk, 2 trot, 3 run (with hysteresis). */
  loco: number
  movedAt: number
  gait: number
  lean: number
  touchAt: number
  prevAnim: AnimState
  diveEndAt: number
  /** Last dribble-touch phase seen (to lock the stride to the touch). */
  touchPhase: number
}

export const newMotion = (p: Player): AthleteMotion => ({
  face: p.side === 0 ? 0 : Math.PI,
  view: "side",
  flip: p.side !== 0,
  speedS: 0,
  loco: 0,
  movedAt: -1e9,
  gait: (p.id * 0.37) % 2.6,
  lean: 0,
  touchAt: -1e9,
  prevAnim: "idle",
  diveEndAt: -1e9,
  touchPhase: 0,
})

export interface PoseInput {
  now: number
  dtS: number
  /** Movement direction on screen (radians, from the projected facing). */
  screenFacing: number
  /** Direction to the ball on screen (radians). */
  toBall: number
  ballDistM: number
  /** Screen-space x velocity sign of the athlete (for the dive direction). */
  screenVx: number
  windup: boolean
  owner: boolean
  reduced: boolean
}

export interface Pose {
  frame: string
  flipX: boolean
  /** Lift in sprite pixels (multiply by the sprite scale). */
  lift: number
  /** Horizontal / vertical scale multipliers (squash at the feet pivot). */
  sx: number
  sy: number
  /** Lean in radians around the feet. */
  rot: number
}

const DEF = new Set(["mark", "press", "cover", "intercept"])
const LOCO = new Set<AnimState>(["idle", "run", "runBall", "ready", "guard"])
const RUN_CYCLE: Record<number, number> = { 1: 1.5, 2: 2.2, 3: 2.6 }

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

function frameOf(anim: AnimState, view: ViewDir, elapsed: number): string {
  const clip = ANIMATIONS[anim]
  const v = clip.view ?? view
  const frames = clip.frames[v] ?? clip.frames.side ?? clip.frames.front!
  let i = Math.floor(Math.max(0, elapsed) / clip.frameMs)
  i = clip.loop ? i % frames.length : Math.min(frames.length - 1, i)
  return frames[i]
}

/** The view for a smoothed facing, with hysteresis (side holds until clearly front / back). */
function viewWithHysteresis(m: AthleteMotion): void {
  const c = Math.cos(m.face)
  const s = Math.sin(m.face)
  if (m.view === "side") {
    if (Math.abs(c) < 0.32) m.view = s < 0 ? "back" : "front"
  } else if (Math.abs(c) > 0.52) m.view = "side"
  else m.view = s < 0 ? "back" : "front"
  // flip only when clearly facing the other way
  if (c < -0.14) m.flip = true
  else if (c > 0.14) m.flip = false
}

export function presentAthlete(m: AthleteMotion, p: Player, i: PoseInput): Pose {
  const { now, dtS } = i
  const speed = p.speed()
  const prevS = m.speedS
  m.speedS += (speed - m.speedS) * Math.min(1, dtS * 9)
  const accel = dtS > 0 ? (m.speedS - prevS) / dtS : 0
  m.gait += speed * dtS
  if (speed > 0.7) m.movedAt = now

  // locomotion class with hysteresis
  const sp = m.speedS
  const up = [0.7, 2.8, 4.8]
  const down = [0.4, 2.4, 4.3]
  while (m.loco < 3 && sp > up[m.loco]) m.loco++
  while (m.loco > 0 && sp < down[m.loco - 1]) m.loco--

  let anim: AnimState = i.windup && LOCO.has(p.anim) ? "windup" : p.anim
  if (m.prevAnim === "dive" && anim !== "dive") m.diveEndAt = now
  m.prevAnim = p.anim

  // facing: actions turn at once; locomotion turns smoothly; standing athletes watch the ball
  const action = !LOCO.has(anim)
  const target = action || m.loco > 0 ? i.screenFacing : i.toBall
  if (action) m.face = target
  else {
    const rate = m.loco > 0 ? 11 : 6
    m.face = wrap(m.face + wrap(target - m.face) * Math.min(1, dtS * rate))
  }
  viewWithHysteresis(m)
  const pose: Pose = { frame: "", flipX: false, lift: 0, sx: 1, sy: 1, rot: 0 }

  // ---- keeper dive: ready stance until the planned start, then a short arc, then recovery
  if (anim === "dive") {
    if (now < p.animStart) {
      pose.frame = "front_ready"
      pose.sy = 0.97
      return finish(m, pose, i)
    }
    const t = now - p.animStart
    pose.frame = "side_dive"
    pose.flipX = Math.abs(i.screenVx) > 0.2 ? i.screenVx < 0 : m.flip
    pose.lift = -(6 + 5 * Math.sin(Math.min(1, t / 380) * Math.PI))
    return finish(m, pose, i, true)
  }
  if (now - m.diveEndAt < 300 && LOCO.has(anim)) {
    // recovery: back on the feet from a crouch
    const k = (now - m.diveEndAt) / 300
    pose.frame = m.view === "back" ? "back_guard" : "front_guard"
    pose.sy = 0.9 + 0.1 * k
    pose.sx = 1.05 - 0.05 * k
    return finish(m, pose, i)
  }

  // ---- contact: ball control cushion, then a mid-stride settle
  const sinceTouch = now - m.touchAt
  if (sinceTouch >= 0 && sinceTouch < 230 && LOCO.has(anim)) {
    if (sinceTouch < 140) {
      pose.frame = m.view === "side" ? "side_trap" : m.view === "front" ? "front_idle" : "back_idle"
      if (!i.reduced) {
        const q = Math.sin((sinceTouch / 140) * Math.PI)
        pose.sy = 1 - 0.07 * q
        pose.sx = 1 + 0.04 * q
      }
    } else pose.frame = `${m.view}_run1`
    pose.flipX = m.view === "side" && m.flip
    return finish(m, pose, i)
  }

  if (!LOCO.has(anim) || anim === "windup") {
    // actions keep their own clip (pass / shot / slide / header / celebrate...)
    pose.frame = anim === "windup" ? frameOf("windup", m.view, 0) : frameOf(anim, m.view, now - p.animStart)
    pose.flipX = pose.frame.startsWith("side_") && m.flip
    if (anim === "shoot" && !i.reduced) {
      // the follow-through carries the body forward a touch
      const t = now - p.animStart
      if (t < 300) pose.rot = (m.flip ? -1 : 1) * 0.06 * Math.sin((t / 300) * Math.PI)
    }
    return finish(m, pose, i, true)
  }

  // ---- locomotion
  if (m.loco === 0) {
    if (now - m.movedAt < 150) pose.frame = `${m.view}_run1`
    else if (i.owner && p.isKeeper) pose.frame = m.view === "back" ? "back_guard" : "front_guard"
    else if (p.isKeeper && i.ballDistM < 32) pose.frame = m.view === "back" ? "back_guard" : "front_ready"
    else if (DEF.has(p.intent) && i.ballDistM < 14) pose.frame = m.view === "side" ? "side_idle" : `${m.view}_guard`
    else pose.frame = `${m.view}_idle`
  } else {
    // dribbling: lock a striding foot to the touch of the ball (attachBall pushes it every ~534 ms)
    if (p.anim === "runBall" && speed > 1) {
      const ph = ((now / 170) % Math.PI) / Math.PI
      if (m.touchPhase < 0.5 && ph >= 0.5) {
        const half = RUN_CYCLE[m.loco] / 2
        const h = (m.gait / half) % 1
        const err = h > 0.5 ? h - 1 : h
        m.gait -= err * half * 0.5
      }
      m.touchPhase = ph
    }
    const cyc = RUN_CYCLE[m.loco]
    const f = ((m.gait % cyc) + cyc) % cyc / cyc
    const idx = Math.floor(f * 4) % 4
    pose.frame = m.loco === 1 ? `${m.view}_${["idle", "run1", "idle", "run3"][idx]}` : `${m.view}_run${idx}`
  }
  pose.flipX = pose.frame.startsWith("side_") && m.flip
  // lean: forward while accelerating and at full run, back while braking (side view only)
  if (m.view === "side" && !i.reduced) {
    const want = Math.max(-0.07, Math.min(0.07, accel * 0.012 + (m.loco === 3 ? 0.03 : 0)))
    m.lean += (want - m.lean) * Math.min(1, dtS * 8)
    pose.rot = (m.flip ? -1 : 1) * m.lean
  } else m.lean *= 0.8
  return pose
}

function finish(m: AthleteMotion, pose: Pose, i: PoseInput, keepFlip = false): Pose {
  if (!keepFlip) pose.flipX = pose.frame.startsWith("side_") && m.flip
  m.lean *= 0.8
  if (i.reduced) {
    pose.sx = 1
    pose.sy = 1
    pose.rot = 0
  }
  return pose
}
