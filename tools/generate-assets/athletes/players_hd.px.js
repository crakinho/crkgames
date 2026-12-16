// Perfect 90 — big athletes for the Reverse Highway, rendered from the 3D model (athlete.kx.js
// → render.mjs) and finished here as pixel art: palette lock on the marker colors + dark outline.
// Frame names match src/animation/AnimationRegistry.ts.
pal({
  k: "#1c232b",
  T: "#f7d4b4", S: "#f0c09a", s: "#c98e6c", n: "#efbf99", N: "#d9a682",
  I: "#86603f", H: "#6b4a32", h: "#4a3222",
  K: "#f4e2a6", J: "#e9cf83", j: "#c4a964",
  Z: "#fdfbf2", z: "#f6f3ea", y: "#d9d4c4",
  V: "#b0c99f", X: "#91ae80", x: "#6f8f63",
  Q: "#c4d6ee", P: "#a5bedf", p: "#7f97bd",
  U: "#fbf8ee", O: "#f4efde", o: "#c9c3b0",
  C: "#4a4242", b: "#3a3434", B: "#2e2a2a",
})
const VIEWS = {
  side: ["idle", "run0", "run1", "run2", "run3", "kick0", "kick1", "trap", "slide", "fall", "header", "dive", "throw", "skill", "duel"],
  front: ["idle", "run0", "run1", "run2", "run3", "kick0", "kick1", "slide", "header", "cel0", "cel1", "guard", "ready"],
  back: ["idle", "run0", "run1", "run2", "run3", "kick0", "kick1", "slide", "header", "throw", "guard"],
}
for (const body of ["normal", "tall", "stocky"]) {
  for (const hair of ["short", "buzz", "afro", "long", "topete", "curly", "bigode"]) {
    const names = []
    for (const [view, list] of Object.entries(VIEWS)) {
      for (const f of list) {
        const name = `hd_${body}_${hair}__${view}_${f}`
        names.push(name)
        sprite(name, { w: 80, h: 96, outline: "k" }, image(`frames/${body}_${hair}/${view}_${f}.png`, 0, 0, { w: 80, dither: 0 }))
      }
    }
    sheet(`playershd_${body}_${hair}`, names, { pad: 1 })
  }
}
