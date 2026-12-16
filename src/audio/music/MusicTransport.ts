import { MUSIC, STEP_MS, type Instrument } from "../../config/music.config"
import type { RhythmCommand } from "../../types/commands"
import { cueFor, holdStep, phraseForNote } from "./ActionSonification"
import { BeatClock } from "./BeatClock"
import { stepEvents, type MusicSnapshot, type NoteEvent } from "./MusicDirector"
import type { Synth } from "./Synth"
import { motifVoicing } from "./MotifVoicing"
import type { IdentityId } from "./MusicIdentity"

/** Layers that only colour the groove: last in the per-step voice budget. */
const TEXTURE = new Set<Instrument>(["hat", "openHat", "shaker", "tamborim", "pad", "keys", "guitar"])

export interface TransportHooks {
  /** Match time now (ms), from the same monotonic clock as inputs and notes. */
  matchNow: () => number
  running: () => boolean
  snapshot: () => MusicSnapshot
  pending: () => readonly RhythmCommand[]
  cues: () => boolean
  /**
   * Audio time now (s) measured precisely (AudioClockSync), at the same instant as `matchNow`.
   * Without it the scheduler reads currentTime, which only moves in render quanta.
   */
  audioNow?: () => number
  /** Extra audio delay to compensate (Bluetooth etc.), ms. */
  audioOffsetMs: () => number
  levels: () => { master: number; music: number; crowd: number }
  /** v0.6.6: own tempo (the menu); a match leaves it out and follows setTempo (the difficulty's grid). */
  bpm?: () => number
}

/**
 * Lookahead scheduler. A timer (not the frame loop) wakes every `tickMs` and schedules all
 * sixteenths that start within `lookaheadMs`, converting match time to AudioContext time.
 * Pausing stops the transport with the simulation; resuming re-anchors the clocks.
 */
export class MusicTransport {
  private timer: ReturnType<typeof setInterval> | null = null
  readonly clock = new BeatClock()
  /** Steps whose time had already passed when scheduled (dropped) or that were clamped to now. */
  late = 0
  clamped = 0
  /** Output latency + user offset of the last tick (ms): answers start after it so they are heard whole. */
  private lead = 0
  /** Output latency of the last tick (ms), when the clock is not measured (see `tick`). */
  private outLat = 0
  private nextStep = -1
  /** v0.6.6 hotfix: answer events that arrived after their step was already sent, played on that step. */
  catchUp = 0
  private snap: MusicSnapshot | null = null
  private phrases = new Map<number, NoteEvent[]>()
  /** Steps where a motif plays: the groove layer of the same instrument is left out there. */
  private yieldTo = new Map<number, string>()
  private cued = new Set<number>()
  private wasRunning = false
  scheduled = 0
  /** v0.6.6: events left out by the per-step budget (MUSIC.maxVoicesPerStep), texture first. */
  capped = 0
  /** v0.6.6: the musical identity of this transport (chosen before it starts, never changed while it runs). */
  identity: IdentityId = "stadium"
  /** Snapshot whose arrangement changes wait for the next bar (a new mode is taken on the next beat). */
  private pendingSnap: MusicSnapshot | null = null

  constructor(readonly synth: Synth, private readonly hooks: TransportHooks) {}

  /** Length of a sixteenth (ms): the match's live tempo, or the transport's own one. */
  private get stepMs(): number {
    const b = this.hooks.bpm?.()
    return b ? 60000 / b / MUSIC.stepsPerBeat : STEP_MS
  }

  private get beatMs(): number {
    return this.stepMs * MUSIC.stepsPerBeat
  }

  /**
   * v0.6.6: the arrangement follows the match on musical boundaries. A change of mode (critical
   * save, set piece, goal) or a special is taken on the next beat; the rest (sector, combo, errors)
   * waits for the first sixteenth of the next bar, so layers never enter or leave mid-phrase.
   */
  private refresh(s: number): void {
    const next = this.hooks.snapshot()
    const cur = this.snap
    if (!cur || next.mode !== cur.mode || !!next.special !== !!cur.special || s % (MUSIC.stepsPerBeat * MUSIC.beatsPerBar) === 0) {
      this.snap = next
      this.pendingSnap = null
    } else this.pendingSnap = next
  }

  start(): void {
    this.timer = setInterval(() => this.tick(), MUSIC.tickMs)
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.synth.dispose()
  }

