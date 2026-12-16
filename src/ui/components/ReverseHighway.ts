import { RS, viewH } from "../../app/RenderScale"
import Phaser from "phaser"
import { BEAT_MS, MUSIC } from "../../config/music.config"
import { REVERSE } from "../../config/reverse.config"
import type { RhythmEngine } from "../../rhythm/RhythmEngine"
import { JUDGEMENT_LABEL, isSuccess, type ActionId, type Judgement, type Lane, type RhythmCommand } from "../../types/commands"
import type { ReverseTrack } from "../layout/HudLayout"
import { THEME } from "../theme/Theme"
import { TOKENS } from "../theme/tokens"
import { fillOval, fillTrap } from "../draw/Shapes"
import { HitParticles } from "./HitParticles"
import { ensureNoteTextures } from "../draw/NoteTextures"
import { FONT } from "../theme/Typography"
import { keepNativeText } from "../theme/TextLayer"
import { BakedGraphics } from "../draw/BakedGraphics"

interface Note {
  img: Phaser.GameObjects.Image
  /** chord: pill on the second column. */
  img2: Phaser.GameObjects.Image
  /** Short label for special notes (hold / chord). */
  label: Phaser.GameObjects.BitmapText
  /** Column symbol (diamond, square, circle, plus) and soft glow, per pill. */
  sym: Phaser.GameObjects.Image
  sym2: Phaser.GameObjects.Image
  glow: Phaser.GameObjects.Image
  glow2: Phaser.GameObjects.Image
  /** Special note: gold outline and star. */
  ring: Phaser.GameObjects.Image
  star: Phaser.GameObjects.Image
  /** 0.11 P2: defensive note that can win the ball back (pixel ball on its corner). */
  ball: Phaser.GameObjects.Image
  endAt: number
}

/** 2x-detail art is shown at half scale. */
const ART = REVERSE.artScale
const NAVY = 0x0d1430

const P = REVERSE.highway.perspective

/** Double chevron of the beat (reference size: r = 1, so w = 5 and the second one 4 px lower). */
const CHEV = { w: 5, dy: 4, drop: 0.7, pad: 1.5, line: 1.5 }

/**
 * v0.7.0: the rising beat chevrons as one small texture (white, tinted per lane) instead of 64
 * Graphics lines re-processed on every frame. Same shape, colour and alpha as before.
 */
function chevronTexture(scene: Phaser.Scene): string {
  const key = `rchev_${RS}`
  if (scene.textures.exists(key)) return key
  const R = RS * 3
  const W = CHEV.w * 2 + CHEV.pad * 2
  const H = CHEV.dy + CHEV.w * CHEV.drop + CHEV.pad * 2
  const cv = document.createElement("canvas")
  cv.width = Math.ceil(W * R)
  cv.height = Math.ceil(H * R)
  const g = cv.getContext("2d")!
  g.scale(R, R)
  g.strokeStyle = "#ffffff"
  g.lineWidth = CHEV.line
  const cx = CHEV.pad + CHEV.w
  for (const dy of [0, CHEV.dy]) {
    const y = CHEV.pad + dy
    g.beginPath()
    g.moveTo(cx - CHEV.w, y + CHEV.w * CHEV.drop)
    g.lineTo(cx, y)
    g.lineTo(cx + CHEV.w, y + CHEV.w * CHEV.drop)
    g.stroke()
  }
  scene.textures.addCanvas(key, cv)!.setFilter(Phaser.Textures.FilterMode.LINEAR)
  return key
}
/** Time-linear progress u (0 = born at the buttons, 1 = at the receivers) → screen fraction. Fast low, slow high. */
export const rise = (u: number): number => (u * (1 + P)) / (1 + P * u)
/** Screen fraction → time progress (inverse of `rise`). */
const riseInv = (f: number): number => f / (1 + P - P * f)

/**
 * Reverse Rhythm Highway: notes are born automatically next to the four buttons and rise
 * toward receivers placed in the middle of the screen, close to the play. The highway is a
 * translucent overlay fixed in screen space (the camera frames the football around it).
 * A note's head crosses the receiver line exactly at its ideal time; the bands on the
 * receivers are the real timing windows.
 */
export class ReverseHighway {
  private bg: Phaser.GameObjects.Graphics
  private bgBaked: BakedGraphics
  private fx: Phaser.GameObjects.Graphics
  /** Beat chevrons (pooled images, see chevronTexture). */
  private chevs: Phaser.GameObjects.Image[] = []
  private chevKey = ""
  private rings: Phaser.GameObjects.Image[] = []
  private readonly seen = new Set<number>()
  private readonly soonest = new Array<RhythmCommand | undefined>(4)
  private readonly links: RhythmCommand[] = []
  private readonly previous = new Map<number, { x: number; y: number }>()
  private notes = new Map<number, Note>()
  private pool: Note[] = []
  private popup: Phaser.GameObjects.BitmapText
  private popupShadow: Phaser.GameObjects.BitmapText
  private popupOutline: Phaser.GameObjects.BitmapText[] = []
  private tag: Phaser.GameObjects.BitmapText
  /** CEDO / TARDE under the judgement, so the player knows which way to correct. */
  private timing: Phaser.GameObjects.BitmapText
  /** Dark fade over the lower field: the eye stays on the play and the buttons. */
  private shade: Phaser.GameObjects.Graphics
  private popupAt = -1e9
  private pulse: { color: number; at: number }[] = [0, 1, 2, 3].map(() => ({ color: THEME.white as number, at: -1e9 }))
  /** Pixel particles, rings and crosses at the targets (one signature per result). */
  private readonly hits = new HitParticles()
  /** ERRO: the target shakes briefly. */
  private shakeAt = [-1e9, -1e9, -1e9, -1e9]
  private lastReal = 0
  private reduced = false
  private press = [-1e9, -1e9, -1e9, -1e9]
  /** Columns kept down (holds): their targets stay lit. */
  private held = [false, false, false, false]
  private t!: ReverseTrack
  private danger = false
  private alpha = 1
  /** 1 on the beat, fading over the first part of it (0 with reduced motion). */
  private beatK = 0
  private lastBeat = -1
  grid = false
  /** Rhythm Playbook: a thin line and the phrase name rising with the phrase's first beat. */
  private marks: { at: number; text: Phaser.GameObjects.BitmapText }[] = []

