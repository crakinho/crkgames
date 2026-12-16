// Perfect 90 — player sprite templates.
// Every sheet uses marker colors that the game recolors per athlete at load time
// (skin, hair, shirt, shorts, socks, hands). Boots and outline stay fixed.
pal({
  k: "#1c232b",
  S: "#f0c09a", s: "#c98e6c", n: "#efbf99",
  H: "#6b4a32", h: "#4a3222",
  J: "#e9cf83", j: "#c4a964", X: "#91ae80",
  P: "#a5bedf", p: "#7f97bd",
  O: "#f4efde", o: "#c9c3b0",
  B: "#2e2a2a",
})

const W = 24, FH = 26, FY = 25, CX = 11
const BODIES = {
  normal: { leg: 5, torso: 6, wide: 0 },
  tall: { leg: 6, torso: 7, wide: 0 },
  stocky: { leg: 4, torso: 6, wide: 1 },
}
const HAIRS = ["short", "buzz", "afro", "long", "topete", "curly", "bigode"]

const geo = (b, dy = 0) => {
  const hipY = FY - 1 - b.leg + dy
  const torsoTop = hipY - 1 - b.torso
  const neckY = torsoTop - 1
  return { hipY, torsoTop, neckY, headTop: neckY - 7 }
}

// ---------------------------------------------------------------- limbs
function leg(c, hx, hy, fx, fy, far) {
  const skin = far ? "s" : "S", sock = far ? "o" : "O"
  const ax = fx, ay = fy - 1, ty = hy + 1
  const full = FY - 1 - ty
  const dist = Math.hypot(ax - hx, ay - ty)
  const bend = Math.max(0, Math.round((full - dist) * 0.9))
  const kx = Math.round((hx + ax) / 2) + bend, ky = Math.round((ty + ay) / 2)
  const seg = (x0, y0, x1, y1, col) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n)
      c.rect(x, y, 2, 1, col)
    }
  }
  seg(hx, ty, kx, ky, skin)
  seg(kx, ky + 1, ax, ay, sock)
  c.rect(fx, fy, 3, 1, "B")
}
function arm(c, sx, sy, hx, hy, far) {
  const n = Math.max(Math.abs(hx - sx), Math.abs(hy - sy))
  for (let i = 0; i <= n; i++) {
    const x = Math.round(sx + ((hx - sx) * i) / Math.max(1, n))
    const y = Math.round(sy + ((hy - sy) * i) / Math.max(1, n))
    const col = i < 2 ? (far ? "j" : "J") : i === n ? "n" : far ? "s" : "S"
    c.px(x, y, col)
  }
}

