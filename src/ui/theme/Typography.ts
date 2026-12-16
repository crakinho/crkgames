import Phaser from "phaser"

/**
 * Type system "SNES Moderno": every text of the game goes through one of three roles.
 * - display (Jersey 25): titles, menus, score, results, countdown and the big feedbacks
 *   (GOL, PERFEITO, DEFESA).
 * - body (Barlow Medium 500): running text, descriptions, tutorials, settings and instructions.
 * - label (Barlow Condensed Bold 700): action buttons, compact indicators, player names,
 *   abbreviations and secondary information.
 *
 * The font files live in public/assets/fonts/web (with their OFL licences) and are loaded from
 * there: nothing is requested from outside while the game runs. At boot each role is rasterised
 * once into a bitmap font (white glyphs, tintable, with a discreet shadow), so every BitmapText of
 * the game keeps working, at the same nominal sizes as before.
 */
export const FONT = { display: "font_display", body: "font_body", label: "font_label" } as const
export type FontRole = keyof typeof FONT

interface RoleSpec {
  family: string
  file: string
  weight: number
  /** Nominal size the call sites use for this role (bitmapText size argument). */
  size: number
  /** Cap height as a fraction of the nominal size (keeps the old visual size). */
  cap: number
  /** Line height (multi-line text) as a fraction of the nominal size. */
  line: number
  /** Letter spacing as a fraction of the nominal size. */
  track: number
}

const ROLES: Record<FontRole, RoleSpec> = {
  display: { family: "Jersey 25", file: "Jersey25-Regular.ttf", weight: 400, size: 11, cap: 0.72, line: 1.15, track: 0.04 },
  body: { family: "Barlow", file: "Barlow-Medium.ttf", weight: 500, size: 8, cap: 0.74, line: 1.35, track: 0.01 },
  label: { family: "Barlow Condensed", file: "BarlowCondensed-Bold.ttf", weight: 700, size: 8, cap: 0.7, line: 1.2, track: 0.04 },
}

/** Raster resolution over the nominal size: glyphs stay sharp up to 4x (countdown, GOL). */
const OVERSAMPLE = 4
const sharpAtlases = new WeakMap<Phaser.Textures.Texture, HTMLCanvasElement>()
export const sharpAtlas = (texture: Phaser.Textures.Texture): HTMLCanvasElement | undefined => sharpAtlases.get(texture)
/** Shadow under every glyph: small, dark navy, half opaque (contrast without a thick outline). */
const SHADOW = { color: "rgba(10, 16, 40, 0.55)", dy: 0.5 }

/** ASCII, Latin-1 (all the Portuguese accents) and the few symbols the game prints. */
const CHARSET = (() => {
  let s = ""
  for (let c = 32; c < 127; c++) s += String.fromCharCode(c)
  for (let c = 160; c < 256; c++) if (c !== 173) s += String.fromCharCode(c)
  return s + "–—…‘’“”•→−△▶○★✕"
})()

const fontUrl = (file: string): string => `assets/fonts/web/${file}`

let loading: Promise<void> | null = null

/** Loads the three local font files (once). Resolves even if a face fails: the game still runs. */
export function loadFonts(): Promise<void> {
  if (loading) return loading
  const faces = Object.values(ROLES).map(async (r) => {
    try {
      const face = new FontFace(r.family, `url(${fontUrl(r.file)})`, { weight: String(r.weight) })
      await face.load()
      document.fonts.add(face)
    } catch (e) {
      console.warn(`fonte não carregada: ${r.family}`, e)
    }
  })
  loading = Promise.all(faces).then(() => undefined)
  return loading
}

