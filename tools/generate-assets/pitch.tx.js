// Perfect 90 — pitch grass: short mown blades with soft clumps, tiles seamlessly.
pal({ g0: "#7f9c70", g1: "#91ae80", g2: "#a3bd8f" })
const clumps = noise({ scale: 6, octaves: 3, seed: 4 }).as("clumps")
const blades = noise({ scale: 48, octaves: 2, seed: 9 }).warp(noise({ scale: 10, seed: 2 }), 0.04).as("blades")
const height = clumps.mul(0.4).add(blades.mul(0.6))
material("grass", { size: 64, depth: 0.01 }, {
  height,
  color: ramp(height, ["g0", "g1", "g2"]),
  rough: blades.levels(0, 1, 0.8, 0.95),
})
