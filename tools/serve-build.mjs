import { createServer } from "node:http"
import { networkInterfaces } from "node:os"
import { createReadStream } from "node:fs"
import { access, realpath, stat } from "node:fs/promises"
import { spawn } from "node:child_process"
import { extname, isAbsolute, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const dist = fileURLToPath(new URL("../dist/", import.meta.url))
try {
  await access(resolve(dist, "index.html"))
} catch {
  console.error("Build ausente. Extraia todo o ZIP ou rode npm run build.")
  process.exit(1)
}

const mime = new Map(Object.entries({
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg",
  ".woff": "font/woff", ".woff2": "font/woff2", ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg", ".wav": "audio/wav", ".xml": "application/xml",
  ".fnt": "application/xml", ".ttf": "font/ttf", ".wasm": "application/wasm",
}))
const root = await realpath(dist)
function inside(file) {
  const child = relative(root, file)
  return !isAbsolute(child) && child !== ".." && !child.startsWith(".." + sep)
}
const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end()
    return
  }
  try {
    const url = new URL(request.url, "http://127.0.0.1")
    const name = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html"
    const target = resolve(root, name)
    if (!inside(target)) throw new Error("outside dist")
    const file = await realpath(target)
    if (!inside(file)) throw new Error("outside dist")
    const entry = await stat(file)
    if (!entry.isFile()) throw new Error("not a file")
    response.writeHead(200, {
      "Content-Type": mime.get(extname(file).toLowerCase()) ?? "application/octet-stream",
      "Content-Length": entry.size,
      "Cache-Control": "no-cache",
    })
    if (request.method === "HEAD") response.end()
    else createReadStream(file).on("error", () => response.destroy()).pipe(response)
  } catch {
    response.writeHead(404).end()
  }
})

server.once("listening", () => {
  const { port } = server.address()
  const local = "http://127.0.0.1:" + port
  console.log("Perfect 90 v0.8.0")
  console.log("Neste computador: " + local)
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) console.log("Celular na mesma rede: http://" + address.address + ":" + port)
    }
  }
  console.log("Pressione Ctrl+C para fechar.")
  if (process.platform === "win32" && process.env.P90_NO_OPEN !== "1") {
    spawn("cmd.exe", ["/d", "/c", "start", "", local], { stdio: "ignore", windowsHide: true }).unref()
  }
})
const host = process.env.P90_PREVIEW_HOST ?? "0.0.0.0"
server.on("error", (error) => {
  if (error.code === "EADDRINUSE") server.listen(0, host)
  else {
    console.error(error.message)
    process.exitCode = 1
  }
})
server.listen(4173, host)
