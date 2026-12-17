import type Phaser from "phaser"
import { FIELD } from "../../config/field.config"
import type { MatchState } from "../../match/MatchState"
import type { HairStyle, TeamData } from "../../types/football"
import type { HudLayout } from "../../ui/layout/HudLayout"
import { FONT } from "../../ui/theme/Typography"
import { BallFx } from "../BallFx"
import type { Projected } from "../WorldProjection"
import { SideProjection } from "../side/SideProjection"
import { createFieldSurface, type VoxelPlayer } from "./fieldSurface.js"
import { voxelClip, voxelFraction } from "./VoxelPose"

const HAIR: Record<HairStyle, VoxelPlayer["style"]> = {
  afro: "curl", curly: "curl", short: "spike", buzz: "buzz", long: "bun", topete: "quiff", bigode: "quiff",
}

function roster(state: MatchState, teams: [TeamData, TeamData], arcade: boolean): VoxelPlayer[] {
  return state.players.map((p) => {
    const team = teams[p.side]
    const strips = arcade ? team.arcade ?? team : team
    const kit = p.isKeeper ? strips.keeperKit : strips.kit
    const color = Number.parseInt(kit.shirt.slice(1), 16)
    const light = (color >> 16) * .213 + ((color >> 8) & 255) * .715 + (color & 255) * .072
    const look = p.data.appearance
    return {
      id: p.id,
      heading: Math.PI / 2 - p.facing,
      body: look.body,
      number: p.data.number,
      skin: look.skin,
      hair: look.hairColor,
      style: HAIR[look.hair],
      beard: look.hair === "bigode" ? "moustache" : undefined,
      tape: p.data.number === 10 && look.hair === "curly",
      earring: look.hair === "long",
      gloves: p.isKeeper,
      kit: { ...kit, print: light > 142 ? "#203e35" : "#f3ebd0" },
      seed: p.data.number * 37 + team.id.charCodeAt(0) * 13,
    }
  })
}

const interpolated = (a: number, b: number, t: number): number => a + (b - a) * t

/** The MatchScene owns the clock. The surface only projects the interpolated engine state. */
export class VoxelMatchRenderer {
  private readonly surface: ReturnType<typeof createFieldSurface>
  private readonly g: Phaser.GameObjects.Graphics
  private readonly name: Phaser.GameObjects.BitmapText
  private readonly icon: Phaser.GameObjects.Image
  private readonly ballFx: BallFx
  private readonly previous = new Map<number, { x: number; y: number }>()
  private readonly point = { x: 0, y: 0, s: 1 }
  private readonly foot = { x: 0, y: 0, s: 1 }
  private lastTime = -1
  private lastReal = -1
  private lastAlpha = -1
  private markId = -1
  private markTint = 0xffffff
  private nameUntil = -1
  private targetId = -1
  private action = ""
  private actionTint = 0xffffff
  private windupId = -1
  private dirty = true
  private frame = false
  private bounds!: { x: number; y: number; w: number; h: number }
  private readonly renderFlash = (x: number, y: number, z: number, out: Projected) => this.project(x, y, z, out)
  reduced = false

  constructor(scene: Phaser.Scene, state: MatchState, teams: [TeamData, TeamData], arcade: boolean) {
    this.surface = createFieldSurface(scene.game.canvas, FIELD, roster(state, teams, arcade))
    this.g = scene.add.graphics().setDepth(8500)
    this.name = scene.add.bitmapText(0, 0, FONT.label, "", 8).setOrigin(0.5, 1).setDepth(8502).setVisible(false)
    this.icon = scene.add.image(0, 0, "uirev", "ricon_pass").setScale(.29).setDepth(8501).setVisible(false)
    this.ballFx = new BallFx(scene.add.graphics().setDepth(8503))
    for (const p of state.players) this.previous.set(p.id, { x: p.pos.x, y: p.pos.y })
  }

  resize(layout: HudLayout): void {
    const { view, track, h } = layout
    const reverse = track.kind === "reverse"
    const oldView = reverse ? new SideProjection(layout.w, h, track.hitY) : null
    this.bounds = { ...view, h: oldView?.fieldBottom ?? view.h }
    const groundRows = oldView ? { far: oldView.yFar, near: oldView.yNear } : null
    this.surface.resize(layout, this.bounds, reverse ? Math.round(h * .06) : 0, groundRows)
    this.dirty = true
  }

  project(x: number, y: number, z = 0, out: Projected = { x: 0, y: 0, s: 1 }): Projected {
    return this.surface.project(x, y, z, out)
  }

  mark(id: number, now: number, showName: boolean, tint: number): void {
    if (id !== this.markId && showName) this.nameUntil = now + 1300
    this.markId = id
    this.markTint = tint
  }

  anticipate(action: string | null, targetId: number, tint: number): void {
    this.action = action ?? ""
    this.targetId = action ? targetId : -1
    this.actionTint = tint
  }

  windup(id: number): void { this.windupId = id }

  touch(id: number, now: number): void {
    this.receiver = id
    this.receiveAt = now
  }
  private receiver = -1
  private receiveAt = -Infinity

