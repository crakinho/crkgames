// Perfect 90 — 3D athlete rendered into the big pixel-art sprites of the Reverse Highway.
// Arcade proportions: big head, broad shoulders, chunky limbs, short sleeves, kit trims.
// Materials use marker colors that the game recolors per player (skin, hair, kit).
// Figure faces +Z, Y up, feet on y = 0. Parts are posed by the renderer (render.mjs).
pal({
  skin: { color: "#f0c09a", smooth: 40 }, hands: { color: "#efbf99", smooth: 40 },
  hair: { color: "#6b4a32", smooth: 35 }, shirt: { color: "#e9cf83", smooth: 30 }, trim: "#91ae80",
  shorts: { color: "#a5bedf", smooth: 30 }, socks: { color: "#f4efde", smooth: 30 }, boots: "#2e2a2a", ink: "#1c232b",
})

const BODIES = {
  normal: { h: 1, w: 1, head: 1 },
  tall: { h: 1.07, w: 0.95, head: 0.96 },
  stocky: { h: 0.95, w: 1.12, head: 1.04 },
}
const HAIRS = ["short", "buzz", "afro", "long", "topete", "curly", "bigode"]

function hair(kind, hy, r) {
  const top = (s) => sphere(r * s, { mat: "hair", detail: 3, pos: [0, hy + r * 0.2, -r * 0.1], scale: [1, 0.82, 1.02] })
  const fringe = sphere(r * 0.55, { mat: "hair", detail: 2, pos: [r * 0.2, hy + r * 0.72, r * 0.5], scale: [1.4, 0.55, 0.9] })
  switch (kind) {
    case "buzz": return [sphere(r * 1.02, { mat: "hair", detail: 3, pos: [0, hy + r * 0.06, -r * 0.06], scale: [1, 0.86, 1] })]
    case "afro": return [sphere(r * 1.45, { mat: "hair", detail: 2, pos: [0, hy + r * 0.4, -r * 0.14] })]
    case "long": return [top(1.08), fringe, box(r * 1.95, r * 1.45, r * 0.62, { mat: "hair", bevel: r * 0.22, pos: [0, hy - r * 1.0, -r * 0.55] })]
    case "topete": return [top(1.06), sphere(r * 0.66, { mat: "hair", detail: 2, pos: [0, hy + r * 0.92, r * 0.38], scale: [1.15, 0.78, 1.25] })]
    case "curly": return [top(1.02), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => sphere(r * 0.44, { mat: "hair", detail: 1, pos: [Math.cos(i * 0.8) * r * 0.66, hy + r * 0.6 + (i % 2) * r * 0.14, -r * 0.1 + Math.sin(i * 0.8) * r * 0.58] }))]
    case "bigode": return [top(1.06), fringe, box(r * 0.95, r * 0.22, r * 0.18, { mat: "hair", bevel: r * 0.07, pos: [0, hy - r * 0.42, r * 0.92] })]
    default: return [top(1.07), fringe]
  }
}

