/** Pitch geometry in meters. x runs along the length (goal to goal), y across the width (0 = far touchline). */
export const FIELD = {
  length: 105,
  width: 68,
  goalWidth: 7.32,
  goalHeight: 2.44,
  goalDepth: 2,
  penaltyDepth: 16.5,
  penaltyWidth: 40.32,
  goalAreaDepth: 5.5,
  goalAreaWidth: 18.32,
  centerRadius: 9.15,
  penaltySpot: 11,
  cornerRadius: 1,
  ballRadius: 0.11,
} as const

export const HALF_W = FIELD.width / 2
export const HALF_L = FIELD.length / 2
