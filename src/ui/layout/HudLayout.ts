import { REVERSE } from "../../config/reverse.config"
import { HUD } from "../../config/visual.config"
import type { Orientation } from "../../config/visual.config"

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Horizontal lane (landscape): notes slide right to left toward the zone. */
export interface LaneTrack {
  kind: "lane"
  x: number
  y: number
  w: number
  h: number
  zoneX: number
}

/** Perspective highway (portrait): four columns, notes come from the far end toward the hit line. */
export interface HighwayTrack {
  kind: "highway"
  cx: number
  topY: number
  hitY: number
  topHalf: number
  bottomHalf: number
  /** Column centers at the hit line (aligned with the buttons). */
  columns: number[]
}

/** Reverse Highway (portrait): notes are born at the buttons and rise to receivers near the play. */
export interface ReverseTrack {
  kind: "reverse"
  cx: number
  /** Receivers line (hit zone), in the middle third of the screen. */
  hitY: number
  /** Where notes are born, just above the buttons. */
  bottomY: number
  hitHalf: number
  bottomHalf: number
  /** Column centers at the bottom (aligned with the buttons). */
  columns: number[]
  /** Horizontal span of the panel the highway lives in (landscape: a column on the right). Default: the whole width. */
  x0?: number
  x1?: number
}

export interface HudLayout {
  orientation: Orientation
  w: number
  h: number
  buttons: Rect[]
  track: LaneTrack | HighwayTrack | ReverseTrack
  momentum: { x: number; y: number; w: number }
  combo: { x: number; y: number }
  /** Special button (Arcade Rush): center and radius, outside the four columns. */
  special?: { x: number; y: number; r: number }
  banner: number
  goalY: number
  /** Screen band where the game should be framed (camera bias). */
  fieldTop: number
  fieldBottom: number
  /** Own viewport for the football camera (the command area never covers the pitch). */
  view: Rect
  /** Screen x where the play is centred (landscape Reverse Highway: the middle of the pitch area left of the column). */
  playX?: number
  /**
   * v0.4 exclusive zones above the receivers (Reverse Highway), top to bottom: phrase preview,
   * state chip / precision bar (one band: the bar hides the chip), receivers, judgement below them.
   * The countdown has its own free spot higher up.
   */
  zones?: { previewY: number; stateY: number; barY: number; countdownY: number; countdownX?: number }
  /** Score bug placement: `left` = its left edge (landscape: top-left corner), else centred at cx. */
  board?: { left?: number; cx?: number; y: number; scale: number }
}

/** Zones above the receivers (all modes of the Reverse Highway use the same stack). */
function reverseZones(hitY: number, portrait: boolean, sideX?: number): NonNullable<HudLayout["zones"]> {
  return {
    previewY: hitY - 70,
    stateY: hitY - 44,
    barY: hitY - 44,
    // portrait: free field above the preview; landscape (little height above the track): the free
    // pitch left of the column, at the receivers' eye line
    countdownY: portrait ? hitY - 120 : hitY - 36,
    countdownX: portrait ? undefined : sideX,
  }
}

export const orientationOf = (w: number, h: number): Orientation => (h > w ? "portrait" : "landscape")

/** Single source for HUD geometry, shared by the HUD scene and the match camera. */
export function hudLayout(w: number, h: number, reverse = false, center = false): HudLayout {
  const gap = HUD.gap
  if (reverse && orientationOf(w, h) === "portrait") return reverseLayout(w, h)
  if (reverse) return reverseLandscapeLayout(w, h, center)
  if (orientationOf(w, h) === "landscape") {
    const bh = HUD.buttonHeight
    const by = h - bh - gap
    const bw = Math.floor((w - gap * 5) / 4)
    const ty = by - gap - HUD.trackHeight
    const my = ty - 11
    const mw = Math.round(w * 0.36)
    return {
      orientation: "landscape",
      w,
      h,
      buttons: [0, 1, 2, 3].map((i) => ({ x: gap + i * (bw + gap), y: by, w: bw, h: bh })),
      track: { kind: "lane", x: gap, y: ty, w: w - gap * 2, h: HUD.trackHeight, zoneX: HUD.zoneX + 8 },
      momentum: { x: Math.round(w / 2 - mw / 2), y: my, w: mw },
      // right of the momentum bar: the judgement word shows above the zone, on the left, without covering it
      combo: { x: Math.round(w / 2 + mw / 2 + 14), y: my + 3 },
      banner: 26,
      goalY: 78,
      fieldTop: 24,
      fieldBottom: my - 4,
      view: { x: 0, y: 0, w, h: my - 3 },
    }
  }
  // vertical: scoreboard + momentum 10%, football window 62%, compact highway, buttons 10%
  const topH = Math.round(h * 0.1)
  const fieldH = Math.round(h * HUD.portraitField)
  const bh = Math.max(46, Math.round(h * 0.1))
  const by = h - bh - gap
  const bw = Math.floor((w - gap * 5) / 4)
  const buttons = [0, 1, 2, 3].map((i) => ({ x: gap + i * (bw + gap), y: by, w: bw, h: bh }))
  const hitY = by - 12
  const topY = topH + fieldH + 14
  const mw = 206
  return {
    orientation: "portrait",
    w,
    h,
    buttons,
    track: {
      kind: "highway",
      cx: Math.round(w / 2),
      topY,
      hitY,
      topHalf: Math.round(w * 0.16),
      bottomHalf: Math.round(w / 2 - gap - 2),
      columns: buttons.map((b) => Math.round(b.x + b.w / 2)),
    },
    momentum: { x: Math.round(w / 2 - mw / 2), y: 30, w: mw },
    combo: { x: 6, y: 47 },
    banner: topH + 6,
    goalY: topH + Math.round(fieldH * 0.35),
    fieldTop: topH,
    fieldBottom: topH + fieldH,
    view: { x: 0, y: topH, w, h: fieldH },
  }
}

