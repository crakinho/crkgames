import Phaser from "phaser"

const KEY = "stand_crowd"
export const STAND_TILE_WIDTH = 800
export const STAND_TILE_HEIGHT = 300

const coats = ["#4e6484", "#5a7885", "#a08858", "#697483", "#5c765d", "#865969", "#907563", "#869596", "#47556b"]
const faces = ["#8a7469", "#7a665e", "#a18b7c", "#625957"]
const rows = [176, 191, 207, 225, 245, 268, 291]
const aisles = [188, 389, 607]

/** Bake the whole stand once. Preserve its upper structure and use the same projection and strip. */
export function crowdTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(KEY)) return KEY
  const stand = scene.textures.get("stand_tile").getSourceImage()
  if (!(stand instanceof HTMLImageElement || stand instanceof HTMLCanvasElement)) return "stand_tile"
  const texture = scene.textures.createCanvas(KEY, STAND_TILE_WIDTH, STAND_TILE_HEIGHT)
  if (!texture) return "stand_tile"
  const ctx = texture.getContext()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(stand, 0, 0, STAND_TILE_WIDTH, 166, 0, 0, STAND_TILE_WIDTH, 166)

  // A local seed keeps the texture identical between matches without touching the simulation.
  let seed = 29731
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const floor = 166
  ctx.fillStyle = "#222e45"
  ctx.fillRect(0, floor, STAND_TILE_WIDTH, STAND_TILE_HEIGHT - floor)
  rows.forEach((y, row) => {
    const band = (rows[row + 1] ?? STAND_TILE_HEIGHT + 10) - y
    ctx.fillStyle = row % 2 ? "#303e54" : "#29384e"
    ctx.fillRect(0, y - 5, STAND_TILE_WIDTH, band)

    for (const aisle of aisles) {
      const x = aisle + row * (aisle < 400 ? -1 : 1)
      ctx.fillStyle = "#495769"
      ctx.fillRect(x - 5, y - 6, 10, band)
      ctx.fillStyle = "#586577"
      ctx.fillRect(x - 5, y + band - 8, 10, 2)
    }

    for (let x = Math.floor(random() * 9) + 3; x < STAND_TILE_WIDTH - 9;) {
      const w = 4 + Math.floor(random() * (3 + row / 2))
      const h = 4 + row + Math.floor(random() * 6)
      const px = x
      x += w + 1 + Math.floor(random() * 5)
      if (random() < 0.13 || aisles.some(a => Math.abs(px - (a + row * (a < 400 ? -1 : 1))) < w + 5)) continue

      const feet = y + 5 + Math.floor(random() * (row < 3 ? 3 : 6))
      const headW = row < 3 ? 3 : 4
      const headX = px + Math.floor((w - headW) / 2) + (random() < 0.22 ? 1 : 0)
      const headY = feet - h - 3
      ctx.fillStyle = "#20293e"
      ctx.fillRect(headX - 1, headY - 1, headW + 2, 4)
      ctx.fillRect(px - 1, headY + 4, w + 2, h)
      ctx.fillStyle = faces[Math.floor(random() * faces.length)]
      ctx.fillRect(headX, headY, headW, 3)
      // Bias adjacent seats toward nearby colors, with occasional contrasting silhouettes.
      const sector = Math.floor((px + row * 19) / 86)
      const coat = (sector + (random() < 0.58 ? Math.floor(random() * 3) : Math.floor(random() * coats.length))) % coats.length
      ctx.fillStyle = coats[coat]
      ctx.fillRect(px + 1, headY + 3, w - 2, 2)
      ctx.fillRect(px, headY + 5, w, h - 2)
      if (row >= 3 && random() < 0.19) {
        ctx.fillStyle = coats[(coat + 3) % coats.length]
        ctx.fillRect(px + 1, headY + 4, w - 2, 1)
      }
      if (row >= 3 && random() < 0.16) {
        const arm = random() < 0.5 ? px - 1 : px + w
        ctx.fillRect(arm, headY + 1, 1, 7)
      }
    }
  })

  // Rails and seat shadows separate the tiers. The low cap creates depth under the roof.
  ctx.fillStyle = "#253249"
  ctx.fillRect(0, 214, STAND_TILE_WIDTH, 2)
  ctx.fillRect(0, 257, STAND_TILE_WIDTH, 2)
  ctx.fillStyle = "#515e6d"
  ctx.fillRect(0, 215, STAND_TILE_WIDTH, 1)
  ctx.fillRect(0, 258, STAND_TILE_WIDTH, 1)
  // Small banners set the groups apart without borrowing the bright play colors.
  for (const [x, color] of [[111, "#5b7083"], [475, "#806d53"], [693, "#566e62"]] as const) {
    ctx.fillStyle = "#283449"
    ctx.fillRect(x - 1, 254, 28, 13)
    ctx.fillStyle = color
    ctx.fillRect(x, 255, 26, 10)
    ctx.fillStyle = "#a0a298"
    ctx.fillRect(x + 3, 257, 20, 1)
  }
  const shadow = ctx.createLinearGradient(0, 166, 0, 300)
  shadow.addColorStop(0, "rgba(17, 24, 41, 0.57)")
  shadow.addColorStop(0.34, "rgba(22, 31, 50, 0.23)")
  shadow.addColorStop(1, "rgba(24, 32, 48, 0.08)")
  ctx.fillStyle = shadow
  ctx.fillRect(0, floor, STAND_TILE_WIDTH, STAND_TILE_HEIGHT - floor)
  texture.refresh()
  return KEY
}
