import Phaser from "phaser"
import { BEAT_MS } from "../../config/music.config"
import type { MatchSession } from "../../match/MatchSession"
import { matchSignal, SIGNAL_COLOR, SIGNALS, type Conclusion, type MatchSignal, type PlayPreview, type PlayProgress } from "../../presentation/MatchSignals"
import type { HudLayout } from "../layout/HudLayout"
import { TOKENS } from "../theme/tokens"
import { FONT } from "../theme/Typography"

/**
 * 0.12 §21 UI proposals (prototypes, switchable with ?ui=a|b|c; without it the approved HUD is
 * untouched). All three draw the same readings (PlayAnnouncer, matchSignal) in different places
 * and styles:
 * - A "Retro Arcade": ISS-style navy plates and outlined bitmap text, away from the track.
 * - B "Rhythm Performance": everything lives on the track, over the receivers / the zone.
 * - C "Signature Hybrid": a state chip under the score bug and a side card for the play.
 * They never touch the gradient, the columns, the notes or the buttons.
 */
export type UiProposal = "a" | "b" | "c"

export const UI_PROPOSALS: Record<UiProposal, string> = { a: "A RETRO ARCADE", b: "B RHYTHM PERFORMANCE", c: "C SIGNATURE HYBRID" }

/** 7x7 pixel glyphs (state icons and play categories). */
const GLYPH: Record<string, string[]> = {
  arrow: ["...#...", "..###..", ".#####.", "...#...", "...#...", "...#...", "......."],
  shield: [".#####.", "#######", "#######", "#######", ".#####.", "..###..", "...#..."],
  versus: ["#.....#", ".#...#.", "..#.#..", "...#...", "..#.#..", ".#...#.", "#.....#"],
  alert: ["...#...", "..###..", "..#.#..", ".##.##.", ".#####.", "##.#.##", "#######"],
  bolt: ["....##.", "...##..", "..##...", ".######", "...##..", "..##...", ".##...."],
  flag: ["#......", "####...", "######.", "####...", "#......", "#......", "#......"],
  star: ["...#...", "...#...", "#######", ".#####.", "..###..", ".##.##.", "##...##"],
  zigzag: ["#......", ".#...#.", "..#.#.#", "...#...", "..#.#..", ".#...#.", "#......"],
  target: ["..###..", ".#...#.", "#..#..#", "#.###.#", "#..#..#", ".#...#.", "..###.."],
}
const CATEGORY_GLYPH: Record<string, string> = { construcao: "arrow", dribles: "zigzag", contra: "bolt", finalizacao: "target", recuperacao: "shield", critica: "alert", especial: "star", "bola-parada": "flag" }

const C = TOKENS.color

export class SignalsView {
  private g: Phaser.GameObjects.Graphics
  private stateTxt: Phaser.GameObjects.BitmapText
  private nameTxt: Phaser.GameObjects.BitmapText
  private infoTxt: Phaser.GameObjects.BitmapText
  private endTxt: Phaser.GameObjects.BitmapText
  private endShadow: Phaser.GameObjects.BitmapText
  private L!: HudLayout
  /** Width kept free at the right end of the landscape track (the special button). */
  rightInset = 0
  /** v0.4: a precision bar (shot / save) is on screen: state chip and preview stay hidden. */
  suppress = false
  /** Freeze the readings (screenshots of the prototypes). */
  frozen: { signal?: MatchSignal; preview?: PlayPreview | null; progress?: PlayProgress | null; conclusion?: Conclusion | null; now?: number } | null = null

  constructor(scene: Phaser.Scene, private readonly session: MatchSession, readonly kind: UiProposal) {
    this.g = scene.add.graphics().setDepth(40)
    this.stateTxt = scene.add.bitmapText(0, 0, FONT.label, "", 11).setDepth(41)
    this.nameTxt = scene.add.bitmapText(0, 0, FONT.label, "", 11).setDepth(41)
    this.infoTxt = scene.add.bitmapText(0, 0, FONT.label, "", 8).setDepth(41)
    this.endShadow = scene.add.bitmapText(0, 0, FONT.display, "", 22).setOrigin(0.5, 0.5).setDepth(41).setTint(0x000000).setAlpha(0.5)
    this.endTxt = scene.add.bitmapText(0, 0, FONT.display, "", 22).setOrigin(0.5, 0.5).setDepth(42)
  }

