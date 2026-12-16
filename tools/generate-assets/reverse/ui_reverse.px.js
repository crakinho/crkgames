// Perfect 90 — Reverse Highway UI, arcade neon look. Drawn at 2x detail: the game shows these
// sprites at scale 0.5 on a 2x canvas, so every pixel here is one screen pixel.
// Light from the top; navy outlines; one saturated ramp per lane (hi, light, base, shade, deep).
pal({
  K: "#0d1430", N: "#18244d", M: "#22336b", L: "#30468c", W: "#ffffff", w: "#e6efff", s: "#c3d0ea", x: "#d4dbe8", y: "#9aa6bf",
  1: "#d6ecff", 2: "#7ab6ff", 3: "#2f7dff", 4: "#1d55c9", 5: "#123581",
  6: "#fff6c2", 7: "#ffe36b", 8: "#ffc61f", 9: "#e09500", 0: "#9a5d00",
  a: "#d0ffe0", b: "#74f0a4", c: "#20d065", d: "#11994a", e: "#0a6030",
  f: "#ffd6e8", g: "#ff8fbd", h: "#ff3f8f", i: "#cf1d66", j: "#851043",
})
const LANES = ["12345", "6789" + "0", "abcde", "fghij"].map((r) => r.split(""))

/** Capsule / rounded rectangle helper (corner radius r). */
function rrect(c, x, y, w, h, r, col) {
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const dx = xx < r ? r - xx - 0.5 : xx >= w - r ? xx - (w - r) + 0.5 : 0
      const dy = yy < r ? r - yy - 0.5 : yy >= h - r ? yy - (h - r) + 0.5 : 0
      if (dx * dx + dy * dy <= r * r) c.px(x + xx, y + yy, col)
    }
  }
}
/** Chamfered (octagonal) rectangle, corner cut k. */
const cham = (x, y, w, h, k) => [x + k, y, x + w - k, y, x + w, y + k, x + w, y + h - k, x + w - k, y + h, x + k, y + h, x, y + h - k, x, y + k]

LANES.forEach(([HI, LI, BA, SH, DE], i) => {
  // big button (9-slice 64x64): chunky chamfered plate, deep lip, glossy top, rim light
  const button = (pressed) => (c) => {
    const lip = pressed ? 3 : 9
    const top = pressed ? 6 : 0
    c.poly(cham(0, top, 64, 64 - top, 12), "K")
    c.poly(cham(2, top + 2, 60, 60 - top, 11), DE)
    const fy = top + 2
    const fh = 60 - top - lip
    c.poly(cham(2, fy, 60, fh, 11), SH)
    c.poly(cham(2, fy, 60, fh - 4, 11), BA)
    c.clip(cham(2, fy, 60, fh - 4, 11), () => c.rect(0, fy, 64, Math.round(fh * 0.42), LI))
    c.clip(cham(2, fy, 60, fh - 4, 11), () => c.rect(0, fy, 64, 3, HI))
    c.line(4, fy + 10, 12, fy + 2, HI, 2)
    c.line(52, fy + 2, 60, fy + 10, HI, 2)
    c.hline(14, fy + 1, 36, "W")
  }
  sprite(`rbtn_${i}`, { w: 64, h: 64 }, button(false))
  sprite(`rbtnp_${i}`, { w: 64, h: 64 }, button(true))
  // note: neon capsule with a white gloss stripe and a soft halo in the lane color
  sprite(`rpill_${i}`, { w: 84, h: 30 }, (c) => {
    rrect(c, 0, 0, 84, 30, 15, "K")
    rrect(c, 2, 2, 80, 26, 13, SH)
    rrect(c, 2, 2, 80, 22, 11, BA)
    rrect(c, 5, 4, 74, 9, 5, LI)
    rrect(c, 12, 5, 44, 3, 2, "W")
    rrect(c, 60, 5, 8, 3, 2, HI)
  }, glow(BA, { r: 4, strength: 0.5 }))
  // long-note body (holds): neon tube segment, tileable vertically
  sprite(`rtube_${i}`, { w: 28, h: 16 }, (c) => {
    c.rect(0, 0, 28, 16, "K")
    c.rect(2, 0, 24, 16, BA)
    c.rect(4, 0, 7, 16, LI)
    c.rect(6, 0, 2, 16, "W")
    c.rect(21, 0, 5, 16, SH)
  })
  // receiver: thick neon ring, light inner rim, transparent core (the game fills it)
  sprite(`rring_${i}`, { w: 92, h: 34 }, (c) => {
    rrect(c, 0, 0, 92, 34, 17, "K")
    rrect(c, 2, 2, 88, 30, 15, BA)
    rrect(c, 2, 2, 88, 14, 13, LI)
    rrect(c, 6, 6, 80, 22, 11, "K")
    rrect(c, 8, 8, 76, 18, 9, "_")
    c.hline(20, 3, 30, "W")
  }, glow(BA, { r: 5, strength: 0.55 }))
})

