import type { AnimState } from "../../types/football"

export type VoxelClip = "idle" | "walk" | "run" | "dribble" | "pass" | "shoot" | "slide" | "cheer" | "save"

const CLIPS: Partial<Record<AnimState, VoxelClip>> = {
  pass: "pass", throw: "pass", shoot: "shoot", header: "shoot", slide: "slide", tackle: "slide",
  fall: "slide", celebrate: "cheer", dive: "save", skill: "dribble", windup: "shoot",
}

export function voxelClip(anim: AnimState, age: number, speed: number, owner: boolean): VoxelClip {
  if (age >= 0 && anim in CLIPS) return CLIPS[anim] ?? "idle"
  if (speed < 0.54) return "idle"
  if (owner || anim === "runBall") return "dribble"
  return speed < 2.45 ? "walk" : "run"
}

export function voxelFraction(clip: VoxelClip, age: number, duration: number, now: number, reduced: boolean): number {
  if (clip === "idle") return reduced ? 0 : (now % 2150) / 2150
  if (clip === "cheer") return (Math.max(0, age) % 1280) / 1280
  const t = Math.min(1, Math.max(0, age) / Math.max(1, duration))
  // The engine has already dispatched a kick when these clips begin.
  if (clip === "pass" || clip === "shoot") return 0.475 + t * 0.525
  return t
}
