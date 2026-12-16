import Phaser from "phaser"
import { FIELD, HALF_W } from "../config/field.config"
import { frameToTexture } from "./SpriteFactory"
import type { WorldProjection } from "./WorldProjection"

export interface StadiumParts {
  crowd: Phaser.GameObjects.TileSprite
  setExcitement(v: number, timeMs: number): void
}

const ADS = 8

/** Stands, roof, advertising boards, corner flags and the two goals with nets (both orientations). */
export function buildStadium(scene: Phaser.Scene, proj: WorldProjection): StadiumParts {
  const W = proj.width
  frameToTexture(scene, "ui", "crowd_0", "crowd0")
  frameToTexture(scene, "ui", "crowd_1", "crowd1")
  frameToTexture(scene, "ui", "stand_roof", "roof")
  const standH = 90
  const crowd = scene.add.tileSprite(0, -standH, W, standH, "crowd0").setOrigin(0, 0).setDepth(-3000)
  scene.add.tileSprite(0, -standH - 10, W, 10, "roof").setOrigin(0, 0).setDepth(-2999)
  scene.add.rectangle(0, -standH - 60, W, 50, 0x29343e).setOrigin(0, 0).setDepth(-3001)
  // boards behind the far edge and in front of the near edge
  const row = (d: number, depthBias: number, start: number, stepI: number, alpha: number) => {
    let px = proj.projectDL(d, -7).x
    const end = proj.projectDL(d, proj.LAT + 7).x
    const py = proj.projectDL(d, 0).y
    let i = start
    while (px < end) {
      const f = scene.textures.getFrame("ui", `ad_${i % ADS}`)
      scene.add.image(px, py, "ui", `ad_${i % ADS}`).setOrigin(0, 1).setDepth(py + depthBias).setAlpha(alpha)
      px += f.width
      i += stepI
    }
  }
  row(-2.4, -0.5, 0, 3, 1)
  row(proj.D + 4.2, 2000, 5, 5, 0.96)
  // portrait: boards standing along both touchlines, seen edge-on
  if (proj.portrait) {
    for (const [l, ang, start] of [[-2.8, -90, 1], [proj.LAT + 2.8, 90, 4]] as const) {
      let d = -2
      let i: number = start
      while (d < proj.D + 4) {
        const f = scene.textures.getFrame("ui", `ad_${i % ADS}`)
        const p = proj.projectDL(d, l)
        scene.add.image(Math.round(p.x), Math.round(p.y), "ui", `ad_${i % ADS}`).setAngle(ang).setOrigin(0, 1).setDepth(p.y)
        const pxPerM = proj.projectDL(d + 1, l).y - p.y
        d += f.width / Math.max(1, pxPerM)
        i += 3
      }
    }
  }
  for (const x of [0, FIELD.length]) {
    for (const y of [0, FIELD.width]) {
      const p = proj.project(x, y)
      scene.add.image(Math.round(p.x), Math.round(p.y), "ui", "flag").setOrigin(0.1, 1).setDepth(p.y)
    }
  }
  for (const gx of [0, FIELD.length]) buildGoal(scene, proj, gx)
  return {
    crowd,
    /** The crowd stays still (frame swaps read as flicker on small screens and with camera moves). */
    setExcitement(_v: number, _timeMs: number) {},
  }
}

function buildGoal(scene: Phaser.Scene, proj: WorldProjection, gx: number): void {
  const dir = gx === 0 ? -1 : 1 // the net extends outside the pitch
  const h = FIELD.goalHeight
  const y1 = HALF_W - FIELD.goalWidth / 2
  const y2 = HALF_W + FIELD.goalWidth / 2
  const back = gx + dir * FIELD.goalDepth
  const P = (x: number, y: number, z: number) => proj.project(x, y, z)
  const line = (gr: Phaser.GameObjects.Graphics, a: { x: number; y: number }, b: { x: number; y: number }) => {
    gr.beginPath()
    gr.moveTo(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5)
    gr.lineTo(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5)
    gr.strokePath()
  }
  const sideNet = (gr: Phaser.GameObjects.Graphics, y: number) => {
    for (let x = 0; x <= FIELD.goalDepth + 0.01; x += 0.5) line(gr, P(gx + dir * x, y, 0), P(gx + dir * x, y, h - (x / FIELD.goalDepth) * h * 0.15))
    for (let z = 0; z <= h; z += 0.5) line(gr, P(gx, y, z), P(back, y, z * 0.85))
  }
  const backNet = (gr: Phaser.GameObjects.Graphics) => {
    for (let y = y1; y <= y2 + 0.01; y += 0.45) line(gr, P(back, y, 0), P(back, y, h * 0.85))
    for (let z = 0; z <= h * 0.85 + 0.01; z += 0.38) line(gr, P(back, y1, z), P(back, y2, z))
    for (let y = y1; y <= y2 + 0.01; y += 0.9) line(gr, P(gx, y, h), P(back, y, h * 0.85))
  }
  if (proj.portrait) {
    // goal seen from behind/in front: one layer. The far goal sits behind the players on its
    // line; the near goal (between camera and pitch) draws over them.
    const lineY = P(gx, HALF_W, 0).y
    const g = scene.add.graphics().setDepth(lineY + (gx === 0 ? 1.5 : -0.5))
    g.lineStyle(1, 0xf4efde, 0.42)
    backNet(g)
    sideNet(g, y1)
    sideNet(g, y2)
    g.lineStyle(2, 0xf4efde, 1)
    line(g, P(gx, y1, 0), P(gx, y1, h))
    line(g, P(gx, y2, 0), P(gx, y2, h))
    line(g, P(gx, y1, h), P(gx, y2, h))
    return
  }
  const g = scene.add.graphics().setDepth(P(gx, y1, 0).y - 0.2)
  g.lineStyle(1, 0xf4efde, 0.42)
  backNet(g)
  for (let x = 0; x <= FIELD.goalDepth + 0.01; x += 0.5) line(g, P(gx + dir * x, y1, 0), P(gx + dir * x, y1, h - (x / FIELD.goalDepth) * h * 0.15))
  g.lineStyle(2, 0xf4efde, 1)
  line(g, P(gx, y1, 0), P(gx, y1, h))
  line(g, P(gx, y1, h), P(gx, y2, h))
  g.lineStyle(1, 0xc9c3b0, 1)
  line(g, P(gx, y1, 0), P(back, y1, 0))
  // near side net and near post, drawn in front of anyone inside the goal
  const f = scene.add.graphics().setDepth(P(gx, y2, 0).y + 0.2)
  f.lineStyle(1, 0xf4efde, 0.38)
  sideNet(f, y2)
  f.lineStyle(2, 0xf4efde, 1)
  line(f, P(gx, y2, 0), P(gx, y2, h))
}
