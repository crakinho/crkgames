// Perfect 90 — fonts, ball, icons, crests, stadium pieces.
pal({
  K: "#1c232b", W: "#ffffff",
  k: "#29343e", w: "#f4efde", c: "#d9d2bb",
  g: "#91ae80", G: "#6f8f63", l: "#abc394",
  y: "#e9cf83", Y: "#c4a964",
  b: "#a5bedf", B: "#7f97bd", u: "#5d7398",
  r: "#e6a0a0", R: "#c27474",
  o: "#e8b07a", O: "#b98250",
  m: "#8a8f99", M: "#5c636e",
  z: "#29343e66",
  // 0.11 crests: navy, red, orange (same soft arcade saturation as the rest of the atlas)
  n: "#4a64a0", N: "#30447a",
  e: "#dc6a5e", E: "#ad4840",
  a: "#f0994a", A: "#c8722e",
})
ramps("KkMmcw", "KGgl", "KYy", "KuBb", "KRr", "KOo", "KNn", "KEe", "KAa")

// ---------------------------------------------------------------- big font (5x7 caps, 2 px stems)
const BIG = {
  A: ".WWW./WW.WW/WW.WW/WWWWW/WW.WW/WW.WW/WW.WW",
  B: "WWWW./WW.WW/WW.WW/WWWW./WW.WW/WW.WW/WWWW.",
  C: ".WWWW/WW.../WW.../WW.../WW.../WW.../.WWWW",
  D: "WWWW./WW.WW/WW.WW/WW.WW/WW.WW/WW.WW/WWWW.",
  E: "WWWWW/WW.../WW.../WWWW./WW.../WW.../WWWWW",
  F: "WWWWW/WW.../WW.../WWWW./WW.../WW.../WW...",
  G: ".WWWW/WW.../WW.../WW.WW/WW.WW/WW.WW/.WWWW",
  H: "WW.WW/WW.WW/WW.WW/WWWWW/WW.WW/WW.WW/WW.WW",
  I: "WW/WW/WW/WW/WW/WW/WW",
  J: "...WW/...WW/...WW/...WW/WW.WW/WW.WW/.WWW.",
  K: "WW.WW/WW.WW/WWWW./WWW../WWWW./WW.WW/WW.WW",
  L: "WW.../WW.../WW.../WW.../WW.../WW.../WWWWW",
  M: "WW...WW/WWW.WWW/WWWWWWW/WW.W.WW/WW...WW/WW...WW/WW...WW",
  N: "WW..WW/WWW.WW/WWWWWW/WW.WWW/WW..WW/WW..WW/WW..WW",
  O: ".WWW./WW.WW/WW.WW/WW.WW/WW.WW/WW.WW/.WWW.",
  P: "WWWW./WW.WW/WW.WW/WWWW./WW.../WW.../WW...",
  Q: ".WWW./WW.WW/WW.WW/WW.WW/WW.WW/WW.W./.WW.W",
  R: "WWWW./WW.WW/WW.WW/WWWW./WWW../WW.W./WW.WW",
  S: ".WWWW/WW.../WW.../.WWW./...WW/...WW/WWWW.",
  T: "WWWWWW/..WW../..WW../..WW../..WW../..WW../..WW..",
  U: "WW.WW/WW.WW/WW.WW/WW.WW/WW.WW/WW.WW/.WWW.",
  V: "WW.WW/WW.WW/WW.WW/WW.WW/WW.WW/.WWW./..W..",
  W: "WW...WW/WW...WW/WW...WW/WW.W.WW/WWWWWWW/WWW.WWW/WW...WW",
  X: "WW.WW/WW.WW/.WWW./..W../.WWW./WW.WW/WW.WW",
  Y: "WW..WW/WW..WW/WW..WW/.WWWW./..WW../..WW../..WW..",
  Z: "WWWWW/...WW/..WW./.WW../WW.../WW.../WWWWW",
  0: ".WWW./WW.WW/WW.WW/WW.WW/WW.WW/WW.WW/.WWW.",
  1: ".WW./WWW./.WW./.WW./.WW./.WW./WWWW",
  2: ".WWW./WW.WW/...WW/..WW./.WW../WW.../WWWWW",
  3: "WWWW./...WW/...WW/.WWW./...WW/...WW/WWWW.",
  4: "WW.WW/WW.WW/WW.WW/WWWWW/...WW/...WW/...WW",
  5: "WWWWW/WW.../WW.../WWWW./...WW/...WW/WWWW.",
  6: ".WWW./WW.../WW.../WWWW./WW.WW/WW.WW/.WWW.",
  7: "WWWWW/...WW/...WW/..WW./..WW./.WW../.WW..",
  8: ".WWW./WW.WW/WW.WW/.WWW./WW.WW/WW.WW/.WWW.",
  9: ".WWW./WW.WW/WW.WW/.WWWW/...WW/...WW/.WWW.",
  ".": "../../../../../WW/WW",
  ",": "../../../../../WW/.W",
  ":": "../WW/WW/../WW/WW/..",
  "!": "WW/WW/WW/WW/WW/../WW",
  "?": ".WWW./WW.WW/...WW/..WW./..WW./...../..WW.",
  "-": "..../..../..../WWWW/..../..../....",
  "+": "..../..../.WW./WWWW/.WW./..../....",
  "'": "WW/WW/../../../../..",
  "/": "...WW/...WW/..WW./..WW./.WW../.WW../WW...",
  "%": "WW..W/WW.WW/..WW./.WW../WW.../WW.WW/W..WW",
  "(": ".WW/WW./WW./WW./WW./WW./.WW",
  ")": "WW./.WW/.WW/.WW/.WW/.WW/WW.",
  "x": "...../...../WW.WW/.WWW./.WWW./WW.WW/.....",
  "<": "...W/..WW/.WW./WW../.WW./..WW/...W",
  ">": "W.../WW../.WW./..WW/.WW./WW../W...",
}
const ACC = { "´": "..WW/.WW.", "~": ".W.W/W.W.", "^": ".WW./W..W", "`": "WW../.WW." }
const ACCENTED = { "Á": ["A", "´"], "À": ["A", "`"], "Â": ["A", "^"], "Ã": ["A", "~"], "É": ["E", "´"], "Ê": ["E", "^"], "Í": ["I", "´"], "Ó": ["O", "´"], "Ô": ["O", "^"], "Õ": ["O", "~"], "Ú": ["U", "´"], "Ñ": ["N", "~"] }
const glyphGrid = (s) => s.split("/").join("\n")
const gw = (s) => s.split("/")[0].length
const code = (ch) => ch.codePointAt(0)
const drawGlyph = (c, g, dy = 2) => glyphGrid(g).split("\n").forEach((row, y) => [...row].forEach((p, x) => p === "W" && c.px(x, y + dy, "W")))
// cell: rows 0-1 accent, rows 2-8 glyph, row 9 descender
function glyphSet(prefix, outline) {
  const names = []
  const o = outline ? { outline: "K" } : {}
  for (const [ch, g] of Object.entries(BIG)) {
    const name = `${prefix}_${code(ch)}`
    names.push(name)
    sprite(name, { w: gw(g), h: 10, ...o }, (c) => drawGlyph(c, g))
  }
  for (const [ch, [base, acc]] of Object.entries(ACCENTED)) {
    const name = `${prefix}_${code(ch)}`, g = BIG[base], a = ACC[acc]
    names.push(name)
    sprite(name, { w: gw(g), h: 10, ...o }, (c) => {
      drawGlyph(c, g)
      const off = Math.floor((gw(g) - 4) / 2)
      glyphGrid(a).split("\n").forEach((row, y) => [...row].forEach((p, x) => p === "W" && c.px(x + off, y, "W")))
    })
  }
  names.push(`${prefix}_199`)
  sprite(`${prefix}_199`, { w: 5, h: 10, ...o }, (c) => { drawGlyph(c, BIG.C); c.px(2, 9, "W") })
  return names
}
sheet("font_big", glyphSet("fb", true), { pad: 1 })
sheet("font_plain", glyphSet("fp", false), { pad: 1 })

