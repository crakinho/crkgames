import { FIELD } from "../config/field.config"
import { lineTarget } from "../football/tactics/LineCoordinator"
import Phaser from "phaser"
import type { CameraController } from "../camera/CameraController"
import type { MatchSession } from "../match/MatchSession"
import type { WorldProjection } from "../rendering/WorldProjection"
import { describeState } from "./SimulationInspector"

/** 0.12: intention of each athlete in the debug mode (initials and colours). */
const INTENT_TAG: Record<string, string> = { hold: "POS", support: "APO", lane: "LIN", depth: "PRO", width: "AMP", press: "PRE", mark: "MAR", cover: "COB", intercept: "INT", recover: "REC", wait: "AGU", ball: "BOLA", set: "FIX" }
const INTENT_COLOR: Record<string, number> = { hold: 0xb8c4cc, support: 0x7fe0ff, lane: 0x5ab4ff, depth: 0x8cff8c, width: 0xd4ff5a, press: 0xff7a4a, mark: 0xffb04a, cover: 0xff4a8c, intercept: 0xffe14a, recover: 0xc78cff, wait: 0x7d8790, ball: 0xffffff, set: 0x9aa0a6 }

/** Text panel (screen space) + world lines: pass lanes, formation targets, player states. */
export class DebugOverlay {
  private text: Phaser.GameObjects.Text
  private world: Phaser.GameObjects.Graphics
  visible = true
  note = ""
  private fps = 60
  private frameMs = 16

  constructor(scene: Phaser.Scene, private readonly session: MatchSession, private readonly proj: Pick<WorldProjection, "project">, private readonly cam: CameraController) {
    this.text = scene.add.text(4, 40, "", { fontFamily: "monospace", fontSize: "8px", color: "#f4efde", backgroundColor: "#1c232bcc" }).setScrollFactor(0).setDepth(20000).setResolution(2)
    this.world = scene.add.graphics().setDepth(15000)
  }

  toggle(): void {
    this.visible = !this.visible
    for (const t of this.tags) t.setVisible(this.visible)
  }

  /** Intention initials next to each athlete (only in the debug mode, never in the commercial UI). */
  private tags: Phaser.GameObjects.Text[] = []
  private labels(s: MatchSession["state"]): void {
    if (!this.tags.length) for (const _ of s.players) this.tags.push(this.world.scene.add.text(0, 0, "", { fontFamily: "monospace", fontSize: "7px", color: "#ffffff", backgroundColor: "#1c232b99" }).setDepth(15001).setResolution(2))
    s.players.forEach((pl, i) => {
      const at = this.proj.project(pl.pos.x, pl.pos.y)
      this.tags[i].setText(INTENT_TAG[pl.intent] ?? pl.intent).setPosition(at.x + 4, at.y - 22).setColor("#" + (INTENT_COLOR[pl.intent] ?? 0xffffff).toString(16).padStart(6, "0"))
    })
  }

  update(deltaMs: number): void {
    this.text.setVisible(this.visible)
    this.world.setVisible(this.visible)
    if (!this.visible) return
    this.fps += (1000 / Math.max(1, deltaMs) - this.fps) * 0.05
    this.frameMs += (deltaMs - this.frameMs) * 0.05
    const s = this.session.state
    const lines = [
      `FPS ${this.fps.toFixed(0)}  frame ${this.frameMs.toFixed(1)}ms  seed ${s.seed}`,
      ...describeState(this.session),
      `cam alvo ${this.cam.lastTarget.x.toFixed(0)},${this.cam.lastTarget.y.toFixed(0)}`,
      ...this.session.director.describe(),
      this.note,
    ]
    this.text.setText(lines.join("\n"))
    const g = this.world
    g.clear()
    for (const p of s.plans) {
      const a = s.player(p.actorId)
      if (!a) continue
      const from = this.proj.project(a.pos.x, a.pos.y)
      const to = this.proj.project(p.target.x, p.target.y)
      g.lineStyle(1, p.side === 0 ? 0xe9cf83 : 0xe6a0a0, 0.9)
      if (p.kind !== "shot") g.lineBetween(from.x, from.y, to.x, to.y)
    }
    // 0.12 choreography: athlete → destination line, intention colour, gait ticks, standing ring
    for (const pl of s.players) {
      const at = this.proj.project(pl.pos.x, pl.pos.y)
      const t = this.proj.project(pl.target.x, pl.target.y)
      const col = INTENT_COLOR[pl.intent] ?? 0xffffff
      g.lineStyle(1, col, 0.55).lineBetween(at.x, at.y, t.x, t.y)
      g.fillStyle(col, 0.95).fillRect(t.x - 1, t.y - 1, 2, 2)
      if (pl.holding) g.lineStyle(1, col, 0.9).strokeCircle(at.x, at.y, 4)
      // gait: 1-3 ticks above the head (walk, jog, run) for free athletes
      if (pl.ai === "formation" || pl.ai === "support") for (let k = 0; k <= pl.gait; k++) g.fillStyle(col, 1).fillRect(at.x - 3 + k * 3, at.y - 26, 2, 2)
    }
    this.labels(s)
    // Tactical Groove: line anchors (dashed across the line width) and slot references
    if (s.lines) {
      for (const side of [0, 1] as const) {
        const col = side === 0 ? 0xe9cf83 : 0xa5bedf
        for (const l of s.lines[side].lines) {
          const x = side === 0 ? l.anchor : FIELD.length - l.anchor
          const y0 = side === 0 ? l.center - l.width / 2 : FIELD.width - l.center + l.width / 2
          const y1 = side === 0 ? l.center + l.width / 2 : FIELD.width - l.center - l.width / 2
          for (let k = 0; k < 8; k += 2) {
            const a = this.proj.project(x, y0 + ((y1 - y0) * k) / 8)
            const b = this.proj.project(x, y0 + ((y1 - y0) * (k + 1)) / 8)
            g.lineStyle(1, col, 0.8).lineBetween(a.x, a.y, b.x, b.y)
          }
        }
        for (const pl of s.teamPlayers(side)) {
          if (pl.isKeeper) continue
          const r = lineTarget(s, pl, s.possession === side)
          const p = this.proj.project(r.x, r.y)
          g.lineStyle(1, col, 0.6).strokeCircle(p.x, p.y, 2)
          if (pl.ai !== "formation" && pl.ai !== "support") g.fillStyle(0xe6a0a0, 0.9).fillRect(p.x - 1, p.y - 5, 2, 2)
        }
      }
    }
  }
}
