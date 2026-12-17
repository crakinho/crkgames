import type { FIELD } from "../../config/field.config"
import type { BodyType } from "../../types/football"
import type { Rect } from "../../ui/layout/HudLayout"
import type { Projected } from "../WorldProjection"
import type { VoxelClip } from "./VoxelPose"

export interface VoxelKit {
  shirt: string
  trim: string
  shorts: string
  socks: string
  stripe?: string
  print: string
}

export interface VoxelPlayer {
  id: number
  heading: number
  body: BodyType
  kit: VoxelKit
  number: number
  skin: string
  hair: string
  style: "curl" | "spike" | "quiff" | "bun" | "band" | "buzz"
  beard?: "goatee" | "moustache" | "full"
  tape?: boolean
  earring?: boolean
  gloves?: boolean
  seed: number
}

export function createFieldSurface(canvas: HTMLCanvasElement, field: typeof FIELD, players: VoxelPlayer[]): {
  resize(layout: { w: number; h: number }, view: Rect, fade: number, rows: { far: number; near: number } | null): void
  cameraAt(x: number, y: number, dt: number): void
  needsFrame(): boolean
  playerScale(): number
  project(x: number, y: number, z: number, out: Projected): Projected
  player(id: number, x: number, y: number, heading: number, clip: VoxelClip, fraction: number, metres: number, dt: number, mirror: number): void
  setBall(x: number, y: number, z: number, roll: number, hidden: boolean): void
  render(): void
  dispose(): void
  stats(): { draws: number; triangles: number; geometries: number; textures: number; width: number; height: number }
}
