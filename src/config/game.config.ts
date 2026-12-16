export const GAME = {
  /** Internal render height; width follows the screen aspect within the limits below. */
  height: 270,
  minWidth: 400,
  maxWidth: 620,
  /** Fixed simulation step. */
  stepMs: 1000 / 60,
  /** Longest real-time gap fed into one update (tab hitches). */
  maxFrameMs: 250,
  /** Real duration options in seconds; the visual clock always maps to 90 minutes. */
  durations: [120, 180, 300] as const,
  defaultDuration: 180,
  /** Countdown after a pause or interruption, in ms. */
  resumeCountdownMs: 3000,
  /** Time the input buffer waits to detect presses of several buttons at once. */
  chordWindowMs: 50,
} as const
