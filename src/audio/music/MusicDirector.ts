import { MUSIC, type Instrument } from "../../config/music.config"
import { PATTERNS, VARIANTS, sectionVariant } from "./GroovePatterns"
import { chordAt, chordNotes } from "./HarmonicEngine"
import { IDENTITIES, LAB, type IdentityId, type Voice } from "./MusicIdentity"

/** One sound to play on a sixteenth step. */
export interface NoteEvent {
  inst: Instrument
  vel: number
  /** MIDI notes (several for chords). Drums leave it empty. */
  notes?: number[]
  durSteps?: number
  /** v0.6.6: length in seconds (the sound lab's tones), instead of steps. */
  durSec?: number
  /** Crowd bus instead of the music bus (palmas da torcida). */
  crowd?: boolean
  /** The musical answer of a player's action (played over the groove, never cut by the voice cap). */
  answer?: boolean
  /** v0.6.6: a sound-lab tone (shape + cutoff) instead of the instrument's own recipe. */
  voice?: Voice
  /** v0.6.6: level in the lab's scale (MUSIC.labScale), instead of the instrument's gain. */
  level?: number
}

export type MusicMode = "play" | "critical" | "setPiece" | "goalFor" | "goalAgainst" | "idle" | "menu"

/** What the arrangement needs from the match (a snapshot, never the live state). */
export interface MusicSnapshot {
  /** 0 defense, 1 midfield, 2 attack, 3 area (from the user's point of view). */
  level: number
  combo: number
  errorStreak: number
  mode: MusicMode
  /** A special is on (two bars): the full band plays. */
  special?: boolean
}

export type Layer = "kick" | "surdo" | "hat" | "bassRoot" | "bassGroove" | "guitar" | "snare" | "keys" | "lead" | "brass" | "tamborim" | "openHat" | "shaker" | "pad" | "clap"

/** Layers removed first when errors pile up (melody before pulse; the beat never stops). */
const REMOVAL: Layer[] = ["lead", "brass", "keys", "guitar", "tamborim", "shaker", "pad", "openHat"]

/** Sector/performance-driven arrangement: which layers play right now. */
export function activeLayers(s: MusicSnapshot): Set<Layer> {
  const L = new Set<Layer>()
  if (s.mode === "idle") return L
  if (s.mode === "menu") {
    // v0.6.6: the menu's own lighter arrangement (no surdo, no brass, no crowd claps)
    ;["kick", "hat", "bassGroove", "guitar", "lead", "keys", "snare"].forEach((x) => L.add(x as Layer))
    return L
  }
  if (s.mode === "critical") {
    ;["kick", "hat", "pad"].forEach((x) => L.add(x as Layer))
    return L
  }
  if (s.mode === "setPiece" || s.mode === "goalAgainst") {
    ;["kick", "hat", "bassRoot"].forEach((x) => L.add(x as Layer))
    if (s.mode === "setPiece" && s.combo >= 10) L.add("shaker")
    return L
  }
  const level = s.mode === "goalFor" ? 3 : s.level
  ;["kick", "surdo", "hat", "bassRoot"].forEach((x) => L.add(x as Layer))
  if (level >= 1) {
    L.delete("bassRoot")
    ;["bassGroove", "guitar", "snare"].forEach((x) => L.add(x as Layer))
  }
  if (level >= 2) ["keys", "lead"].forEach((x) => L.add(x as Layer))
  if (level >= 3) ["brass", "tamborim", "openHat"].forEach((x) => L.add(x as Layer))
  // combos build the arrangement up (same steps as the combo milestones: x5, x10, x15, x20)
  if (s.combo >= 5) L.add("shaker")
  if (s.combo >= 10) L.add("pad")
  if (s.combo >= 15 || s.mode === "goalFor") L.add("clap")
  if (s.combo >= 20) L.add("openHat")
  if (s.special) ["brass", "openHat", "clap", "tamborim"].forEach((x) => L.add(x as Layer))
  if (s.mode !== "goalFor") {
    let remove = Math.min(3, s.errorStreak)
    for (const r of REMOVAL) {
      if (remove <= 0) break
      if (L.has(r)) {
        L.delete(r)
        remove--
      }
    }
  }
  return L
}