  strike(state: MatchState, shot: boolean): void {
    const b = state.ball
    this.ballFx.flash(b.pos.x, b.pos.y, b.z, state.timeMs, shot)
  }

  shotResult(state: MatchState, outcome: string): void {
    if (outcome === "parry" || outcome === "post") this.strike(state, outcome === "post")
  }

  update(s: MatchState, alpha: number, now: number): void {
    this.frame = this.dirty || this.surface.needsFrame() || s.timeMs !== this.lastTime || alpha !== this.lastAlpha
    const dt = this.lastReal < 0 ? .016 : Math.min(.045, Math.max(0, (now - this.lastReal) / 1000))
    this.lastReal = now
    if (!this.frame) return
    this.lastTime = s.timeMs
    this.lastAlpha = alpha
    this.dirty = false
    const b = s.ball
    const x = interpolated(b.prev.x, b.pos.x, alpha)
    const y = interpolated(b.prev.y, b.pos.y, alpha)
    const z = interpolated(b.prevZ, b.z, alpha)
    this.surface.cameraAt(x, y, dt)
    const hidden = b.state === "dead" && s.setPiece?.stage === "preparing"
    this.surface.setBall(x, y, z, b.roll, hidden)
    for (const p of s.players) {
      const px = interpolated(p.prev.x, p.pos.x, alpha)
      const py = interpolated(p.prev.y, p.pos.y, alpha)
      const prior = this.previous.get(p.id)
      const metres = prior ? Math.hypot(px - prior.x, py - prior.y) : 0
      if (prior) { prior.x = px; prior.y = py }
      const age = s.timeMs - p.animStart
      const speed = p.speed()
      let clip = voxelClip(p.anim, age, speed, b.ownerId === p.id)
      let fraction = voxelFraction(clip, age, p.lockUntil - p.animStart, s.timeMs + p.id * 121, this.reduced)
      const moving = clip === "walk" || clip === "run" || clip === "dribble"
      let heading = moving && speed > .54 ? Math.atan2(p.vel.y, p.vel.x) : p.facing
      if (b.ownerId === p.id && p.id === this.windupId && (moving || clip === "idle")) {
        clip = this.action === "pass" ? "pass" : "shoot"
        fraction = .29
        if (this.action === "shot") heading = Math.atan2(FIELD.width / 2 - p.pos.y, (p.side === 0 ? FIELD.length : 0) - p.pos.x)
      } else if ((p.id === this.receiver && s.timeMs - this.receiveAt < 118) && clip === "idle") {
        clip = "dribble"
      }
      if (clip === "shoot" && p.anim === "shoot" && b.lastTouchId === p.id && b.speed > .15) heading = Math.atan2(b.vy, b.vx)
      if (clip === "save") heading = p.side === 0 ? 0 : Math.PI
      const mirror = Math.sign((p.target.y - p.pos.y) * Math.cos(heading)) || 1
      this.surface.player(p.id, px, py, heading, clip, fraction, metres < 2 ? metres : 0, dt, mirror)
    }
    this.ballFx.draw(s, this.renderFlash, 8503, this.reduced)
  }

  present(state: MatchState, alpha: number): void {
    if (!this.frame) return
    this.surface.render()
    this.g.clear()
    const actor = this.markId < 0 ? undefined : state.player(this.markId)
    const show = !!actor && state.phase !== "goal" && state.phase !== "finished"
    this.name.setVisible(false)
    this.icon.setVisible(false)
    if (show && actor) {
      const q = this.anchor(actor, alpha, 3.03 * this.surface.playerScale())
      if (this.inside(q)) {
        this.g.fillStyle(this.markTint, .96).fillTriangle(q.x - 4.2, q.y - 4.5, q.x + 4.2, q.y - 4.5, q.x, q.y + 1.5)
        if (state.timeMs < this.nameUntil) {
          if (this.name.text !== actor.name) this.name.setText(actor.name)
          this.name.setVisible(true).setPosition(q.x, q.y - 7)
        }
        if (this.action) this.icon.setFrame(`ricon_${this.action}`).setTint(this.actionTint).setVisible(true).setPosition(q.x + 11, q.y - 4)
      }
    }
    const target = this.targetId < 0 || state.phase !== "play" ? undefined : state.player(this.targetId)
    if (target) {
      const q = this.anchor(target, alpha, 0)
      if (this.inside(q)) {
        this.g.lineStyle(1, this.actionTint, .84).strokeEllipse(q.x, q.y, 11, 4.6)
      }
    }
  }

  private anchor(p: MatchState["players"][number], alpha: number, z: number): Projected {
    return this.project(interpolated(p.prev.x, p.pos.x, alpha), interpolated(p.prev.y, p.pos.y, alpha), z, z ? this.point : this.foot)
  }

  private inside(q: Projected): boolean {
    const r = this.bounds
    return q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h
  }

  stats(): ReturnType<ReturnType<typeof createFieldSurface>["stats"]> {
    return this.surface.stats()
  }

  dispose(): void { this.surface.dispose() }
}
