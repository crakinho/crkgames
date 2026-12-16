// Builds public/assets/sprites/ui_reverse@2x.png from ui_reverse.png with Scale2x (EPX): every
// source pixel becomes 2x2, corners follow the neighbouring edges, so outlines stay sharp instead of
// blocky. The game keeps the frame coordinates of ui_reverse.json (see PreloadScene: hi-res source).
// Usage: node tools/upscale-ui-atlas.mjs
import fs from "node:fs"
import { PNG } from "pngjs"

const src = PNG.sync.read(fs.readFileSync("public/assets/sprites/ui_reverse.png"))
const { width: w, height: h, data } = src
const out = new PNG({ width: w * 2, height: h * 2 })
const at = (x, y) => {
  x = Math.max(0, Math.min(w - 1, x))
  y = Math.max(0, Math.min(h - 1, y))
  return (y * w + x) * 4
}
const same = (a, b) => data[a] === data[b] && data[a + 1] === data[b + 1] && data[a + 2] === data[b + 2] && data[a + 3] === data[b + 3]
const put = (x, y, i) => {
  const o = (y * w * 2 + x) * 4
  for (let k = 0; k < 4; k++) out.data[o + k] = data[i + k]
}
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1)
    let e0 = P, e1 = P, e2 = P, e3 = P
    if (!same(C, B) && !same(A, D)) {
      if (same(C, A)) e0 = A
      if (same(A, B)) e1 = B
      if (same(D, C)) e2 = C
      if (same(B, D)) e3 = D
    }
    put(x * 2, y * 2, e0)
    put(x * 2 + 1, y * 2, e1)
    put(x * 2, y * 2 + 1, e2)
    put(x * 2 + 1, y * 2 + 1, e3)
  }
}
fs.writeFileSync("public/assets/sprites/ui_reverse@2x.png", PNG.sync.write(out))
console.log(`ui_reverse@2x.png ${w * 2}x${h * 2}`)