// ---------------------------------------------------------------- small font (built-in 3x5)
const SMALL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:!?-+'/%()"
const small = []
for (const ch of SMALL) {
  const name = `fs_${code(ch)}`
  small.push(name)
  sprite(name, { w: ch === "M" || ch === "W" ? 3 : 3, h: 8, outline: "K" }, text(0, 2, ch, "W"))
}
const SACC = { "Á": ["A", [[1, 0], [2, 0]]], "Ã": ["A", [[0, 0], [2, 0], [1, 1]]], "Â": ["A", [[1, 0], [0, 1], [2, 1]]], "É": ["E", [[1, 0], [2, 0]]], "Ê": ["E", [[1, 0], [0, 1], [2, 1]]], "Í": ["I", [[1, 0], [2, 0]]], "Ó": ["O", [[1, 0], [2, 0]]], "Ô": ["O", [[1, 0], [0, 1], [2, 1]]], "Õ": ["O", [[0, 0], [2, 0], [1, 1]]], "Ú": ["U", [[1, 0], [2, 0]]], "Ñ": ["N", [[0, 0], [2, 0], [1, 1]]], "Ç": ["C", [[1, 7]]] }
for (const [ch, [base, dots]] of Object.entries(SACC)) {
  const name = `fs_${code(ch)}`
  small.push(name)
  sprite(name, { w: 3, h: 8, outline: "K" }, text(0, 2, base, "W"), ...dots.map(([x, y]) => px(x, y, "W")))
}
sheet("font_small", small, { pad: 1 })

