// Rebuilds every generated asset and copies the results into public/assets.
// Tool locations come from environment variables:
//   PXL_BIN, CHIRP_BIN, LOOM_BIN, VEX_BIN  (paths to each tool's CLI script)
// Missing tools are skipped; the committed outputs in public/assets keep working.
import { execFileSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, "..", "..")
const dest = join(root, "public", "assets")
const out = join(here, "out")
const run = (bin, args) => {
  if (!bin || !existsSync(bin)) { console.log(`skip: ${args[1]} (tool not configured)`); return }
  execFileSync("node", [bin, ...args], { cwd: here, stdio: "inherit" })
}

run(process.env.LOOM_BIN, ["build", "pitch.tx.js", "--no-preview"])
// the vector logo (logo.vx.js) is kept as an alternative; the current logo comes from src-art/logo.png
run(process.env.PXL_BIN, ["build", "pitch.px.js", "--no-preview"])
run(process.env.PXL_BIN, ["build", "logo.px.js", "--no-preview"])
run(process.env.PXL_BIN, ["build", "ui.px.js", "--no-preview"])
run(process.env.PXL_BIN, ["build", "players.px.js", "--no-preview"])
run(process.env.CHIRP_BIN, ["build", "sounds.cx.js", "--mono", "--no-preview"])

for (const d of ["sprites", "players", "fonts", "audio"]) mkdirSync(join(dest, d), { recursive: true })
for (const f of readdirSync(out)) {
  if (f.startsWith("players_")) cpSync(join(out, f), join(dest, "players", f))
  if (f.startsWith("ui_atlas") || f.startsWith("ui_v2")) cpSync(join(out, f), join(dest, "sprites", f))
}
for (const f of ["grass_light.png", "grass_dark.png", "logo.png", "logo_small.png"]) cpSync(join(out, "sprites", f), join(dest, "sprites", f))
for (const dir of ["sfx", "music"]) for (const f of readdirSync(join(out, dir))) if (f.endsWith(".wav")) cpSync(join(out, dir, f), join(dest, "audio", f))

// Bitmap fonts: atlas JSON -> BMFont XML (one glyph per frame, named f?_<codepoint>).
function bmfont(sheet, face, space, lineHeight, gap = -1) {
  const atlas = JSON.parse(readFileSync(join(out, `${sheet}.json`), "utf8"))
  const chars = Object.entries(atlas.frames).map(([name, f]) => {
    const id = Number(name.split("_")[1])
    const r = f.frame
    return `<char id="${id}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" xoffset="0" yoffset="0" xadvance="${r.w + gap}" page="0" chnl="15"/>`
  })
  chars.push(`<char id="32" x="0" y="0" width="0" height="0" xoffset="0" yoffset="0" xadvance="${space}" page="0" chnl="15"/>`)
  const { w, h } = atlas.meta.size
  const xml = `<?xml version="1.0"?>\n<font><info face="${face}" size="${lineHeight}"/><common lineHeight="${lineHeight}" base="${lineHeight - 2}" scaleW="${w}" scaleH="${h}" pages="1"/><pages><page id="0" file="${sheet}.png"/></pages><chars count="${chars.length}">\n${chars.join("\n")}\n</chars></font>\n`
  writeFileSync(join(dest, "fonts", `${sheet}.xml`), xml)
  cpSync(join(out, `${sheet}.png`), join(dest, "fonts", `${sheet}.png`))
}
// The pixel bitmap fonts (font_big / font_small / font_plain) are no longer shipped: the game's
// type system lives in src/ui/theme/Typography.ts (local font files in public/assets/fonts/web).
void bmfont
console.log("assets ->", dest)
// App icons are upscaled from tools/generate-assets/out/sprites/icon.png (nearest neighbour)
// with any image tool; see docs/ASSET_GUIDE.md.