// round targets and gems (Guitar Hero style), drawn as flat ellipses seen in perspective
function oval(c, cx, cy, rx, ry, col) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry
      if (dx * dx + dy * dy <= 1) c.px(x, y, col)
    }
}
LANES.forEach(([HI, LI, BA, SH, DE], i) => {
  sprite(`rgem_${i}`, { w: 72, h: 46 }, (c) => {
    oval(c, 36, 24, 35, 21, "K")
    oval(c, 36, 25, 32, 18, DE)
    oval(c, 36, 23, 32, 17, SH)
    oval(c, 36, 21, 31, 15, BA)
    oval(c, 34, 17, 24, 9, LI)
    oval(c, 28, 13, 11, 4, HI)
    oval(c, 25, 12, 5, 2, "W")
  }, glow(BA, { r: 4, strength: 0.5 }))
  sprite(`rtarget_${i}`, { w: 88, h: 56 }, (c) => {
    oval(c, 44, 28, 43, 27, "K")
    oval(c, 44, 28, 40, 24, BA)
    oval(c, 44, 26, 39, 21, LI)
    oval(c, 44, 28, 33, 18, "K")
    oval(c, 44, 28, 30, 16, "_")
    c.hline(30, 6, 22, "W")
  }, glow(BA, { r: 5, strength: 0.6 }))
})

// checkered flag ends of the hit zone
sprite("rcheck", { w: 24, h: 16 }, (c) => {
  for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 6; xx++) c.rect(xx * 4, yy * 4, 4, 4, (xx + yy) % 2 ? "K" : "W")
})

// TV score bug: navy glass body, white score plate, dark clock plate
sprite("rscore", { w: 428, h: 52 }, (c) => {
  c.poly(cham(0, 0, 428, 52, 12), "K")
  c.poly(cham(2, 2, 424, 48, 11), "N")
  c.clip(cham(2, 2, 424, 48, 11), () => c.rect(0, 2, 428, 20, "M"))
  c.clip(cham(2, 2, 424, 48, 11), () => c.rect(0, 2, 428, 2, "L"))
  c.poly([170, 3, 260, 3, 254, 49, 176, 49], "K")
  c.poly([173, 5, 257, 5, 252, 47, 178, 47], "s")
  c.poly([173, 5, 257, 5, 255, 25, 176, 25], "W")
  c.poly(cham(370, 7, 52, 38, 6), "K")
  c.poly(cham(372, 9, 48, 34, 5), "N")
  c.hline(376, 10, 40, "L")
})

// shirt numbers (2x detail, bold), white with a navy outline
const DIG = [
  ".WWWW./WWWWWW/WW..WW/WW..WW/WW..WW/WW..WW/WW..WW/WWWWWW/.WWWW.",
  "..WW../.WWW../WWWW../..WW../..WW../..WW../..WW../WWWWWW/WWWWWW",
  ".WWWW./WWWWWW/WW..WW/....WW/...WWW/..WWW./.WWW../WWWWWW/WWWWWW",
  "WWWWW./WWWWWW/....WW/..WWW./..WWWW/....WW/WW..WW/WWWWWW/.WWWW.",
  "...WW./..WWW./.WWWW./WW.WW./WW.WW./WWWWWW/WWWWWW/...WW./...WW.",
  "WWWWWW/WWWWWW/WW..../WWWWW./WWWWWW/....WW/WW..WW/WWWWWW/.WWWW.",
  ".WWWW./WWWWW./WW..../WWWWW./WWWWWW/WW..WW/WW..WW/WWWWWW/.WWWW.",
  "WWWWWW/WWWWWW/....WW/...WW./...WW./..WW../..WW../.WW.../.WW...",
  ".WWWW./WWWWWW/WW..WW/WWWWWW/.WWWW./WW..WW/WW..WW/WWWWWW/.WWWW.",
  ".WWWW./WWWWWW/WW..WW/WW..WW/WWWWWW/.WWWWW/....WW/.WWWWW/.WWWW.",
]
DIG.forEach((d, i) => sprite(`rnum_${i}`, { outline: "K" }, d.split("/").join("\n")))

