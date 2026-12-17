import Phaser from "phaser"
import { crowdTexture } from "../rendering/chase/CrowdTexture"
import { deviceScale, viewW, viewH } from "../app/RenderScale"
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
    // v0.7.1: at render scale 3 the 2x atlas would be magnified; a Scale2x copy (4x detail) is loaded
    // instead, with the same frame coordinates (see hiResSource in create)
    const uiHd = deviceScale() > 2
    this.load.atlas("uirev", uiHd ? "assets/sprites/ui_reverse@2x.png" : "assets/sprites/ui_reverse.png", "assets/sprites/ui_reverse.json")
    this.load.image("stand_a", "assets/sprites/stand_a.png")
    this.load.image("stand_b", "assets/sprites/stand_b.png")
    this.load.image("stand_tile", "assets/sprites/stand_tile.png")
    this.load.image("grass_blades", "assets/sprites/grass_blades.png")
    for (const k of AUDIO.files) this.load.audio(k, audioPath(k))
  }

  create(): void {
    crowdTexture(this)
    hiResSource(this, "uirev", 2)
    // Phaser still defaults to nearest with antialias disabled. Filter only this interface atlas.
    this.textures.get("uirev").setFilter(Phaser.Textures.FilterMode.LINEAR)
    void loadFonts().then(() => {
      buildFonts(this)
      // ?treino=previa (from the internal editor) opens Treino with the edited phrase
      if (new URLSearchParams(location.search).get("treino") === "previa") this.scene.start("Training", {})
      else this.scene.start("MainMenu")
    })
  }
}

/**
 * v0.7.1: a texture loaded from an image `factor`× larger than its atlas data: the source keeps the
 * atlas size, so frame sizes (and every scale in the game) stay as they are, while the GPU samples
 * the larger image (texture coordinates are relative).
 */
function hiResSource(scene: Phaser.Scene, key: string, factor: number): void {
  const tex = scene.textures.get(key)
  const src = tex.source[0]
  const img = src.image as HTMLImageElement | undefined
  if (!img || src.width === 0) return
  const frames = Object.values(tex.frames) as Phaser.Textures.Frame[]
  const maxX = Math.max(...frames.filter((f) => f.name !== "__BASE").map((f) => f.cutX + f.cutWidth))
  // only when the image is larger than the atlas the JSON describes
  if (img.width < maxX * factor * 0.98) return
  src.width = Math.round(img.width / factor)
  src.height = Math.round(img.height / factor)
  for (const f of frames) {
    if (f.name === "__BASE") f.setSize(src.width, src.height)
    else f.updateUVs()
  }
}
