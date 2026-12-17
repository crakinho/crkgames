import Phaser from "phaser"
import type { BodyType, HairStyle, Kit, PlayerData, TeamData } from "../../types/football"

/**
 * Reborn v0.7.0: cartoon athletes, drawn once with Canvas 2D while the match loads and kept as
 * textures (a body atlas per team, a small head per athlete). During the match the renderer only
 * picks frames: nothing about an athlete is redrawn per frame.
 *
 * A pose is a small skeleton (hip, lean, two legs, two arms, in radians) painted with thick ink
 * contours, caricature proportions (big head, expressive limbs, sturdy boots) and the team's kit. The
 * head is a separate sprite so the hair, skin and face of every athlete stay their own without
 * multiplying the body frames (bodies are shared by build and skin tone within a team).
 */

/** Height of a standing athlete in pose units (feet to the top of the head). */
export const ATHLETE_UNITS = 64
const INK = "#182733"

/** Body frames of the atlas, facing right. */
export const POSES = ["run0", "run1", "run2", "run3", "run4", "run5", "settleNear", "settleFar", "idle", "pass0", "pass1", "shoot0", "shoot1", "slide", "header", "dive", "celebrate", "trap", "ready", "fall", "skill", "lunge", "guard"] as const
export type PoseName = (typeof POSES)[number]

interface Limb {
  /** Upper segment angle from the vertical (down), positive = forward (to the right). */
  a: number
  /** Lower segment angle, same convention. */
  b: number
}
interface Foot {
  x: number
  lift: number
  /** Positive pitch lowers the toe. */
  pitch: number
}
interface Skeleton {
  /** Hip height above the feet line (units). */
  hip: number
  /** Hip forward shift (units). */
  hx: number
  /** Torso angle from the vertical (up), positive = leaning forward. */
  lean: number
  near: Limb
  far: Limb
  armNear: Limb
  armFar: Limb
  /** Extra head tilt (radians). */
  tilt: number
  feet?: [Foot, Foot]
}

// Touchdown, load, toe-off, then three swing poses. The two legs are half a cycle apart.
const STRIDE: readonly Foot[] = [
  { x: 10, lift: 0, pitch: -0.13 },
  { x: 0, lift: 0, pitch: 0 },
  { x: -10, lift: 0, pitch: 0.31 },
  { x: -12, lift: 4.8, pitch: 0.43 },
  { x: 0, lift: 9, pitch: 0.19 },
  { x: 12, lift: 4.3, pitch: -0.09 },
]
const STANCE: [Foot, Foot] = [{ x: 4, lift: 0, pitch: 0 }, { x: -4.5, lift: 0, pitch: 0 }]
const neutral = { a: 0, b: 0 }
const runArm = (a: number): Limb => ({ a, b: a + 1.13 })
const run = (i: number): Skeleton => {
  const swing = -0.68 * Math.cos(i * Math.PI / 3)
  return {
    hip: i % 3 === 1 ? 20.4 : 20.9, hx: 0, lean: 0.18,
    near: neutral, far: neutral, feet: [STRIDE[i], STRIDE[(i + 3) % 6]],
    armNear: runArm(swing), armFar: runArm(-swing), tilt: -0.06,
  }
}

const idle: Skeleton = {
  hip: 23.7, hx: 0, lean: 0.03, near: neutral, far: neutral, feet: STANCE,
  armNear: { a: 0.12, b: 0.45 }, armFar: { a: -0.1, b: 0.25 }, tilt: 0,
}
const settle = (nearSupports: boolean): Skeleton => ({
  ...idle, hip: 21.85, lean: 0.11, tilt: -0.025,
  feet: [
    nearSupports ? { x: 1, lift: 0, pitch: 0 } : { x: 5, lift: 2, pitch: 0.15 },
    nearSupports ? { x: -5, lift: 2, pitch: 0.15 } : { x: -1, lift: 0, pitch: 0 },
  ],
  armNear: { a: 0.04, b: 0.68 }, armFar: { a: -0.04, b: 0.57 },
})

