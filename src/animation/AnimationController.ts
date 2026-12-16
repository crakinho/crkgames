import type { AnimState } from "../types/football"
import { ANIMATIONS, type ViewDir } from "./AnimationRegistry"

export interface FrameChoice {
  frame: string
  flipX: boolean
}

/** Screen-facing view from a pitch facing angle (y grows toward the camera). */
export function viewFor(facing: number): { view: ViewDir; flipX: boolean } {
  const c = Math.cos(facing)
  const s = Math.sin(facing)
  if (Math.abs(c) >= 0.42) return { view: "side", flipX: c < 0 }
  return { view: s < 0 ? "back" : "front", flipX: false }
}

/**
 * Picks the frame for a player. Independent from AI: it only reads the animation state,
 * the time spent in it, the facing angle and the running speed (legs match the ground speed).
 */
/** Metres covered in one full run cycle: the run frames follow the ground covered, so feet do not slide. */
export const RUN_CYCLE_M = 2.6

/** `gaitM`: metres the athlete has run (render-side accumulator); when given, run clips follow it. */
export function chooseFrame(anim: AnimState, elapsedMs: number, facing: number, speed: number, phaseOffset: number, gaitM?: number): FrameChoice {
  const clip = ANIMATIONS[anim]
  const v = viewFor(facing)
  const view = clip.view ?? v.view
  const frames = clip.frames[view] ?? clip.frames.side ?? clip.frames.front!
  if ((anim === "run" || anim === "runBall") && gaitM !== undefined) {
    const i = Math.floor(((gaitM + phaseOffset / 170) / RUN_CYCLE_M) * frames.length) % frames.length
    return { frame: frames[i], flipX: view === "side" ? Math.cos(facing) < 0 : false }
  }
  let ms = clip.frameMs
  if (anim === "run" || anim === "runBall") ms = Math.max(70, Math.min(170, clip.frameMs * (6 / Math.max(2, speed))))
  const t = Math.max(0, elapsedMs) + (clip.loop ? phaseOffset : 0)
  let i = Math.floor(t / ms)
  i = clip.loop ? i % frames.length : Math.min(frames.length - 1, i)
  return { frame: frames[i], flipX: view === "side" ? Math.cos(facing) < 0 : false }
}
