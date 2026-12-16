export const CAMERA = {
  /** Dead zone around the camera center (screen px) where the target can move freely. */
  deadZone: { x: 26, y: 18 },
  /** Seconds of ball velocity used to look ahead. */
  lookAhead: 0.45,
  maxLookAhead: 60,
  /** Critical damping stiffness (higher = snappier). */
  stiffness: 4.2,
  maxSpeed: 520,
  /** Vertical framing bias: positive keeps more space below the ball for the HUD. */
  verticalBias: 36,
  presets: {
    penalty: { stiffness: 3, offsetX: 0, offsetY: 6 },
    celebration: { stiffness: 2.2 },
    setPiece: { stiffness: 3 },
    /** Critical save / high threat: the goal under attack enters the frame. */
    danger: { stiffness: 3.4, goalWeight: 0.35, threat: 70 },
    /** Upcoming pass: the frame leans toward the receiver's meeting point. */
    receiver: { withinMs: 900, weight: 0.28 },
  },
  /** Discreet zoom in real opportunities (critical save, penalty, the user's clear chance). */
  zoom: { chance: 1.12, reduced: 1.05, speed: 2.6 },
} as const