// ---------------------------------------------------------------- ball and shadows
for (let i = 0; i < 4; i++) {
  sprite(`ball_${i}`, { w: 5, h: 5, outline: "K" }, circ(2, 2, 2, "w"), (c) => {
    const spots = [[[1, 1], [3, 3]], [[2, 1], [1, 3]], [[3, 1], [2, 3]], [[1, 2], [3, 2]]][i]
    for (const [x, y] of spots) c.px(x, y, "k")
    c.px(3, 4, "c"); c.px(4, 3, "c")
  })
}
sprite("shadow_player", { w: 11, h: 3 }, ellipse(5, 1, 5, 1, "z"))
sprite("shadow_ball", { w: 5, h: 2 }, rect(1, 0, 3, 2, "z"), rect(0, 0, 5, 1, "z"))
sprite("marker_arrow", { w: 5, h: 3, outline: "K" }, `WWWWW\n.WWW.\n..W..`)

// ---------------------------------------------------------------- action icons (white, tinted in game)
sprite("icon_pass", { w: 11, h: 9, outline: "K" }, `
  ......W....
  ......WW...
  WWWWWWWWW..
  WWWWWWWWWW.
  WWWWWWWWW..
  ......WW...
  ......W....
  ...........
  W.W.W.W....`)
sprite("icon_dribble", { w: 11, h: 9, outline: "K" }, `
  ......WWW..
  .....WWWWW.
  W....WW.WW.
  .....WWWWW.
  WW....WWW..
  ...........
  WWW..W..W..
  .........W.
  ....W..W...`)
sprite("icon_shot", { w: 11, h: 9, outline: "K" }, `
  WWWWWWWWWWW
  W.........W
  W.W.W.W.W.W
  W.........W
  W.W..WW.W.W
  W...WWWW..W
  W.W.WWWWW.W
  W....WW...W
  W.........W`)
sprite("icon_tackle", { w: 11, h: 9, outline: "K" }, `
  ...WWWW....
  ...WWWW....
  ...WWWW....
  ...WWWW....
  ...WWWWWW..
  ..WWWWWWWWW
  ..WWWWWWWWW
  ...W..W..W.
  ...........`)
sprite("icon_pause", { w: 7, h: 7, outline: "K" }, rect(0, 0, 2, 7, "W"), rect(5, 0, 2, 7, "W"))

