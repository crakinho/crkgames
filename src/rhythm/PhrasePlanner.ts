import type { SeededRandom } from "../core/SeededRandom"
import type { TempoProfile } from "../config/tempo.config"
import { thumbOf } from "../config/tempo.config"
import { ACTION_LANE, type ActionId, type NoteKind } from "../types/commands"
import type { PhraseSpecId, StepRole } from "./phrases/PhraseCatalog"
import { onGrid, pairGap } from "./ThumbRules"

/** A phrase note around the main note of a plan (absolute match time). */
export interface SubNote {
  t: number
  action: ActionId
  kind: NoteKind
  role: StepRole
  /** v0.6.1 HOLD + HOLD: a held phrase note (ms). */
  holdMs?: number
  /** v0.6.1 pairs: the athlete of this note when it is not the main note's (the second defender). */
  actorId?: number
  /** v0.6.1: this note and the main one make a rhythmic pair (one column of each thumb). */
  pair?: "hold-tap" | "tap-tap" | "hold-hold"
}

/** Input type chosen for one planned note, with the phrase notes around it. */
export interface Decoration {
  kind: NoteKind
  holdMs?: number
  action2?: ActionId
  tag?: string
  /** Phrase this note belongs to (PhraseCatalog); undefined = a plain note. */
  spec?: PhraseSpecId
  /** The set-up touch takes time: the main action moves this much later (ms, 0 or absent = on time). */
  delayMs?: number
  /** Notes before the main one (set-up, closing down) and after it (touches, feints, first touch). */
  subs: SubNote[]
  /** Rhythm Playbook gold note (always a special note). */
  gold?: boolean
}

export interface PhraseInput {
  /** The user's note: attack action, or defensive answer. */
  action: ActionId
  attack: boolean
  /** Main note time and the moment the football frees the next action (end of run, arrival). */
  t: number
  freeUntil: number
  /** Earliest time a lead-in note can use (visible on the track, after the previous note). */
  earliestLeadIn: number
  /** The plan is a first-time finish (shot right after a pass). */
  firstTimeShot: boolean
  /** A second user defender is close enough to double-team the carrier. */
  secondDefender: boolean
  /** The opponent's action is a run (carry / dribble) that a tackle can meet. */
  opponentRun: boolean
  /** attack pass: when the ball reaches the receiver (first touch). */
  arrivalMs?: number
  /** The next note is a first-time finish at the arrival: no first-touch note then. */
  nextFirstTime?: boolean
  /** The actor already has the ball and no marker is within 1.6 m (time for a set-up touch). */
  setUpRoom?: boolean
  /** A marker is close ahead of the carrier (a feint during a sprint makes sense). */
  markerAhead?: boolean
}

/**
 * Chooses the input type of each note from the football situation, never to fill beats:
 *
 * - hold:   CONDUÇÃO with room to run = arrancada (sprint while held); PRESSÃO = pressão coletiva.
 * - chord:  PASSE + CHUTE = finalização de primeira; CONDUÇÃO + DRIBLE = arrancada técnica (a marker
 *           ahead); PRESSÃO + DISPUTA = dobra de marcação.
 *           Chords always use one column of each thumb.
 * - double: DRIBLE = finta dupla (two separate presses of the same column).
 * - burst:  a dribbling run split into touches and feints (CONDUÇÃO / DRIBLE alternating thumbs);
 *           each hit is one touch of the ball.
 * - lead-in (defense): MARCAÇÃO → DISPUTA/CARRINHO = recuperação organizada.
 */
export class PhrasePlanner {
  constructor(
    private readonly profile: TempoProfile,
    private readonly rng: SeededRandom,
    /** Grid unit (ms) and beat (ms) of the current tempo. */
    private readonly unitMs: number,
    private readonly beatMs: number,
  ) {}