const SK: Record<PoseName, Skeleton> = {
  run0: run(0),
  run1: run(1),
  run2: run(2),
  run3: run(3),
  run4: run(4),
  run5: run(5),
  settleNear: settle(true),
  settleFar: settle(false),
  idle,
  pass0: { hip: 22, hx: 0, lean: -0.02, near: { a: -0.75, b: -1.45 }, far: { a: 0.1, b: 0.02 }, armNear: { a: 0.9, b: 1.3 }, armFar: { a: -0.8, b: -0.4 }, tilt: 0.05 },
  pass1: { hip: 22, hx: 1, lean: -0.08, near: { a: 0.95, b: 0.85 }, far: { a: -0.05, b: -0.08 }, armNear: { a: -0.85, b: -0.5 }, armFar: { a: 1.2, b: 1.6 }, tilt: 0.1 },
  shoot0: { hip: 21.5, hx: -1, lean: 0.14, near: { a: -1.1, b: -2.0 }, far: { a: 0.18, b: 0.05 }, armNear: { a: 1.1, b: 1.5 }, armFar: { a: -1.2, b: -0.8 }, tilt: 0.1 },
  shoot1: { hip: 23.5, hx: 2, lean: -0.18, near: { a: 1.45, b: 1.5 }, far: { a: -0.12, b: -0.12 }, armNear: { a: -1.25, b: -0.9 }, armFar: { a: 1.6, b: 2.0 }, tilt: 0.12 },
  slide: { hip: 6, hx: 0, lean: -1.12, near: { a: 1.45, b: 1.55 }, far: { a: 0.75, b: -0.55 }, armNear: { a: -1.9, b: -1.7 }, armFar: { a: 2.4, b: 2.6 }, tilt: -0.35 },
  header: { hip: 33, hx: 0, lean: 0.32, near: { a: -0.25, b: -1.45 }, far: { a: 0.3, b: -0.9 }, armNear: { a: -1.1, b: -0.7 }, armFar: { a: 1.6, b: 1.9 }, tilt: 0.35 },
  dive: { hip: 14, hx: -8, lean: 1.38, near: { a: -1.35, b: -1.45 }, far: { a: -1.15, b: -1.25 }, armNear: { a: 1.85, b: 1.95 }, armFar: { a: 2.05, b: 2.1 }, tilt: 1.2 },
  celebrate: { hip: 25, hx: 0, lean: -0.08, near: { a: 0.35, b: -0.5 }, far: { a: -0.2, b: -0.6 }, armNear: { a: 2.75, b: 2.95 }, armFar: { a: -2.6, b: -2.9 }, tilt: -0.25 },
  trap: { hip: 22.5, hx: 0, lean: -0.04, near: { a: 0.7, b: -0.25 }, far: { a: 0.02, b: 0 }, armNear: { a: -0.75, b: -0.4 }, armFar: { a: 0.8, b: 1.1 }, tilt: 0.25 },
  ready: { hip: 17, hx: 0, lean: 0.38, near: { a: 0.75, b: -0.25 }, far: { a: 0.45, b: -0.4 }, armNear: { a: 1.05, b: 1.25 }, armFar: { a: 0.85, b: 1.15 }, tilt: -0.2 },
  fall: { hip: 5, hx: 4, lean: -1.5, near: { a: 1.2, b: 0.75 }, far: { a: 0.85, b: 1.25 }, armNear: { a: 2.6, b: 2.2 }, armFar: { a: -2.4, b: -2.0 }, tilt: -0.3 },
  skill: { hip: 22, hx: 0, lean: 0.12, near: { a: 0.55, b: 0.75 }, far: { a: -0.2, b: -0.25 }, armNear: { a: -1.0, b: -0.6 }, armFar: { a: 1.0, b: 1.3 }, tilt: 0.25 },
  lunge: { hip: 18, hx: 2, lean: 0.42, near: { a: 1.05, b: 0.5 }, far: { a: -0.65, b: -0.95 }, armNear: { a: 0.9, b: 1.2 }, armFar: { a: -0.6, b: -0.2 }, tilt: 0 },
  guard: { hip: 20.5, hx: 0, lean: 0.25, near: { a: 0.4, b: -0.2 }, far: { a: -0.2, b: -0.4 }, armNear: { a: 0.65, b: 0.95 }, armFar: { a: -0.45, b: -0.1 }, tilt: -0.1 },
}