// ---------------------------------------------------------------- rhythm notes
const NOTE = { pass: ["g", "G", "l"], dribble: ["y", "Y", "w"], shot: ["r", "R", "w"], tackle: ["b", "B", "w"] }
for (const [t, [m, d, l]] of Object.entries(NOTE)) {
  sprite(`note_${t}`, { w: 15, h: 15, outline: "K" },
    rect(1, 0, 13, 15, m), rect(0, 1, 15, 13, m),
    rect(1, 12, 13, 3, d), rect(0, 12, 1, 2, d), rect(14, 12, 1, 2, d),
    hline(2, 1, 11, l),
    stamp(`_ic_${t}`, 2, 3))
  sprite(`_ic_${t}`, { base: `icon_${t}`, swap: { W: "K", K: "." } })
  // smaller far-away versions for the perspective highway (same colors, column = button)
  sprite(`note_${t}_m`, { w: 11, h: 11, outline: "K" }, rect(1, 0, 9, 11, m), rect(0, 1, 11, 9, m), rect(1, 8, 9, 3, d), hline(2, 1, 7, l))
  sprite(`note_${t}_s`, { w: 7, h: 7, outline: "K" }, rect(0, 0, 7, 7, m), rect(0, 5, 7, 2, d), hline(1, 1, 5, l))
}

// ---------------------------------------------------------------- crests (original designs)
sprite("crest_bra", { w: 17, h: 20, outline: "K" },
  poly([0, 0, 17, 0, 17, 12, 8.5, 20, 0, 12], "g"),
  poly([2, 2, 15, 2, 15, 11, 8.5, 17, 2, 11], "y"),
  circ(8, 9, 4, "b"), hline(5, 9, 7, "w"), px(8, 8, "w"),
  rect(1, 0, 15, 2, "G"), px(4, 1, "y"), px(8, 1, "y"), px(12, 1, "y"),
  shade([9, 2, 8, 18]))
sprite("crest_arg", { w: 17, h: 20, outline: "K" },
  ellipse(8, 10, 8, 9, "w"),
  clip([0, 0, 17, 20], rect(0, 0, 4, 20, "b"), rect(7, 0, 3, 20, "b"), rect(13, 0, 4, 20, "b")),
  clip((x, y) => (x - 8) ** 2 / 81 + (y - 10) ** 2 / 100 > 0.78, rect(0, 0, 17, 20, "u")),
  circ(8, 7, 2, "y"), px(8, 4, "Y"), px(5, 7, "Y"), px(11, 7, "Y"), px(8, 10, "Y"),
  hline(4, 14, 9, "u"))

// 0.11: six more national sides. Original badges: national colours only, no official emblem
// (no eagle, crown, rooster, crow or lion), same 17x20 frame and outline as the first two.
const SHIELD = (x, y) => y < 13 || Math.abs(x - 8.5) <= ((20 - y) * 8.5) / 7
sprite("crest_ger", { w: 17, h: 20, outline: "K" },
  poly([0, 0, 17, 0, 17, 13, 8.5, 20, 0, 13], "w"),
  rect(0, 0, 17, 2, "k"), rect(0, 2, 17, 2, "e"), rect(0, 4, 17, 2, "y"),
  poly([8.5, 8, 12.5, 12, 8.5, 16, 4.5, 12], "k"), px(8, 12, "y"),
  shade([9, 6, 8, 14]))
sprite("crest_ita", { w: 17, h: 20, outline: "K" },
  ellipse(8, 10, 8, 9, "y"), ellipse(8, 10, 6, 7, "n"),
  clip((x, y) => (x - 8) ** 2 / 36 + (y - 10) ** 2 / 49 < 1, rect(0, 13, 6, 8, "g"), rect(6, 13, 5, 8, "w"), rect(11, 13, 6, 8, "e")),
  px(8, 4, "y"), hline(6, 5, 5, "y"), hline(7, 6, 3, "y"), px(7, 7, "y"), px(9, 7, "y"))
sprite("crest_esp", { w: 17, h: 20, outline: "K" },
  poly([0, 0, 17, 0, 17, 13, 8.5, 20, 0, 13], "e"),
  clip(SHIELD, poly([0, 9, 17, 3, 17, 9, 0, 15], "y")),
  circ(8, 15, 2, "w"), px(8, 15, "k"),
  shade([9, 0, 8, 20]))