  /**
   * Correct action: its musical answer is the button's own instrument (the sound lab's press). Its
   * first sound starts on the press itself, as in the lab; the rest of the phrase (second tone,
   * cymbal) follows on the next sixteenths of the grid. v0.7.0: before, the whole answer waited for
   * the next sixteenth (up to one step after the press), so the old judgement sample, which played
   * at once, was what the player heard on every press.
   */
  onJudged(c: RhythmCommand): void {
    if (!c.judgement || c.resolvedMs === undefined) return
    const step = Math.floor((this.hooks.matchNow() + this.lead) / this.stepMs)
    for (const { offset, ev } of phraseForNote(c, c.judgement, step)) this.enqueue(step + offset, ev)
  }

  /**
   * v0.6.6 hotfix: the answer step (now + 20 ms + output latency) usually sits inside the lookahead
   * window that the last tick already sent to the synth. Kept for that step, the event was never
   * played: answers whose sound is on the press itself (all of them since the sound lab) went silent
   * or came a sixteenth or two late, on every press. An event for a step already sent is now played
   * at once, on the audio time of that same step (still on the grid, never earlier than now).
   */
  private enqueue(s: number, ev: NoteEvent): void {
    if (this.wasRunning && s < this.nextStep) {
      const ctx = this.synth.ctx
      const t = Math.max(this.clock.toAudio(s * this.stepMs, this.outLat, this.hooks.audioOffsetMs()), ctx.currentTime)
      this.synth.play(ev, t, this.stepMs / 1000)
      this.scheduled++
      this.catchUp++
      return
    }
    const list = this.phrases.get(s) ?? []
    list.push(ev)
    this.phrases.set(s, list)
  }

  /**
   * A special just started: a crash and a brass stab on the next sixteenth, answered a beat later
   * (its musical signature; the pitch of the answer is the move's own). Pre-scheduled like the rest.
   */
  special(kind: string): void {
    const step = Math.ceil((this.hooks.matchNow() + 20 + this.lead) / this.stepMs)
    const t = MUSIC.tonic
    const answer: Record<string, number[]> = {
      "power-shot": [t + 12, t + 16, t + 19],
      cross: [t + 14, t + 17, t + 21],
      "super-run": [t + 16, t + 19, t + 23],
      "vision-pass": [t + 17, t + 21, t + 24],
      "total-press": [t + 7, t + 10, t + 14],
      "monster-save": [t + 5, t + 9, t + 12],
    }
    const add = (s: number, ev: NoteEvent) => this.enqueue(s, ev)
    add(step, { inst: "crash", vel: 1 })
    add(step, { inst: "brass", vel: 1, notes: [t + 12, t + 16, t + 19], durSteps: 2 })
    add(step + MUSIC.stepsPerBeat, { inst: "brass", vel: 0.95, notes: answer[kind] ?? [t + 12, t + 16, t + 19], durSteps: 6 })
  }

  /**
   * Rhythm Playbook: the musical signature of a phrase family, one bar over the groove from the
   * phrase's first beat (scheduled ahead like everything else). Defense sits an octave lower.
   */
  motif(signature: string, atMs: number, defense: boolean): number {
    let n = 0
    for (const note of motifVoicing(signature, Math.round(atMs / this.stepMs), defense)) {
      if (note.step * this.stepMs < this.hooks.matchNow() + this.lead) continue
      const list = this.phrases.get(note.step) ?? []
      list.push({ inst: note.inst, vel: MUSIC.motifVel * (note.head ? 1.1 : 1), notes: [note.midi], durSteps: note.durSteps })
      this.phrases.set(note.step, list)
      // the groove's own part on that instrument steps aside while the motif speaks (0.10 audio audit:
      // same timbre, same register = the signature was buried); nothing is added to fill the gap
      for (let k = 0; k < note.durSteps; k++) this.yieldTo.set(note.step + k, note.inst)
      n++
    }
    return n
  }

