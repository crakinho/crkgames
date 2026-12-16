// Renders the 3D athletes (kiln GLBs) into marker-colored pixel frames, ready for pxl.
// Usage: node render.mjs [modelFilter]
import { chromium } from "@playwright/test"
import { createServer } from "node:http"
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { POSES, FRAMES } from "./poses.mjs"
import { PNG } from "pngjs"

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, "../../..")
const W = 80, H = 96, SS = 3, GROUND = 90, PPM = 42, PITCH = 18
// marker colors (src/rendering/SpriteFactory.ts): [light, base, shade]
const MARK = {
  skin: ["#f7d4b4", "#f0c09a", "#c98e6c"], hands: ["#efbf99", "#efbf99", "#d9a682"], hair: ["#86603f", "#6b4a32", "#4a3222"],
  shirt: ["#f4e2a6", "#e9cf83", "#c4a964"], stripe: ["#fdfbf2", "#f6f3ea", "#d9d4c4"], trim: ["#b0c99f", "#91ae80", "#6f8f63"],
  shorts: ["#c4d6ee", "#a5bedf", "#7f97bd"], socks: ["#fbf8ee", "#f4efde", "#c9c3b0"], boots: ["#4a4242", "#3a3434", "#2e2a2a"], ink: ["#1c232b", "#1c232b", "#1c232b"],
}
const NAMES = Object.keys(MARK)
const MATS = Object.fromEntries(NAMES.map((n, i) => [n, i + 1]))
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0])
  let file
  if (url === "/") file = join(here, "render.html")
  else if (url.startsWith("/three/")) file = join(root, "node_modules", url)
  else if (url.startsWith("/models/")) file = join(here, "out", url)
  if (!file || !existsSync(file)) { res.writeHead(404); return res.end() }
  res.writeHead(200, { "content-type": file.endsWith(".js") ? "text/javascript" : file.endsWith(".html") ? "text/html" : "application/octet-stream" })
  res.end(readFileSync(file))
}).listen(0)
const port = server.address().port

/** Supersampled passes → one pixel frame: majority material, 2-tone shading, inner contour from depth. */
function compose(r) {
  const BW = W * SS
  const out = new PNG({ width: W, height: H })
  const idAt = (x, y) => Math.round(r.ids[y * BW + x] / 17)
  const depthAt = (x, y) => r.depth[y * BW + x]
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const count = new Map()
    let lum = 0, n = 0, edge = 0
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = x * SS + sx, Y = (H - 1 - y) * SS + (SS - 1 - sy) // GL rows are bottom-up
      if (r.alpha[Y * BW + X] < 128) continue
      const id = idAt(X, Y)
      count.set(id, (count.get(id) ?? 0) + 1)
      lum += r.lit[Y * BW + X]; n++
      // a sharp depth step to a nearer neighbor = this pixel is behind an overlapping limb
      const d0 = depthAt(X, Y)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const XX = X + dx * 2, YY = Y + dy * 2
        if (XX < 0 || YY < 0 || XX >= BW || YY >= H * SS || r.alpha[YY * BW + XX] < 128) continue
        if (depthAt(XX, YY) - d0 > 6 && idAt(XX, YY) !== 0) edge++
      }
    }
    const i = (y * W + x) * 4
    if (n < (SS * SS) * 0.42) { out.data[i + 3] = 0; continue }
    let best = 0, bc = -1
    for (const [id, c] of count) if (c > bc) { bc = c; best = id }
    const name = NAMES[best - 1] ?? "ink"
    const l = lum / n / 255
    if (process.env.LSTAT) (globalThis.__L ??= []).push(l)
    const tone = l < 0.3 || edge > SS * 1.5 ? 2 : l > 0.74 ? 0 : 1
    const [cr, cg, cb] = rgb(MARK[name][tone])
    out.data[i] = cr; out.data[i + 1] = cg; out.data[i + 2] = cb; out.data[i + 3] = 255
  }
  return PNG.sync.write(out)
}

const filter = process.argv[2] ?? ""
const skipDone = process.argv.includes("--resume")
const models = readFileSync(join(here, "athlete.kx.js"), "utf8") && ["normal", "tall", "stocky"].flatMap((b) => ["short", "buzz", "afro", "long", "topete", "curly", "bigode"].map((h) => `ath_${b}_${h}`)).filter((m) => m.includes(filter))
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })
const page = await browser.newPage()
page.on("console", (m) => m.type() === "error" && console.log("page:", m.text()))
await page.addInitScript((p) => (window.PARAMS = p), { w: W, h: H, ss: SS, ground: GROUND, ppm: PPM, mats: MATS })
await page.goto(`http://localhost:${port}/`)
await page.waitForFunction(() => window.ready === true)
for (const m of models) {
  const dir = join(here, "frames", m.replace("ath_", ""))
  if (skipDone && existsSync(join(dir, "side_duel.png"))) continue
  mkdirSync(dir, { recursive: true })
  for (const [view, list] of Object.entries(FRAMES)) for (const f of list) {
    const b64 = await page.evaluate(([m, pose, view, pitch]) => window.renderFrame(m, pose, view, pitch), [m, POSES[f], view, PITCH])
    const buf = Buffer.from(b64, "base64")
    const n = W * SS * H * SS
    const r = { ids: buf.subarray(0, n), alpha: buf.subarray(n, 2 * n), lit: buf.subarray(2 * n, 3 * n), depth: buf.subarray(3 * n, 4 * n) }
    writeFileSync(join(dir, `${view}_${f}.png`), compose(r))
  }
  console.log("rendered", m)
}
if (globalThis.__L) { const a = globalThis.__L.sort((x, y) => x - y); console.log([0.1, 0.25, 0.5, 0.75, 0.9].map((q) => a[Math.floor(q * a.length)].toFixed(2)).join(" ")) }
await browser.close()
server.close()
