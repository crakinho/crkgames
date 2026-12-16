/**
 * Reverse Highway (experimental, portrait): camera-relative perspective behind the attacking
 * team, full-screen pitch, ascending highway fixed in screen space. Distances in meters,
 * screen positions as fractions of the screen height.
 */
export const REVERSE = {
  /** Pinhole camera behind the team: ground distance seen at the hit line (m)... */
  hitDistance: 27,
  /** ...lateral pixels per meter there (internal resolution, 270 px wide)... */
  pxPerMeterAtHit: 8,
  /** ...and the horizon, as a fraction of the screen height (negative = just above the top). */
  horizonFrac: -0.05,
  /** Sprite scale of an athlete standing on the hit line. */
  spriteScaleAtHit: 1.04,
  /** Hit line of the highway (fraction of screen height). */
  hitFrac: 0.5,
  /** 0.14 landscape (layout A): receivers higher, a longer climb for the notes (never the top). */
  landscapeHitFrac: 0.4,
  /** Chase distance in landscape, with the same focus rows above the highway. */
  landscapeDistance: 1.20,
  /** Where the ball sits on screen: just above the hit zone when attacking, higher when defending. */
  ballFracAttack: 0.43,
  ballFracDefend: 0.34,
  /** Lateral framing: share of the ball's lateral offset the camera follows, and limits. */
  lateralFollow: 0.75,
  lateralMin: 17,
  lateralMax: 51,
  /** Critically damped follow (higher = snappier), per axis. */
  stiffness: { depth: 3.2, lateral: 2.6 },
  /** Look-ahead along the play (seconds of ball velocity). */
  lookAhead: 0.35,
  /** Sprite scale limits and quantum (whole pixels of the 26 px sprite). */
  scaleMin: 0.62,
  scaleMax: 1.6,
  /** Big athletes (rendered from the 3D model at 2x detail): frame height, feet row, display factor. */
  spritePx: 98,
  feetRow: 91,
  artScale: 0.5,
  /** Same athletes in landscape (wider view, smaller figures). */
  landscapeArtScale: 0.36,
  /** Arcade goal: drawn larger than the real 7.32 × 2.44 m frame so it reads on a phone. */
  goalScale: 1.6,
  /** Neon lane colors (pass, carry, shot, dribble): base, light, deep. */
  lanes: [0x2f7dff, 0xffc61f, 0x20d065, 0xff3f8f],
  laneLight: [0x7ab6ff, 0xffe36b, 0x74f0a4, 0xff8fbd],
  laneDeep: [0x123581, 0x9a5d00, 0x0a6030, 0x851043],
  /** Stands behind each goal: distance behind the goal line and height (m). */
  standBack: 9,
  standHeight: 26,
  highway: {
    /** Lane half-width at the bottom (fraction of screen width) and at the hit line. */
    bottomHalf: 0.49,
    hitHalf: 0.37,
    /** Perspective of the note travel: notes slow near the hit line? (0 = linear). */
    perspective: 0.45,
    laneAlpha: 0.084,
    stageAlpha: 0.1,
    /** Note scale at the buttons and at the receivers (pixel notes, quantized to quarter steps). */
    noteScaleBottom: 0.74,
    noteScaleHit: 0.56,
  },
} as const
