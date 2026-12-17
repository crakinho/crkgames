import { describe, expect, it } from "vitest"
import { voxelClip, voxelFraction } from "../../src/rendering/voxel/VoxelPose"

describe("voxel presentation clips", () => {
  it("derives locomotion from player speed and ball ownership", () => {
    expect(voxelClip("idle", 0, 0.1, true)).toBe("idle")
    expect(voxelClip("run", 0, 1.7, false)).toBe("walk")
    expect(voxelClip("run", 0, 4, false)).toBe("run")
    expect(voxelClip("run", 0, 4, true)).toBe("dribble")
  })

  it("uses the engine's action and defers a scheduled keeper dive", () => {
    expect(voxelClip("dive", -70, 0, false)).toBe("idle")
    expect(voxelClip("dive", 0, 0, false)).toBe("save")
    expect(voxelClip("pass", 12, 4, false)).toBe("pass")
    expect(voxelClip("shoot", 12, 4, false)).toBe("shoot")
    expect(voxelClip("slide", 12, 4, false)).toBe("slide")
    expect(voxelClip("celebrate", 12, 0, false)).toBe("cheer")
  })

  it("starts the kick at contact and clamps one-shot animation progress", () => {
    expect(voxelFraction("pass", 0, 260, 300, false)).toBeCloseTo(.475)
    expect(voxelFraction("shoot", 500, 380, 800, false)).toBe(1)
    expect(voxelFraction("idle", 0, 0, 300, true)).toBe(0)
  })
})
