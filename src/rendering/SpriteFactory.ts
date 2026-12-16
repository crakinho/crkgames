import Phaser from "phaser"
import type { Kit, PlayerData, TeamData } from "../types/football"

/** Marker colors used by the player templates (see tools/generate-assets/players.px.js). */
const MARKERS = {
  skin: 0xf0c09a,
  skinShade: 0xc98e6c,
  hands: 0xefbf99,
  hair: 0x6b4a32,
  hairShade: 0x4a3222,
  shirt: 0xe9cf83,
  shirtShade: 0xc4a964,
  trim: 0x91ae80,
  shorts: 0xa5bedf,
  shortsShade: 0x7f97bd,
  socks: 0xf4efde,
  socksShade: 0xc9c3b0,
} as const

const hex = (s: string): number => parseInt(s.replace("#", ""), 16)
const shade = (c: number, k: number): number => {
  const r = Math.round(((c >> 16) & 255) * k)
  const g = Math.round(((c >> 8) & 255) * k * 0.97)
  const b = Math.round((c & 255) * Math.min(1.1, k * 1.08))
  return (Math.min(255, r) << 16) | (Math.min(255, g) << 8) | Math.min(255, b)
}

export const sheetKey = (p: PlayerData): string => `players_${p.appearance.body}_${p.appearance.hair}`
export const playerTextureKey = (team: TeamData, slot: number): string => `plr_${team.id}${team.kitVariant ? "_" + team.kitVariant : ""}_${slot}`

/** Three-tone marker colors of the big arcade athletes (tools/generate-assets/athletes/render.mjs). */
const HD = {
  skin: [0xf7d4b4, 0xf0c09a, 0xc98e6c],
  hands: [0xefbf99, 0xefbf99, 0xd9a682],
  hair: [0x86603f, 0x6b4a32, 0x4a3222],
  shirt: [0xf4e2a6, 0xe9cf83, 0xc4a964],
  stripe: [0xfdfbf2, 0xf6f3ea, 0xd9d4c4],
  trim: [0xb0c99f, 0x91ae80, 0x6f8f63],
  shorts: [0xc4d6ee, 0xa5bedf, 0x7f97bd],
  socks: [0xfbf8ee, 0xf4efde, 0xc9c3b0],
} as const

const mix = (a: number, b: number, t: number): number => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

/**
 * Light / base / shade for one kit area. Hue-shifted ramp (Visual Engine v0.1): the light tone
 * leans to the warm low sun, the shade to a cool navy, instead of plain white / black.
 */
const tones = (base: number, shadeC?: number): [number, number, number] => [
  mix(base, 0xfff2dc, 0.3),
  base,
  mix(shadeC ?? shade(base, 0.74), 0x1b2550, 0.14),
]

/** Natural skin ramp: warm, slightly peachy light; reddish-brown shade (no grey). */
const skinRamp = (skin: number): [number, number, number] => [mix(skin, 0xffe2c0, 0.26), skin, mix(shade(skin, 0.8), 0x6b2f24, 0.22)]

function hdMap(pd: PlayerData, kit: Kit): Map<number, number> {
  const skin = hex(pd.appearance.skin)
  const hair = hex(pd.appearance.hairColor)
  const shirt = hex(kit.shirt)
  const stripe = kit.stripe ? hex(kit.stripe) : shirt
  const sk = skinRamp(skin)
  const want: Record<keyof typeof HD, [number, number, number]> = {
    skin: sk,
    hands: kit.gloves ? tones(hex(kit.gloves)) : [sk[0], skin, sk[2]],
    hair: [mix(hair, 0xffd9a8, 0.18), hair, mix(shade(hair, 0.62), 0x10142a, 0.2)],
    shirt: tones(shirt, hex(kit.shirtShade)),
    stripe: kit.stripe ? tones(stripe, mix(stripe, hex(kit.shirtShade), 0.45)) : tones(shirt, hex(kit.shirtShade)),
    trim: tones(hex(kit.trim)),
    shorts: tones(hex(kit.shorts), hex(kit.shortsShade)),
    socks: tones(hex(kit.socks), hex(kit.socksShade)),
  }
  const map = new Map<number, number>()
  for (const k of Object.keys(HD) as (keyof typeof HD)[]) HD[k].forEach((m, i) => map.set(m, want[k][i]))
  return map
}

/**
 * Builds one recolored texture per athlete from the shared templates: skin, hair, kit and
 * goalkeeper gloves. Swapping the template sheets never touches gameplay code.
 */
export function buildPlayerTexture(scene: Phaser.Scene, team: TeamData, slot: number, hd = false): string {
  const key = (hd ? "hd" : "") + playerTextureKey(team, slot)
  if (scene.textures.exists(key)) return key
  const pd = team.players[slot]
  const keeper = pd.role === "GK"
  const kit: Kit = hd && team.arcade ? (keeper ? team.arcade.keeperKit : team.arcade.kit) : keeper ? team.keeperKit : team.kit
  const skin = hex(pd.appearance.skin)
  const hair = hex(pd.appearance.hairColor)
  const map = hd ? hdMap(pd, kit) : new Map<number, number>([
    [MARKERS.skin, skin],
    [MARKERS.skinShade, shade(skin, 0.8)],
    [MARKERS.hands, kit.gloves ? hex(kit.gloves) : skin],
    [MARKERS.hair, hair],
    [MARKERS.hairShade, shade(hair, 0.72)],
    [MARKERS.shirt, hex(kit.shirt)],
    [MARKERS.shirtShade, hex(kit.shirtShade)],
    [MARKERS.trim, hex(kit.trim)],
    [MARKERS.shorts, hex(kit.shorts)],
    [MARKERS.shortsShade, hex(kit.shortsShade)],
    [MARKERS.socks, hex(kit.socks)],
    [MARKERS.socksShade, hex(kit.socksShade)],
  ])
  const want = hd ? sheetKey(pd).replace("players_", "playershd_") : sheetKey(pd)
  const srcKey = scene.textures.exists(want) ? want : hd ? "playershd_normal_short" : "players_normal_short"
  const src = scene.textures.get(srcKey)
  const img = src.getSourceImage() as HTMLImageElement
  const tex = scene.textures.createCanvas(key, img.width, img.height)!
  const ctx = tex.getContext()
  ctx.drawImage(img, 0, 0)
  const data = ctx.getImageData(0, 0, img.width, img.height)
  const d = data.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue
    const c = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]
    const to = map.get(c)
    if (to === undefined) continue
    d[i] = (to >> 16) & 255
    d[i + 1] = (to >> 8) & 255
    d[i + 2] = to & 255
  }
  ctx.putImageData(data, 0, 0)
  tex.refresh()
  for (const name of src.getFrameNames()) {
    const f = src.get(name)
    const short = name.split("__")[1] ?? name
    tex.add(short, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight)
  }
  return key
}

/** Copies one atlas frame into its own texture (for tile sprites). */
export function frameToTexture(scene: Phaser.Scene, atlas: string, frame: string, key: string): string {
  if (scene.textures.exists(key)) return key
  const f = scene.textures.getFrame(atlas, frame)
  const tex = scene.textures.createCanvas(key, f.cutWidth, f.cutHeight)!
  tex.getContext().drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight)
  tex.refresh()
  return key
}
