import { ATTACK_ACTS, type Act, type Chart, type ChartNote, type CompiledSub, type PhraseSide, type Segment } from "./types"

const ACTS = new Set<Act>(["P", "C", "CH", "D", "M", "PR", "CA", "DU", "DEF"])

/**
 * Chart notation: one token per step, separated by spaces.
 *   .        rest
 *   P C CH D M PR CA DU DEF   a tap of that action
 *   C~4      hold for 4 steps
 *   P+CH     chord (both columns together)
 *   CH!      the phrase's special (gold note)
 *   |        safe interruption point before the next note (takes no step)
 */
export function parseChart(src: string): Chart {
  const notes: ChartNote[] = []
  let step = 0
  let safe = false
  for (const tok of src.trim().split(/\s+/)) {
    if (tok === "|") {
      safe = true
      continue
    }
    if (tok !== ".") {
      const m = /^([A-Z]+)(?:\+([A-Z]+))?(?:~(\d+))?(!)?$/.exec(tok)
      if (!m || !ACTS.has(m[1] as Act) || (m[2] && !ACTS.has(m[2] as Act))) throw new Error(`token inválido "${tok}"`)
      const n: ChartNote = { step, act: m[1] as Act }
      if (m[2]) n.act2 = m[2] as Act
      if (m[3]) n.len = Number(m[3])
      if (m[4]) n.special = true
      if (safe) n.safe = true
      notes.push(n)
      safe = false
    }
    step++
  }
  return { notes }
}

/** Steps a chart covers (written length). */
export const chartSteps = (src: string): number => src.trim().split(/\s+/).filter((t) => t !== "|").length

/** Back to the notation (editor export, duplicate detection). */
export function formatChart(c: Chart, steps: number): string {
  const out: string[] = []
  const by = new Map(c.notes.map((n) => [n.step, n]))
  for (let s = 0; s < steps; s++) {
    const n = by.get(s)
    if (!n) {
      out.push(".")
      continue
    }
    if (n.safe) out.push("|")
    out.push(`${n.act}${n.act2 ? "+" + n.act2 : ""}${n.len ? "~" + n.len : ""}${n.special ? "!" : ""}`)
  }
  return out.join(" ")
}

const isTap = (n: ChartNote) => !n.len && !n.act2
const isRun = (a: Act) => a === "C" || a === "D"

/**
 * Chart → football actions. Each segment is one action of the simulation (its main note) with the
 * phrase notes attached to it: the receiver's first touch after a pass, touches and feints during
 * a run, closing-down steps before a tackle. Pure and deterministic (tested).
 */