/** Proportions per build (units): caricature with a slightly longer thigh and a big head. */
const BUILD: Record<BodyType, { thigh: number; shin: number; torso: number; upper: number; fore: number; w: number; chest: number }> = {
  normal: { thigh: 11.7, shin: 10.8, torso: 17, upper: 8.5, fore: 8.5, w: 4.4, chest: 13 },
  tall: { thigh: 13, shin: 12, torso: 18.5, upper: 9.2, fore: 9.2, w: 4.2, chest: 12.4 },
  stocky: { thigh: 10.4, shin: 9.6, torso: 16, upper: 8, fore: 8, w: 5.4, chest: 15.5 },
}

type P = [number, number]
interface Joints {
  hip: P
  neck: P
  knee: [P, P]
  ankle: [P, P]
  bootPitch: [number, number]
  shoulder: P
  elbow: [P, P]
  hand: [P, P]
  lean: number
  tilt: number
}

const down = (o: P, a: number, len: number): P => [o[0] + Math.sin(a) * len, o[1] + Math.cos(a) * len]

// Bounds of the flat sole in ankle-local coordinates, including the bottom of the outline.
const BOOT_HEEL = -2.9
const BOOT_TOE = 6.3
const BOOT_SOLE = 2.35

/** Joint positions of a pose (units, feet line at y = 0, x = 0 under the hip). */
function joints(sk: Skeleton, body: BodyType): Joints {
  const B = BUILD[body]
  const hip: P = [sk.hx, -sk.hip * ((B.thigh + B.shin) / 22.5)]
  const neck: P = [hip[0] + Math.sin(sk.lean) * B.torso, hip[1] - Math.cos(sk.lean) * B.torso]
  const shoulder: P = [hip[0] + Math.sin(sk.lean) * B.torso * 0.86, hip[1] - Math.cos(sk.lean) * B.torso * 0.86]
  const leg = (limb: Limb, foot?: Foot): { knee: P; ankle: P; pitch: number } => {
    if (!foot) {
      const knee = down(hip, limb.a, B.thigh)
      return { knee, ankle: down(knee, limb.b, B.shin), pitch: Math.max(-0.83, Math.min(0.88, -limb.b * 0.55)) }
    }
    // Plant the low end of the sole at the ground line. Only the swing leg has clearance.
    const end = foot.pitch > 0 ? BOOT_TOE : BOOT_HEEL
    const span = (B.thigh + B.shin) / 22.5
    const ankle: P = [foot.x * span, -foot.lift * span - BOOT_SOLE * Math.cos(foot.pitch) - end * Math.sin(foot.pitch)]
    const dx = ankle[0] - hip[0]
    const dy = ankle[1] - hip[1]
    const distance = Math.hypot(dx, dy)
    const along = (B.thigh ** 2 - B.shin ** 2 + distance ** 2) / (2 * distance)
    const bend = Math.sqrt(Math.max(0, B.thigh ** 2 - along ** 2))
    // Choose the forward knee solution, so the shin folds back under the thigh.
    const knee: P = [hip[0] + (dx * along + dy * bend) / distance, hip[1] + (dy * along - dx * bend) / distance]
    return { knee, ankle, pitch: foot.pitch }
  }
  const near = leg(sk.near, sk.feet?.[0])
  const far = leg(sk.far, sk.feet?.[1])
  const eN = down(shoulder, sk.armNear.a, B.upper)
  const eF = down(shoulder, sk.armFar.a, B.upper)
  return {
    hip,
    neck,
    shoulder,
    knee: [near.knee, far.knee],
    ankle: [near.ankle, far.ankle],
    bootPitch: [near.pitch, far.pitch],
    elbow: [eN, eF],
    hand: [down(eN, sk.armNear.b, B.fore), down(eF, sk.armFar.b, B.fore)],
    lean: sk.lean,
    tilt: sk.tilt,
  }
}

/** Where the head sits in a frame: centre (units, from the feet anchor) and rotation. */
export interface HeadAnchor {
  x: number
  y: number
  rot: number
}

const mixHex = (a: string, b: string, t: number): string => {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t)
  return "#" + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")
}

interface Paint {
  shirt: string
  shirtShade: string
  trim: string
  stripe?: string
  shorts: string
  shortsShade: string
  socks: string
  socksShade: string
  skin: string
  skinShade: string
  boot: string
  gloves?: string
}

function seg(g: CanvasRenderingContext2D, a: P, b: P, col: string, w: number): void {
  g.strokeStyle = col
  g.lineWidth = w
  g.beginPath()
  g.moveTo(a[0], a[1])
  g.lineTo(b[0], b[1])
  g.stroke()
}