// ---------------------------------------------------------------- heads
function headSide(c, hair, cx, T) {
  const L = cx - 3, R = cx + 3
  c.rect(L + 1, T + 1, 6, 5, "S")
  c.rect(L + 2, T + 6, 4, 1, "S")
  c.px(R + 1, T + 4, "S")
  c.px(L + 1, T + 5, "s"); c.px(L + 2, T + 6, "s")
  c.px(R - 1, T + 3, "k")
  c.px(L + 2, T + 3, "s")
  if (hair === "buzz") {
    c.rect(L + 1, T, 5, 1, "h"); c.vline(L, T + 1, 3, "h"); c.px(L + 1, T + 1, "h")
    return
  }
  if (hair === "afro") {
    c.circ(L + 2, T + 1, 4, "H")
    c.rect(L + 3, T + 2, 4, 4, "S"); c.px(R + 1, T + 4, "S"); c.rect(L + 3, T + 6, 3, 1, "S")
    c.px(R - 1, T + 3, "k"); c.px(L + 3, T + 4, "s")
    c.hline(L - 2, T + 2, 2, "h"); c.hline(L - 1, T + 4, 2, "h")
    return
  }
  c.rect(L, T, 6, 2, "H"); c.vline(L, T, 5, "H"); c.px(L + 1, T + 2, "H")
  c.hline(L, T + 1, 3, "h"); c.px(L, T + 4, "h")
  if (hair === "long") { c.rect(L - 1, T + 1, 2, 7, "H"); c.vline(L - 1, T + 3, 5, "h") }
  if (hair === "topete") { c.rect(L + 2, T - 1, 5, 1, "H"); c.rect(L + 4, T - 2, 3, 1, "H"); c.px(R, T, "H") }
  if (hair === "curly") { for (let x = L; x <= R - 1; x += 2) c.px(x, T - 1, "H"); c.px(L - 1, T + 1, "H"); c.px(L - 1, T + 3, "h") }
  if (hair === "bigode") { c.px(R, T + 5, "h"); c.px(R - 1, T + 5, "h"); c.px(R + 1, T + 5, "h") }
}
function headFront(c, hair, cx, T) {
  const L = cx - 3, R = cx + 3
  c.rect(L, T + 1, 7, 5, "S"); c.rect(L + 1, T + 6, 5, 1, "S")
  c.vline(R, T + 2, 4, "s"); c.px(R - 1, T + 6, "s")
  c.px(L - 1, T + 3, "s"); c.px(R + 1, T + 3, "s")
  c.px(cx - 2, T + 3, "k"); c.px(cx + 2, T + 3, "k")
  if (hair === "buzz") { c.rect(L + 1, T, 5, 1, "h"); c.px(L, T + 1, "h"); c.px(R, T + 1, "h"); return }
  if (hair === "afro") {
    c.circ(cx, T, 5, "H"); c.rect(L, T + 2, 7, 4, "S"); c.rect(L + 1, T + 6, 5, 1, "S")
    c.vline(R, T + 2, 4, "s"); c.px(cx - 2, T + 3, "k"); c.px(cx + 2, T + 3, "k")
    c.vline(cx + 4, T - 2, 5, "h"); c.hline(cx - 2, T - 4, 4, "h")
    return
  }
  c.rect(L, T, 7, 2, "H"); c.px(L, T + 2, "H"); c.px(R, T + 2, "h"); c.hline(cx, T + 1, 3, "h")
  if (hair === "long") { c.vline(L - 1, T + 1, 7, "H"); c.vline(R + 1, T + 1, 7, "h") }
  if (hair === "topete") { c.rect(L + 1, T - 1, 5, 1, "H"); c.rect(L + 2, T - 2, 3, 1, "H") }
  if (hair === "curly") { for (let x = L; x <= R; x += 2) c.px(x, T - 1, "H") }
  if (hair === "bigode") { c.hline(cx - 2, T + 5, 5, "h") }
}
function headBack(c, hair, cx, T) {
  const L = cx - 3, R = cx + 3
  c.rect(L + 1, T + 5, 5, 2, "s")
  c.px(L - 1, T + 3, "s"); c.px(R + 1, T + 3, "s")
  if (hair === "buzz") { c.rect(L, T, 7, 6, "S"); c.rect(L + 1, T + 6, 5, 1, "s"); c.rect(L + 1, T, 5, 2, "h"); c.vline(R, T + 2, 3, "s"); return }
  if (hair === "afro") { c.circ(cx, T, 5, "H"); c.vline(cx + 4, T - 2, 5, "h"); c.rect(L + 1, T + 5, 5, 1, "H"); return }
  c.rect(L, T, 7, 6, "H"); c.vline(R, T + 1, 5, "h"); c.rect(L + 1, T + 6, 5, 1, "S")
  if (hair === "long") { c.rect(L, T + 6, 7, 3, "H"); c.vline(R, T + 6, 3, "h") }
  if (hair === "topete") c.rect(L + 1, T - 1, 5, 1, "H")
  if (hair === "curly") { for (let x = L; x <= R; x += 2) c.px(x, T - 1, "H") }
}