// action icons (40x40): white silhouettes with light detail; double navy outline below
const ICONS = {
  pass: (c) => {
    c.poly([13, 9, 21, 9, 23, 17, 32, 19, 38, 23, 39, 30, 13, 30], "W")
    c.rect(14, 30, 5, 3, "W"); c.rect(23, 30, 5, 3, "W"); c.rect(33, 30, 5, 3, "W")
    c.line(23, 20, 26, 18, "y", 1); c.line(27, 22, 30, 20, "y", 1); c.hline(13, 26, 26, "x")
    c.rect(0, 12, 10, 3, "W"); c.rect(3, 19, 8, 3, "W"); c.rect(0, 26, 10, 3, "W")
  },
  carry: (c) => {
    c.circ(27, 28, 10, "W"); c.poly([24, 24, 30, 24, 32, 29, 27, 33, 22, 29], "K")
    c.line(5, 30, 7, 14, "W", 4); c.line(7, 14, 17, 6, "W", 4); c.line(17, 6, 26, 5, "W", 4)
    c.poly([24, 0, 36, 5, 24, 11], "W")
  },
  shot: (c) => {
    c.circ(20, 20, 15, "W"); c.circ(20, 20, 11, "_")
    c.rect(18, 0, 4, 12, "W"); c.rect(18, 28, 4, 12, "W"); c.rect(0, 18, 12, 4, "W"); c.rect(28, 18, 12, 4, "W")
    c.circ(20, 20, 3, "W")
  },
  dribble: (c) => {
    c.line(3, 35, 13, 23, "W", 4); c.line(13, 23, 21, 29, "W", 4); c.line(21, 29, 30, 13, "W", 4)
    c.poly([23, 11, 38, 3, 36, 20], "W")
  },
  mark: (c) => {
    c.poly([20, 1, 37, 7, 35, 24, 20, 39, 5, 24, 3, 7], "W")
    c.poly([20, 8, 30, 12, 29, 23, 20, 32], "x")
  },
  press: (c) => {
    c.poly([0, 14, 9, 14, 9, 7, 19, 20, 9, 33, 9, 26, 0, 26], "W")
    c.poly([40, 14, 31, 14, 31, 7, 21, 20, 31, 33, 31, 26, 40, 26], "W")
  },
  slide: (c) => {
    c.poly([3, 24, 22, 21, 33, 25, 38, 31, 3, 31], "W")
    c.rect(5, 31, 5, 3, "W"); c.rect(28, 31, 5, 3, "W")
    c.circ(31, 15, 3, "x"); c.circ(37, 10, 2, "x"); c.circ(25, 11, 2, "x")
    c.rect(0, 36, 40, 3, "W")
  },
  duel: (c) => c.poly([24, 1, 8, 22, 18, 22, 13, 39, 33, 15, 22, 15, 29, 1], "W"),
  save: (c) => {
    c.rect(8, 6, 6, 16, "W"); c.rect(15, 2, 6, 18, "W"); c.rect(22, 2, 6, 18, "W"); c.rect(29, 6, 6, 16, "W")
    c.poly([6, 16, 36, 16, 36, 30, 29, 38, 11, 38, 6, 30], "W")
    c.poly([1, 19, 7, 17, 10, 28, 4, 28], "W")
    c.rect(10, 33, 21, 5, "x")
  },
}
for (const [n, draw] of Object.entries(ICONS)) {
  sprite(`_ic1_${n}`, { w: 40, h: 40, outline: "K" }, draw)
  sprite(`ricon_${n}`, { w: 42, h: 42, outline: "K" }, stamp(`_ic1_${n}`, 0, 0))
}

sheet("ui_reverse", ["rbtn_*", "rbtnp_*", "rpill_*", "rtube_*", "rring_*", "rgem_*", "rtarget_*", "rcheck", "rscore", "rnum_*", "ricon_*"], { pad: 2 })

// mown grass detail: sparse blades in two tones on transparent (tiles under the stripes)
pal({ l: "#7fd062", d: "#2f8a2e" })
sprite("grass_blades", { w: 32, h: 32 }, (c) => {
  const R = c.rng(7)
  for (let n = 0; n < 70; n++) {
    const xx = Math.floor(R() * 32), yy = Math.floor(R() * 32)
    c.px(xx, yy, R() < 0.55 ? "l" : "d")
    if (R() < 0.4) c.px(xx, (yy + 1) % 32, "d")
  }
})
