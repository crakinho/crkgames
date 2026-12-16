import Phaser from "phaser"
import { services } from "../app/Services"
import { DIFFICULTIES, type DifficultyId } from "../config/difficulty.config"
import { GAME } from "../config/game.config"
import { MUSIC } from "../config/music.config"
import { TEAMS, opponentFor, teamById } from "../data"
import { createCup } from "../cup/Cup"
import { matchKits } from "../data/kits"
import { motifVoicing } from "../audio/music/MotifVoicing"
import { Synth } from "../audio/music/Synth"
import { buildPlayerTexture } from "../rendering/SpriteFactory"
import type { TeamData } from "../types/football"
import { MenuBackdrop } from "./MenuBackdrop"
import type { MatchSceneData } from "./MatchScene"
import { sentence } from "../ui/theme/Typography"
import { MA, metrics, type Metrics } from "../ui/modern/ModernTheme"
import { MAButton, MAFocus, MASegment, MAStep, fitText, header, maText } from "../ui/modern/ModernUI"

/**
 * Match setup (Modern Arcade UI): the matchup in the middle — the kit each team wears in this
 * pairing, badge, name, VOCÊ / CPU, its style line from the team data — with independent arrows
 * (the opponent never repeats the player's team), then difficulty and duration and ENTRAR EM
 * CAMPO. COPA chooses only the player's team and the difficulty. Choices are saved as they change.
 */
export class TeamSelectScene extends Phaser.Scene {
  private backdrop!: MenuBackdrop
  private synth: Synth | null = null
  /** COPA: choose only the player's team and the difficulty (the duration is the saved option). */
  private cupMode = false

  constructor() {
    super("TeamSelect")
  }

  init(data: { mode?: "cup" }): void {
    this.cupMode = data?.mode === "cup"
  }