export function compile(chart: Chart, side: PhraseSide, opts: { setPiece?: boolean; sub?: number } = {}): Segment[] {
  // step thresholds below are written for eighths; a sixteenth grid (sub 4) doubles them
  const K = (opts.sub ?? 2) / 2
  if (opts.setPiece) {
    // a restart: CONDUÇÃO / DRIBLE taps before the first pass or shot are the taker's run-up
    // (AJEITA / paradinha), steps of that first action, never a run with the ball
    const sorted = [...chart.notes].sort((a, b) => a.step - b.step)
    const k = sorted.findIndex((n) => !(isRun(n.act) && isTap(n)))
    if (k > 0) {
      const segs = compile({ notes: sorted.slice(k) }, side, { sub: opts.sub })
      if (segs.length) segs[0].subs.unshift(...sorted.slice(0, k).map((n): CompiledSub => ({ step: n.step, act: n.act, kind: "tap", role: "prep" })))
      return segs
    }
  }
  const ns = [...chart.notes].sort((a, b) => a.step - b.step)
  const segs: Segment[] = []
  let pendingClose: CompiledSub[] = []
  const attack = side === "attack"
  for (let i = 0; i < ns.length; i++) {
    const n = ns[i]
    if (attack || ATTACK_ACTS.includes(n.act)) {
      // ---------------------------------------------------------- attack
      if (n.act2) {
        const pair = new Set([n.act, n.act2])
        const shot = pair.has("CH")
        const prev = segs[segs.length - 1]
        segs.push({
          step: n.step,
          act: shot ? "CH" : n.act === "D" ? "C" : n.act,
          act2: shot ? (n.act === "CH" ? n.act2 : n.act) : n.act === "D" ? "D" : n.act2,
          kind: "chord",
          special: n.special,
          safe: !!n.safe,
          subs: [],
          firstTime: shot && prev?.act === "P" && !prev.subs.some((s) => s.role === "recv"),
        })
        continue
      }
      if (n.len) {
        const seg: Segment = { step: n.step, act: n.act, kind: "hold", len: n.len, special: n.special, safe: !!n.safe, subs: [] }
        // hold + tap: taps of the other thumb inside the hold are feints of the run
        while (i + 1 < ns.length && ns[i + 1].step < n.step + n.len && isTap(ns[i + 1]) && ns[i + 1].act === "D") {
          i++
          seg.subs.push({ step: ns[i].step, act: "D", kind: "tap", role: "feint" })
        }
        segs.push(seg)
        continue
      }
      if (n.act === "P") {
        const seg: Segment = { step: n.step, act: "P", kind: "tap", special: n.special, safe: !!n.safe, subs: [] }
        // the receiver's first touch (domínio): a CONDUÇÃO tap 2–4 steps later; DRIBLE taps around
        // it are the receiver's body feints (hard ornaments), never a new action
        let j = i + 1
        const feintsBefore: number[] = []
        while (j < ns.length && ns[j].act === "D" && isTap(ns[j]) && ns[j].step - n.step <= 4 * K) feintsBefore.push(j++)
        const rc = ns[j]
        if (rc && rc.act === "C" && isTap(rc) && rc.step - n.step >= 2 * K && rc.step - n.step <= 4 * K && feintsBefore.every((k) => ns[k].step < rc.step)) {
          for (const k of feintsBefore) seg.subs.push({ step: ns[k].step, act: "D", kind: "tap", role: "feint" })
          seg.subs.push({ step: rc.step, act: "C", kind: "tap", role: "recv" })
          i = j
          // feints right after the first touch, before the receiver's next action
          while (i + 1 < ns.length && ns[i + 1].act === "D" && isTap(ns[i + 1]) && ns[i + 1].step - rc.step <= 2 * K && !(ns[i + 2] && ns[i + 2].step - ns[i + 1].step < K)) {
            const after = ns[i + 2]
            if (!after || after.act === "D") break
            i++
            seg.subs.push({ step: ns[i].step, act: "D", kind: "tap", role: "feint" })
          }
        }
        segs.push(seg)
        continue
      }
      if (n.act === "CH") {
        const prev = segs[segs.length - 1]
        segs.push({ step: n.step, act: "CH", kind: "tap", special: n.special, safe: !!n.safe, subs: [], firstTime: prev?.act === "P" && !prev.subs.some((s) => s.role === "recv") })
        continue
      }
      // a run (CONDUÇÃO or DRIBLE): it takes the touches and feints that follow
      const nx = ns[i + 1]
      if (n.act === "D" && nx && nx.act === "D" && isTap(nx) && nx.step - n.step <= 2 * K) {
        // finta dupla: two presses of the same column
        segs.push({ step: n.step, act: "D", kind: "double", special: n.special, safe: !!n.safe, subs: [{ step: nx.step, act: "D", kind: "double", role: "feint" }] })
        i++
        continue
      }
      const seg: Segment = { step: n.step, act: n.act, kind: "tap", special: n.special, safe: !!n.safe, subs: [] }
      while (i + 1 < ns.length && isTap(ns[i + 1]) && isRun(ns[i + 1].act) && !ns[i + 1].special) {
        i++
        seg.subs.push({ step: ns[i].step, act: ns[i].act, kind: "tap", role: ns[i].act === "D" ? "feint" : "touch" })
      }
      // touches on consecutive steps, alternating thumbs: a burst
      // the run opening with three or more notes on consecutive steps (alternating thumbs): a burst
      let k = 0
      while (k < seg.subs.length && seg.subs[k].step - (k ? seg.subs[k - 1].step : seg.step) === K) k++
      if (k >= 2) {
        seg.kind = "burst"
        for (let q = 0; q < k; q++) seg.subs[q].kind = "burst"
      }
      segs.push(seg)
      continue
    }
    // ------------------------------------------------------------ defense
    if (n.act === "M" && isTap(n)) {
      // closing down before the next tackle; the last one of the phrase is the answer itself
      const more = ns.slice(i + 1).some((m) => m.act !== "M" || !isTap(m))
      if (more) {
        pendingClose.push({ step: n.step, act: "M", kind: "tap", role: "close" })
        continue
      }
      // 0.10: a MARCAÇÃO right after the previous answer (under four steps) is that defender still
      // tracking his man (a closing step), not a new answer: the opponent cannot play a new action
      // every half beat, so as an answer it would always come late and drag the phrase off its beat
      const prev = segs[segs.length - 1]
      if (prev && !pendingClose.length && !n.special && n.step - prev.step < 4 * K) {
        prev.subs.push({ step: n.step, act: "M", kind: "tap", role: "close" })
        continue
      }
      segs.push({ step: n.step, act: "M", kind: "tap", special: n.special, safe: !!n.safe, subs: pendingClose })
      pendingClose = []
      continue
    }
    const seg: Segment = { step: n.step, act: n.act, kind: n.act2 ? "chord" : n.len ? "hold" : "tap", special: n.special, safe: !!n.safe || pendingClose.length === 0, subs: pendingClose }
    if (n.act2) {
      // DOBRA: the tackle (DISPUTA) with PRESSÃO as the second finger
      const pair = new Set([n.act, n.act2])
      seg.act = pair.has("DU") ? "DU" : n.act
      seg.act2 = pair.has("DU") ? (n.act === "DU" ? n.act2 : n.act) : n.act2
    }
    if (n.len) seg.len = n.len
    pendingClose = []
    segs.push(seg)
  }
  return segs
}

