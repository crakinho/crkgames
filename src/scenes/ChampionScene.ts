import Phaser from "phaser"
import { viewW, viewH } from "../app/RenderScale"
import { services } from "../app/Services"
import { MUSIC } from "../config/music.config"
import { motifVoicing } from "../audio/music/MotifVoicing"
import { Synth } from "../audio/music/Synth"
import { playerFinish } from "../cup/Cup"
import type { CupState } from "../cup/types"
import { teamById } from "../data"
import { buildPlayerTexture } from "../rendering/SpriteFactory"
import type { TeamData } from "../types/football"
import { PixelButton } from "../ui/components/PixelButton"
import { FocusNav } from "../ui/FocusNav"
import { THEME, drawPanel } from "../ui/theme/Theme"
import { decisionTag } from "./CupScene"
import { MenuBackdrop } from "./MenuBackdrop"
import { FONT, sentence } from "../ui/theme/Typography"

const FINISH_LABEL = { campeao: "CAMPEÃO!", vice: "VICE-CAMPEÃO", semi: "SEMIFINAL", grupos: "FASE DE GRUPOS" } as const

/** Plays a team's signature motif twice (its "anthem") on a small synth of the scene. */
export function playAnthem(scene: Phaser.Scene, t: TeamData, times = 2): Synth | null {
  const svc = services(scene)
  const sm = scene.sound
  if (!svc.settings.data.audioOn || !t.rhythm?.motif || !(sm instanceof Phaser.Sound.WebAudioSoundManager) || sm.locked) return null
  try {
    const synth = new Synth(sm.context)
    const s = svc.settings.data
    synth.setLevels(s.masterVolume, s.musicVolume * MUSIC.bus.music, 0)
    const stepSec = 60 / 122 / MUSIC.stepsPerBeat
    const notes = motifVoicing(t.rhythm.motif, 0, false)
    const len = Math.max(16, ...notes.map((n) => n.step + n.durSteps))
    const t0 = sm.context.currentTime + 0.1
    for (let k = 0; k < times; k++) for (const n of notes) synth.play({ inst: n.inst, vel: 0.75 * (n.head ? 1.1 : 1), notes: [n.midi], durSteps: n.durSteps }, t0 + (k * len + n.step) * stepSec, stepSec)
    return synth
  } catch {
    return null
  }
}

/**
 * COPA over: the champion with its crest, kit and anthem; the player's finish and titles with
 * the team. The cup was already counted (and its save closed) before this screen.
 */
export class ChampionScene extends Phaser.Scene {
  private backdrop!: MenuBackdrop
  private synth: Synth | null = null

  constructor() {
    super("Champion")
  }

  create(data: { cup?: CupState }): void {
    const cup = data?.cup
    if (!cup?.champion) {
      this.scene.start("MainMenu")
      return
    }
    const svc = services(this)
    this.backdrop = new MenuBackdrop(this)
    const P = this.backdrop.portrait
    const w = viewW(this)
    const h = viewH(this)
    const cx = Math.round(w / 2)
    const champ = teamById(cup.champion)
    const ui = this.add.container(0, 0).setDepth(100)
    const panel = this.add.graphics()
    if (P) drawPanel(panel, cx - 131, 6, 262, h - 12, THEME.graphite, undefined, THEME.yellow)
    else drawPanel(panel, cx - 280, 4, 560, 262, THEME.graphite, undefined, THEME.yellow)
    ui.add(panel)
    ui.add(this.add.bitmapText(cx, P ? 30 : 22, FONT.display, "CAMPEÃO DA COPA", P ? 18 : 18).setOrigin(0.5, 0.5).setTint(THEME.yellow))
    const crestY = P ? Math.round(h * 0.25) : 92
    const crest = this.add.image(cx, crestY, "ui", champ.crest).setScale(P ? 4 : 3.4)
    ui.add(crest)
    this.tweens.add({ targets: crest, scale: crest.scale * 1.08, yoyo: true, repeat: -1, duration: 520, ease: "Sine.easeInOut" })
    // the champion's players either side of the crest
    const kitY = crestY + (P ? 18 : 14)
    ui.add(this.add.image(cx - (P ? 70 : 90), kitY, buildPlayerTexture(this, champ, 9, true), "front_idle").setScale(0.6))
    ui.add(this.add.image(cx + (P ? 70 : 90), kitY, buildPlayerTexture(this, champ, 10, true), "front_idle").setScale(0.6))
    const nameY = crestY + (P ? 62 : 52)
    ui.add(this.add.bitmapText(cx, nameY, FONT.display, champ.name, 22).setOrigin(0.5, 0.5))
    const fin = cup.matches.find((m) => m.stage === "final")
    if (fin?.score) {
      const tag = decisionTag(fin)
      ui.add(this.add.bitmapText(cx, nameY + 22, FONT.display, `FINAL: ${teamById(fin.home).short} ${fin.score[0]} - ${fin.score[1]} ${teamById(fin.away).short}`, 11).setOrigin(0.5, 0.5).setAlpha(0.9))
      if (tag) ui.add(this.add.bitmapText(cx, nameY + 36, FONT.label, tag, 8).setOrigin(0.5, 0.5).setTint(THEME.yellow))
    }
    const finish = playerFinish(cup)
    const me = teamById(cup.team)
    const infoY = nameY + (P ? 62 : 52)
    if (finish) ui.add(this.add.bitmapText(cx, infoY, FONT.body, sentence(`SUA CAMPANHA COM ${me.name}: ${FINISH_LABEL[finish]}`, me.name.split(" ")), 8).setOrigin(0.5, 0.5).setTint(finish === "campeao" ? THEME.yellow : THEME.white))
    ui.add(this.add.bitmapText(cx, infoY + 14, FONT.body, sentence(`TÍTULOS COM ${me.name}: ${svc.cup.titlesOf(cup.team)}`, me.name.split(" ")), 8).setOrigin(0.5, 0.5).setAlpha(0.85))
    const by = P ? h - 34 : 248
    ui.add(new PixelButton(this, cx, by, { width: 130, height: 24, label: "MENU", color: THEME.yellow, textColor: THEME.ink, onClick: () => this.scene.start("MainMenu") }))
    new FocusNav(this, () => this.scene.start("MainMenu"))
    svc.menuMusic.stop()
    this.synth = playAnthem(this, champ)
    this.events.once("shutdown", () => {
      this.synth?.dispose()
      this.synth = null
    })
  }

  update(_t: number, delta: number): void {
    this.backdrop?.update(delta)
  }
}