  layout(L: HudLayout): void {
    this.L = L
  }

  private glyph(name: string, x: number, y: number, s: number, color: number, alpha = 1): void {
    const rows = GLYPH[name] ?? GLYPH.arrow
    this.g.fillStyle(color, alpha)
    rows.forEach((r, j) => {
      for (let i = 0; i < r.length; i++) if (r[i] === "#") this.g.fillRect(Math.round(x + i * s), Math.round(y + j * s), s, s)
    })
  }

  /** ISS-like navy plate: flat fill, 1px light top bevel, 1px accent on the left only. */
  private plate(x: number, y: number, w: number, h: number, accent: number, alpha = 0.9): void {
    const g = this.g
    g.fillStyle(C.ink, alpha).fillRect(x, y, w, h)
    g.fillStyle(C.graphiteLight, alpha).fillRect(x, y, w, 1)
    g.fillStyle(accent, 1).fillRect(x, y, 2, h)
  }

  /** The play's steps as column pips: one per action, two stacked for a chord, wide for a hold. */
  private pips(steps: PlayPreview["steps"], x: number, y: number, size: number, done: number, gap = 2): number {
    let cx = x
    steps.forEach((st, i) => {
      const w = st.kind === "hold" ? size * 2 : size
      const a = i < done ? 0.35 : 1
      st.lanes.forEach((ln, k) => {
        const h = st.lanes.length > 1 ? Math.floor((size - 1) / 2) : size
        this.g.fillStyle(TOKENS.lane[ln], a).fillRect(cx, y + k * (h + 1), w, h)
      })
      if (i === done && done > 0) this.g.fillStyle(C.white, 1).fillRect(cx, y + size + 1, w, 1)
      cx += w + gap
    })
    return cx - x - gap
  }

  update(now: number, real: number, setTag: (visible: boolean) => void, banner: "goal" | "banner" | null = null): void {
    // B is drawn on the reverse highway and the landscape lane; the plain highway keeps its own tag
    const covered = this.kind !== "b" || this.L.track.kind !== "highway"
    setTag(!covered)
    if (this.kind === "b" && banner === "goal") {
      this.g.clear()
      this.stateTxt.setVisible(false)
      this.nameTxt.setVisible(false)
      this.infoTxt.setVisible(false)
      this.drawEnd(null, now)
      return
    }
    const s = this.session
    const f = this.frozen
    const next = s.rhythm.queue.pending()[0]
    const ctx = next ? next.context : s.state.context
    const st = s.state
    const special = { ready: !!s.special?.ready, active: st.timeMs < Math.max(st.special.turboUntil, st.special.pressUntil, st.special.saveUntil) }
    const sig = f?.signal ?? matchSignal(ctx, st.intensity, special)
    const t = f?.now ?? now
    const pv = f ? (f.preview ?? null) : s.plays.preview(t)
    const pg = f ? (f.progress ?? null) : s.plays.progress()
    const cc = f ? (f.conclusion ?? null) : s.plays.conclusion(t)
    this.g.clear()
    this.nameTxt.setVisible(false)
    this.infoTxt.setVisible(false)
    if (!covered) this.stateTxt.setVisible(false)
    if (this.kind === "a") this.drawA(sig, pv, pg, t, real)
    else if (this.kind === "b") this.drawB(sig, pv, pg, t, real, banner === "banner")
    else this.drawC(sig, pv, pg, t, real)
    this.drawEnd(cc, t)
  }

  private portrait(): boolean {
    return this.L.orientation === "portrait"
  }