// ---------------------------------------------------------------- bodies
function torsoSide(c, b, g, cx) {
  const w = 6 + b.wide
  c.rect(cx - 3 - b.wide, g.torsoTop, w, b.torso, "J")
  c.vline(cx - 3 - b.wide, g.torsoTop, b.torso, "j")
  c.vline(cx - 2 - b.wide, g.torsoTop, b.torso, "j")
  c.hline(cx, g.torsoTop, 2, "X")
  c.rect(cx - 2 - b.wide, g.hipY - 1, w, 2, "P")
  c.vline(cx - 2 - b.wide, g.hipY - 1, 2, "p")
  c.px(cx, g.neckY, "S"); c.px(cx - 1, g.neckY, "s")
}
function side(c, b, hair, o) {
  const g = geo(b, o.dy || 0)
  const cx = CX + (o.lean || 0)
  const sy = g.torsoTop + 1
  if (o.farArm) arm(c, cx - 1, sy, cx - 1 + o.farArm[0], sy + o.farArm[1], true)
  leg(c, CX - 1, g.hipY, CX - 1 + o.far[0], FY - o.far[1], true)
  torsoSide(c, b, g, cx)
  leg(c, CX, g.hipY, CX + o.near[0], FY - o.near[1], false)
  headSide(c, hair, cx + (o.headLean || 0), g.headTop)
  arm(c, cx, sy, cx + o.nearArm[0], sy + o.nearArm[1], false)
}
function front(c, b, hair, o, back) {
  const g = geo(b, o.dy || 0)
  const L = CX - 3 - b.wide, w = 7 + b.wide * 2
  const lift = o.lift || [0, 0]
  const out = o.legOut || [0, 0]
  // legs
  for (const [i, lx0] of [[0, CX - 2], [1, CX + 1]]) {
    const lx = lx0 + out[i]
    const fy = FY - lift[i]
    for (let y = g.hipY + 1; y < fy; y++) c.rect(lx, y, 2, 1, y >= fy - 3 ? (i ? "o" : "O") : i ? "s" : "S")
    c.rect(lx, fy, 2, 1, "B")
  }
  // torso and shorts
  c.rect(L, g.torsoTop, w, b.torso, "J")
  c.vline(L + w - 1, g.torsoTop, b.torso, "j")
  if (!back) { c.px(CX - 1, g.torsoTop, "X"); c.px(CX + 1, g.torsoTop, "X"); c.px(CX, g.torsoTop + 1, "X") }
  else { c.rect(CX - 1, g.torsoTop + 2, 3, 3, "X") }
  c.rect(L, g.hipY - 1, w, 2, "P"); c.vline(L + w - 1, g.hipY - 1, 2, "p"); c.px(CX, g.hipY, "p")
  c.rect(CX - 1, g.neckY, 3, 1, "s")
  // arms
  const a = o.arms || [0, 0]
  for (const [side, x] of [[0, L - 1], [1, L + w]]) {
    const up = a[side]
    if (up >= 4) {
      c.px(x, g.torsoTop, side ? "j" : "J"); c.vline(x, g.torsoTop - 5, 5, side ? "s" : "S"); c.px(x, g.torsoTop - 6, "n")
    } else {
      c.vline(x, g.torsoTop, 2, side ? "j" : "J")
      const len = 3 - up
      c.vline(x, g.torsoTop + 2, Math.max(1, len), side ? "s" : "S")
      c.px(x, g.torsoTop + 2 + Math.max(1, len), "n")
    }
  }
  if (back) headBack(c, hair, CX, g.headTop); else headFront(c, hair, CX, g.headTop)
}

