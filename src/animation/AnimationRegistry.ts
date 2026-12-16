import type { AnimState } from "../types/football"

export type ViewDir = "side" | "front" | "back"

export interface AnimClip {
  /** Frame names per view; views not listed fall back to "side". */
  frames: Partial<Record<ViewDir, string[]>>
  /** ms per frame (run clips scale with speed). */
  frameMs: number
  loop: boolean
  /** Forces a view regardless of facing (e.g. celebrations face the camera). */
  view?: ViewDir
}

/**
 * Maps gameplay animation states to template frames. Replacing the sprite sheets only requires
 * keeping these frame names (or editing this table).
 */
export const ANIMATIONS: Record<AnimState, AnimClip> = {
  idle: { frames: { side: ["side_idle"], front: ["front_idle"], back: ["back_idle"] }, frameMs: 1000, loop: true },
  run: { frames: { side: ["side_run0", "side_run1", "side_run2", "side_run3"], front: ["front_run0", "front_run1", "front_run2", "front_run3"], back: ["back_run0", "back_run1", "back_run2", "back_run3"] }, frameMs: 110, loop: true },
  runBall: { frames: { side: ["side_run0", "side_run1", "side_run2", "side_run3"], front: ["front_run0", "front_run1", "front_run2", "front_run3"], back: ["back_run0", "back_run1", "back_run2", "back_run3"] }, frameMs: 120, loop: true },
  // render-only: the last instants before a shot / pass strike (the plant before the kick)
  windup: { frames: { side: ["side_kick0"], front: ["front_kick0"], back: ["back_kick0"] }, frameMs: 400, loop: false },
  // Visual v0.2: pass / shoot start at the real ball release (the wind-up pose came just before,
  // render-only), so the first frame is the contact. A pass is a short inside-foot swing (trap pose);
  // a shot keeps the full follow-through longer.
  // v0.3: the pass is a short swing — one contact frame, the foot coming back, then the stride
  pass: { frames: { side: ["side_kick1", "side_trap", "side_run1", "side_run1"], front: ["front_kick1", "front_run1", "front_run1", "front_run1"], back: ["back_kick1", "back_run1", "back_run1", "back_run1"] }, frameMs: 70, loop: false },
  shoot: { frames: { side: ["side_kick1", "side_kick1", "side_kick1", "side_run1"], front: ["front_kick1", "front_kick1", "front_kick1", "front_run1"], back: ["back_kick1", "back_kick1", "back_kick1", "back_run1"] }, frameMs: 95, loop: false },
  receive: { frames: { side: ["side_trap"], front: ["front_idle"], back: ["back_idle"] }, frameMs: 180, loop: false },
  slide: { frames: { side: ["side_slide"], front: ["front_slide"], back: ["back_slide"] }, frameMs: 200, loop: false },
  tackle: { frames: { side: ["side_kick1", "side_slide"], front: ["front_kick1", "front_slide"], back: ["back_kick1", "back_slide"] }, frameMs: 140, loop: false },
  fall: { frames: { side: ["side_fall"] }, frameMs: 300, loop: false, view: "side" },
  header: { frames: { side: ["side_header"], front: ["front_header"], back: ["back_header"] }, frameMs: 300, loop: false },
  dive: { frames: { side: ["side_dive"] }, frameMs: 300, loop: false, view: "side" },
  celebrate: { frames: { front: ["front_cel0", "front_cel1"] }, frameMs: 220, loop: true, view: "front" },
  throw: { frames: { side: ["side_throw"], front: ["front_cel0"], back: ["back_throw"] }, frameMs: 300, loop: false },
  skill: { frames: { side: ["side_skill", "side_kick0", "side_run1"], front: ["front_kick0", "front_run1"], back: ["back_kick0", "back_run1"] }, frameMs: 110, loop: false },
  duel: { frames: { side: ["side_duel"], front: ["front_guard"], back: ["back_guard"] }, frameMs: 200, loop: false },
  guard: { frames: { side: ["side_idle"], front: ["front_guard"], back: ["back_guard"] }, frameMs: 300, loop: false },
  ready: { frames: { front: ["front_ready"], side: ["side_idle"], back: ["back_idle"] }, frameMs: 400, loop: true },
}