  // ------------------------------------------------------------ A: Retro Arcade
  private drawA(sig: MatchSignal, pv: PlayPreview | null, pg: PlayProgress | null, now: number, real: number): void {
    const L = this.L
    const p = this.portrait()
    // state: plate under the score bug, left
    const sx = 4, sy = p ? 46 : 26
    const label = sig.label + (sig.special ? " *" : "")
    const sw = this.stateTxt.setText(label).width + 22
    this.plate(sx, sy, sw, 15, sig.color)
    this.glyph(sig.icon, sx + 5, sy + 4, 1, sig.color)
    this.stateTxt.setPosition(sx + 15, sy + 3).setTint(sig.color).setVisible(true)
    if (sig.special) this.glyph("star", sx + sw - 9, sy - 3, 1, SIGNAL_COLOR.special)
    // play: centred plate in the upper field
    const play = pv ?? pg
    if (!play) return
    const cy = p ? Math.round(L.h * 0.13) : 48
    const name = pv ? `PROXIMA: ${pv.name}` : `${pg!.name}  ${pg!.done}/${pg!.total}`
    this.nameTxt.setText(name).setTint(C.yellow)
    const steps = (pv ?? pg)!.steps
    const pw = Math.max(this.nameTxt.width + 26, steps.length * 9 + 60)
    const px = Math.round(L.w / 2 - pw / 2)
    this.plate(px, cy, pw, 30, C.yellow, 0.92)
    this.glyph(CATEGORY_GLYPH[(pv ?? pg)?.category ?? ""] ?? "arrow", px + 6, cy + 4, 1, C.yellow)
    this.nameTxt.setPosition(px + 16, cy + 3).setVisible(true)
    this.pips(steps, px + 16, cy + 17, 7, pg ? pg.done : 0)
    if (pv) {
      // countdown: one block per beat left, blinking on the beat (music clock)
      const left = Math.ceil(pv.beatsToGo)
      const on = (pv.firstMs - now) % BEAT_MS > BEAT_MS * 0.5
      for (let i = 0; i < 2; i++) this.g.fillStyle(i < left ? (on ? C.white : C.dim) : C.graphiteLight, 1).fillRect(px + pw - 16 + i * 6, cy + 19, 4, 4)
      this.infoTxt.setText(`${pv.steps.length} PASSOS`).setPosition(px + pw - 16 - 44, cy + 19).setTint(C.dim).setVisible(true)
    }
    void real
  }

