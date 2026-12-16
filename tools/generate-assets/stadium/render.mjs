import { chromium } from "@playwright/test"
import { createServer } from "node:http"
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, "../../..")
const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0])
  const file = url === "/" ? join(here, "render.html") : url.startsWith("/three/") ? join(root, "node_modules", url) : url.startsWith("/models/") ? join(here, "out", url) : ""
  if (!file || !existsSync(file)) { res.writeHead(404); return res.end() }
  res.writeHead(200, { "content-type": file.endsWith(".js") ? "text/javascript" : file.endsWith(".html") ? "text/html" : "application/octet-stream" })
  res.end(readFileSync(file))
}).listen(0)
// 100 m × 28 m → 640 × 180 px before pixel finishing
const P = { w: 2000, h: 600, mw: 100, mh: 30 }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })
const page = await browser.newPage()
await page.addInitScript((p) => (window.PARAMS = p), P)
await page.goto(`http://localhost:${server.address().port}/`)
await page.waitForFunction(() => window.ready === true)
mkdirSync(join(here, "renders"), { recursive: true })
for (const n of ["stand_a", "stand_b"]) {
  const url = await page.evaluate((n) => window.renderStand(n), n)
  writeFileSync(join(here, "renders", n + ".png"), Buffer.from(url.split(",")[1], "base64"))
  console.log("rendered", n)
}
await browser.close()
server.close()
