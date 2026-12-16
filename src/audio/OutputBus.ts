/**
 * v0.6: one output stage for everything the game plays (Phaser effects, crowd and voice, and the
 * synthesized groove). Before, each part went straight to the speakers, so nothing protected their
 * sum. Here they meet in one node and pass a safety curve: unchanged up to 0.9 of full scale
 * (no level change and no added latency: a wave shaper, not a compressor), then rounded up to a ceiling
 * just under full scale instead of being cut flat (the hard digital clip is what is heard as a crackle).
 * Headroom up to twice full scale.
 */
const KNEE = 0.9
/** The highest level the stage lets out (just under full scale, about -0.13 dBFS). */
const CEIL = 0.985
const RANGE = 2
const POINTS = 4096
const buses = new WeakMap<BaseAudioContext, { input: GainNode; shaper: WaveShaperNode }>()

/** The safety curve: identity below the knee, a smooth approach to the ceiling above it (same slope at the knee). */
export function safetyCurve(points = POINTS): Float32Array {
  const c = new Float32Array(points)
  for (let i = 0; i < points; i++) {
    const a = ((i / (points - 1)) * 2 - 1) * RANGE
    const m = Math.abs(a)
    c[i] = m <= KNEE ? a : Math.sign(a) * (KNEE + (CEIL - KNEE) * Math.tanh((m - KNEE) / (CEIL - KNEE)))
  }
  return c
}

function busOf(ctx: BaseAudioContext): { input: GainNode; shaper: WaveShaperNode } {
  let b = buses.get(ctx)
  if (!b) {
    const input = ctx.createGain()
    // the curve covers ±RANGE: the input is scaled into it, and the curve gives the level back
    const scale = ctx.createGain()
    scale.gain.value = 1 / RANGE
    const shaper = ctx.createWaveShaper()
    shaper.curve = safetyCurve() as Float32Array<ArrayBuffer>
    shaper.oversample = "none"
    input.connect(scale).connect(shaper).connect(ctx.destination)
    b = { input, shaper }
    buses.set(ctx, b)
  }
  return b
}

/** Where every part of the game's audio connects (instead of `ctx.destination`). */
export function outputBus(ctx: BaseAudioContext): AudioNode {
  return busOf(ctx).input
}
