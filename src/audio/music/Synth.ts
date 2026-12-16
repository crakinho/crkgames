import { MUSIC, type Instrument } from "../../config/music.config"
import { midiToHz } from "./HarmonicEngine"
import { outputBus } from "../OutputBus"
import type { NoteEvent } from "./MusicDirector"
import type { Voice } from "./MusicIdentity"

/**
 * Local synthesis of every instrument of the groove (oscillators, filters and noise only:
 * no samples, nothing protected). Two buses (music, crowd) under a master gain, with a
 * compressor on the music bus to limit peaks.
 */
/** Layers that only colour the groove: the first to give way when too many voices sound at once. */
const TEXTURE = new Set<Instrument>(["hat", "openHat", "shaker", "tamborim", "pad", "keys", "guitar"])

export class Synth {
  readonly master: GainNode
  readonly music: GainNode
  readonly crowd: GainNode
  private readonly comp: DynamicsCompressorNode
  private readonly noise: AudioBuffer
  private live: { node: AudioScheduledSourceNode; end: number }[] = []
  /** Diagnostics (v0.6): sources started, voices left out by the cap, level changes scheduled. */
  started = 0
  dropped = 0
  levelEvents = 0
  private levels = [-1, -1, -1]
  liveCount(): number {
    const now = this.ctx.currentTime
    let n = 0
    for (const v of this.live) if (v.end > now) n++
    return n
  }