// ---------------------------------------------------------------- special poses
function slide(c, b, hair) {
  const y = FY
  leg(c, CX - 1, y - 4, CX + 1, y, true)
  c.rect(CX - 6, y - 7, 6 + b.wide, 4, "J"); c.hline(CX - 6, y - 7, 6 + b.wide, "j")
  c.rect(CX - 1, y - 4, 3, 2, "P")
  c.rect(CX + 2, y - 3, 4, 2, "S"); c.rect(CX + 6, y - 3, 3, 2, "O"); c.rect(CX + 9, y - 3, 1, 3, "B"); c.px(CX + 10, y - 1, "B")
  arm(c, CX - 5, y - 5, CX - 9, y - 1, false)
  headSide(c, hair, CX - 6, y - 15)
}
function fall(c, b, hair) {
  const y = FY
  c.rect(CX - 5, y - 4, 7 + b.wide, 4, "J"); c.hline(CX - 5, y - 1, 7, "j")
  c.rect(CX + 2, y - 4, 2, 4, "P")
  c.rect(CX + 4, y - 3, 3, 2, "S"); c.rect(CX + 7, y - 3, 3, 2, "O"); c.rect(CX + 10, y - 4, 1, 3, "B")
  c.rect(CX + 4, y - 1, 3, 1, "s"); c.rect(CX + 7, y - 1, 3, 1, "o")
  arm(c, CX - 3, y - 5, CX + 1, y - 7, false)
  // head lying, seen from the side, face up
  const hx = CX - 11, hy = y - 6
  c.rect(hx + 1, hy, 5, 6, "S"); c.vline(hx, hy + 1, 4, "H"); c.rect(hx, hy + 1, 2, 4, "H")
  c.px(hx + 4, hy + 1, "k"); c.px(hx + 6, hy + 2, "S")
  if (hair === "afro") c.circ(hx + 1, hy + 3, 3, "H")
  if (hair === "long") c.rect(hx - 2, hy + 2, 2, 3, "H")
}
function dive(c, b, hair) {
  const y = FY - 7
  c.rect(CX - 4, y, 7 + b.wide, 4, "J"); c.hline(CX - 4, y + 3, 7, "j")
  c.rect(CX - 6, y, 2, 4, "P")
  c.rect(CX - 9, y + 1, 3, 2, "S"); c.rect(CX - 11, y + 1, 2, 2, "O"); c.px(CX - 12, y + 1, "B"); c.px(CX - 12, y + 2, "B")
  c.rect(CX - 9, y + 3, 3, 1, "s")
  for (let i = 0; i < 6; i++) c.px(CX + 3 + i, y - 1 - Math.floor(i / 2), i < 2 ? "J" : "S")
  c.rect(CX + 9, y - 5, 2, 2, "n")
  headSide(c, hair, CX + 5, y - 3)
}

