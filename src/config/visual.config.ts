/**
 * Interface palette: the in-game arcade direction (Reverse Highway) — deep navy, neon column colors
 * (PASSE blue, CONDUÇÃO yellow, CHUTE green, DRIBLE pink) and near-white text. Menus, HUD panels and
 * judgement colors all read from here, so every screen speaks the same visual language.
 */
export const PALETTE = {
  green: 0x20d065,
  green2: 0x74f0a4,
  yellow: 0xffd029,
  blue: 0x2f7dff,
  red: 0xff3f8f,
  graphite: 0x1a2648,
  ink: 0x101a35,
  white: 0xfff2dc,
  line: 0xeef0e0,
  dim: 0x6d7cab,
} as const

export const CSS = {
  green: "#20d065",
  yellow: "#ffd029",
  blue: "#2f7dff",
  red: "#ff3f8f",
  graphite: "#1a2648",
  ink: "#101a35",
  white: "#fff2dc",
} as const

export type Orientation = "landscape" | "portrait"

export interface ProjectionConfig {
  /** Pixels per meter across the screen at the near edge. */
  ppm: number
  /** Compression of the depth axis (camera height). */
  depth: number
  /** Horizontal scale at the far and near edges (perspective). */
  farScale: number
  nearScale: number
  /** Margins around the pitch in meters: lateral, far, near. */
  marginLat: number
  marginFar: number
  marginNear: number
  /** Height of a meter of z on screen, relative to ppm. */
  zScale: number
}

/**
 * Oblique 2.5D projections. Landscape: side camera, pitch length across the screen.
 * Portrait: camera behind the user's goal, the user attacks up the screen.
 */
export const PROJECTION: Record<Orientation, ProjectionConfig> = {
  landscape: { ppm: 10, depth: 0.55, farScale: 0.84, nearScale: 1, marginLat: 12, marginFar: 9, marginNear: 6, zScale: 0.9 },
  portrait: { ppm: 8, depth: 0.7, farScale: 0.8, nearScale: 1, marginLat: 10, marginFar: 9, marginNear: 6, zScale: 0.9 },
}

export const HUD = {
  buttonHeight: 36,
  trackHeight: 22,
  gap: 3,
  zoneX: 44,
  /** Share of the portrait screen given to the football window (the highway takes what is left above the buttons). */
  portraitField: 0.6,
} as const

/**
 * Depth scale of athletes and ball: far = smaller, following the projection. The factor is
 * rounded to whole pixels of the 26 px sprite so the pixel art stays as clean as possible.
 * strength 0 turns it off.
 */
export const DEPTH_SCALE = { strength: 1, spritePx: 26 } as const
