import Phaser from "phaser"
import { crowdTexture } from "../rendering/chase/CrowdTexture"
import { viewW, viewH } from "../app/RenderScale"
import { AUDIO } from "../config/audio.config"
import { THEME } from "../ui/theme/Theme"
import { audioPath } from "../audio/SoundRegistry"
import { TEAMS } from "../data"
import { sheetKey } from "../rendering/SpriteFactory"
import { buildFonts, loadFonts } from "../ui/theme/Typography"

/** Loads every local asset: atlases, the type system (local font files), grass tiles, logo, player templates and sounds. */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super("Preload")
  }

  preload(): void {
    // the three local faces load alongside the assets; texts are only created after they are ready
    void loadFonts()
    const w = viewW(this)
    const h = viewH(this)
    const bar = this.add.graphics()
    this.load.on("progress", (p: number) => {
      bar.clear()
      bar.fillStyle(THEME.graphite, 1).fillRect(w / 2 - 80, h / 2 - 3, 160, 6)
      bar.fillStyle(THEME.yellow, 1).fillRect(w / 2 - 79, h / 2 - 2, 158 * p, 4)
    })
    this.load.atlas("ui", "assets/sprites/ui_atlas.png", "assets/sprites/ui_atlas.json")
    this.load.atlas("ui2", "assets/sprites/ui_v2.png", "assets/sprites/ui_v2.json")

    this.load.image("grass_light", "assets/sprites/grass_light.png")
    this.load.image("grass_dark", "assets/sprites/grass_dark.png")
    this.load.image("logo", "assets/sprites/logo.png")
    this.load.image("menu_stadium", "assets/sprites/menu_stadium.jpg")
    // the animated logo of the main menu: artwork, ball and the light masks of the four bars
    this.load.image("logo90", "assets/sprites/logo90.png")
    this.load.image("logo90_ball", "assets/sprites/logo90_ball.png")
    for (let i = 0; i < 4; i++) this.load.image(`logo90_key${i}`, `assets/sprites/logo90_key${i}.png`)
    const sheets = new Set<string>(["players_normal_short"])
    for (const t of TEAMS) for (const p of t.players) sheets.add(sheetKey(p))
    for (const s of sheets) this.load.atlas(s, `assets/players/${s}.png`, `assets/players/${s}.json`)
    // Reverse Highway: big athletes rendered from the 3D model, stand backdrop, glossy UI
    for (const s of sheets) {
      const hd = s.replace("players_", "playershd_")
      this.load.atlas(hd, `assets/playershd/${hd}.png`, `assets/playershd/${hd}.json`)
    }
    this.load.atlas("uirev", "assets/sprites/ui_reverse.png", "assets/sprites/ui_reverse.json")
    this.load.image("stand_a", "assets/sprites/stand_a.png")
    this.load.image("stand_b", "assets/sprites/stand_b.png")
    this.load.image("stand_tile", "assets/sprites/stand_tile.png")
    this.load.image("grass_blades", "assets/sprites/grass_blades.png")
    for (const k of AUDIO.files) this.load.audio(k, audioPath(k))
  }

  create(): void {
    crowdTexture(this)
    void loadFonts().then(() => {
      buildFonts(this)
      // ?treino=previa (from the internal editor) opens Treino with the edited phrase
      if (new URLSearchParams(location.search).get("treino") === "previa") this.scene.start("Training", {})
      else this.scene.start("MainMenu")
    })
  }
}
