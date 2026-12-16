import Phaser from "phaser"
import { FIELD, HALF_W } from "../../config/field.config"
import type { TeamData } from "../../types/football"
import type { SideProjection } from "./SideProjection"

/**
 * Reborn v0.7.0: the stadium and the pitch of the side view, painted once (Canvas 2D) into a row
 * of tiles that the camera pans. Vintage sports-cartoon language: a teal late-afternoon sky with
 * cream clouds, a covered stand full of supporters drawn as simple shapes (no individual animated
 * spectators), boards with the game's name, a striped pitch in controlled greens, crisp cream lines
 * and simple shadows. A second, small picture of the crowd with arms up is shown over the stand
 * while a goal is celebrated (texture variation only).
 */

const INK = "#182733"
const LINE = "#f4efd6"
const GRASS = ["#6fa040", "#64953a"]
const APRON = "#5a8735"
const SKY = ["#1f86ad", "#7fbcc0"]
const CREAM = "#f2dba5"

/** Logical width of a tile: its device width stays ≤ 2048 px at any render scale. */
const tileW = (rs: number): number => Math.floor(2040 / rs)

const hexS = (n: string): string => n

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export interface StadiumLayout {
  /** Rows of the stand (world px). */
  standTop: number
  crowdTop: number
  crowdBottom: number
  boardTop: number
}

export function stadiumLayout(p: SideProjection): StadiumLayout {
  const skyEnd = Math.round(p.yFar * 0.3)
  const boardH = Math.max(9, Math.round(p.viewH * 0.028))
  const boardTop = p.yFar - boardH - 3
  return { standTop: skyEnd, crowdTop: skyEnd + Math.round(p.yFar * 0.1), crowdBottom: boardTop - Math.round(p.yFar * 0.04), boardTop }
}

function crowd(g: CanvasRenderingContext2D, p: SideProjection, L: StadiumLayout, colors: string[], cheer: boolean, seed: number): void {
  const r = rng(seed)
  const unit = Math.max(4.2, p.viewW / 190)
  const rows = Math.max(3, Math.floor((L.crowdBottom - L.crowdTop) / (unit * 1.45)))
  for (let row = 0; row < rows; row++) {
    const y = L.crowdTop + row * unit * 1.45 + unit * 0.6
    const shade = row / rows
    for (let x = -unit; x < p.width + unit; x += unit * 1.25) {
      const k = r()
      const col = k < 0.42 ? colors[Math.floor(r() * colors.length)] : ["#c9b27a", "#4e7885", "#ac775b", "#c7c5a1", "#657e8b", "#8d6b52"][Math.floor(r() * 6)]
      const jx = x + (r() - 0.5) * unit * 0.4
      // body (shirt) then head; far rows a little darker (the roof's shade)
      g.fillStyle = col
      g.globalAlpha = 1
      g.fillRect(jx - unit * 0.48, y + unit * 0.15, unit * 0.96, unit * 0.9)
      g.fillStyle = ["#e8b48c", "#c98e6c", "#8d5a3b", "#f0c09a"][Math.floor(r() * 4)]
      g.beginPath()
      g.ellipse(jx, y, unit * 0.36, unit * 0.42, 0, 0, Math.PI * 2)
      g.fill()
      if (cheer && k > 0.25) {
        // arms up: two short strokes in the shirt colour
        g.strokeStyle = col
        g.lineWidth = unit * 0.24
        g.lineCap = "round"
        g.beginPath()
        g.moveTo(jx - unit * 0.42, y + unit * 0.3)
        g.lineTo(jx - unit * 0.62, y - unit * 0.55)
        g.moveTo(jx + unit * 0.42, y + unit * 0.3)
        g.lineTo(jx + unit * 0.62, y - unit * 0.55)
        g.stroke()
      }
      if (shade < 0.35) {
        g.fillStyle = "rgba(16,34,52," + (0.35 - shade).toFixed(2) + ")"
        g.fillRect(jx - unit * 0.6, y - unit * 0.5, unit * 1.2, unit * 1.6)
      }
    }
  }
  if (cheer) {
    // a few flags waving over the crowd in the teams' colours
    for (let x = p.width * 0.04; x < p.width; x += p.width * 0.07) {
      const c = colors[Math.floor(r() * colors.length)]
      const y = L.crowdTop + (r() * 0.5 + 0.1) * (L.crowdBottom - L.crowdTop)
      g.strokeStyle = INK
      g.lineWidth = 1.2
      g.beginPath()
      g.moveTo(x, y + unit * 2)
      g.lineTo(x, y - unit * 1.6)
      g.stroke()
      g.fillStyle = c
      g.beginPath()
      g.moveTo(x, y - unit * 1.6)
      g.quadraticCurveTo(x + unit * 1.5, y - unit * 2.1, x + unit * 2.6, y - unit * 1.2)
      g.lineTo(x + unit * 2.4, y)
      g.quadraticCurveTo(x + unit * 1.3, y - unit * 0.6, x, y - unit * 0.2)
      g.closePath()
      g.fill()
      g.stroke()
    }
  }
}