  tick(): void {
    const ctx = this.synth.ctx
    const h = this.hooks
    const run = h.running() && ctx.state === "running"
    if (!run) {
      if (this.wasRunning) this.synth.silence()
      this.wasRunning = false
      return
    }
    const now = h.matchNow()
    const measured = h.audioNow?.()
    // with a measured clock (AudioClockSync) audio time is the time being *heard*: the output
    // latency the browser knows is already inside it; otherwise currentTime minus outputLatency
    const heard = measured !== undefined && Number.isFinite(measured)
    const audioNow = heard ? measured : ctx.currentTime
    const outLat = heard ? 0 : ((ctx as AudioContext & { outputLatency?: number }).outputLatency ?? ctx.baseLatency ?? 0) * 1000
    // how far ahead of the heard instant a sound must be handed over (output latency + the user's
    // audio offset): the lookahead window starts after it, so a high-latency output (Bluetooth)
    // still gets every step in time instead of finding them already gone
    const lead = Math.max(0, heard ? (ctx.currentTime - audioNow) * 1000 : outLat) + Math.max(0, h.audioOffsetMs())
    this.lead = lead
    this.outLat = outLat
    const lv = h.levels()
    this.synth.setLevels(lv.master, lv.music, lv.crowd)
    if (!this.wasRunning) {
      // (re)start on the first sixteenth that can still be heard on time: no backlog after a pause
      // (a fresh anchor, not a jump)
      this.nextStep = Math.ceil((now + lead) / this.stepMs)
      this.snap = null
      this.clock.reset()
      this.wasRunning = true
    }
    this.clock.update(now, audioNow)
    const until = now + MUSIC.lookaheadMs + lead
    const stepMs = this.stepMs
    while (this.nextStep * stepMs < until) {
      const s = this.nextStep++
      const tMatch = s * stepMs
      if (!this.snap) this.refresh(s)
      else if (s % MUSIC.stepsPerBeat === 0) {
        this.refresh(s)
        if (this.pendingSnap && s % (MUSIC.stepsPerBeat * MUSIC.beatsPerBar) === 0) this.snap = this.pendingSnap
      }
      const snap = this.snap!
      const yielded = this.yieldTo.get(s)
      const groove = yielded ? stepEvents(s, snap, this.identity).filter((e) => e.inst !== yielded) : stepEvents(s, snap, this.identity)
      this.yieldTo.delete(s)
      // v0.6.6: the player's answers and holds first, then the cues, the groove's core (beat, bass,
      // melody) and its texture last: the per-step budget never drops a response or a cue
      const answers: NoteEvent[] = []
      const ph = this.phrases.get(s)
      if (ph) {
        // v0.4.1: the groove of that step steps back a little, so the action's instrument is heard building the music
        for (const e of groove) e.vel *= MUSIC.answerDuck
        answers.push(...ph)
        this.phrases.delete(s)
      }
      // holds sound while they are kept (stops as soon as the column is released)
      for (const c of h.pending()) {
        if (!c.holding) continue
        const k = s - Math.round(c.idealMs / stepMs)
        if (k <= 0) continue
        const e = holdStep(c.action, k, s)
        if (e) answers.push(e)
      }
      const cues: NoteEvent[] = []
      if (h.cues()) for (const c of h.pending()) {
        if (this.cued.has(c.id) || c.state !== "pending") continue
        // one question per phrase: touches, first touches and lead-ins ride on it
        if (c.role === "sub") continue
        const cueStep = Math.round((c.idealMs - MUSIC.cueBeats * this.beatMs) / stepMs)
        if (cueStep === s) {
          this.cued.add(c.id)
          cues.push(cueFor(c.lane, s))
          if (c.kind === "chord" && c.lane2 !== undefined) cues.push(cueFor(c.lane2, s))
        }
      }
      if (this.cued.size > 512) this.cued.clear()
      const evs = [...answers, ...cues, ...groove.filter((e) => !TEXTURE.has(e.inst)), ...groove.filter((e) => TEXTURE.has(e.inst))]
      let t = this.clock.toAudio(tMatch, outLat, h.audioOffsetMs())
      if (t < ctx.currentTime - 0.03) {
        this.late++
        continue
      }
      if (t < ctx.currentTime) this.clamped++
      t = Math.max(t, ctx.currentTime)
      if (evs.length > MUSIC.maxVoicesPerStep) this.capped += evs.length - MUSIC.maxVoicesPerStep
      for (const e of evs.slice(0, MUSIC.maxVoicesPerStep)) {
        this.synth.play(e, t, stepMs / 1000)
        this.scheduled++
      }
    }
    for (const k of this.phrases.keys()) if (k < this.nextStep - 64) this.phrases.delete(k)
    for (const k of this.yieldTo.keys()) if (k < this.nextStep - 64) this.yieldTo.delete(k)
  }
}