  // ------------------------------------------------------------ B: Rhythm Performance
  private drawB(sig: MatchSignal, pv: PlayPreview | null, pg: PlayProgress | null, now: number, real: number, hideState: boolean): void {
    const L = this.L
    const g = this.g
    if (L.track.kind === "reverse") {
      const t = L.track
      const colX = (c: number) => t.cx + (-1 + (c + 0.5) / 2) * t.hitHalf
      // v0.4: nothing crosses the receivers. While a precision bar owns the band, the chip and the
      // preview step aside (the bar is the only thing to read)
      if (this.suppress) {
        this.stateTxt.setVisible(false)
        return
      }
      const z = L.zones ?? { stateY: t.hitY - 44, previewY: t.hitY - 70, barY: 0, countdownY: 0 }
      // state: one compact chip (colour block + icon, label on navy), centred in its band
      this.stateTxt.setVisible(false)
      if (!hideState) {
        this.stateTxt.setText(sig.label)
        const cw = this.stateTxt.width + 24
        const cx0 = Math.round(t.cx - cw / 2)
        const cy0 = z.stateY - 7
        g.fillStyle(C.ink, 0.86).fillRect(cx0, cy0, cw, 14)
        g.fillStyle(sig.color, 1).fillRect(cx0, cy0, 13, 14)
        g.fillStyle(sig.color, 0.9).fillRect(cx0 + 13, cy0 + 13, cw - 13, 1)
        this.glyph(sig.icon, cx0 + 3, cy0 + 3.5, 1, C.ink)
        this.stateTxt.setTint(sig.color).setPosition(cx0 + 18, cy0 + 2).setVisible(true)
        if (sig.special) this.glyph("star", cx0 + cw + 4, cy0 + 3.5, 1, SIGNAL_COLOR.special)
      }
      const play = pv ?? pg
      if (!play) return
      const steps = play.steps
      const y0 = z.previewY + 4
      // segmented progress over the receivers' width, each segment in the colour of its column
      const n = steps.length
      const seg = (t.hitHalf * 2 - (n - 1) * 2) / n
      for (let i = 0; i < n; i++) {
        const col = steps[i].lanes[0] !== undefined ? TOKENS.lane[steps[i].lanes[0]] : C.white
        const done = !!pg && i < pg.done
        g.fillStyle(done ? C.graphiteLight : col, done ? 0.8 : 1).fillRect(Math.round(t.cx - t.hitHalf + i * (seg + 2)), y0, Math.floor(seg), 4)
        if (steps[i].lanes[1] !== undefined) g.fillStyle(TOKENS.lane[steps[i].lanes[1]], done ? 0.3 : 1).fillRect(Math.round(t.cx - t.hitHalf + i * (seg + 2) + seg / 2), y0, Math.floor(seg / 2), 4)
      }
      void colX
      const name = pv ? pv.name : `${pg!.name} ${pg!.done}/${pg!.total}`
      this.nameTxt.setText(name).setTint(C.yellow).setPosition(Math.round(t.cx - this.nameTxt.width / 2), y0 - 13).setVisible(true)
      if (pv) {
        // a ring closing toward the first note
        const k = Math.min(1, pv.beatsToGo / 2)
        g.lineStyle(2, C.white, 0.9).beginPath().arc(t.cx + this.nameTxt.width / 2 + 9, y0 - 8, 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k).strokePath()
      }
    } else if (L.track.kind === "lane") {
      const t = L.track
      // landscape: state strip on the left of the track edge, play right above the zone;
      // the label ends left of the special button
      const right = t.x + t.w - this.rightInset
      g.fillStyle(sig.color, 0.9).fillRect(t.x, t.y - 2, t.zoneX - t.x + 22, 2)
      this.stateTxt.setText(sig.label).setTint(sig.color).setPosition(right - this.stateTxt.width - 2, t.y - 13).setVisible(true)
      this.glyph(sig.icon, right - this.stateTxt.width - 12, t.y - 12, 1, sig.color)
      if (sig.special) this.glyph("star", right - this.stateTxt.width - 22, t.y - 12, 1, SIGNAL_COLOR.special)
      const play = pv ?? pg
      if (!play) return
      const steps = (pv ?? pg)!.steps
      const x0 = t.zoneX + 20
      const name = pv ? pv.name : `${pg!.name} ${pg!.done}/${pg!.total}`
      this.nameTxt.setText(name).setTint(C.yellow).setPosition(x0, t.y - 13).setVisible(true)
      const w = this.pips(steps, x0 + this.nameTxt.width + 6, t.y - 11, 7, pg ? pg.done : 0)
      if (pv) {
        const k = Math.min(1, pv.beatsToGo / 2)
        g.lineStyle(2, C.white, 0.9).beginPath().arc(x0 + this.nameTxt.width + w + 16, t.y - 7, 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k).strokePath()
      }
    }
    void now
    void real
  }