  /** Spacing between a note of `a` and one of `b`: the grid step, or more when one thumb does both. */
  private sep(a: ActionId, b: ActionId): number {
    return Math.max(this.unitMs, onGrid(pairGap(ACTION_LANE[a], ACTION_LANE[b], this.profile.thumb), this.unitMs))
  }

  decorate(i: PhraseInput): Decoration {
    const P = this.profile.types
    const r = this.rng
    const room = i.freeUntil - i.t
    const gap = Math.max(this.unitMs, this.beatMs / 2)
    if (i.attack) {
      if (i.action === "shot" && i.firstTimeShot && r.chance(P.chord)) return { kind: "chord", action2: "pass", tag: "DE PRIMEIRA", spec: "de-primeira", subs: [] }
      // ARRANCADA TÉCNICA: carry and feint at once past the marker in front (one column of each thumb)
      if (i.action === "carry" && i.markerAhead && thumbOf(ACTION_LANE.carry) !== thumbOf(ACTION_LANE.dribble) && r.chance(P.chord * 0.35))
        return { kind: "chord", action2: "dribble", tag: "ARRANCADA TÉCNICA", spec: "arrancada-tecnica", subs: [] }
      if (i.action === "carry" && room >= this.beatMs * 1.1 && r.chance(P.hold)) {
        const beats = Math.max(this.profile.holdBeats[0], Math.min(this.profile.holdBeats[1], Math.floor((room - this.unitMs * 0.5) / this.beatMs)))
        const holdMs = beats * this.beatMs
        // ARRANCADA + FINTA: while the left thumb holds CONDUÇÃO, the right one feints (DRIBLE) halfway
        if (beats >= 2 && i.markerAhead && thumbOf(ACTION_LANE.carry) !== thumbOf(ACTION_LANE.dribble) && r.chance(this.profile.overlap)) {
          // one feint per marker on the way: halfway for two beats, at each third for three or more
          const n = beats >= 3 ? 2 : 1
          const subs: SubNote[] = []
          for (let k = 1; k <= n; k++) subs.push({ t: i.t + Math.round((holdMs * k) / (n + 1) / this.unitMs) * this.unitMs, action: "dribble", kind: "tap", role: "feint", pair: "hold-tap" })
          return { kind: "hold", holdMs, tag: "ARRANCADA", spec: "arrancada-finta", subs }
        }
        return { kind: "hold", holdMs, tag: "ARRANCADA", spec: "arrancada", subs: [] }
      }
      if (i.action === "dribble" && r.chance(P.double)) {
        const g2 = Math.max(gap, this.sep("dribble", "dribble"))
        if (room >= g2 + this.unitMs * 0.5) return { kind: "double", tag: "FINTA DUPLA", spec: "finta-dupla", subs: [{ t: i.t + g2, action: "dribble", kind: "double", role: "feint" }] }
      }
      if (i.action === "dribble" || i.action === "carry") {
        const burst = this.burst(i, room)
        if (burst) return burst
      }
      // AJEITA: a set-up touch (CONDUÇÃO) before a pass or a shot, when the actor has the ball. The
      // touch takes time: if the note before leaves no room, the action comes up to 1.5 steps later.
      let delay = 0
      const wantPrep = i.setUpRoom && !(i.action === "shot" && i.firstTimeShot) && (i.action === "shot" || i.action === "pass") && r.chance(this.profile.prep)
      // AJEITA uses CONDUÇÃO: before a pass the same thumb has to travel to PASSE, so it comes earlier
      const pg = Math.max(gap, this.sep("carry", i.action))
      if (wantPrep && i.t - pg < i.earliestLeadIn) delay = Math.ceil((i.earliestLeadIn - (i.t - pg)) / this.unitMs - 1e-6) * this.unitMs
      const prep = wantPrep && delay <= pg * 1.5
      const t = i.t + (prep ? delay : 0)
      const d = prep && delay > 0 ? delay : undefined
      if (i.action === "shot" && prep) return { kind: "tap", spec: "chute-preparado", delayMs: d, subs: [{ t: t - pg, action: "carry", kind: "tap", role: "prep" }] }
      if (i.action === "pass") {
        const subs: SubNote[] = []
        if (prep) subs.push({ t: t - pg, action: "carry", kind: "tap", role: "prep" })
        // the receiver's first touch (domínio orientado) when the ball arrives: CONDUÇÃO after PASSE, same thumb
        if (i.arrivalMs && !i.nextFirstTime && r.chance(this.profile.touch)) {
          const at = Math.ceil((i.arrivalMs + (t - i.t) - 1e-6) / this.unitMs) * this.unitMs
          if (at - t >= Math.max(gap, this.sep("pass", "carry"))) subs.push({ t: at, action: "carry", kind: "tap", role: "recv" })
        }
        if (subs.length) return { kind: "tap", spec: prep ? "passe-preparado" : "passe", delayMs: d, subs }
      }
      return { kind: "tap", subs: [] }
    }
    // defense
    if ((i.action === "duel" || i.action === "press") && i.secondDefender && r.chance(P.chord)) return { kind: "chord", action2: "press", tag: "DOBRA", spec: "dobra", subs: [] }
    if (i.action === "press" && r.chance(P.hold)) {
      const beats = this.rng.chance(0.5) ? this.profile.holdBeats[0] : this.profile.holdBeats[1]
      return { kind: "hold", holdMs: beats * this.beatMs, tag: "PRESSÃO TOTAL", spec: "pressao-total", subs: [] }
    }
    // closing the carrier down before the tackle: one MARCAÇÃO per step (recuperação organizada)
    if ((i.action === "duel" || i.action === "slide" || i.action === "press") && r.chance(this.profile.leadIn)) {
      const step = Math.max(this.unitMs * 2, this.beatMs / 2, this.sep("mark", "mark"))
      // the last MARCAÇÃO before the tackle: more room when the same thumb does both (PRESSÃO)
      const last = Math.max(step, this.sep("mark", i.action))
      // closing down in steps: one on Easy, up to two on Normal, two or three on Hard
      const want = P.burst > 0 ? this.rng.int(this.profile.burst[1] >= 7 ? 2 : 1, this.profile.burst[1] >= 6 ? 3 : 2) : 1
      const subs: SubNote[] = []
      for (let k = want; k >= 1; k--) {
        const t = i.t - last - (k - 1) * step
        if (t >= i.earliestLeadIn) subs.push({ t, action: "mark", kind: "tap", role: "close" })
      }
      if (subs.length) return { kind: "tap", tag: "RECUPERAÇÃO", spec: "recuperacao", subs }
    }
    return { kind: "tap", subs: [] }
  }

