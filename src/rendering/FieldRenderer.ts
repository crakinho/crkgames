import Phaser from "phaser"
import { FIELD, HALF_L, HALF_W } from "../config/field.config"
import type { WorldProjection } from "./WorldProjection"

const LINE = [255, 242, 220]
const TRACK = [176, 158, 126]
const TRACK_DARK = [150, 133, 104]

function readPixels(scene: Phaser.Scene, key: string): ImageData {
  const img = scene.textures.get(key).getSourceImage() as HTMLImageElement
  const c = document.createElement("canvas")
  c.width = img.width
  c.height = img.height
  const g = c.getContext("2d")!
  g.drawImage(img, 0, 0)
  return g.getImageData(0, 0, img.width, img.height)
}

/**
 * Paints the pitch once into a texture: mown stripes in perspective, pixel grass tiles
 * sampled per screen pixel (crisp), the surrounding track and every field marking.
 */
export function buildPitchTexture(scene: Phaser.Scene, proj: WorldProjection): string {
  const key = `pitch_${proj.orientation}`
  if (scene.textures.exists(key)) return key
  const W = proj.width
  const H = proj.height
  const canvas = scene.textures.createCanvas(key, W, H)!
  const ctx = canvas.getContext()
  const img = ctx.createImageData(W, H)
  const d = img.data
  const light = readPixels(scene, "grass_light")
  const dark = readPixels(scene, "grass_dark")
  const tw = light.width
  const th = light.height
  const portrait = proj.portrait
  for (let py = 0; py < H; py++) {
    const dd = proj.depthAt(py)
    for (let px = 0; px < W; px++) {
      const { x, y } = proj.unproject(px, py)
      const i = (py * W + px) * 4
      const l = proj.lateralOf(x, y)
      const onTrack = dd < -3.2 || dd > proj.D + 3.6 || (portrait && (l < -3.4 || l > proj.LAT + 3.4))
      if (onTrack) {
        // concrete strip behind the boards, with expansion joints every 4 m
        const along = portrait && (l < -3.4 || l > proj.LAT + 3.4) ? x : l
        const joint = Math.abs(((along + 400) % 4) - 2) > 1.93
        const c = joint ? TRACK_DARK : TRACK
        d[i] = c[0]
        d[i + 1] = c[1]
        d[i + 2] = c[2]
        d[i + 3] = 255
        continue
      }
      const stripe = Math.floor((x + 100 * 5.25) / 5.25) % 2 === 0
      const src = stripe ? light : dark
      const j = ((py % th) * tw + (px % tw)) * 4
      let k = 1
      if (x < 0 || x > FIELD.length || y < 0 || y > FIELD.width) k = x < -5 || x > FIELD.length + 5 ? 0.88 : 0.93
      // late-afternoon grade (Visual Engine v0.1): less saturated, warmer, deeper far away
      const far = 1 - 0.12 * (dd / Math.max(1, proj.D))
      d[i] = src.data[j] * k * 1.04 * far
      d[i + 1] = src.data[j + 1] * k * 0.86 * far
      d[i + 2] = src.data[j + 2] * k * 0.66 * far
      d[i + 3] = 255
    }
  }
  const plot = (x: number, y: number) => {
    const p = proj.project(x, y)
    const px = Math.round(p.x)
    const py = Math.round(p.y)
    if (px < 0 || py < 0 || px >= W || py >= H) return
    const i = (py * W + px) * 4
    d[i] = LINE[0]
    d[i + 1] = LINE[1]
    d[i + 2] = LINE[2]
  }
  const seg = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.04)
    for (let i = 0; i <= n; i++) plot(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)
  }
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
    const n = Math.ceil((r * Math.abs(a1 - a0)) / 0.04)
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n
      plot(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    }
  }
  const L = FIELD.length
  const Wd = FIELD.width
  seg(0, 0, L, 0)
  seg(0, Wd, L, Wd)
  seg(0, 0, 0, Wd)
  seg(L, 0, L, Wd)
  seg(HALF_L, 0, HALF_L, Wd)
  arc(HALF_L, HALF_W, FIELD.centerRadius, 0, Math.PI * 2)
  for (const gx of [0, L]) {
    const dir = gx === 0 ? 1 : -1
    const pw = FIELD.penaltyWidth / 2
    const gw = FIELD.goalAreaWidth / 2
    seg(gx, HALF_W - pw, gx + dir * FIELD.penaltyDepth, HALF_W - pw)
    seg(gx, HALF_W + pw, gx + dir * FIELD.penaltyDepth, HALF_W + pw)
    seg(gx + dir * FIELD.penaltyDepth, HALF_W - pw, gx + dir * FIELD.penaltyDepth, HALF_W + pw)
    seg(gx, HALF_W - gw, gx + dir * FIELD.goalAreaDepth, HALF_W - gw)
    seg(gx, HALF_W + gw, gx + dir * FIELD.goalAreaDepth, HALF_W + gw)
    seg(gx + dir * FIELD.goalAreaDepth, HALF_W - gw, gx + dir * FIELD.goalAreaDepth, HALF_W + gw)
    const spot = gx + dir * FIELD.penaltySpot
    plot(spot, HALF_W)
    plot(spot + 0.08, HALF_W)
    const edge = FIELD.penaltyDepth - FIELD.penaltySpot
    const ang = Math.acos(edge / FIELD.centerRadius)
    if (dir > 0) arc(spot, HALF_W, FIELD.centerRadius, -ang, ang)
    else arc(spot, HALF_W, FIELD.centerRadius, Math.PI - ang, Math.PI + ang)
    arc(gx, 0, FIELD.cornerRadius, dir > 0 ? 0 : Math.PI / 2, dir > 0 ? Math.PI / 2 : Math.PI)
    arc(gx, Wd, FIELD.cornerRadius, dir > 0 ? -Math.PI / 2 : Math.PI, dir > 0 ? 0 : Math.PI * 1.5)
  }
  plot(HALF_L, HALF_W)
  ctx.putImageData(img, 0, 0)
  canvas.refresh()
  return key
}