  // ------------------------------------------------------------ C: Signature Hybrid
  private drawC(sig: MatchSignal, pv: PlayPreview | null, pg: PlayProgress | null, now: number, real: number): void {
    const L = this.L
    const g = this.g
    const p = this.portrait()
    // state chip: a solid colour block with the icon, then the label on navy, right under the score bug
    const label = sig.label
    this.stateTxt.setText(label)
    const cw = this.stateTxt.width + 26
    // portrait: centred under the score bug; landscape: beside it (the centre is the combo's)
    const cx = p ? Math.round(L.w / 2 - cw / 2) : Math.round(L.w / 2 + 160)
    const cy = p ? 47 : 10
    g.fillStyle(C.ink, 0.88).fillRect(cx, cy, cw, 14)
    g.fillStyle(sig.color, 1).fillRect(cx, cy, 14, 14)
    this.glyph(sig.icon, cx + 3.5, cy + 3.5, 1, C.ink)
    this.stateTxt.setTint(sig.color).setPosition(cx + 19, cy + 2).setVisible(true)
    if (sig.special) {
      g.fillStyle(SIGNAL_COLOR.special, 1).fillRect(cx + cw, cy, 14, 14)
      this.glyph("star", cx + cw + 3.5, cy + 3.5, 1, C.ink)
    }
    const play = pv ?? pg
    if (!play) return
    // play card on the left side, at the eye line (portrait: above the combo; landscape: above the track)
    const steps = (pv ?? pg)!.steps
    const x = 4
    const y = p && L.track.kind === "reverse" ? L.track.hitY - 74 : L.track.kind === "lane" ? L.track.y - 50 : 60
    const name = pv ? pv.name : pg!.name
    this.nameTxt.setText(name).setTint(C.white)
    const w = Math.max(this.nameTxt.width + 22, steps.length * 9 + 8, 70)
    g.fillStyle(C.ink, 0.88).fillRect(x, y, w, 34)
    g.fillStyle(pv ? C.yellow : sig.color, 1).fillRect(x, y, w, 2)
    this.glyph(CATEGORY_GLYPH[(pv ?? pg)?.category ?? ""] ?? "arrow", x + 4, y + 6, 1, C.yellow)
    this.nameTxt.setPosition(x + 14, y + 5).setVisible(true)
    this.pips(steps, x + 4, y + 19, 7, pg ? pg.done : 0)
    if (pv) {
      const left = Math.max(1, Math.ceil(pv.beatsToGo))
      this.infoTxt.setText(`EM ${left} ${left > 1 ? "TEMPOS" : "TEMPO"}`).setTint(C.dim).setPosition(x + 4, y + 28).setVisible(true)
    } else {
      this.infoTxt.setText(`${pg!.done}/${pg!.total}`).setTint(pg!.clean ? C.yellow : C.white).setPosition(x + w - 18, y + 28).setVisible(true)
    }
    void now
    void real
  }

  private drawEnd(cc: Conclusion | null, now: number): void {
    if (!cc) {
      this.endTxt.setVisible(false)
      this.endShadow.setVisible(false)
      return
    }
    const L = this.L
    const age = now - cc.atMs
    const cause = cc.kind.startsWith("cause")
    const col = cc.kind === "perfect" ? SIGNAL_COLOR.special : cc.kind === "broken" ? C.dim : cc.kind === "save" || cc.kind === "cause-good" ? SIGNAL_COLOR.attack : cc.kind === "counter" ? SIGNAL_COLOR.counter : cc.kind === "cause-bad" ? C.danger : C.white
    const y = this.kind === "b" && L.track.kind === "reverse" ? (L.zones ? L.zones.previewY - 10 : L.track.hitY - 64) :this.kind === "b" && L.track.kind === "lane" ? L.track.y - 34 : this.portrait() ? Math.round(L.h * 0.3) : 90
    const pop = Math.min(1, age / 120)
    const scale = (cc.kind === "broken" ? 0.55 : cause ? 0.5 : this.kind === "a" ? 0.9 : 0.75) * (0.8 + 0.2 * pop)
    const alpha = Math.min(1, (SIGNALS.conclusionMs - age) / 300)
    const cx = this.kind === "b" && L.track.kind === "reverse" ? L.track.cx : L.w / 2
    this.endTxt.setText(cc.text).setTint(col).setScale(scale).setAlpha(alpha).setPosition(cx, y).setVisible(true)
    this.endShadow.setText(cc.text).setScale(scale).setAlpha(alpha * 0.5).setPosition(cx + 2, y + 2).setVisible(true)
    if (this.kind === "c" && cc.kind !== "broken") {
      const w = this.endTxt.width + 20
      this.g.fillStyle(col, 0.9 * alpha).fillRect(cx - w / 2, y + 12, w, 2)
    }
  }

  destroy(): void {
    for (const o of [this.g, this.stateTxt, this.nameTxt, this.infoTxt, this.endTxt, this.endShadow]) o.destroy()
  }
}