  constructor(readonly ctx: AudioContext, destination: AudioNode = outputBus(ctx)) {
    this.master = ctx.createGain()
    this.music = ctx.createGain()
    this.crowd = ctx.createGain()
    this.comp = ctx.createDynamicsCompressor()
    this.comp.threshold.value = -14
    this.comp.ratio.value = 6
    this.comp.attack.value = 0.003
    this.comp.release.value = 0.15
    this.music.connect(this.comp).connect(this.master)
    this.crowd.connect(this.master)
    this.master.connect(destination)
    const len = Math.floor(ctx.sampleRate * 1)
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    let seed = 12345
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      d[i] = (seed / 0x7fffffff) * 2 - 1
    }
  }

  /**
   * v0.6: a level is scheduled only when it changes. The transport calls this on every tick (40 times
   * a second): before, each call added three automation events to the gain timelines, about 120 a
   * second for the whole match, whether the volume moved or not.
   */
  setLevels(master: number, music: number, crowd: number, at = this.ctx.currentTime): void {
    const next = [master, music, crowd]
    const params = [this.master.gain, this.music.gain, this.crowd.gain]
    for (let i = 0; i < 3; i++) {
      if (Math.abs(next[i] - this.levels[i]) < 1e-4) continue
      params[i].setTargetAtTime(next[i], at, 0.03)
      this.levels[i] = next[i]
      this.levelEvents++
    }
  }

  /** Stops every scheduled voice that has not finished (pause, rotation, scene exit). */
  silence(): void {
    const t = this.ctx.currentTime
    for (const v of this.live) {
      try {
        v.node.stop(t + 0.01)
      } catch {
        /* already stopped */
      }
    }
    this.live = []
  }

  /** v0.6.6: a 40 ms fade before the voices stop and the bus is released (no click on leaving a screen). */
  dispose(): void {
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setTargetAtTime(0, t, 0.012)
    for (const v of this.live) {
      try {
        v.node.stop(t + 0.06)
      } catch {
        /* already stopped */
      }
    }
    this.live = []
    const master = this.master
    setTimeout(() => master.disconnect(), 120)
  }

  /** Plays one event at audio time `t`; `stepSec` converts durations in steps. */
  play(ev: NoteEvent, t: number, stepSec: number): void {
    const out = ev.crowd ? this.crowd : this.music
    // v0.6.6: a level written in the sound lab's scale replaces the instrument's gain (the answer
    // levels of the lab already are answer levels)
    const g = ev.level !== undefined ? ev.level * MUSIC.labScale * ev.vel : MUSIC.gain[ev.inst] * ev.vel * (ev.answer ? MUSIC.answerGain : 1)
    const dur = ev.durSec ?? (ev.durSteps ?? 1) * stepSec
    this.live = this.live.filter((v) => v.end > this.ctx.currentTime)
    // v0.6 polyphony cap: over the limit, texture layers wait for room; the player's answer, the
    // beat, the bass, the melody and the cues always play
    if (this.live.length >= MUSIC.maxLiveVoices && !ev.answer && TEXTURE.has(ev.inst)) {
      this.dropped++
      return
    }
    if (ev.voice && ev.notes?.length) {
      const n = ev.notes.length
      for (const m of ev.notes) this.labTone(out, midiToHz(m), t, dur, g / Math.sqrt(n), ev.voice)
      return
    }
    switch (ev.inst) {
      // v0.6.6: the sound lab's drums (sine sweeps for kick and surdo, filtered noise for the rest)
      case "kick":
        return this.drum(out, t, g, { f0: 125, f1: 42, sweep: 0.13, decay: 0.23, type: "sine" })
      case "surdo":
        return this.drum(out, t, g, { f0: 93, f1: 42, sweep: 0.13, decay: 0.23, type: "sine" })
      case "snare":
        return this.noiseHit(out, t, g, "bandpass", 1800, 0.7, 0.16)
      case "hat":
        return this.noiseHit(out, t, g, "highpass", 7500, 0.7, 0.045)
      case "openHat":
        return this.noiseHit(out, t, g, "highpass", 7000, 0.7, 0.22)
      case "shaker":
        return this.noiseHit(out, t, g, "bandpass", 4800, 0.7, 0.045)
      case "crash":
        return this.noiseHit(out, t, g, "highpass", 4500, 0.5, 1.2)
      case "tamborim":
        this.noiseHit(out, t, g * 0.5, "highpass", 3000, 0.7, 0.04)
        return this.drum(out, t, g, { f0: 920, f1: 880, sweep: 0.02, decay: 0.06, type: "square" })
      case "clap":
        for (const d of [0, 0.011, 0.023]) this.noiseHit(out, t + d, g * (d ? 0.7 : 1), "bandpass", 1300, 1.2, d === 0.023 ? 0.13 : 0.02)
        return
      case "accent":
        this.drum(out, t, g, { f0: 110, f1: 62, sweep: 0.3, decay: 0.75, type: "sine" })
        this.drum(out, t, g * 0.5, { f0: 220, f1: 180, sweep: 0.1, decay: 0.3, type: "triangle" })
        return this.noiseHit(out, t, g * 0.4, "lowpass", 700, 0.7, 0.5)
      default:
        for (const n of ev.notes ?? []) this.tone(out, ev.inst, midiToHz(n), t, dur, g / Math.sqrt(Math.max(1, (ev.notes ?? []).length)))
    }
  }

  private track(node: AudioScheduledSourceNode, end: number): void {
    this.started++
    this.live.push({ node, end })
  }

  private drum(out: AudioNode, t: number, g: number, o: { f0: number; f1: number; sweep: number; decay: number; type: OscillatorType; noise?: number; noiseFreq?: number }): void {
    const c = this.ctx
    const osc = c.createOscillator()
    const env = c.createGain()
    osc.type = o.type
    osc.frequency.setValueAtTime(o.f0, t)
    osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.sweep)
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + 0.003)
    env.gain.exponentialRampToValueAtTime(0.0001, t + o.decay)
    osc.connect(env).connect(out)
    osc.start(t)
    osc.stop(t + o.decay + 0.02)
    this.track(osc, t + o.decay + 0.02)
    if (o.noise) this.noiseHit(out, t, g * o.noise, "lowpass", o.noiseFreq ?? 500, 0.7, o.decay * 0.5)
  }

  private noiseHit(out: AudioNode, t: number, g: number, type: BiquadFilterType, freq: number, q: number, decay: number, attack = 0.001): void {
    const c = this.ctx
    const src = c.createBufferSource()
    src.buffer = this.noise
    const f = c.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    const env = c.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    src.connect(f).connect(env).connect(out)
    const off = Math.random() * 0.5
    src.start(t, off)
    src.stop(t + decay + 0.02)
    this.track(src, t + decay + 0.02)
  }

  /**
   * v0.6.6: a tone of the sound lab: one oscillator through a low-pass, 8 ms attack and an
   * exponential fall to silence at the end of its length (plus, for the bass answer, a triangle an
   * octave below, as the lab layers it).
   */
  private labTone(out: AudioNode, hz: number, t: number, dur: number, g: number, v: Voice): void {
    const c = this.ctx
    const end = t + Math.max(0.06, dur)
    const voice = (type: OscillatorType, f: number, cut: number, level: number) => {
      const o = c.createOscillator()
      const fl = c.createBiquadFilter()
      const env = c.createGain()
      o.type = type
      o.frequency.value = f
      fl.type = "lowpass"
      fl.frequency.value = cut
      env.gain.setValueAtTime(0.0001, t)
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), t + 0.008)
      env.gain.exponentialRampToValueAtTime(0.0001, end)
      o.connect(fl).connect(env).connect(out)
      o.start(t)
      o.stop(end + 0.02)
      this.track(o, end + 0.02)
    }
    voice(v.wave, hz, v.cut, g)
    if (v.sub) voice("triangle", hz / 2, v.cut * 0.83, g * v.sub)
  }

  private tone(out: AudioNode, inst: Instrument, hz: number, t: number, dur: number, g: number): void {
    const c = this.ctx
    const env = c.createGain()
    const f = c.createBiquadFilter()
    f.type = "lowpass"
    const oscs: OscillatorNode[] = []
    const add = (type: OscillatorType, mul = 1, detune = 0, level = 1) => {
      const o = c.createOscillator()
      o.type = type
      o.frequency.value = hz * mul
      o.detune.value = detune
      if (level !== 1) {
        const lg = c.createGain()
        lg.gain.value = level
        o.connect(lg).connect(f)
      } else o.connect(f)
      oscs.push(o)
      return o
    }
    let attack = 0.005
    let release = 0.08
    let sustain = 0.7
    switch (inst) {
      case "bass":
        add("square", 1, 0, 0.5)
        add("sine", 1, 0, 1)
        f.frequency.setValueAtTime(1500, t)
        f.frequency.exponentialRampToValueAtTime(380, t + 0.12)
        sustain = 0.55
        release = 0.06
        break
      case "guitar":
        add("square", 1, 0, 0.6)
        add("triangle", 2, 4, 0.4)
        // v0.4: a darker muted chop (less bite in the highs, it plays on every pass)
        f.frequency.value = 1650
        attack = 0.002
        sustain = 0.15
        release = 0.04
        dur = Math.min(dur, 0.07)
        break
      case "keys":
        add("triangle", 1, -6)
        add("triangle", 1, 6)
        add("sine", 2, 0, 0.25)
        f.frequency.value = 2400
        sustain = 0.35
        release = 0.25
        break
      case "lead": {
        const o = add("square", 1, 0, 0.7)
        add("square", 2, -8, 0.15)
        const lfo = c.createOscillator()
        const lg = c.createGain()
        lfo.frequency.value = 5.5
        lg.gain.value = 9
        lfo.connect(lg).connect(o.detune)
        lfo.start(t)
        lfo.stop(t + dur + 0.2)
        this.track(lfo, t + dur + 0.2)
        f.frequency.value = 3200
        sustain = 0.6
        release = 0.09
        break
      }
      case "brass":
        add("sawtooth", 1, -7)
        add("sawtooth", 1, 7)
        f.frequency.setValueAtTime(500, t)
        f.frequency.exponentialRampToValueAtTime(2600, t + 0.06)
        f.frequency.exponentialRampToValueAtTime(1400, t + 0.3)
        attack = 0.02
        sustain = 0.6
        release = 0.12
        break
      case "pad":
        add("sawtooth", 1, -10, 0.6)
        add("sawtooth", 1, 10, 0.6)
        f.frequency.value = 900
        attack = 0.35
        sustain = 0.8
        release = 0.6
        break
      case "cue":
        add("sine", 1)
        add("triangle", 2, 0, 0.3)
        f.frequency.value = 5000
        attack = 0.003
        sustain = 0.2
        release = 0.05
        dur = Math.min(dur, 0.06)
        break
      default:
        add("triangle", 1)
        f.frequency.value = 2000
    }
    const end = t + dur + release
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + attack)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, g * sustain), t + Math.max(attack + 0.01, dur))
    env.gain.exponentialRampToValueAtTime(0.0001, end)
    f.connect(env).connect(out)
    for (const o of oscs) {
      o.start(t)
      o.stop(end + 0.02)
      this.track(o, end + 0.02)
    }
  }
}