  create(): void {
    const svc = services(this)
    const st = svc.settings
    this.backdrop = new MenuBackdrop(this, "full")
    const m = metrics(this)
    const ui = this.add.container(0, 0).setDepth(100)
    const cupMode = this.cupMode
    const back = () => this.scene.start("MainMenu")
    const top = header(this, ui, m, { back, right: cupMode ? "COPA DO MUNDO" : "AMISTOSO" })
    let home = teamById(st.data.team).id
    let away = opponentFor(home, st.data.opponent).id

    // Desktop uses a shared bottom row; narrow portrait stacks the options.
    // A short landscape phone needs a side column to leave room for the players.
    const compact = !m.portrait && m.h < m.px(560)
    const desktop = !m.portrait && !compact
    const gap = Math.max(5, m.px(16))
    const inset = desktop ? Math.round(m.w * 0.075) : m.pad
    const contentW = m.w - inset * 2
    const side = compact ? Math.round(contentW * 0.36) : 0
    const matchW = contentW - (side ? side + gap : 0)
    const title = maText(this, inset, top + m.px(compact ? 7 : 14), "display", m.size.title, cupMode ? "Escolha sua seleção" : "Escolha as equipes")
    fitText(title, matchW)
    ui.add(title)
    const matchTop = title.y + title.height + gap
    const ctaH = Math.max(m.hit, m.px(52))
    const rowH = m.hit + Math.max(3, m.px(8))
    const bottom = m.h - m.px(16)
    const wideOptionW = (contentW - gap * 2) / 3
    const optW = desktop ? wideOptionW : side || contentW
    const optX = side ? m.w - inset - side : inset
    const optH = desktop ? ctaH + m.size.label * 1.65 : rowH * 2 + gap + ctaH
    const optY = side ? Math.max(top + gap, Math.round(top + (bottom - top - optH) / 2)) : bottom - optH
    ui.add(this.add.rectangle(optX, optY - gap, desktop ? contentW : optW, optH + gap, MA.color.base, 0.66).setOrigin(0))

    let difficulty: DifficultyId = st.data.difficulty
    let duration = st.data.duration
    const option = (index: number, name: string) => {
      const x = desktop ? optX + index * (optW + gap) : optX
      const y = desktop ? optY : optY + index * rowH
      const labelW = desktop ? 0 : Math.round(optW * 0.27)
      ui.add(maText(this, x, desktop ? y : y + m.hit / 2, "label", m.size.label, name, MA.color.muted).setOrigin(0, desktop ? 0 : 0.5))
      return { x: x + labelW, y: desktop ? y + m.size.label * 1.65 + (ctaH - m.hit) / 2 : y, w: optW - labelW }
    }
    const diff = option(0, "DIFICULDADE")
    ui.add(new MASegment<DifficultyId>(this, diff.x, diff.y, diff.w, m.hit, m, (Object.keys(DIFFICULTIES) as DifficultyId[]).map((k) => ({ label: DIFFICULTIES[k].label, value: k })), difficulty, (v) => {
      difficulty = v
      st.set("difficulty", v)
      svc.audio.play("ui_click")
    }))
    const time = option(1, "DURAÇÃO")
    if (cupMode) {
      ui.add(maText(this, desktop ? time.x : time.x + time.w, time.y + m.hit / 2, "body", m.size.body, String(duration / 60) + " min por jogo").setOrigin(desktop ? 0 : 1, 0.5))
    } else {
      ui.add(new MASegment<number>(this, time.x, time.y, time.w, m.hit, m, GAME.durations.map((d) => ({ label: String(d / 60) + " MIN", value: d })), duration, (v) => {
        duration = v
        st.set("duration", v)
        svc.audio.play("ui_click")
      }))
    }
    const cta = new MAButton(this, desktop ? optX + 2 * (optW + gap) : optX, desktop ? bottom - ctaH : optY + 2 * rowH + gap, optW, ctaH, m, {
      kind: "cta",
      label: cupMode ? "INICIAR COPA" : "ENTRAR EM CAMPO",
      onClick: () => {
        svc.audio.play("ui_click")
        if (cupMode) {
          // ?cupseed=N fixes the draw and every simulated score (tests, bug reports)
          const q = Number(new URLSearchParams(location.search).get("cupseed"))
          const seed = Number.isInteger(q) && q > 0 ? q : Date.now() & 0x7fffffff
          svc.cup.save(createCup(home, difficulty, duration, seed))
          this.scene.start("Cup")
          return
        }
        const data: MatchSceneData = { home, away, difficulty, duration }
        this.scene.start("Match", data)
      },
    })
    ui.add(cta)

    // the matchup
    const matchBottom = side ? bottom : optY - gap * 1.6
    const vsW = cupMode ? 0 : Math.max(m.px(32), m.size.title * 1.45)
    const teamW = cupMode ? Math.min(matchW, Math.max(m.px(260), matchW * 0.5)) : (matchW - vsW) / 2
    const cols = cupMode ? [inset + (matchW - teamW) / 2] : [inset, inset + teamW + vsW]
    const space = matchBottom - matchTop
    const nameH = m.size.body * 2.4
    const styleH = m.size.body * (m.portrait ? 3.9 : 2.8)
    const roleH = m.size.label * 1.65
    const kitH = Math.min(teamW * (m.portrait ? 1.55 : 1.0), Math.max(24, space - roleH - nameH - styleH - m.hit - gap))
    const totalH = roleH + kitH + m.hit + gap + nameH + styleH
    const teamTop = matchTop + Math.max(0, (space - totalH) / 2)
    const kitBottom = teamTop + roleH + kitH
    const arrowY = kitBottom + gap + m.hit / 2
    const nameY = arrowY + (m.hit + nameH) / 2
    const teamLayout = { teamTop, kitBottom, kitH, arrowY, nameY, nameH }
    const layers = cols.map(() => {
      const c = this.add.container(0, 0)
      ui.add(c)
      return c
    })
    const paint = () => {
      if (cupMode) this.drawTeam(layers[0], m, cols[0], teamW, teamLayout, teamById(home), "VOCÊ")
      else {
        const kits = matchKits(teamById(home), teamById(away))
        this.drawTeam(layers[0], m, cols[0], teamW, teamLayout, kits.home, "VOCÊ")
        this.drawTeam(layers[1], m, cols[1], teamW, teamLayout, kits.away, "CPU")
      }
      st.data.team = home
      st.data.opponent = away
      st.save()
    }
    const ids = TEAMS.map((t) => t.id)
    const cycle = (sideIx: 0 | 1, d: number) => {
      if (sideIx === 0) {
        home = ids[(ids.indexOf(home) + d + ids.length) % ids.length]
        if (home === away) away = opponentFor(home, null).id
      } else {
        let i = ids.indexOf(away)
        do i = (i + d + ids.length) % ids.length
        while (ids[i] === home)
        away = ids[i]
      }
      svc.audio.play("ui_click")
      paint()
      this.anthem(teamById(sideIx === 0 ? home : away))
    }
    // independent arrows for each team, around its badge under the kit
    const arrow = m.hit
    const kitMid = kitBottom - kitH * 0.52
    cols.forEach((x, i) => {
      const cx = x + teamW / 2
      const reach = Math.min(teamW / 2 - arrow / 2, arrow * 1.22)
      ui.add(new MAStep(this, cx - reach - arrow / 2, arrowY - arrow / 2, arrow, m, -1, () => cycle(i as 0 | 1, -1)))
      ui.add(new MAStep(this, cx + reach - arrow / 2, arrowY - arrow / 2, arrow, m, 1, () => cycle(i as 0 | 1, 1)))
    })
    if (!cupMode) {
      const vs = maText(this, inset + teamW + vsW / 2, kitMid, "display", m.size.title, "VS", MA.color.primary).setOrigin(0.5, 0.5)
      ui.add(vs)
    }
    paint()
    const nav = new MAFocus(this, back)
    nav.start(cta)
    this.events.once("shutdown", () => {
      this.synth?.dispose()
      this.synth = null
    })
  }