/** A limb segment with ink contour: ink first (wider), then the colour. */
function limb(g: CanvasRenderingContext2D, a: P, b: P, col: string, w: number): void {
  seg(g, a, b, INK, w + 2.2)
  seg(g, a, b, col, w)
}

const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

function drawLeg(g: CanvasRenderingContext2D, j: Joints, i: 0 | 1, B: (typeof BUILD)[BodyType], p: Paint, far: boolean): void {
  const hip = j.hip
  const knee = j.knee[i]
  const ankle = j.ankle[i]
  const skin = far ? p.skinShade : p.skin
  const socks = far ? p.socksShade : p.socks
  const shorts = far ? p.shortsShade : p.shorts
  // ink contour of the whole leg, then thigh, shin, sock, shorts leg and boot
  seg(g, hip, knee, INK, B.w + 2.4)
  seg(g, knee, ankle, INK, B.w * 0.92 + 2.4)
  seg(g, hip, knee, skin, B.w)
  seg(g, knee, ankle, skin, B.w * 0.92)
  seg(g, lerp(knee, ankle, 0.38), ankle, socks, B.w * 0.89)
  seg(g, lerp(knee, ankle, 0.38), lerp(knee, ankle, 0.46), far ? mixHex(p.trim, "#1b2550", 0.25) : p.trim, B.w * 0.98)
  // shorts leg: a wide cuff over the top of the thigh
  limb(g, hip, lerp(hip, knee, 0.5), shorts, B.w + 3.2)
  // A low collar wraps the ankle. The instep slopes toward a rounded toe above a flat outsole.
  g.save()
  g.translate(ankle[0], ankle[1])
  g.rotate(j.bootPitch[i])
  g.beginPath()
  g.moveTo(-2.4, 1.25)
  g.lineTo(-2.3, -2.05)
  g.quadraticCurveTo(-0.4, -2.9, 1.55, -2.25)
  g.quadraticCurveTo(2.7, -1.2, 4.7, -0.85)
  g.quadraticCurveTo(5.75, -0.65, 5.75, 0.55)
  g.quadraticCurveTo(5.75, 1.55, 4.85, 1.8)
  g.lineTo(-1.9, 1.8)
  g.closePath()
  g.fillStyle = far ? "#2a3238" : p.boot
  g.fill()
  g.strokeStyle = INK
  g.lineWidth = 1.1
  g.stroke()
  seg(g, [-1.65, 1.25], [4.7, 1.25], far ? "#526066" : "#738089", 0.65)
  seg(g, [1.05, -1.05], [2.95, -0.45], far ? "#8d9290" : "#dedbc8", 0.72)
  g.restore()
}