/** True when the three faces are ready (used by the boot check). */
export function fontsReady(): boolean {
  return Object.values(ROLES).every((r) => document.fonts.check(`${r.weight} 20px "${r.family}"`))
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

/** Rasterises one role into a canvas texture + BMFont data and registers it in Phaser's caches. */
function buildRole(scene: Phaser.Scene, role: FontRole): void {
  const r = ROLES[role]
  const key = FONT[role]
  if (scene.cache.bitmapFont.exists(key)) return
  const P = r.size * OVERSAMPLE
  const probe = document.createElement("canvas").getContext("2d")!
  probe.font = `${r.weight} 100px "${r.family}"`
  const capPer100 = probe.measureText("H").actualBoundingBoxAscent || 70
  const px = (r.cap * P * 100) / capPer100
  const font = `${r.weight} ${px.toFixed(2)}px "${r.family}"`
  probe.font = font
  const cap = probe.measureText("H").actualBoundingBoxAscent
  // every cell spans the same band: room for accents over the capitals and for descenders
  const above = Math.ceil(cap + P * 0.3)
  const below = Math.ceil(P * 0.26)
  const pad = 2
  const shadowDy = Math.round(SHADOW.dy * OVERSAMPLE)
  const cellH = above + below + pad * 2 + shadowDy
  const track = r.track * P
  // layout pass: cell widths
  const glyphs = [...CHARSET].map((ch) => {
    const m = probe.measureText(ch)
    const left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft))
    const right = Math.ceil(Math.max(0, m.actualBoundingBoxRight))
    const w = ch === " " ? 1 : left + right + pad * 2
    return { ch, left, w, adv: Math.round(m.width + track) }
  })
  const atlasW = 1024
  let x = 0
  let y = 0
  for (const g of glyphs) {
    if (x + g.w > atlasW) {
      x = 0
      y += cellH + 1
    }
    Object.assign(g, { x, y })
    x += g.w + 1
  }
  const atlasH = Phaser.Math.Pow2.GetNext(y + cellH + 1)
  const tex = scene.textures.createCanvas(key, atlasW, atlasH)!
  const hi = document.createElement("canvas")
  hi.width = atlasW * 2
  hi.height = atlasH * 2
  const glyphsHi = hi.getContext("2d")!
  glyphsHi.scale(2, 2)
  glyphsHi.font = font
  glyphsHi.textBaseline = "alphabetic"
  glyphsHi.fillStyle = "#fff"
  sharpAtlases.set(tex, hi)
  const ctx = tex.getContext()
  ctx.font = font
  ctx.textBaseline = "alphabetic"
  const base = pad + above
  for (const g of glyphs as (typeof glyphs[number] & { x: number; y: number })[]) {
    if (g.ch === " ") continue
    const gx = g.x + pad + g.left
    ctx.fillStyle = SHADOW.color
    ctx.fillText(g.ch, gx, g.y + base + shadowDy)
    ctx.fillStyle = "#ffffff"
    ctx.fillText(g.ch, gx, g.y + base)
    glyphsHi.fillText(g.ch, gx, g.y + base)
  }
  tex.refresh()
  // smooth glyphs (they are drawn smaller or larger than the raster): sprites stay nearest
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR)
  // BMFont data; the line box starts `above` over the baseline
  const lineH = Math.round(r.line * P)
  const lead = Math.round((lineH - (above + below)) / 2)
  const chars = (glyphs as (typeof glyphs[number] & { x: number; y: number })[])
    .map((g) => `<char id="${g.ch.codePointAt(0)}" x="${g.x}" y="${g.y}" width="${g.w}" height="${cellH}" xoffset="${-pad}" yoffset="${lead - pad}" xadvance="${g.adv}" page="0" chnl="15"/>`)
    .join("")
  const xml = `<font><info face="${esc(r.family)}" size="${P}"/><common lineHeight="${lineH}" base="${lead + above}" scaleW="${atlasW}" scaleH="${atlasH}" pages="1"/><chars count="${glyphs.length}">${chars}</chars></font>`
  const doc = new DOMParser().parseFromString(xml, "text/xml")
  const frame = scene.textures.getFrame(key)
  const data = Phaser.GameObjects.BitmapText.ParseXMLBitmapFont(doc, frame, 0, 0)
  scene.cache.bitmapFont.add(key, { data, texture: key, frame: null })
}

/** Builds the three bitmap fonts (call after loadFonts resolved, before any text is created). */
export function buildFonts(scene: Phaser.Scene): void {
  for (const role of Object.keys(ROLES) as FontRole[]) buildRole(scene, role)
}

/** Nominal size of a role (the size the call sites pass by default). */
export const fontSize = (role: FontRole): number => ROLES[role].size

export { sentence } from "./sentence"