/**
 * Landscape (computer, tablet or phone on its side) with the Reverse Highway: the same interface as
 * portrait (four columns rising from the four buttons to the receivers), in a column on the right.
 * The pitch stays full screen, with the play centred in the area left of the column.
 * `center`: screens without a pitch (Treino, duel) keep the column in the middle.
 */
function reverseLandscapeLayout(w: number, h: number, center: boolean): HudLayout {
  const gap = HUD.gap
  const colW = Math.min(Math.round(w * 0.46), Math.max(240, Math.round(h * 0.95)))
  const x0 = center ? Math.round((w - colW) / 2) : w - colW
  const cx = Math.round(x0 + colW / 2)
  // 0.14 (layout A): lower buttons and receivers higher (0.40 of the height, never the top):
  // a longer climb for the notes, more space between them, same timing
  const bh = Math.max(44, Math.round(h * 0.11))
  const by = h - bh - gap
  const bw = Math.floor((colW - gap * 5) / 4)
  const buttons = [0, 1, 2, 3].map((i) => ({ x: x0 + gap + i * (bw + gap), y: by, w: bw, h: bh }))
  const hitY = Math.round(h * (center ? REVERSE.landscapeHitFrac : 0.42))
  const hitHalf = Math.round(colW * REVERSE.highway.hitHalf)
  const mw = 206
  return {
    orientation: "landscape",
    w,
    h,
    buttons,
    track: {
      kind: "reverse",
      cx,
      hitY,
      bottomY: by - 6,
      hitHalf,
      bottomHalf: Math.round(colW * REVERSE.highway.bottomHalf),
      columns: buttons.map((b) => Math.round(b.x + b.w / 2)),
      // centred: the pitch stays visible around the highway, as in portrait (no panel)
      x0: center ? undefined : x0,
      x1: center ? undefined : x0 + colW,
    },
    // v0.4: a compact score bug in the top-left corner (70 %) with a short momentum bar under it,
    // aligned to it; pause stays top-right; the centre of the top is free for the play
    momentum: center ? { x: 4, y: 25, w: 150 } : { x: Math.round(x0 / 2 - mw / 2), y: 34, w: mw },
    board: center ? { left: 3, y: 3, scale: 0.7 } : undefined,
    zones: reverseZones(hitY, false, Math.round(x0 / 2)),
    combo: { x: x0 + 4, y: hitY - 20 },
    special: { x: Math.round((cx + hitHalf + x0 + colW) / 2), y: hitY - 2, r: Math.max(13, Math.min(20, Math.round((colW / 2 - hitHalf) / 2) - 2)) },
    banner: Math.round(h * 0.24),
    goalY: Math.round(h * 0.34),
    fieldTop: 0,
    fieldBottom: h,
    view: { x: 0, y: 0, w, h },
    playX: center ? undefined : Math.round(x0 / 2),
  }
}

/** Full-screen pitch; the highway is a translucent overlay fixed in screen space. */
function reverseLayout(w: number, h: number): HudLayout {
  const gap = HUD.gap
  const bh = Math.max(56, Math.round(h * 0.115))
  const by = h - bh - gap
  const bw = Math.floor((w - gap * 5) / 4)
  const buttons = [0, 1, 2, 3].map((i) => ({ x: gap + i * (bw + gap), y: by, w: bw, h: bh }))
  const hitY = Math.round(h * REVERSE.hitFrac)
  const mw = 206
  return {
    orientation: "portrait",
    w,
    h,
    buttons,
    track: {
      kind: "reverse",
      cx: Math.round(w / 2),
      hitY,
      bottomY: by - 6,
      hitHalf: Math.round(w * REVERSE.highway.hitHalf),
      bottomHalf: Math.round(w * REVERSE.highway.bottomHalf),
      columns: buttons.map((b) => Math.round(b.x + b.w / 2)),
    },
    momentum: { x: Math.round(w / 2 - mw / 2), y: 34, w: mw },
    zones: reverseZones(hitY, true),
    // left of the receivers, at their height: the combo stays in the eye line without covering notes
    combo: { x: 4, y: hitY - 20 },
    // right of the receivers, mirror of the combo: the special button
    special: { x: Math.round((w / 2 + w * REVERSE.highway.hitHalf + w) / 2), y: hitY - 2, r: Math.max(13, Math.min(20, Math.round((w / 2 - w * REVERSE.highway.hitHalf) / 2) - 2)) },
    banner: Math.round(h * 0.2),
    goalY: Math.round(h * 0.26),
    fieldTop: 0,
    fieldBottom: h,
    view: { x: 0, y: 0, w, h },
  }
}