// ---------------------------------------------------------------- frame table
const FRAMES = [
  ["side_idle", (c, b, hr) => side(c, b, hr, { near: [1, 0], far: [-1, 0], nearArm: [1, 4], farArm: [-1, 4] })],
  ["side_run0", (c, b, hr) => side(c, b, hr, { near: [3, 0], far: [-3, 1], nearArm: [-2, 3], farArm: [2, 3], lean: 1 })],
  ["side_run1", (c, b, hr) => side(c, b, hr, { near: [0, 0], far: [2, 3], nearArm: [0, 4], farArm: [0, 4], dy: -1, lean: 1 })],
  ["side_run2", (c, b, hr) => side(c, b, hr, { near: [-3, 1], far: [3, 0], nearArm: [3, 3], farArm: [-2, 3], lean: 1 })],
  ["side_run3", (c, b, hr) => side(c, b, hr, { near: [2, 3], far: [0, 0], nearArm: [0, 4], farArm: [0, 4], dy: -1, lean: 1 })],
  ["side_kick0", (c, b, hr) => side(c, b, hr, { near: [-4, 2], far: [1, 0], nearArm: [3, 2], farArm: [-3, 2] })],
  ["side_kick1", (c, b, hr) => side(c, b, hr, { near: [5, 5], far: [-1, 0], nearArm: [-3, 1], farArm: [3, 1], lean: -1 })],
  ["side_trap", (c, b, hr) => side(c, b, hr, { near: [3, 2], far: [-1, 0], nearArm: [2, 3], farArm: [-2, 3] })],
  ["side_slide", (c, b, hr) => slide(c, b, hr)],
  ["side_fall", (c, b, hr) => fall(c, b, hr)],
  ["side_header", (c, b, hr) => side(c, b, hr, { near: [1, 4], far: [-2, 5], nearArm: [-3, 0], farArm: [3, 0], dy: -4, headLean: 1 })],
  ["side_dive", (c, b, hr) => dive(c, b, hr)],
  ["side_throw", (c, b, hr) => side(c, b, hr, { near: [1, 0], far: [-2, 0], nearArm: [1, -6], farArm: [0, -6] })],
  ["side_skill", (c, b, hr) => side(c, b, hr, { near: [2, 3], far: [-2, 0], nearArm: [-3, 0], farArm: [3, 0], lean: -1, headLean: 1 })],
  ["side_duel", (c, b, hr) => side(c, b, hr, { near: [3, 0], far: [-3, 0], nearArm: [1, 2], farArm: [-1, 2], lean: 2, headLean: 1, dy: 1 })],
  ["front_idle", (c, b, hr) => front(c, b, hr, {})],
  ["front_guard", (c, b, hr) => front(c, b, hr, { arms: [2, 2], legOut: [-1, 1], dy: 1 })],
  ["front_run0", (c, b, hr) => front(c, b, hr, { lift: [2, 0], arms: [0, 1] })],
  ["front_run1", (c, b, hr) => front(c, b, hr, { dy: -1 })],
  ["front_run2", (c, b, hr) => front(c, b, hr, { lift: [0, 2], arms: [1, 0] })],
  ["front_run3", (c, b, hr) => front(c, b, hr, { dy: -1 })],
  ["front_cel0", (c, b, hr) => front(c, b, hr, { arms: [4, 4] })],
  ["front_cel1", (c, b, hr) => front(c, b, hr, { arms: [4, 4], dy: -3, lift: [1, 1] })],
  ["front_ready", (c, b, hr) => front(c, b, hr, { arms: [2, 2], lift: [0, 0] })],
  ["front_kick0", (c, b, hr) => front(c, b, hr, { lift: [0, 2], legOut: [0, 1], arms: [1, 2] })],
  ["front_kick1", (c, b, hr) => front(c, b, hr, { lift: [0, 5], arms: [2, 1], dy: -1 })],
  ["front_header", (c, b, hr) => front(c, b, hr, { dy: -4, lift: [2, 2], arms: [2, 2] })],
  ["front_slide", (c, b, hr) => front(c, b, hr, { dy: 4, legOut: [-2, 2], arms: [2, 2] })],
  ["back_idle", (c, b, hr) => front(c, b, hr, {}, true)],
  ["back_kick0", (c, b, hr) => front(c, b, hr, { lift: [2, 0], legOut: [-1, 0], arms: [2, 1] }, true)],
  ["back_kick1", (c, b, hr) => front(c, b, hr, { lift: [5, 0], arms: [1, 2], dy: -1 }, true)],
  ["back_header", (c, b, hr) => front(c, b, hr, { dy: -4, lift: [2, 2], arms: [2, 2] }, true)],
  ["back_slide", (c, b, hr) => front(c, b, hr, { dy: 4, legOut: [-2, 2], arms: [2, 2] }, true)],
  ["back_throw", (c, b, hr) => front(c, b, hr, { arms: [4, 4] }, true)],
  ["back_guard", (c, b, hr) => front(c, b, hr, { arms: [2, 2], legOut: [-1, 1], dy: 1 }, true)],
  ["back_run0", (c, b, hr) => front(c, b, hr, { lift: [2, 0], arms: [1, 0] }, true)],
  ["back_run1", (c, b, hr) => front(c, b, hr, { dy: -1 }, true)],
  ["back_run2", (c, b, hr) => front(c, b, hr, { lift: [0, 2], arms: [0, 1] }, true)],
  ["back_run3", (c, b, hr) => front(c, b, hr, { dy: -1 }, true)],
]

for (const [bn, b] of Object.entries(BODIES)) {
  for (const hr of HAIRS) {
    const names = []
    for (const [fn, draw] of FRAMES) {
      const name = `pl_${bn}_${hr}__${fn}`
      names.push(name)
      sprite(name, { w: W, h: FH, outline: "k" }, (c) => draw(c, b, hr))
    }
    sheet(`players_${bn}_${hr}`, names, { pad: 1 })
  }
}