/**
 * Easy chart from the normal one: the recognisable core. Chords keep their main action, doubles
 * and bursts become one note, holds stay, phrase ornaments go except the receiver's first touch and
 * one closing step. The validator then checks it against the easy spacing.
 */
export function simplify(chart: Chart, side: PhraseSide, sub = 2): Chart {
  const K = sub / 2
  const segs = compile(chart, side, { sub })
  const out: ChartNote[] = []
  for (const s of segs) {
    const main: ChartNote = { step: s.step, act: s.act, safe: s.safe }
    if (s.kind === "hold" && s.len) main.len = s.len
    if (s.special) main.special = true
    // a first-time finish keeps its shape (the chord becomes the shot alone)
    out.push(main)
    // a burst stays a burst of three (the easy RAJADA)
    if (s.kind === "burst") for (const x of s.subs.filter((y) => y.kind === "burst").slice(0, 2)) out.push({ step: x.step, act: x.act })
    const recv = s.subs.find((x) => x.role === "recv")
    if (recv) out.push({ step: recv.step, act: recv.act })
    const close = s.subs.filter((x) => x.role === "close")
    if (close.length) out.push({ step: close[close.length - 1].step, act: "M" })
  }
  // touches and feints of a run stay where they leave room (two steps on each side): the easy
  // track keeps breathing evenly instead of long holes between the main actions
  const taken = new Set(out.map((n) => n.step))
  const holds = out.filter((n) => n.len).map((n) => [n.step, n.step + n.len!])
  const free = (st: number) => [...taken].every((t) => Math.abs(t - st) >= 2 * K) && holds.every(([a, b]) => st < a - K || st > b + K)
  for (const s of segs)
    for (const x of s.subs)
      if ((x.role === "touch" || x.role === "feint") && x.kind === "tap" && free(x.step) && !taken.has(x.step)) {
        out.push({ step: x.step, act: x.act })
        taken.add(x.step)
      }
  return { notes: out.sort((a, b) => a.step - b.step) }
}