  private drawTeam(c: Phaser.GameObjects.Container, m: Metrics, x: number, w: number, layout: { teamTop: number; kitBottom: number; kitH: number; arrowY: number; nameY: number; nameH: number }, team: TeamData, who: string): void {
    c.removeAll(true)
    const cx = x + w / 2
    const { teamTop, kitBottom, kitH, arrowY, nameY, nameH } = layout
    c.add(maText(this, cx, teamTop, "label", m.size.label, who, who === "VOCÊ" ? MA.color.primary : MA.color.muted).setOrigin(0.5, 0))
    const player = this.add.image(Math.round(cx), Math.round(kitBottom), buildPlayerTexture(this, team, 8, true), "front_idle").setOrigin(0.5, 1)
    player.setScale(Math.min(kitH / player.height, (w * 0.96) / player.width))
    c.add(player)
    if (team.kitVariant === "alt") {
      c.add(maText(this, x + w - m.px(3), teamTop + m.size.label * 1.8, "label", m.size.small, "RESERVA", MA.color.muted).setOrigin(1, 0))
    }
    const crest = this.add.image(Math.round(cx), Math.round(arrowY), "ui", team.crest)
    crest.setScale((m.hit * 0.72) / crest.height)
    const name = maText(this, cx, nameY, "display", m.size.body * 1.7, team.name).setOrigin(0.5, 0.5)
    fitText(name, w - m.px(6))
    c.add([crest, name])
    if (team.description) {
      c.add(maText(this, cx, nameY + nameH / 2, "body", m.size.body * 0.88, sentence(team.description), MA.color.muted)
        .setOrigin(0.5, 0).setCenterAlign().setMaxWidth(w - m.px(6)))
    }
  }

  /** The team's signature motif, short, on a small synth of its own (the match engine stays the match's). */
  private anthem(t: TeamData): void {
    const svc = services(this)
    const sm = this.sound
    if (!svc.settings.data.audioOn || !t.rhythm?.motif || !(sm instanceof Phaser.Sound.WebAudioSoundManager) || sm.locked) return
    try {
      this.synth ??= new Synth(sm.context)
      const s = svc.settings.data
      this.synth.setLevels(s.masterVolume, s.musicVolume * MUSIC.bus.music, 0)
      const stepSec = 60 / 122 / MUSIC.stepsPerBeat
      const t0 = sm.context.currentTime + 0.05
      for (const n of motifVoicing(t.rhythm.motif, 0, false)) this.synth.play({ inst: n.inst, vel: 0.7 * (n.head ? 1.1 : 1), notes: [n.midi], durSteps: n.durSteps }, t0 + n.step * stepSec, stepSec)
    } catch {
      // no sound is fine: the screen works the same
    }
  }

  update(_t: number, delta: number): void {
    this.backdrop.update(delta)
  }
}
