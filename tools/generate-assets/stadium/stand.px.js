// Perfect 90 — end stand backdrop (kiln model rendered by render.mjs at 20 px/m), finished at
// 10 px/m (2x detail: the game shows it at half scale) keeping the render's own saturated colors.
for (const n of ["stand_a", "stand_b"]) sprite(n, { w: 1000, h: 300 }, image(`renders/${n}.png`, 0, 0, { w: 1000, palette: false, alpha: 110 }))