sprite("crest_fra", { w: 17, h: 20, outline: "K" },
  poly([8.5, 0, 17, 4, 17, 15, 8.5, 20, 0, 15, 0, 4], "n"),
  rect(5, 6, 2, 10, "b"), rect(7, 6, 3, 10, "w"), rect(10, 6, 2, 10, "e"),
  px(8, 2, "y"), hline(7, 3, 3, "y"), px(7, 4, "y"), px(9, 4, "y"),
  shade([9, 0, 8, 20]))
sprite("crest_jpn", { w: 17, h: 20, outline: "K" },
  poly([0, 0, 17, 0, 17, 13, 8.5, 20, 0, 13], "n"),
  circ(8, 8, 5, "w"), circ(8, 8, 3, "e"),
  poly([4, 14, 8.5, 16.5, 13, 14, 13, 15.5, 8.5, 18, 4, 15.5], "w"))
sprite("crest_ned", { w: 17, h: 20, outline: "K" },
  poly([0, 0, 17, 0, 17, 13, 8.5, 20, 0, 13], "a"),
  rect(0, 0, 17, 2, "A"),
  clip(SHIELD, line(3, 4, 14, 15, "w", 2), line(14, 4, 3, 15, "w", 2)),
  circ(8, 9, 2, "A"), px(8, 9, "w"),
  shade([9, 2, 8, 18]))

// ---------------------------------------------------------------- stadium
sprite("flag", { w: 6, h: 11, outline: "K" }, vline(0, 0, 11, "w"), rect(1, 0, 5, 4, "r"), rect(1, 2, 5, 2, "R"))

const ADS = [["BOLA DE OURO", "y", "k"], ["CAFE 90", "k", "y"], ["PNEUS TORTO", "b", "k"], ["GUARANA PIRATA", "r", "w"], ["RADIO GOL AM", "w", "u"], ["CHUTEIRA BRAVA", "g", "k"], ["TV CORNETA", "u", "w"], ["SORVETE POLAR", "w", "R"]]
ADS.forEach(([t, bg, fg], i) => {
  const w = t.length * 4 + 7
  sprite(`ad_${i}`, { w, h: 9 }, rect(0, 0, w, 9, bg), hline(0, 8, w, "K"), hline(0, 0, w, "K"), text(4, 2, t, fg))
})

// crowd: two-frame bounce, pastel shirts, one strip tile
const SHIRTS = "ywbrglo"
const SKINS = ["#f0c09a", "#c98e6c", "#8d5a3b", "#5e3a26"]
for (let f = 0; f < 2; f++) {
  sprite(`crowd_${f}`, { w: 48, h: 30 }, rect(0, 0, 48, 30, "M"), (c) => {
    const rng = c.rng(7)
    for (let row = 0; row < 3; row++) {
      c.hline(0, row * 10 + 9, 48, "K")
      c.hline(0, row * 10 + 8, 48, "m")
      for (let i = 0; i < 8; i++) {
        const x = i * 6 + (row % 2) * 3
        const up = f === 1 && rng() < 0.45 ? -1 : 0
        const sh = SHIRTS[Math.floor(rng() * SHIRTS.length)]
        const sk = SKINS[Math.floor(rng() * SKINS.length)]
        const y = row * 10 + 2 + up
        c.rect(x + 1, y + 3, 4, 3, sh)
        c.rect(x + 2, y, 2, 3, sk)
        if (rng() < 0.6) c.hline(x + 2, y, 2, "K")
        if (f === 1 && up && rng() < 0.5) { c.px(x, y + 1, sk); c.px(x + 5, y + 1, sk) }
      }
    }
  })
}
sprite("stand_roof", { w: 32, h: 10 }, rect(0, 0, 32, 10, "k"), hline(0, 9, 32, "K"), (c) => { for (let x = 2; x < 32; x += 8) c.rect(x, 2, 4, 5, "M") })