for (const [bn, B] of Object.entries(BODIES)) {
  const H = B.h
  const W = B.w
  const hipY = 0.9 * H
  const kneeY = 0.49 * H
  // Visual v0.2: SNES-style caricature — shorter torso, bigger head, longer arms, chunky hands and
  // boots. The overall height (top of the head) stays where it was, so frames and pivots fit as before.
  const chestTop = 1.36 * H
  const shoulderY = 1.3 * H
  const elbowY = 1.05 * H
  const handY = 0.78 * H
  const hr = 0.215 * B.head
  const headY = chestTop + 0.05 + hr * 0.95
  for (const hk of HAIRS) {
    const leg = (side) => {
      const x = 0.105 * W * side
      const n = side > 0 ? "L" : "R"
      return part("leg" + n, { pivot: [x, hipY, 0] },
        // shorts leg with a hem, thigh, knee
        cyl(0.118 * W, 0.25 * H, { mat: "shorts", sides: 12, pos: [x, hipY - 0.22 * H, 0], top: 0.128 * W }),
        cyl(0.121 * W, 0.025, { mat: "trim", sides: 12, pos: [x, hipY - 0.225 * H, 0] }),
        cyl(0.08 * W, hipY - kneeY - 0.2 * H, { mat: "skin", sides: 10, pos: [x, kneeY, 0], top: 0.098 * W }),
        part("shin" + n, { pivot: [x, kneeY, 0] },
          sphere(0.078 * W, { mat: "skin", detail: 2, pos: [x, kneeY - 0.01, 0.01] }),
          // sock with a trim band at the top, calf bulge, boot with a sole
          cyl(0.062 * W, kneeY - 0.1, { mat: "socks", sides: 10, pos: [x, 0.09, 0], top: 0.084 * W }),
          cyl(0.086 * W, 0.04, { mat: "trim", sides: 10, pos: [x, kneeY - 0.1, 0] }),
          box(0.15 * W, 0.115, 0.35, { mat: "boots", bevel: 0.045, pos: [x, 0.012, 0.07] }),
          box(0.154 * W, 0.022, 0.36, { mat: "ink", pos: [x, 0, 0.07] })))
    }
    const arm = (side) => {
      const x = 0.29 * W * side
      const n = side > 0 ? "L" : "R"
      return part("arm" + n, { pivot: [x, shoulderY, 0] },
        sphere(0.088 * W, { mat: "shirt", detail: 2, pos: [x * 0.96, shoulderY - 0.04, 0] }),
        // short sleeve with a trim cuff, then the bare upper arm
        cyl(0.092 * W, 0.11 * H, { mat: "shirt", sides: 10, pos: [x, shoulderY - 0.13 * H, 0], top: 0.1 * W }),
        cyl(0.094 * W, 0.022, { mat: "trim", sides: 10, pos: [x, shoulderY - 0.135 * H, 0] }),
        cyl(0.066 * W, 0.1 * H, { mat: "skin", sides: 8, pos: [x, elbowY, 0], top: 0.074 * W }),
        part("fore" + n, { pivot: [x, elbowY, 0] },
          cyl(0.056 * W, elbowY - handY, { mat: "skin", sides: 8, pos: [x, handY, 0], top: 0.066 * W }),
          sphere(0.085 * W, { mat: "hands", detail: 2, pos: [x, handY - 0.025, 0.01] })))
    }
    model(`ath_${bn}_${hk}`, { pivot: "origin" },
      part("body", { pivot: [0, hipY, 0] },
        box(0.4 * W, 0.24 * H, 0.27 * W, { mat: "shorts", bevel: 0.07, pos: [0, hipY - 0.13 * H, 0] }),
        part("torso", { pivot: [0, hipY, 0] },
          // V-shaped chest: narrow waist, broad shoulders; collar and waist trims
          cyl(0.18 * W, chestTop - hipY - 0.02, { mat: "shirt", sides: 14, top: 0.265 * W, pos: [0, hipY + 0.01, 0], scale: [1, 1, 0.6] }),
          sphere(0.255 * W, { mat: "shirt", detail: 3, pos: [0, chestTop - 0.05, 0], scale: [1.02, 0.32, 0.6] }),
          cyl(0.075, 0.035, { mat: "trim", sides: 12, pos: [0, chestTop + 0.005, 0.005] }),
          cyl(0.183 * W, 0.04, { mat: "trim", sides: 14, pos: [0, hipY + 0.005, 0], scale: [1, 1, 0.62] }),
          arm(1), arm(-1),
          part("head", { pivot: [0, chestTop, 0] },
            cyl(0.068, 0.12, { mat: "skin", sides: 8, pos: [0, chestTop - 0.02, 0] }),
            sphere(hr, { mat: "skin", detail: 3, pos: [0, headY, 0], scale: [0.94, 1.06, 1] }),
            // jaw, ears, nose
            sphere(hr * 0.7, { mat: "skin", detail: 2, pos: [0, headY - hr * 0.45, hr * 0.18], scale: [1.05, 0.8, 1] }),
            sphere(hr * 0.24, { mat: "skin", detail: 1, pos: [hr * 0.95, headY - hr * 0.05, 0] }),
            sphere(hr * 0.24, { mat: "skin", detail: 1, pos: [-hr * 0.95, headY - hr * 0.05, 0] }),
            sphere(hr * 0.16, { mat: "skin", detail: 1, pos: [0, headY - hr * 0.18, hr * 0.98] }),
            // eyes and brows
            box(hr * 0.2, hr * 0.28, 0.03, { mat: "ink", pos: [hr * 0.36, headY + hr * 0.02, hr * 0.92] }),
            box(hr * 0.2, hr * 0.28, 0.03, { mat: "ink", pos: [-hr * 0.36, headY + hr * 0.02, hr * 0.92] }),
            box(hr * 0.36, hr * 0.1, 0.035, { mat: "hair", pos: [hr * 0.38, headY + hr * 0.3, hr * 0.9], rot: [0, 0, -8] }),
            box(hr * 0.36, hr * 0.1, 0.035, { mat: "hair", pos: [-hr * 0.38, headY + hr * 0.3, hr * 0.9], rot: [0, 0, 8] }),
            ...hair(hk, headY, hr))),
        leg(1), leg(-1)))
  }
}