function drawArm(g: CanvasRenderingContext2D, j: Joints, i: 0 | 1, B: (typeof BUILD)[BodyType], p: Paint, far: boolean): void {
  const sh = j.shoulder
  const el = j.elbow[i]
  const hand = j.hand[i]
  const skin = far ? p.skinShade : p.skin
  const w = B.w * 0.82
  seg(g, sh, el, INK, w + 2.2)
  seg(g, el, hand, INK, w * 0.9 + 2.2)
  seg(g, sh, el, skin, w)
  seg(g, el, hand, skin, w * 0.9)
  // sleeve
  limb(g, sh, lerp(sh, el, 0.55), far ? p.shirtShade : p.shirt, w + 2.4)
  seg(g, lerp(sh, el, 0.5), lerp(sh, el, 0.58), p.trim, w + 2.4)
  // hand (gloves for the keeper)
  g.fillStyle = INK
  g.beginPath()
  g.arc(hand[0], hand[1], p.gloves ? 3 : 2.4, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = p.gloves ?? skin
  g.beginPath()
  g.arc(hand[0], hand[1], p.gloves ? 2 : 1.4, 0, Math.PI * 2)
  g.fill()
}

function drawTorso(g: CanvasRenderingContext2D, j: Joints, B: (typeof BUILD)[BodyType], p: Paint): void {
  const ux = Math.sin(j.lean)
  const uy = -Math.cos(j.lean)
  // across (perpendicular), the chest wider than the waist
  const px = -uy
  const py = ux
  const hw = B.chest / 2
  const ww = hw * 0.82
  const h = j.hip
  const n = j.neck
  const pts: P[] = [
    [h[0] - px * ww, h[1] - py * ww],
    [h[0] + px * ww, h[1] + py * ww],
    [n[0] + px * hw * 0.9 - ux * 1.5, n[1] + py * hw * 0.9 - uy * 1.5],
    [n[0] + px * hw * 0.55, n[1] + py * hw * 0.55],
    [n[0] - px * hw * 0.55, n[1] - py * hw * 0.55],
    [n[0] - px * hw * 0.95 - ux * 1.5, n[1] - py * hw * 0.95 - uy * 1.5],
  ]
  const path = () => {
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
  }
  path()
  g.fillStyle = p.shirt
  g.fill()
  // shade on the back half, stripes inside the shirt
  g.save()
  path()
  g.clip()
  g.fillStyle = p.shirtShade
  g.beginPath()
  g.moveTo(h[0] - px * ww, h[1] - py * ww)
  g.lineTo(n[0] - px * hw * 1.2, n[1] - py * hw * 1.2)
  g.lineTo(n[0] - px * hw * 0.2, n[1] - py * hw * 0.2)
  g.lineTo(h[0] - px * ww * 0.25, h[1] - py * ww * 0.25)
  g.closePath()
  g.fill()
  if (p.stripe) {
    g.strokeStyle = p.stripe
    g.lineWidth = 2.2
    for (const k of [-0.5, 0.05, 0.6]) {
      g.beginPath()
      g.moveTo(h[0] + px * ww * k, h[1] + py * ww * k)
      g.lineTo(n[0] + px * hw * k, n[1] + py * hw * k)
      g.stroke()
    }
  }
  g.restore()
  path()
  g.strokeStyle = INK
  g.lineWidth = 1.7
  g.lineJoin = "round"
  g.stroke()
  // collar
  seg(g, [n[0] - px * hw * 0.5, n[1] - py * hw * 0.5], [n[0] + px * hw * 0.5, n[1] + py * hw * 0.5], p.trim, 2)
  // shorts block over the hips
  const sh: P[] = [
    [h[0] - px * (ww + 1) + ux * 1.5, h[1] - py * (ww + 1) + uy * 1.5],
    [h[0] + px * (ww + 1) + ux * 1.5, h[1] + py * (ww + 1) + uy * 1.5],
    [h[0] + px * (ww + 1.2) - ux * 4.5, h[1] + py * (ww + 1.2) - uy * 4.5],
    [h[0] - px * (ww + 1.2) - ux * 4.5, h[1] - py * (ww + 1.2) - uy * 4.5],
  ]
  g.beginPath()
  sh.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
  g.fillStyle = p.shorts
  g.fill()
  g.strokeStyle = INK
  g.lineWidth = 1.5
  g.stroke()
}

/** Paints one body pose with its feet anchor at (0, 0) of the current transform. */
function paintBody(g: CanvasRenderingContext2D, pose: PoseName, body: BodyType, p: Paint): Joints {
  const j = joints(SK[pose], body)
  const B = BUILD[body]
  g.lineCap = "round"
  g.lineJoin = "round"
  drawArm(g, j, 1, B, p, true)
  drawLeg(g, j, 1, B, p, true)
  drawTorso(g, j, B, p)
  drawLeg(g, j, 0, B, p, false)
  // neck stub (the head sprite covers it)
  limb(g, j.neck, [j.neck[0] + Math.sin(j.lean) * 2.5, j.neck[1] - Math.cos(j.lean) * 2.5], p.skin, 3.6)
  drawArm(g, j, 0, B, p, false)
  return j
}

/** Bounding box of a pose (units), with room for the contour. */
function boundsOf(j: Joints): { x0: number; y0: number; x1: number; y1: number } {
  const pts: P[] = [j.hip, j.neck, j.shoulder, ...j.knee, ...j.ankle, ...j.elbow, ...j.hand]
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  return { x0: x0 - 9, y0: y0 - 6, x1: x1 + 9, y1: Math.max(y1, 0) + 5 }
}

// ------------------------------------------------------------------------------------------ heads
function paintHead(g: CanvasRenderingContext2D, hair: HairStyle, skin: string, hairColor: string, shout: boolean): void {
  const R = 8.4
  const skinShade = mixHex(skin, "#6b2f24", 0.25)
  const hairShade = mixHex(hairColor, "#000000", 0.25)
  g.lineJoin = "round"
  g.lineCap = "round"
  // hair mass behind the head (afro, long)
  if (hair === "afro") {
    g.fillStyle = INK
    g.beginPath()
    g.arc(-1.5, -2.5, R + 4.6, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = hairColor
    g.beginPath()
    g.arc(-1.5, -2.5, R + 3.2, 0, Math.PI * 2)
    g.fill()
  }
  if (hair === "long") {
    g.fillStyle = INK
    g.beginPath()
    g.ellipse(-4, 2.5, 6.2, 10.5, 0.15, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = hairColor
    g.beginPath()
    g.ellipse(-4, 2.5, 4.8, 9.2, 0.15, 0, Math.PI * 2)
    g.fill()
  }
  // face: big round head, a jaw a little forward
  g.fillStyle = INK
  g.beginPath()
  g.ellipse(0.6, 0, R + 1.3, R + 1.5, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = skin
  g.beginPath()
  g.ellipse(0.6, 0, R, R + 0.2, 0, 0, Math.PI * 2)
  g.fill()
  // cheek shade at the back, ear
  g.fillStyle = skinShade
  g.beginPath()
  g.ellipse(-3.4, 1.5, 3.2, 5, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = skin
  g.strokeStyle = INK
  g.lineWidth = 1.1
  g.beginPath()
  g.ellipse(-2.2, 0.8, 2.1, 2.6, 0, 0, Math.PI * 2)
  g.fill()
  g.stroke()
  // nose: a round caricature bump past the profile
  g.fillStyle = skin
  g.beginPath()
  g.ellipse(R + 0.7, 1.2, 2.4, 2, 0, 0, Math.PI * 2)
  g.fill()
  g.stroke()
  // The gaze stays forward in both cached expressions. The upper lid carries the emotion.
  const lidY = shout ? -3.15 : -3.85
  g.beginPath()
  g.moveTo(2.1, -1.55)
  g.bezierCurveTo(3.1, lidY - 0.7, 5.6, lidY - 0.45, 7.35, -2.1)
  g.bezierCurveTo(7.35, 0.2, 5.7, 1.25, 4.45, 1.05)
  g.quadraticCurveTo(2.75, 0.75, 2.1, -1.55)
  g.closePath()
  g.fillStyle = "#fbf6e8"
  g.fill()

  g.save()
  g.clip()
  g.fillStyle = INK
  g.beginPath()
  g.ellipse(5.65, -1.05, 1.28, shout ? 1.3 : 1.65, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.arc(5.95, -1.77, 0.48, 0, Math.PI * 2)
  g.fill()
  g.restore()

  g.strokeStyle = mixHex(INK, skinShade, 0.35)
  g.lineWidth = 0.72
  g.beginPath()
  g.moveTo(2.85, -2.65)
  g.quadraticCurveTo(4.8, lidY - 1.15, 6.65, -2.75)
  g.stroke()
  g.strokeStyle = mixHex(INK, hairShade, 0.3)
  g.lineWidth = 1.05
  g.beginPath()
  g.moveTo(2.0, shout ? -5.6 : -4.65)
  g.quadraticCurveTo(4.15, shout ? -5.35 : -6.15, 7.25, shout ? -3.85 : -4.85)
  g.stroke()
  // mouth (open when shouting / celebrating)
  if (shout) {
    g.fillStyle = "#5b1d1d"
    g.beginPath()
    g.ellipse(6.2, 5, 2, 2.4, 0, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  } else {
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(4.4, 5.2)
    g.quadraticCurveTo(6, 5.9, 7.4, 4.8)
    g.stroke()
  }
  // hair on top
  const cap = (extra: number, front: number) => {
    g.fillStyle = hairColor
    g.strokeStyle = INK
    g.lineWidth = 1.3
    g.beginPath()
    g.moveTo(-R - 0.6, 1.5)
    g.quadraticCurveTo(-R - 1.5, -R - extra, 0, -R - 1.2 - extra)
    g.quadraticCurveTo(front + 2, -R - extra * 0.6, front + 3.2, -R + 3)
    g.quadraticCurveTo(1, -R + 1.4, -2, -2)
    g.quadraticCurveTo(-4.5, 0, -R - 0.6, 1.5)
    g.closePath()
    g.fill()
    g.stroke()
  }
  switch (hair) {
    case "buzz":
      g.fillStyle = hairShade
      g.beginPath()
      g.moveTo(-R - 0.4, 0)
      g.quadraticCurveTo(-R, -R - 0.8, 1, -R - 0.9)
      g.quadraticCurveTo(4, -R - 0.4, 5, -R + 1.5)
      g.quadraticCurveTo(0, -R + 1.2, -3, -2)
      g.closePath()
      g.fill()
      break
    case "topete":
      cap(1.5, 3)
      g.fillStyle = hairColor
      g.beginPath()
      g.moveTo(-1, -R - 1)
      g.quadraticCurveTo(5, -R - 8.5, 10.5, -R - 3)
      g.quadraticCurveTo(7, -R - 1, 4, -R + 1.5)
      g.closePath()
      g.fill()
      g.stroke()
      break
    case "curly":
      cap(1, 1)
      g.fillStyle = hairColor
      for (const [x, y] of [[-6, -6], [-2.5, -9], [1.5, -9.6], [5, -8], [-8, -2]] as P[]) {
        g.beginPath()
        g.arc(x, y, 2.8, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }
      break
    case "afro":
      break
    case "bigode":
      cap(0.6, 1)
      g.fillStyle = hairColor
      g.beginPath()
      g.ellipse(6.4, 3.6, 3.2, 1.4, 0.15, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      break
    case "long":
      cap(1.2, 2.5)
      break
    default:
      cap(1, 2)
  }
}

// ------------------------------------------------------------------------------------- the atlas
const hexS = (n: number | string): string => (typeof n === "string" ? n : "#" + n.toString(16).padStart(6, "0"))

/** Kit painted on a team's athletes (the arcade kit when the team has one, as the old renderer). */
export function kitOf(team: TeamData, keeper: boolean): Kit {
  return team.arcade ? (keeper ? team.arcade.keeperKit : team.arcade.kit) : keeper ? team.keeperKit : team.kit
}

export interface AthleteArt {
  /** Body texture and frame name of a pose for this athlete. */
  bodyKey: string
  bodyFrame: (pose: PoseName) => string
  headKey: string
  /** Head centre of each pose (units, from the feet anchor, facing right). */
  head: Record<PoseName, HeadAnchor>
  /** Units → logical px at scale 1 (athletePx / ATHLETE_UNITS). */
  unit: number
}

/** Textures of the last built match, destroyed when the next one needs other ones (memory stays flat). */
let lastKeys: string[] = []

/**
 * Builds (or reuses) the body atlas of a team and the heads of its athletes, at `athletePx`
 * logical pixels tall and the current render scale. Returns the art of each athlete by slot.
 */
export function buildTeamArt(scene: Phaser.Scene, team: TeamData, side: 0 | 1, athletePx: number, rs: number, keepKeys: Set<string>): AthleteArt[] {
  const unit = athletePx / ATHLETE_UNITS
  const dev = unit * rs
  const tag = `${team.id}${team.kitVariant ? "_" + team.kitVariant : ""}_${side}_${Math.round(dev * 100)}`
  const bodyKey = `rb_body_${tag}`
  const headKey = `rb_head_${tag}`
  keepKeys.add(bodyKey)
  keepKeys.add(headKey)
  const combos = new Map<string, { body: BodyType; skin: string; keeper: boolean }>()
  const comboOf = (p: PlayerData, keeper: boolean) => `${keeper ? "gk" : "pl"}_${p.appearance.body}_${p.appearance.skin}`
  team.players.forEach((p, slot) => {
    const keeper = p.role === "GK" || slot === 0
    combos.set(comboOf(p, keeper), { body: p.appearance.body, skin: p.appearance.skin, keeper })
  })
  // head anchors do not depend on kit or skin (only on the build: the renderer reads them per build)
  const headsByBody = {} as Record<BodyType, Record<PoseName, HeadAnchor>>
  for (const b of ["normal", "tall", "stocky"] as BodyType[]) {
    headsByBody[b] = {} as Record<PoseName, HeadAnchor>
    for (const pose of POSES) {
      const j = joints(SK[pose], b)
      const ux = Math.sin(j.lean)
      const uy = -Math.cos(j.lean)
      headsByBody[b][pose] = { x: j.neck[0] + ux * 8.6, y: j.neck[1] + uy * 8.6, rot: j.lean * 0.55 + j.tilt }
    }
  }
  if (!scene.textures.exists(bodyKey)) {
    // shelf-pack every (combo, pose) frame
    const list: { name: string; combo: { body: BodyType; skin: string; keeper: boolean }; pose: PoseName; b: ReturnType<typeof boundsOf> }[] = []
    for (const [ck, combo] of combos) for (const pose of POSES) list.push({ name: `${ck}|${pose}`, combo, pose, b: boundsOf(joints(SK[pose], combo.body)) })
    const maxW = 2048
    let x = 0
    let y = 0
    let rowH = 0
    const place: { x: number; y: number; w: number; h: number }[] = []
    for (const f of list) {
      const w = Math.ceil((f.b.x1 - f.b.x0) * dev) + 2
      const h = Math.ceil((f.b.y1 - f.b.y0) * dev) + 2
      if (x + w > maxW) {
        x = 0
        y += rowH
        rowH = 0
      }
      place.push({ x, y, w, h })
      x += w
      rowH = Math.max(rowH, h)
    }
    const canvas = document.createElement("canvas")
    canvas.width = maxW
    canvas.height = y + rowH
    const g = canvas.getContext("2d")!
    list.forEach((f, i) => {
      const k = kitOf(team, f.combo.keeper)
      const skin = f.combo.skin
      const paint: Paint = {
        shirt: hexS(k.shirt),
        shirtShade: mixHex(hexS(k.shirtShade), "#1b2550", 0.12),
        trim: hexS(k.trim),
        stripe: k.stripe ? hexS(k.stripe) : undefined,
        shorts: hexS(k.shorts),
        shortsShade: mixHex(hexS(k.shortsShade), "#1b2550", 0.15),
        socks: hexS(k.socks),
        socksShade: mixHex(hexS(k.socksShade), "#1b2550", 0.15),
        skin,
        skinShade: mixHex(skin, "#5b2a22", 0.28),
        boot: "#22252b",
        gloves: f.combo.keeper ? hexS(k.gloves ?? "#f2f2f2") : undefined,
      }
      const pl = place[i]
      g.save()
      g.translate(pl.x + 1 - f.b.x0 * dev, pl.y + 1 - f.b.y0 * dev)
      g.scale(dev, dev)
      paintBody(g, f.pose, f.combo.body, paint)
      g.restore()
    })
    const tex = scene.textures.addCanvas(bodyKey, canvas)!
    list.forEach((f, i) => {
      const pl = place[i]
      const fr = tex.add(f.name, 0, pl.x, pl.y, pl.w, pl.h)!
      fr.customPivot = true
      fr.pivotX = (1 - f.b.x0 * dev) / pl.w
      fr.pivotY = (1 - f.b.y0 * dev) / pl.h
    })
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR)
  }
  if (!scene.textures.exists(headKey)) {
    const cell = Math.ceil(36 * dev)
    const canvas = document.createElement("canvas")
    canvas.width = cell * 2
    canvas.height = cell * team.players.length
    const g = canvas.getContext("2d")!
    team.players.forEach((p, slot) => {
      for (const shout of [0, 1]) {
        g.save()
        g.translate(cell * shout + cell / 2, cell * slot + cell / 2)
        g.scale(dev, dev)
        paintHead(g, p.appearance.hair, p.appearance.skin, p.appearance.hairColor, !!shout)
        g.restore()
      }
    })
    const tex = scene.textures.addCanvas(headKey, canvas)!
    team.players.forEach((_, slot) => {
      for (const shout of [0, 1]) tex.add(`h${slot}_${shout}`, 0, cell * shout, cell * slot, cell, cell)
    })
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR)
  }
  return team.players.map((p, slot) => {
    const keeper = p.role === "GK" || slot === 0
    const ck = comboOf(p, keeper)
    return { bodyKey, bodyFrame: (pose: PoseName) => `${ck}|${pose}`, headKey, head: headsByBody[p.appearance.body], unit }
  })
}

/** Frees the athlete textures of an earlier match that this one does not use. */
export function releaseUnusedArt(scene: Phaser.Scene, keep: Set<string>): void {
  for (const k of lastKeys) if (!keep.has(k) && scene.textures.exists(k)) scene.textures.remove(k)
  lastKeys = [...keep]
}