function poly(g: CanvasRenderingContext2D, pts: { x: number; y: number }[], fill?: string, stroke?: string, w = 1): void {
  g.beginPath()
  pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)))
  g.closePath()
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = w
    g.lineJoin = "round"
    g.stroke()
  }
}

/** Paints the whole stadium and pitch in world pixels (the caller clips it to a tile). */
function paintStadium(g: CanvasRenderingContext2D, p: SideProjection, teams: [TeamData, TeamData]): void {
  const L = stadiumLayout(p)
  const W = p.width
  const pr = (x: number, y: number) => p.project(x, y)
  // sky and clouds
  const sky = g.createLinearGradient(0, 0, 0, L.crowdTop)
  sky.addColorStop(0, SKY[0])
  sky.addColorStop(1, SKY[1])
  g.fillStyle = sky
  g.fillRect(0, 0, W, L.crowdTop + 2)
  const r = rng(71)
  for (let x = -60; x < W + 60; x += 150 + r() * 160) {
    const y = L.standTop * (0.25 + r() * 0.5)
    const s = p.viewH * (0.025 + r() * 0.02)
    g.fillStyle = CREAM
    for (const [dx, dy, k] of [[0, 0, 1.6], [s * 1.3, -s * 0.5, 1.2], [s * 2.6, 0, 1.4], [s * 1.2, s * 0.2, 1.5]] as const) {
      g.beginPath()
      g.ellipse(x + dx, y + dy, s * k, s * k * 0.62, 0, 0, Math.PI * 2)
      g.fill()
    }
  }
  // stand: roof edge, back wall, the crowd, a front wall under the boards
  g.fillStyle = "#223c52"
  g.fillRect(0, L.standTop, W, L.boardTop - L.standTop + 2)
  g.fillStyle = "#2f4d63"
  g.fillRect(0, L.standTop, W, Math.max(3, (L.crowdTop - L.standTop) * 0.45))
  g.fillStyle = "#16293a"
  g.fillRect(0, L.standTop + Math.max(3, (L.crowdTop - L.standTop) * 0.45), W, 2)
  const colors = teams.flatMap((t) => [hexS(t.kit.shirt), hexS(t.kit.shorts)])
  crowd(g, p, L, colors, false, 113)
  // floodlight towers over the roof, at both ends of the pitch and over the halfway line
  for (const fx of [pr(-4, 0).x, pr(FIELD.length / 2, 0).x, pr(FIELD.length + 4, 0).x]) {
    const top = Math.max(4, L.standTop * 0.12)
    g.strokeStyle = "#243e52"
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(fx, L.crowdTop)
    g.lineTo(fx, top + 16)
    g.stroke()
    g.fillStyle = "#344b5e"
    g.fillRect(fx - 20, top, 40, 18)
    g.strokeStyle = INK
    g.lineWidth = 1.2
    g.strokeRect(fx - 20, top, 40, 18)
    g.fillStyle = "#fff1c8"
    for (let i = 0; i < 8; i++) {
      g.beginPath()
      g.arc(fx - 14 + (i % 4) * 9.3, top + 5 + Math.floor(i / 4) * 8, 3, 0, Math.PI * 2)
      g.fill()
    }
  }
  // boards along the far touchline: the game's name on panels
  const bh = p.yFar - 3 - L.boardTop
  g.fillStyle = "#16293a"
  g.fillRect(0, L.boardTop - 2, W, bh + 4)
  const panels = ["#224966", "#f2d7a0", "#c8432b", "#224966", "#f4c22d"]
  const ink = ["#f2d7a0", "#224966", "#fff2dc", "#f4c22d", "#224966"]
  const pw = Math.max(120, p.viewW * 0.22)
  g.font = `italic 900 ${Math.round(bh * 0.72)}px Arial, sans-serif`
  g.textAlign = "center"
  g.textBaseline = "middle"
  for (let x = 0, i = 0; x < W; x += pw, i++) {
    g.fillStyle = panels[i % panels.length]
    g.fillRect(x + 1, L.boardTop, pw - 2, bh)
    g.fillStyle = ink[i % ink.length]
    g.fillText(i % 2 ? "PERFECT 90" : "FOOTBALL · RHYTHM", x + pw / 2, L.boardTop + bh / 2 + 0.5, pw - 10)
  }
  // ground: apron everywhere under the boards, then the mown stripes of the pitch
  g.fillStyle = APRON
  g.fillRect(0, p.yFar - 3, W, p.height - p.yFar + 3)
  const stripe = 5.25
  for (let x = -stripe * 2, k = 0; x < FIELD.length + stripe * 2; x += stripe, k++) {
    const x1 = x + stripe
    const inside = x >= 0 && x1 <= FIELD.length + 0.01
    poly(g, [pr(x, -2.5), pr(x1, -2.5), pr(x1, FIELD.width + 6), pr(x, FIELD.width + 6)], inside ? GRASS[k % 2] : k % 2 ? APRON : "#5f8c38")
  }
  // depth: the far part of the pitch a touch cooler and darker, the near part warmer (low sun)
  const depth = g.createLinearGradient(0, p.yFar, 0, p.yNear)
  depth.addColorStop(0, "rgba(20,40,70,0.22)")
  depth.addColorStop(0.45, "rgba(20,40,70,0.04)")
  depth.addColorStop(1, "rgba(255,214,140,0.08)")
  g.fillStyle = depth
  g.fillRect(0, p.yFar - 3, W, p.yNear - p.yFar + 40)
  // the stand's shadow on the first metres of the pitch
  const sh = g.createLinearGradient(0, p.yFar - 3, 0, p.yFar + (p.yNear - p.yFar) * 0.12)
  sh.addColorStop(0, "rgba(12,24,40,0.35)")
  sh.addColorStop(1, "rgba(12,24,40,0)")
  g.fillStyle = sh
  g.fillRect(0, p.yFar - 3, W, (p.yNear - p.yFar) * 0.12 + 3)
  // markings
  const lw = Math.max(1.4, p.ppm * 0.11)
  g.strokeStyle = LINE
  g.lineCap = "round"
  const ln = (x1: number, y1: number, x2: number, y2: number) => {
    const a = pr(x1, y1)
    const b = pr(x2, y2)
    g.lineWidth = lw * (0.75 + 0.25 * ((y1 + y2) / 2 / FIELD.width))
    g.beginPath()
    g.moveTo(a.x, a.y)
    g.lineTo(b.x, b.y)
    g.stroke()
  }
  const curve = (cx: number, cy: number, rad: number, a0: number, a1: number) => {
    g.lineWidth = lw * 0.9
    g.beginPath()
    for (let i = 0; i <= 48; i++) {
      const a = a0 + ((a1 - a0) * i) / 48
      const q = pr(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
      if (i) g.lineTo(q.x, q.y)
      else g.moveTo(q.x, q.y)
    }
    g.stroke()
  }
  const Lg = FIELD.length
  const Wd = FIELD.width
  ln(0, 0, Lg, 0)
  ln(0, Wd, Lg, Wd)
  ln(0, 0, 0, Wd)
  ln(Lg, 0, Lg, Wd)
  ln(Lg / 2, 0, Lg / 2, Wd)
  curve(Lg / 2, HALF_W, 9.15, 0, Math.PI * 2)
  for (const [gx, d] of [[0, 1], [Lg, -1]] as const) {
    const box = 16.5
    const bw = 20.16
    ln(gx, HALF_W - bw, gx + d * box, HALF_W - bw)
    ln(gx + d * box, HALF_W - bw, gx + d * box, HALF_W + bw)
    ln(gx + d * box, HALF_W + bw, gx, HALF_W + bw)
    ln(gx, HALF_W - 9.16, gx + d * 5.5, HALF_W - 9.16)
    ln(gx + d * 5.5, HALF_W - 9.16, gx + d * 5.5, HALF_W + 9.16)
    ln(gx + d * 5.5, HALF_W + 9.16, gx, HALF_W + 9.16)
    const a = Math.acos(5.5 / 9.15)
    if (d === 1) curve(gx + 11, HALF_W, 9.15, -a, a)
    else curve(gx - 11, HALF_W, 9.15, Math.PI - a, Math.PI + a)
    const spot = pr(gx + d * 11, HALF_W)
    g.fillStyle = LINE
    g.beginPath()
    g.ellipse(spot.x, spot.y, lw * 1.3, lw * 0.8, 0, 0, Math.PI * 2)
    g.fill()
    for (const cy of [0, Wd]) curve(gx, cy, 1, d === 1 ? (cy ? -Math.PI / 2 : 0) : cy ? Math.PI : Math.PI / 2, d === 1 ? (cy ? 0 : Math.PI / 2) : cy ? (3 * Math.PI) / 2 : Math.PI)
  }
  const c = pr(Lg / 2, HALF_W)
  g.fillStyle = LINE
  g.beginPath()
  g.ellipse(c.x, c.y, lw * 1.3, lw * 0.8, 0, 0, Math.PI * 2)
  g.fill()
}

/**
 * Builds the tiles of the stadium (or reuses them when the layout and the teams are the same as
 * the last match) and adds them to the scene under everything else. Returns the images.
 */
export function buildStadium(scene: Phaser.Scene, p: SideProjection, rs: number, teams: [TeamData, TeamData], keep: Set<string>): { tiles: Phaser.GameObjects.Image[]; cheer: Phaser.GameObjects.Image[] } {
  const tag = `${Math.round(p.width)}x${Math.round(p.height)}_${rs}_${teams[0].id}_${teams[1].id}`
  const tiles: Phaser.GameObjects.Image[] = []
  const cheer: Phaser.GameObjects.Image[] = []
  const L = stadiumLayout(p)
  const TILE = tileW(rs)
  const n = Math.ceil(p.width / TILE)
  for (let i = 0; i < n; i++) {
    const x0 = i * TILE
    const w = Math.min(TILE, p.width - x0)
    const key = `rb_pitch_${tag}_${i}`
    keep.add(key)
    if (!scene.textures.exists(key)) {
      const cv = document.createElement("canvas")
      cv.width = Math.ceil(w * rs)
      cv.height = Math.ceil(p.fieldBottom * rs) + 2
      const g = cv.getContext("2d")!
      g.setTransform(rs, 0, 0, rs, -x0 * rs, 0)
      paintStadium(g, p, teams)
      scene.textures.addCanvas(key, cv)
    }
    tiles.push(scene.add.image(x0, 0, key).setOrigin(0, 0).setDisplaySize(w, p.fieldBottom + 2 / rs).setDepth(-10000))
    // the crowd on its feet (goal): only the crowd rows, shown over the stand
    const ck = `rb_cheer_${tag}_${i}`
    keep.add(ck)
    if (!scene.textures.exists(ck)) {
      const h = L.crowdBottom - L.crowdTop + 12
      const cv = document.createElement("canvas")
      cv.width = Math.ceil(w * rs)
      cv.height = Math.ceil(h * rs)
      const g = cv.getContext("2d")!
      g.setTransform(rs, 0, 0, rs, -x0 * rs, -(L.crowdTop - 8) * rs)
      g.fillStyle = "#223c52"
      g.fillRect(x0, L.crowdTop - 8, w, h)
      crowd(g, p, L, teams.flatMap((t) => [hexS(t.kit.shirt), hexS(t.kit.shorts)]), true, 977)
      scene.textures.addCanvas(ck, cv)
    }
    cheer.push(scene.add.image(x0, L.crowdTop - 8, ck).setOrigin(0, 0).setDisplaySize(w, L.crowdBottom - L.crowdTop + 12).setDepth(-9990).setVisible(false))
  }
  return { tiles, cheer }
}

/**
 * One goal (side view) as a texture placed in the world: posts at two depths, the crossbar, the
 * net going back and down. `end` 0 = left goal (x = 0), 1 = right goal (x = 105).
 */
export function buildGoal(scene: Phaser.Scene, p: SideProjection, rs: number, end: 0 | 1, keep: Set<string>): Phaser.GameObjects.Image {
  const gx = end ? FIELD.length : 0
  const back = end ? FIELD.length + FIELD.goalDepth * 1.1 : -FIELD.goalDepth * 1.1
  const half = FIELD.goalWidth / 2
  const h = FIELD.goalHeight
  const pts = [p.project(gx, HALF_W - half, h), p.project(gx, HALF_W + half, 0), p.project(back, HALF_W - half, h), p.project(back, HALF_W + half, 0)]
  const x0 = Math.floor(Math.min(...pts.map((q) => q.x)) - 8)
  const x1 = Math.ceil(Math.max(...pts.map((q) => q.x)) + 8)
  const y0 = Math.floor(Math.min(...pts.map((q) => q.y)) - 8)
  const y1 = Math.ceil(Math.max(...pts.map((q) => q.y)) + 6)
  const key = `rb_goal_${end}_${Math.round(p.width)}x${Math.round(p.height)}_${rs}`
  keep.add(key)
  if (!scene.textures.exists(key)) {
    const cv = document.createElement("canvas")
    cv.width = Math.ceil((x1 - x0) * rs)
    cv.height = Math.ceil((y1 - y0) * rs)
    const g = cv.getContext("2d")!
    g.setTransform(rs, 0, 0, rs, -x0 * rs, -y0 * rs)
    g.lineCap = "round"
    g.lineJoin = "round"
    const P = (x: number, y: number, z: number) => p.project(x, y, z)
    const fl = P(gx, HALF_W - half, 0)
    const ft = P(gx, HALF_W - half, h)
    const nl = P(gx, HALF_W + half, 0)
    const nt = P(gx, HALF_W + half, h)
    const bft = P(back, HALF_W - half, h * 0.82)
    const bfl = P(back, HALF_W - half, 0)
    const bnt = P(back, HALF_W + half, h * 0.82)
    const bnl = P(back, HALF_W + half, 0)
    // net: translucent panels with a mesh
    g.fillStyle = "rgba(240,244,236,0.16)"
    poly(g, [ft, nt, bnt, bft])
    g.fill()
    poly(g, [ft, bft, bfl, fl])
    g.fill()
    poly(g, [nt, bnt, bnl, nl])
    g.fill()
    poly(g, [bft, bnt, bnl, bfl])
    g.fill()
    g.strokeStyle = "rgba(240,244,236,0.55)"
    g.lineWidth = 0.7
    const mesh = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, d: { x: number; y: number }, n: number) => {
      for (let i = 1; i < n; i++) {
        const t = i / n
        g.beginPath()
        g.moveTo(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
        g.lineTo(d.x + (c.x - d.x) * t, d.y + (c.y - d.y) * t)
        g.stroke()
      }
    }
    mesh(ft, nt, nl, fl, 10)
    mesh(ft, bft, bfl, fl, 5)
    mesh(fl, nl, bnl, bfl, 6)
    mesh(bft, bnt, bnl, bfl, 8)
    // frame: dark rim, white tube
    const tube = (a: { x: number; y: number }, b: { x: number; y: number }, w: number) => {
      g.strokeStyle = INK
      g.lineWidth = w + 2
      g.beginPath()
      g.moveTo(a.x, a.y)
      g.lineTo(b.x, b.y)
      g.stroke()
      g.strokeStyle = "#f6f3ea"
      g.lineWidth = w
      g.beginPath()
      g.moveTo(a.x, a.y)
      g.lineTo(b.x, b.y)
      g.stroke()
    }
    g.strokeStyle = "rgba(240,244,236,0.8)"
    g.lineWidth = 1
    for (const [a, b] of [[ft, bft], [nt, bnt], [bft, bnt], [bft, bfl], [bnt, bnl]] as const) {
      g.beginPath()
      g.moveTo(a.x, a.y)
      g.lineTo(b.x, b.y)
      g.stroke()
    }
    const w = Math.max(2.2, p.ppm * 0.16)
    tube(fl, ft, w * 0.85)
    tube(ft, nt, w)
    tube(nl, nt, w)
    scene.textures.addCanvas(key, cv)
  }
  return scene.add.image(x0, y0, key).setOrigin(0, 0).setDisplaySize(x1 - x0, y1 - y0)
}

/** Small shared textures: ball (4 roll frames), shadows and the selection arrow. */
export function buildProps(scene: Phaser.Scene, ballPx: number, rs: number): void {
  const key = `rb_props_${Math.round(ballPx * 10)}_${rs}`
  if (scene.textures.exists(key)) return
  const s = Math.ceil(ballPx * rs) + 4
  const cv = document.createElement("canvas")
  cv.width = s * 4 + 64 * rs + 40 * rs + 30 * rs
  cv.height = Math.max(s, 24 * rs, 30 * rs)
  const g = cv.getContext("2d")!
  for (let i = 0; i < 4; i++) {
    const cx = s * i + s / 2
    const cy = s / 2
    const r = (ballPx * rs) / 2
    g.fillStyle = INK
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#f9f3de"
    g.beginPath()
    g.arc(cx, cy, r * 0.8, 0, Math.PI * 2)
    g.fill()
    // patches turning with the roll
    g.fillStyle = "#263343"
    for (let k = 0; k < 3; k++) {
      const a = (i / 4) * (Math.PI * 2) / 3 + (k * Math.PI * 2) / 3
      g.beginPath()
      g.arc(cx + Math.cos(a) * r * 0.42, cy + Math.sin(a) * r * 0.42, r * 0.22, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = "rgba(255,255,255,0.7)"
    g.beginPath()
    g.arc(cx - r * 0.3, cy - r * 0.32, r * 0.18, 0, Math.PI * 2)
    g.fill()
  }
  // shadows: athlete (wide) and ball
  const ox = s * 4
  g.fillStyle = "rgba(24,39,40,0.38)"
  g.beginPath()
  g.ellipse(ox + 32 * rs, 12 * rs, 30 * rs, 9 * rs, 0, 0, Math.PI * 2)
  g.fill()
  const bx = ox + 64 * rs
  g.beginPath()
  g.ellipse(bx + 20 * rs, 12 * rs, 18 * rs, 7 * rs, 0, 0, Math.PI * 2)
  g.fill()
  // selection arrow (white body, tinted by the lane colour; dark rim stays dark)
  const ax = bx + 40 * rs
  g.fillStyle = INK
  g.beginPath()
  g.moveTo(ax + 1 * rs, 2 * rs)
  g.lineTo(ax + 29 * rs, 2 * rs)
  g.lineTo(ax + 15 * rs, 28 * rs)
  g.closePath()
  g.fill()
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.moveTo(ax + 5.5 * rs, 4.8 * rs)
  g.lineTo(ax + 24.5 * rs, 4.8 * rs)
  g.lineTo(ax + 15 * rs, 22.5 * rs)
  g.closePath()
  g.fill()
  const tex = scene.textures.addCanvas(key, cv)!
  for (let i = 0; i < 4; i++) tex.add(`ball${i}`, 0, s * i, 0, s, s)
  tex.add("shadow", 0, ox, 0, 64 * rs, 24 * rs)
  tex.add("bshadow", 0, bx, 0, 40 * rs, 24 * rs)
  tex.add("arrow", 0, ax, 0, 30 * rs, 30 * rs)
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR)
}

export const propsKey = (ballPx: number, rs: number): string => `rb_props_${Math.round(ballPx * 10)}_${rs}`