  constructor(private readonly scene: Phaser.Scene, private readonly rhythm: RhythmEngine) {
    ensureNoteTextures(scene)
    this.shade = scene.add.graphics().setDepth(3)
    this.bgBaked = new BakedGraphics(scene, 4)
    this.bg = this.bgBaked.g
    this.timing = scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0.5, 0).setDepth(50).setVisible(false)
    this.fx = scene.add.graphics().setDepth(19)
    this.chevKey = chevronTexture(scene)
    for (let i = 0; i < 4; i++) this.rings.push(scene.add.image(0, 0, "uirev", `rtarget_${i}`).setDepth(19.4))
    this.popupShadow = scene.add.bitmapText(0, 0, FONT.display, "", 22).setOrigin(0.5, 1).setDepth(49).setTint(NAVY).setVisible(false)
    for (let i = 0; i < 4; i++) this.popupOutline.push(scene.add.bitmapText(0, 0, FONT.display, "", 22).setOrigin(0.5, 1).setDepth(49).setTint(NAVY).setVisible(false))
    this.popup = scene.add.bitmapText(0, 0, FONT.display, "", 22).setOrigin(0.5, 1).setDepth(50).setVisible(false)
    this.tag = scene.add.bitmapText(0, 0, FONT.label, "", 11).setOrigin(1, 0.5).setDepth(22)
    keepNativeText(this.timing, this.popupShadow, this.popup, ...this.popupOutline)
  }

  /** Point on a column at screen fraction f (0 = bottom, 1 = receivers). */
  private at(f: number, col: number): { x: number; y: number; r: number } {
    const t = this.t
    const half = t.bottomHalf + (t.hitHalf - t.bottomHalf) * f
    const r = half / t.bottomHalf
    const c = t.cx - t.bottomHalf + ((t.bottomHalf * 2) / 4) * (col + 0.5)
    return { x: t.cx + (c - t.cx) * r, y: t.bottomY - (t.bottomY - t.hitY) * f, r }
  }

  /** Lane i as a quad between screen fractions f0 (low) and f1 (high), inset by `pad` px. */
  private laneQuad(i: number, f0: number, f1: number, pad = 0): Phaser.Math.Vector2[] {
    const t = this.t
    const side = (f: number, k: number) => {
      const half = t.bottomHalf + (t.hitHalf - t.bottomHalf) * f
      return { x: t.cx - half + ((half * 2) / 4) * k, y: t.bottomY - (t.bottomY - t.hitY) * f }
    }
    const a = side(f0, i), b = side(f0, i + 1), c = side(f1, i + 1), d = side(f1, i)
    return [
      { x: a.x + pad, y: a.y },
      { x: b.x - pad, y: b.y },
      { x: c.x - pad, y: c.y },
      { x: d.x + pad, y: d.y },
    ] as unknown as Phaser.Math.Vector2[]
  }

  layout(t: ReverseTrack): void {
    this.t = t
    const sh = this.shade
    const X0 = t.x0 ?? 0
    const W = (t.x1 ?? t.cx * 2) - X0
    const top = t.hitY + 6
    const H = viewH(this.scene)
    sh.clear()
    if (t.x0 !== undefined) {
      // landscape column: a navy panel behind the whole column, lighter above the receivers
      sh.fillGradientStyle(NAVY, NAVY, NAVY, NAVY, 0.9, 0.9, 0.94, 0.94).fillRect(X0, 0, W, top)
      sh.lineStyle(2, 0x22336b, 0.9).lineBetween(X0 + 1, 0, X0 + 1, H)
    }
    // the field fades out quickly under the targets: the eye stays on the play and the notes
    const m1 = top + (t.bottomY - top) * 0.22
    const m2 = top + (t.bottomY - top) * 0.55
    const a0 = t.x0 !== undefined ? 0.94 : 0
    const a1 = t.x0 !== undefined ? 0.95 : 0.78
    sh.fillGradientStyle(NAVY, NAVY, NAVY, NAVY, a0, a0, a1, a1).fillRect(X0, top, W, m1 - top)
    sh.fillGradientStyle(NAVY, NAVY, NAVY, NAVY, a1, a1, 0.97, 0.97).fillRect(X0, m1, W, m2 - m1)
    sh.fillStyle(NAVY, 0.97).fillRect(X0, m2, W, Math.max(0, H - m2))
    const g = this.bg
    g.clear()
    // neon lanes: a faint wash of the lane color (stronger near the buttons) and two glowing
    // edge lines per lane, so neighbouring lanes read as separate colored rails
    for (let i = 0; i < 4; i++) {
      const c = REVERSE.lanes[i]
      const q = this.laneQuad(i, 0, 1, 1.5) as unknown as { x: number; y: number }[]
      const A = REVERSE.highway.laneAlpha
      g.fillGradientStyle(c, c, c, c, A * 0.35, A * 0.35, A, A)
      g.fillTriangle(q[3].x, q[3].y, q[2].x, q[2].y, q[1].x, q[1].y)
      g.fillTriangle(q[3].x, q[3].y, q[1].x, q[1].y, q[0].x, q[0].y)
      for (const [a, b] of [[q[0], q[3]], [q[1], q[2]]]) {
        g.lineStyle(3, c, 0.14).lineBetween(a.x, a.y, b.x, b.y)
        g.lineStyle(1, REVERSE.laneLight[i], 0.7).lineBetween(a.x, a.y, b.x, b.y)
      }
    }
    // static lanes: baked once per layout (they used to be re-processed on every frame)
    const half = Math.max(t.bottomHalf, t.hitHalf) + 6
    this.bgBaked.bake(t.cx - half, t.hitY - 6, half * 2, t.bottomY - t.hitY + 12)
    // the context label stays near the top, away from the play
    this.tag.setPosition((t.x1 ?? t.cx * 2) - 6, 50)
  }

  /** A phrase starts at match time atMs: its name rides up the track on that beat. */
  phrase(name: string, atMs: number): void {
    const free = this.marks.find((m) => !m.text.visible)
    const text = free?.text ?? this.scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0, 1).setDepth(18)
    // the phrase name rises with the notes every frame: never in the screen text layer
    keepNativeText(text)
    text.setText(name).setVisible(false)
    if (free) free.at = atMs
    else this.marks.push({ at: atMs, text })
  }

  private drawMarks(nowMs: number, lead: number): void {
    const g = this.fx
    const t = this.t
    for (const m of this.marks) {
      const tt = (m.at - nowMs) / lead
      if (tt < -0.02 || tt > 1) {
        if (tt < -0.02) m.text.setVisible(false)
        continue
      }
      const f = rise(1 - tt)
      // fades out before the receivers: the targets stay clean
      const a = Math.min(1, (1 - f) / 0.25) * Math.min(1, f / 0.08) * this.alpha
      const half = t.bottomHalf + (t.hitHalf - t.bottomHalf) * f
      const y = t.bottomY - (t.bottomY - t.hitY) * f
      g.lineStyle(1, THEME.white, 0.28 * a).lineBetween(t.cx - half + 2, y, t.cx + half - 2, y)
      const r = half / t.bottomHalf
      m.text.setVisible(a > 0.05).setAlpha(0.75 * a).setScale(Math.max(0.7, Math.min(1, r))).setPosition(t.cx - half + 4, y - 2)
    }
  }

  /** 0.10: a phrase was played clean: its name flashes gold just above the receivers. */
  seal(name: string, mastered: boolean): void {
    const t = this.t
    const txt = (this.sealText ??= this.scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0.5, 1).setDepth(18.5))
    keepNativeText(txt)
    this.scene.tweens.killTweensOf(txt)
    txt.setText(mastered ? `DOMINADA: ${name}` : name).setTint(THEME.yellow).setPosition(t.cx, t.hitY - t.hitHalf * 0.22).setAlpha(1).setScale(mastered ? 1.25 : 1).setVisible(true)
    this.scene.tweens.add({ targets: txt, alpha: 0, y: txt.y - 8, delay: mastered ? 1100 : 380, duration: 420, onComplete: () => txt.setVisible(false) })
  }
  private sealText?: Phaser.GameObjects.BitmapText

  setActions(_actions: readonly ActionId[]): void {
    // notes carry only the lane color; the buttons show the meaning
  }

  setTag(text: string, color: number, danger: boolean): void {
    if (this.tag.text !== text) this.tag.setText(text)
    this.tag.setTint(color)
    this.danger = danger
  }

  onPress(lane: Lane, now: number): void {
    this.press[lane] = now
    this.held[lane] = true
  }

  onRelease(lane: Lane): void {
    this.held[lane] = false
  }

  judge(j: Judgement, now: number, c?: RhythmCommand): void {
    const label = JUDGEMENT_LABEL[j]
    this.popup.setText(label).setTint(THEME.judgement[j]).setVisible(true)
    this.popupShadow.setText(label).setVisible(true)
    const d = c?.deltaMs ?? 0
    const show = c && (j === "great" || j === "good" || j === "miss") && Math.abs(d) > 1
    this.timing.setText(show ? (d < 0 ? "CEDO" : "TARDE") : "").setTint(d < 0 ? 0x7ab6ff : 0xffb15c).setVisible(!!show)
    for (const o of this.popupOutline) o.setText(label).setVisible(true)
    this.popupAt = now
    if (c) {
      this.pulse[c.lane] = { color: THEME.judgement[j], at: now }
      const p = this.at(1, c.lane)
      const r = ((this.t.hitHalf * 2) / 4) * 0.47
      const kind = j === "perfect" || j === "great" || j === "good" ? j : j === "miss" ? "miss" : "error"
      // a hold's head starts the hold: its completion has its own effect (onHoldEnded)
      this.hits.spawn(kind, now, p.x, this.t.hitY, r, REVERSE.lanes[c.lane], REVERSE.laneLight[c.lane], p.x, this.reduced)
      if (c.special && (kind === "perfect" || kind === "great" || kind === "good")) this.hits.spawn("special", now, p.x, this.t.hitY, r, 0xffc61f, 0xfff2a0, p.x, this.reduced)
      if (c.kind === "chord" && c.lane2 !== undefined && (kind === "perfect" || kind === "great" || kind === "good")) {
        const p2 = this.at(1, c.lane2)
        this.hits.spawn(kind, now, p2.x, this.t.hitY, r, REVERSE.lanes[c.lane2], REVERSE.laneLight[c.lane2], p2.x, this.reduced)
        this.hits.spawn("chord", now, p.x, this.t.hitY, r, 0xffffff, 0xffffff, p2.x, this.reduced)
      }
      if (kind === "error") {
        this.shakeAt[c.lane] = now
        if (c.kind === "chord" && c.lane2 !== undefined) this.shakeAt[c.lane2] = now
      }
    }
  }

  /** A hold finished: sparks up the tail when kept to the end, a dull puff when released early. */
  onHoldEnded(c: RhythmCommand, result: string, now: number): void {
    if (result === "system") return
    const p = this.at(1, c.lane)
    const r = ((this.t.hitHalf * 2) / 4) * 0.47
    this.hits.spawn(result === "complete" ? "holdDone" : "holdBroken", now, p.x, this.t.hitY, r, REVERSE.lanes[c.lane], REVERSE.laneLight[c.lane], p.x, this.reduced)
  }

  next(): RhythmCommand | undefined {
    let best: RhythmCommand | undefined
    for (const c of this.rhythm.queue.items) if (c.state === "pending" && (!best || c.idealMs < best.idealMs)) best = c
    return best
  }

  update(nowMs: number, realNow: number, reducedMotion: boolean): void {
    const t = this.t
    const lead = this.rhythm.difficulty.leadMs
    const g = this.fx
    g.clear()
    this.reduced = reducedMotion
    const dtReal = this.lastReal ? realNow - this.lastReal : 16
    this.lastReal = realNow
    const busy = this.rhythm.queue.items.some((c) => c.state === "pending" && c.idealMs - nowMs < lead + 600)
    this.alpha += ((busy ? 1 : 0.55) - this.alpha) * 0.12
    this.bgBaked.setAlpha(this.alpha)
    // double chevrons rising with the beat (bar lines brighter): pooled images of one texture
    let ci = 0
    const ox = (CHEV.pad + CHEV.w) / (CHEV.w * 2 + CHEV.pad * 2)
    const oy = CHEV.pad / (CHEV.dy + CHEV.w * CHEV.drop + CHEV.pad * 2)
    for (let k = Math.ceil(nowMs / BEAT_MS); k * BEAT_MS <= nowMs + lead; k++) {
      const f = rise(1 - (k * BEAT_MS - nowMs) / lead)
      if (f > 0.97) continue
      const bar = k % MUSIC.beatsPerBar === 0
      for (let c = 0; c < 4; c++) {
        const p = this.at(f, c)
        const w = 4 * p.r + 1
        const img = (this.chevs[ci] ??= this.scene.add.image(0, 0, this.chevKey).setOrigin(ox, oy).setDepth(19))
        ci++
        img
          .setVisible(true)
          .setTint(REVERSE.laneLight[c])
          .setAlpha((bar ? 0.75 : 0.4) * this.alpha)
          .setScale(w / CHEV.w / (RS * 3))
          .setPosition(p.x, p.y)
      }
    }
    for (; ci < this.chevs.length; ci++) if (this.chevs[ci].visible) this.chevs[ci].setVisible(false)
    const ph = (((nowMs % BEAT_MS) + BEAT_MS) % BEAT_MS) / BEAT_MS
    const beatK = reducedMotion ? 0 : Math.max(0, 1 - ph / 0.18)
    this.beatK = beatK
    // the rails light up on every beat (edges only: the notes stay the brightest thing on the track)
    if (beatK > 0.02) {
      for (let i = 0; i < 4; i++) {
        const q = this.laneQuad(i, 0, 1, 1.5) as unknown as { x: number; y: number }[]
        g.lineStyle(2, REVERSE.laneLight[i], beatK * 0.45 * this.alpha)
        g.lineBetween(q[0].x, q[0].y, q[3].x, q[3].y)
        g.lineBetween(q[1].x, q[1].y, q[2].x, q[2].y)
      }
    }
    // holds kept down: a small spark at the receiver on every beat (sustain feedback)
    const beatIdx = Math.floor(nowMs / BEAT_MS)
    if (beatIdx !== this.lastBeat) {
      this.lastBeat = beatIdx
      for (const c of this.rhythm.queue.items) {
        if (c.kind !== "hold" || !c.holding) continue
        const p = this.at(1, c.lane)
        this.hits.spawn("holdTick", realNow, p.x, t.hitY, ((t.hitHalf * 2) / 4) * 0.47, REVERSE.lanes[c.lane], REVERSE.laneLight[c.lane], p.x, reducedMotion)
      }
    }
    // danger (v0.4): a peripheral warning beside the receivers — two red brackets just outside the
    // outer columns, pulsing; nothing crosses or covers the hit zone
    if (this.danger) {
      const k = reducedMotion ? 0.8 : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(realNow / 140))
      const R = TOKENS.color.danger
      const hh = 15
      for (const s of [-1, 1]) {
        const x = t.cx + s * (t.hitHalf + 5)
        g.fillStyle(R, k).fillRect(x - 1.5, t.hitY - hh, 3, hh * 2)
        g.fillRect(x - (s > 0 ? 6 : 0) + (s > 0 ? 1.5 : -1.5), t.hitY - hh, 6, 2)
        g.fillRect(x - (s > 0 ? 6 : 0) + (s > 0 ? 1.5 : -1.5), t.hitY + hh - 2, 6, 2)
      }
    }
    this.drawMarks(nowMs, lead)
    this.drawHolds(nowMs, realNow, lead, reducedMotion)
    this.drawLinks(nowMs, lead)
    // notes, and a light beam in the lane of the next note of each lane
    const seen = this.seen
    seen.clear()
    const soonest = this.soonest.fill(undefined)
    for (const c of this.rhythm.queue.items) {
      seen.add(c.id)
      let n = this.notes.get(c.id)
      if (!n) {
        if (c.state !== "pending") continue
        n = this.pool.pop() ?? {
          img: this.scene.add.image(0, 0, "uirev", "rgem_0").setDepth(20),
          img2: this.scene.add.image(0, 0, "uirev", "rgem_0").setDepth(20).setVisible(false),
          label: this.scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0, 0.5).setDepth(21).setVisible(false),
          sym: this.scene.add.image(0, 0, "nsym_0").setDepth(20.2),
          sym2: this.scene.add.image(0, 0, "nsym_0").setDepth(20.2).setVisible(false),
          glow: this.scene.add.image(0, 0, "nglow").setDepth(19.8).setBlendMode(Phaser.BlendModes.ADD),
          glow2: this.scene.add.image(0, 0, "nglow").setDepth(19.8).setBlendMode(Phaser.BlendModes.ADD).setVisible(false),
          ring: this.scene.add.image(0, 0, "nspecial").setDepth(20.1).setVisible(false),
          star: this.scene.add.image(0, 0, "nstar").setDepth(20.3).setVisible(false),
          ball: this.scene.add.image(0, 0, "nchance").setDepth(20.4).setVisible(false),
          endAt: 0,
        }
        n.endAt = 0
        n.img.setVisible(true).setAlpha(1).clearTint().setScale(ART).setFrame(`rgem_${c.lane}`)
        n.sym.setTexture(`nsym_${c.lane}`).setVisible(!c.special).setAlpha(1)
        n.glow.setTint(REVERSE.lanes[c.lane]).setVisible(false)
        n.ring.setVisible(!!c.special)
        n.star.setVisible(!!c.special)
        const two = c.kind === "chord" && c.lane2 !== undefined
        n.sym2.setVisible(two)
        n.glow2.setVisible(two)
        if (two) {
          n.sym2.setTexture(`nsym_${c.lane2}`).setAlpha(1)
          n.glow2.setTint(REVERSE.lanes[c.lane2!])
        }
        if (c.kind === "chord" && c.lane2 !== undefined) n.img2.setVisible(true).setAlpha(1).clearTint().setScale(ART).setFrame(`rgem_${c.lane2}`)
        n.label.setText(c.kind === "hold" || c.kind === "chord" ? c.tag ?? "" : "").setVisible(false)
        this.notes.set(c.id, n)
      }
      const tt = (c.idealMs - nowMs) / lead
      if (c.state === "pending" && c.id !== this.hideId && tt > -0.1 && tt < 1 && (!soonest[c.lane] || c.idealMs < soonest[c.lane]!.idealMs)) soonest[c.lane] = c
      this.placeNote(n, c, tt, nowMs, reducedMotion)
      if (n.endAt && nowMs >= n.endAt) this.release(c.id, n)
    }
    for (const [id, n] of this.notes) if (!seen.has(id)) this.release(id, n)
    for (let i = 0; i < 4; i++) {
      const c = soonest[i]
      if (!c) continue
      const tt = (c.idealMs - nowMs) / lead
      const f = Math.min(1, rise(Math.max(0, 1 - tt)))
      const col = REVERSE.lanes[i]
      const q = this.laneQuad(i, f, 1, 2) as unknown as { x: number; y: number }[]
      g.fillGradientStyle(col, col, col, col, 0.22, 0.22, 0.04, 0.04)
      g.fillTriangle(q[3].x, q[3].y, q[2].x, q[2].y, q[1].x, q[1].y)
      g.fillTriangle(q[3].x, q[3].y, q[1].x, q[1].y, q[0].x, q[0].y)
    }
    // receivers: big round targets, faded at rest; they light up in their color while pressed
    for (let i = 0; i < 4; i++) {
      const p0 = { ...this.at(1, i) }
      // ERRO: a short horizontal shake of the target (none with reduced motion)
      const sk = realNow - this.shakeAt[i]
      if (sk < 180 && !reducedMotion) p0.x += Math.round(Math.sin(sk / 18) * 3 * (1 - sk / 180))
      const laneW = ((t.hitHalf * 2) / 4) * 0.98
      const s = laneW / 88
      const rx = 44 * s
      const ry = 28 * s
      const pl = this.pulse[i]
      const k = Math.min(1, (realNow - pl.at) / TOKENS.motion.pulseMs)
      const held = this.held[i] || realNow - this.press[i] < 110
      const col = REVERSE.lanes[i]
      const soon = soonest[i] && (soonest[i]!.idealMs - nowMs) / lead < 0.3
      fillOval(g.fillStyle(NAVY, held ? 0.35 : 0.55), p0.x, t.hitY, rx * 1.5, ry * 1.25)
      if (held) {
        fillOval(g.fillStyle(col, 0.7), p0.x, t.hitY, rx * 1.5, ry * 1.25)
        fillOval(g.fillStyle(0xffffff, 0.35), p0.x - rx * 0.15, t.hitY - ry * 0.2, rx * 0.8, ry * 0.45)
        if (!reducedMotion) fillOval(g.fillStyle(col, 0.22), p0.x, t.hitY, rx * 2.6, ry * 2.4)
      }
      const ring = this.rings[i]
      ring.setPosition(p0.x, t.hitY).setScale(s)
      if (k < 1) ring.setTint(pl.color).setAlpha(1)
      else if (held) ring.clearTint().setAlpha(1)
      else ring.setTint(0x9aa3b8).setAlpha(soon ? 0.75 + beatK * 0.2 : 0.5)
      if (k < 1 && !reducedMotion) {
        g.lineStyle(2, pl.color, 0.8 * (1 - k)).strokeEllipse(p0.x, t.hitY, (rx + k * 8) * 2, (ry + k * 6) * 2)
      }
      // "!" sparks above a target whose note is about to land
      if (soon && !reducedMotion) {
        const y0 = t.hitY - ry - 3
        const wob = beatK * 2
        g.lineStyle(1.5, 0xffffff, 0.9)
        g.lineBetween(p0.x, y0 - 2 - wob, p0.x, y0 - 7 - wob)
        g.lineBetween(p0.x - 8, y0 - 1 - wob, p0.x - 11, y0 - 5 - wob)
        g.lineBetween(p0.x + 8, y0 - 1 - wob, p0.x + 11, y0 - 5 - wob)
      }
    }
    this.hits.draw(g, realNow, dtReal)
    const pk = (realNow - this.popupAt) / TOKENS.motion.popupMs
    if (pk >= 1) {
      this.popup.setVisible(false)
      this.popupShadow.setVisible(false)
      this.timing.setVisible(false)
      for (const o of this.popupOutline) o.setVisible(false)
    } else {
      // below the hit band, over the track: the play right above the receivers stays visible
      const py = t.hitY + 30 + (reducedMotion ? 0 : Math.round(Math.min(1, pk * 4) * 3))
      const pa = pk > 0.6 ? 1 - (pk - 0.6) / 0.4 : 1
      const ps = (reducedMotion ? 1 : 1 + Math.max(0, 0.2 - pk) * 1.2) * 0.62
      this.popup.setPosition(t.cx, py).setAlpha(pa).setScale(ps)
      this.popupShadow.setPosition(t.cx + 1, py + 2).setAlpha(pa).setScale(ps)
      this.timing.setPosition(t.cx, py + 2).setAlpha(pa)
      // thin navy edge (one device pixel): the font's own soft shadow does the rest
      const off = [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]]
      this.popupOutline.forEach((o, i) => o.setPosition(t.cx + off[i][0], py + off[i][1]).setAlpha(pa).setScale(ps))
    }
  }

  /** v0.4: a note drawn as a precision bar instead (Perfect Save): not rendered on the track. */
  hideId = -1

  private placeNote(n: Note, c: RhythmCommand, tt: number, now: number, reducedMotion: boolean): void {
    const img = n.img
    if (c.id === this.hideId && c.state === "pending") {
      for (const o of [img, n.sym, n.glow, n.ring, n.star, n.img2, n.sym2, n.glow2, n.ball, n.label]) o.setVisible(false)
      return
    }
    if (c.state === "pending") {
      if (tt > 1.02) {
        img.setVisible(false)
        for (const o of [n.sym, n.glow, n.ring, n.star, n.img2, n.sym2, n.glow2, n.ball]) o.setVisible(false)
        return
      }
      n.sym.setVisible(!c.special)
      n.ring.setVisible(!!c.special)
      n.star.setVisible(!!c.special)
      if (c.kind === "chord" && c.lane2 !== undefined) n.sym2.setVisible(true)
      const u = 1 - tt
      const f = u <= 1 ? rise(Math.max(0, u)) : 1 + (u - 1) * (1 / (1 + P))
      const pos = this.at(Math.min(f, 1.15), c.lane)
      const ff = Math.min(1, Math.max(0, f))
      // gem as wide as most of its column at that height
      const sc = (((this.t.bottomHalf + (this.t.hitHalf - this.t.bottomHalf) * ff) * 2) / 4) * 0.84 / 72
      img.setScale(sc)
      // born at the buttons: quick fade-in, never hidden afterwards
      const a = tt > 0.94 ? (1.02 - tt) / 0.08 : 1
      img.setVisible(true).setPosition(pos.x, pos.y).setAlpha(a)
      // core + outline (the gem), symbol, and a soft glow that breathes with the beat
      const bk = this.beatK
      // the glow grows as the note approaches the receivers (no permanent glow, less overdraw)
      const near = Math.max(0, (u - 0.45) / 0.55)
      n.glow.setVisible(near > 0).setPosition(pos.x, pos.y).setScale(sc * 1.5).setAlpha(a * near * (0.35 + bk * 0.25))
      n.sym.setPosition(pos.x, pos.y - 0.5).setScale(sc).setAlpha(a)
      if (c.special) {
        const pulse = 1 + bk * 0.08
        n.ring.setPosition(pos.x, pos.y).setScale(sc * pulse).setAlpha(a)
        n.star.setPosition(pos.x, pos.y - 0.5).setScale(sc * 1.05 * pulse).setAlpha(a)
      }
      if (c.kind === "chord" && c.lane2 !== undefined) {
        const p2 = this.at(Math.min(f, 1.15), c.lane2)
        n.img2.setVisible(true).setScale(sc).setPosition(p2.x, p2.y).setAlpha(a)
        n.glow2.setVisible(near > 0).setPosition(p2.x, p2.y).setScale(sc * 1.5).setAlpha(a * near * (0.35 + bk * 0.25))
        n.sym2.setPosition(p2.x, p2.y - 0.5).setScale(sc).setAlpha(a)
        // the first finger already landed: the other pill pulses while it is awaited
        if (c.chordFirst) (c.chordFirst.lane === c.lane ? n.img2 : n.img).setScale(sc * 1.15)
      }
      // 0.11 P2: a ball on the upper corner = this defensive note can win the ball back
      if (c.chance) {
        const right = c.kind === "chord" && c.lane2 !== undefined ? Math.max(pos.x, this.at(Math.min(f, 1.15), c.lane2).x) : pos.x
        n.ball.setVisible(true).setPosition(right + img.displayWidth * 0.4, pos.y - img.displayHeight * 0.38).setScale(Math.max(0.5, sc * 1.1)).setAlpha(a)
      } else n.ball.setVisible(false)
      if (n.label.text) {
        const right = c.kind === "chord" && c.lane2 !== undefined ? Math.max(pos.x, this.at(ff, c.lane2).x) : pos.x
        n.label.setVisible(ff > 0.08).setPosition(right + img.displayWidth / 2 + 3, pos.y).setAlpha(a)
      }
      return
    }
    n.label.setVisible(false)
    n.ball.setVisible(false)
    n.glow.setVisible(false)
    n.glow2.setVisible(false)
    n.sym.setVisible(false)
    n.sym2.setVisible(false)
    n.ring.setVisible(false)
    n.star.setVisible(false)
    const resolved = c.resolvedMs ?? now
    if (!n.endAt) n.endAt = resolved + (c.state === "cancelled" ? 300 : 260)
    const k = Math.min(1, (now - resolved) / (n.endAt - resolved))
    if (c.state === "cancelled") {
      img.setAlpha((1 - k) * 0.7).setTint(0x8a8f99)
      this.fx.lineStyle(1, TOKENS.color.white, (1 - k) * 0.8)
      this.fx.lineBetween(img.x - img.displayWidth / 2, img.y, img.x + img.displayWidth / 2, img.y)
    } else if (c.judgement && isSuccess(c.judgement)) {
      img.setScale((((this.t.hitHalf * 2) / 4) * 0.84 / 72) * (reducedMotion ? 1 : 1 + k * 0.5)).setAlpha(1 - k).setY(this.t.hitY).setTint(0xffffff)
      if (n.img2.visible) n.img2.setScale(img.scaleX).setAlpha(1 - k).setY(this.t.hitY).setTint(0xffffff)
      if (!reducedMotion) this.sparkle(img.x, this.t.hitY, k, REVERSE.laneLight[c.lane])
      if (!reducedMotion && n.img2.visible) this.sparkle(n.img2.x, this.t.hitY, k, REVERSE.laneLight[c.lane2 ?? c.lane])
    } else {
      img.setAlpha(1 - k).setTint(0x8a8f99)
      if (n.img2.visible) n.img2.setAlpha(1 - k).setTint(0x8a8f99)
    }
    if (c.state === "cancelled" && n.img2.visible) n.img2.setAlpha((1 - k) * 0.7).setTint(0x8a8f99)
  }

  /** Screen fraction of a note time (0 = buttons, 1 = receivers, >1 just past them). */
  private fracAt(tMs: number, nowMs: number, lead: number): number {
    const u = 1 - (tMs - nowMs) / lead
    return u <= 1 ? rise(Math.max(0, u)) : 1 + (u - 1) * (1 / (1 + P))
  }

  /** Hold tails: a neon tube from the head to the tail; while held the head sits on the receiver and the tube drains. */
  private drawHolds(nowMs: number, realNow: number, lead: number, reducedMotion: boolean): void {
    const g = this.fx
    for (const c of this.rhythm.queue.items) {
      if (c.kind !== "hold" || !c.holdMs) continue
      const tail = c.idealMs + c.holdMs
      const done = c.state !== "pending" && !c.holding
      if (c.state === "cancelled" || (done && nowMs > (c.resolvedMs ?? 0) + 250 && c.holdResult !== "complete") || nowMs > tail + 200) continue
      const fh = c.holding || c.state === "judged" ? 1 : Math.min(1, this.fracAt(c.idealMs, nowMs, lead))
      const ft = Math.max(0, Math.min(1, this.fracAt(tail, nowMs, lead)))
      if (fh - ft < 0.01) continue
      const broken = c.holdResult === "broken" || (c.state === "judged" && c.judgement && !c.holding && c.holdResult !== "complete")
      const col = broken ? 0x8a8f99 : REVERSE.lanes[c.lane]
      const lite = broken ? 0xb8bcc4 : REVERSE.laneLight[c.lane]
      const a = this.at(ft, c.lane)
      const b = this.at(fh, c.lane)
      const wa = ((this.t.bottomHalf + (this.t.hitHalf - this.t.bottomHalf) * ft) * 2) / 4 * 0.3
      const wb = ((this.t.bottomHalf + (this.t.hitHalf - this.t.bottomHalf) * fh) * 2) / 4 * 0.3
      const glow = c.holding && !reducedMotion ? 0.35 + 0.15 * Math.sin(realNow / 60) : 0.18
      fillTrap(g.fillStyle(col, glow), a.x, a.y, wa + 3, b.x, b.y, wb + 3)
      fillTrap(g.fillStyle(NAVY, 0.9), a.x, a.y, wa + 1, b.x, b.y, wb + 1)
      fillTrap(g.fillStyle(col, broken ? 0.5 : 0.95), a.x, a.y, wa, b.x, b.y, wb)
      g.lineStyle(1, lite, broken ? 0.5 : 1).lineBetween(a.x - wa * 0.35, a.y, b.x - wb * 0.35, b.y)
      // tail cap
      fillOval(g.fillStyle(lite, broken ? 0.5 : 1), a.x, a.y, wa * 2 + 2, Math.max(3, wa * 0.9))
      if (c.holding) {
        // progress around the receiver: the kept part of the hold
        const kept = Math.max(0, Math.min(1, (nowMs - c.idealMs) / c.holdMs))
        const r = this.at(1, c.lane)
        const lw = ((this.t.hitHalf * 2) / 4) * 0.94
        g.lineStyle(2, 0xffffff, 0.95).beginPath()
        g.arc(r.x, this.t.hitY, lw * 0.32, -Math.PI / 2, -Math.PI / 2 + kept * Math.PI * 2, false).strokePath()
      }
    }
  }

  /** Chords: a bar joining both pills. Phrases (double, burst, lead-in): a thin link from note to note. */
  private drawLinks(nowMs: number, lead: number): void {
    const g = this.fx
    const prevOf = this.previous
    prevOf.clear()
    const items = this.links
    items.length = 0
    for (const c of this.rhythm.queue.items) {
      if (c.state === "pending" && (c.kind === "chord" || c.phraseId !== undefined) && c.idealMs - nowMs < lead * 1.02) items.push(c)
    }
    if (items.length > 1) items.sort((a, b) => a.idealMs - b.idealMs)
    for (const c of items) {
      const f = Math.min(1.15, this.fracAt(c.idealMs, nowMs, lead))
      const p = this.at(f, c.lane)
      if (c.kind === "chord" && c.lane2 !== undefined) {
        const q = this.at(f, c.lane2)
        g.lineStyle(5, 0xffffff, 0.25).lineBetween(p.x, p.y, q.x, q.y)
        g.lineStyle(2, 0xffffff, 0.95).lineBetween(p.x, p.y, q.x, q.y)
      }
      if (c.phraseId !== undefined) {
        const prev = prevOf.get(c.phraseId)
        if (prev) {
          g.lineStyle(3, REVERSE.laneLight[c.lane], 0.25).lineBetween(prev.x, prev.y, p.x, p.y)
          g.lineStyle(1, 0xffffff, 0.7).lineBetween(prev.x, prev.y, p.x, p.y)
        }
        prevOf.set(c.phraseId, p)
      }
    }
  }

  private release(id: number, n: Note): void {
    n.img.setVisible(false).setScale(ART)
    n.img2.setVisible(false)
    n.label.setVisible(false)
    for (const o of [n.sym, n.sym2, n.glow, n.glow2, n.ring, n.star, n.ball]) o.setVisible(false)
    this.notes.delete(id)
    this.pool.push(n)
  }

  /** Star burst where a note was hit. */
  private sparkle(x: number, y: number, k: number, color: number): void {
    const g = this.fx
    const r = 8 + k * 16
    g.lineStyle(2, color, 1 - k)
    for (const [dx, dy] of [[0, -1], [0.8, -0.6], [-0.8, -0.6], [1, 0.1], [-1, 0.1], [0.5, 0.8], [-0.5, 0.8]]) g.lineBetween(x + dx * r, y + dy * r * 0.7, x + dx * (r + 5), y + dy * (r + 5) * 0.7)
    g.lineStyle(1, 0xffffff, 1 - k)
    for (const [dx, dy] of [[0, -1], [0.8, -0.6], [-0.8, -0.6]]) g.lineBetween(x + dx * r, y + dy * r * 0.7, x + dx * (r + 3), y + dy * (r + 3) * 0.7)
  }

  /** Screen fraction for a time progress (exposed for tests). */
  static fraction(u: number): number {
    return rise(u)
  }

  static progress(f: number): number {
    return riseInv(f)
  }
}