/** The lab's tone with a level in its own scale (MUSIC.labScale converts it to the game's mix). */
const labTone = (inst: Instrument, notes: number[], voice: Voice, level: number, durSec: number, vel = 1): NoteEvent => ({ inst, vel, notes, voice, level, durSec })

/** Goal: the lab's rising arpeggio (triangle with a square an octave below), then a snare. */
const GOAL_ARP = [60, 64, 67, 72, 76]

/**
 * Notes of one sixteenth step for the current arrangement (pure: easy to test). v0.6.6: the parts
 * come from the identity (kick, snare, pulse, surdo, bass line, stabs, melody, keys, fills); the
 * layers, sections, modes and the reaction to errors, combo and sector are the same system for the three.
 */
export function stepEvents(step: number, s: MusicSnapshot, identity: IdentityId = "stadium"): NoteEvent[] {
  const out: NoteEvent[] = []
  const L = activeLayers(s)
  if (!L.size) return out
  const id = IDENTITIES[identity] ?? IDENTITIES.stadium
  const bar = Math.floor(step / 16)
  const i = ((step % 16) + 16) % 16
  const chord = chordAt(bar)
  const c = chord.tones.map((t) => chord.root + t)
  const r = chord.root - 12
  // section A / B / C every 8 bars (bass, percussion, stabs, melody), a fill on its last bar
  const sv = sectionVariant(bar)
  const fillBar = bar % 8 === 7 && i >= 12 && (s.mode === "play" || s.mode === "menu")
  const tension = s.mode === "play" && s.errorStreak >= 2
  const menu = s.mode === "menu"
  const soft = menu ? 0.8 : 1
  const drum = (inst: Instrument, p: Partial<Record<number, number>>, gain = 1) => {
    const v = p[i]
    if (v) out.push({ inst, vel: v * gain })
  }
  if (s.mode === "critical") {
    drum("kick", PATTERNS.heartbeat)
    if (i % 4 === 0) out.push({ inst: "hat", vel: 0.6 })
    if (i === 0) out.push({ inst: "pad", vel: 0.8, notes: [chord.root, chord.root + 5, chord.root + 7, chord.root + 10], durSteps: 16 })
    return out
  }
  // ----------------------------------------------------------------- drums
  const light = s.mode === "setPiece" || s.mode === "goalAgainst"
  if (L.has("kick")) {
    if (fillBar && id.fill.lowInst === "kick" && L.has("snare")) drum("kick", { ...id.kick[sv], ...id.fill.low })
    else drum("kick", light ? PATTERNS.kickLight : id.kick[sv], soft)
  }
  if (L.has("surdo") && id.surdo) {
    if (fillBar && id.fill.lowInst === "surdo") drum("surdo", id.fill.low)
    else drum("surdo", id.surdo, s.level === 0 ? 1.15 : 1)
  }
  if (L.has("snare")) {
    if (fillBar) drum("snare", id.fill.snare)
    else if (!menu || sv > 0) drum("snare", id.snare[sv], menu ? 0.45 : 1)
  }
  if (L.has("hat")) {
    const g = (s.mode === "setPiece" ? 0.6 : 1) * soft
    if (s.level >= 3 && !menu) out.push(...(id.pulse.inst === "shaker" ? [{ inst: "shaker" as Instrument, vel: (i % 4 === 0 ? 0.85 : 0.55) * g }] : [{ inst: "hat" as Instrument, vel: (PATTERNS.hat16[i] ?? 0.4) * g }]))
    else if (i % id.pulse.every === 0) out.push({ inst: id.pulse.inst, vel: (i % 4 === 0 ? 0.75 : 0.48) * g })
  }
  if (L.has("openHat")) drum("openHat", PATTERNS.openHat)
  if (L.has("tamborim") && identity === "world") drum("tamborim", VARIANTS.tamborim[sv])
  if (L.has("shaker") && id.pulse.inst !== "shaker") drum("shaker", PATTERNS.shaker)
  if (L.has("clap")) {
    const v = PATTERNS.clap[i]
    if (v) out.push({ inst: "clap", vel: v, crowd: true })
  }
  // a new section opens with a light cymbal once the attack is on
  if (i === 0 && bar % 8 === 0 && s.mode === "play" && s.level >= 2) out.push({ inst: "crash", vel: 0.3 })
  // ------------------------------------------------------------------ bass
  // the lab's sequencer: the defense darkens it (440 Hz), set pieces keep only the roots
  const dark = s.mode !== "menu" && (s.level === 0 || light)
  const bassVoice: Voice = { ...id.bassVoice, cut: dark ? 440 : id.bassVoice.cut }
  const bassDur = 0.22
  if (tension) {
    // a pedal on the tonic: the harmony waits for the player to recover
    if (i === 0 || i === 8) out.push(labTone("bass", [MUSIC.tonic - 12], bassVoice, LAB.bass, bassDur * 2))
  } else if (L.has("bassGroove")) {
    const iv = id.bass[sv][i]
    if (iv !== null && iv !== undefined) out.push(labTone("bass", [r + iv], bassVoice, LAB.bass, bassDur, soft))
  } else if (L.has("bassRoot") && (i === 0 || i === 8)) out.push(labTone("bass", [r], bassVoice, LAB.bass, bassDur * 2))
  // --------------------------------------------------------- stabs, keys
  if (L.has("guitar") && id.stabs[sv].includes(i)) {
    const notes = c.slice(1)
    // the lab adds the stab's notes at full level each: the synth divides by √n, so scale back up
    out.push(labTone("guitar", notes, id.stabVoice, LAB.stab * Math.sqrt(notes.length), 0.25, soft))
  }
  if (L.has("keys")) {
    for (const [st, v, d, from] of id.keys) {
      if (st !== i) continue
      const notes = identity === "arcade" ? [c[from % c.length] + 12] : c.slice(from, from + 3)
      out.push({ inst: "keys", vel: v * soft, notes, voice: id.keysVoice, level: LAB.keys * Math.sqrt(notes.length), durSteps: d })
    }
  }
  if (L.has("pad") && i === 0) out.push({ inst: "pad", vel: 0.7, notes: chordNotes(chord, 57, 4), durSteps: 16 })
  // ---------------------------------------------------------------- melody
  // the lab's melody: chord tones on the second sixteenth of each beat, every other bar, every bar
  // once the combo is high
  if (L.has("lead") && (i - 1) % 4 === 0 && (s.combo >= 10 || bar % 2 === 1)) {
    const k = id.melody[sv][(i - 1) / 4]
    out.push(labTone("lead", [c[Math.min(k, c.length - 1)] + 12], id.melodyVoice, LAB.melody, 0.16, soft))
  }
  if (L.has("brass")) {
    const v = PATTERNS.brass[i]
    if (v && bar % 2 === 1) out.push({ inst: "brass", vel: v, notes: chordNotes(chord, 65, 3), durSteps: 2 })
  }
  if (s.mode === "goalFor") {
    if (i === 0) out.push({ inst: "crash", vel: 1 })
    if (i < GOAL_ARP.length) {
      out.push(labTone("brass", [GOAL_ARP[i]], { wave: "triangle", cut: 2200 }, 0.065, 0.45))
      out.push(labTone("keys", [GOAL_ARP[i] - 12], { wave: "square", cut: 1600 }, 0.035, 0.45))
    }
    if (i === 3) out.push({ inst: "snare", vel: 1 })
  }
  return out
}