sheet("ui_atlas", ["ball_*", "shadow_*", "marker_arrow", "icon_*", "note_*", "crest_*", "flag", "ad_*", "crowd_*", "stand_roof"], { pad: 1 })

// ---------------------------------------------------------------- V2: eight actions, icons in two sizes
const ICON9 = {
  pass: "....W..../....WW.../WWWWWWW../WWWWWWWW./WWWWWWW../....WW.../....W....",
  carry: "......WW./WWW..WWWW/.....W.WW/WW...WWWW/......WW./WWW....../.........",
  shot: "WWWWWWWWW/W.W.W.W.W/W.......W/W..WWW..W/W..WWW..W/W.......W/.........",
  dribble: ".......W./W.....WWW/.W...W.W./..W.W..W./...W...W./.......W./.........",
  mark: "........./..WWWWW../.W..W..W./W..WWW..W/.W..W..W./..WWWWW../.........",
  press: "W.......W/WW.....WW/WWW...WWW/WWWW.WWWW/WWW...WWW/WW.....WW/W.......W",
  slide: "........./WWWW...../WWWWWW.../.WWWWWWW./..WWWWWWW/........./WWWWWWWWW",
  duel: "W.......W/.W.....W./..W...W../...W.W.../..W...W../.W.....W./W.......W",
  save: ".W.W.W.../.W.W.W.W./.WWWWWWW./.WWWWWWW./WWWWWWWW./.WWWWWW../..WWWW...",
}
const ICON5 = {
  pass: "..W../..WW./WWWWW/..WW./..W..",
  carry: "...W./..WWW/W.WWW/..WWW/...W.",
  shot: "WWWWW/W...W/W.W.W/W...W/.....",
  dribble: ".WWW./W..../.WWW./....W/.WWW.",
  mark: "...../.WWW./W.W.W/.WWW./.....",
  press: "W...W/WW.WW/WW.WW/W...W/.....",
  slide: "WW.../WWWW./.WWWW/...../WWWWW",
  duel: "W...W/.W.W./..W../.W.W./W...W",
  save: "W.W.W/W.W.W/WWWWW/WWWW./.WW..",
}
const ACTION_LANE = { pass: 0, carry: 1, shot: 2, dribble: 3, mark: 0, press: 1, slide: 2, duel: 3, save: 3 }
const LANE_RAMP = [["g", "G", "l"], ["y", "Y", "w"], ["r", "R", "w"], ["b", "B", "w"]]
const drawIcon = (c, g, x0, y0, col) => g.split("/").forEach((row, y) => [...row].forEach((p, x) => p === "W" && c.px(x0 + x, y0 + y, col)))
const v2 = []
for (const [a, g9] of Object.entries(ICON9)) {
  sprite(`ic9_${a}`, { w: 9, h: 7 }, (c) => drawIcon(c, g9, 0, 0, "W"))
  v2.push(`ic9_${a}`)
  const [m, d, l] = LANE_RAMP[ACTION_LANE[a]]
  const g5 = ICON5[a]
  // horizontal gem-like notes with pixel volume, four fixed sizes for the perspective highway
  for (const [size, w, h, big] of [["xl", 42, 15, true], ["l", 34, 12, true], ["m", 26, 10, false], ["s", 18, 8, false]]) {
    const name = `hn_${a}_${size}`
    v2.push(name)
    sprite(name, { w, h, outline: "K" }, rect(1, 0, w - 2, h, m), rect(0, 1, w, h - 2, m), rect(1, h - 3, w - 2, 2, d), hline(2, 1, w - 4, a === "save" ? "y" : l), hline(1, h - 1, w - 2, d), (c) => {
      if (big) drawIcon(c, g9, Math.floor((w - 9) / 2), Math.floor((h - 7) / 2) - 1, "K")
      else drawIcon(c, g5, Math.floor((w - 5) / 2), Math.floor((h - 5) / 2) - (h > 8 ? 1 : 0), "K")
      if (a === "save") { c.px(2, 2, "y"); c.px(w - 3, 2, "y") }
    })
  }
}
sheet("ui_v2", v2, { pad: 1 })