  /** Touches and feints during a run, alternating thumbs (fast) or on one column (slower grid). */
  private burst(i: PhraseInput, room: number): Decoration | null {
    const [lo, hi] = this.profile.burst
    if (this.profile.types.burst <= 0 || !this.rng.chance(this.profile.types.burst)) return null
    const alternate = thumbOf(ACTION_LANE.carry) !== thumbOf(ACTION_LANE.dribble)
    // alternating thumbs can be quick; one column alone needs the same-column gap
    const step = alternate ? this.sep("carry", "dribble") : Math.max(this.unitMs, this.beatMs / 2, this.sep(i.action, i.action))
    let n = this.rng.int(lo, hi)
    // all touches inside the run, the last one half a unit before the next action
    while (n >= 3 && (n - 1) * step > room - this.unitMs * 0.5) n--
    if (n < 3) return null
    const subs: SubNote[] = []
    for (let k = 1; k < n; k++) {
      const action: ActionId = alternate ? (k % 2 ? (i.action === "carry" ? "dribble" : "carry") : i.action) : i.action
      subs.push({ t: i.t + k * step, action, kind: "burst", role: action === "dribble" ? "feint" : "touch" })
    }
    return { kind: "burst", tag: n >= 5 ? "SEQUÊNCIA" : undefined, spec: "sequencia", subs }
  }
}
