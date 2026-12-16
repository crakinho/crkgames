// Perfect 90 — original procedural sound set.

// ---------------------------------------------------------------- ball contact
sfx("kick_pass", { vol: 0.55 },
  noise({ color: "white", dur: 0.02, env: [0.001, 0.015, 0, 0.01], filter: { type: "bp", cutoff: 1800, q: 1.2 }, vol: 0.5 }),
  tone({ wave: "sine", freq: 150, to: 70, slide: 0.08, dur: 0.09, env: [0.001, 0.05, 0.2, 0.04] }))
sfx("kick_shot", { vol: 0.7, fx: [drive({ amount: 1.3 })] },
  noise({ color: "white", dur: 0.03, env: [0.001, 0.02, 0, 0.02], filter: { type: "bp", cutoff: 1400, q: 1 }, vol: 0.7 }),
  tone({ wave: "sine", freq: 120, to: 45, slide: 0.12, dur: 0.14, env: [0.001, 0.08, 0.2, 0.06] }),
  at(0.03, noise({ color: "pink", dur: 0.3, env: [0.02, 0.1, 0.3, 0.15], filter: { type: "bp", from: 900, to: 3000, q: 0.8 }, vol: 0.25 })))
sfx("boot", { vol: 0.3 }, noise({ color: "white", dur: 0.012, env: [0.001, 0.01, 0, 0.005], filter: { type: "hp", cutoff: 2500 } }))
sfx("boot_b", { base: "boot", pitch: -4 })
sfx("post", { vol: 0.45 },
  tone({ wave: "fm", freq: 880, fm: { ratio: 3.53, index: 5, decay: 0.4 }, dur: 0.05, env: [0.001, 0.4, 0, 0.3] }),
  noise({ color: "white", dur: 0.02, env: [0.001, 0.015, 0, 0.01], vol: 0.4 }))
sfx("tackle", { vol: 0.5 },
  noise({ color: "brown", dur: 0.18, env: [0.005, 0.08, 0.3, 0.08], filter: { type: "lp", from: 3000, to: 400 } }),
  tone({ wave: "sine", freq: 90, to: 50, dur: 0.1 }))

// ---------------------------------------------------------------- referee
const whistle = (d) => [
  tone({ wave: "sine", freq: 2900, dur: d, env: [0.01, 0.05, 0.9, 0.04], tremolo: { rate: 32, depth: 0.55 }, vibrato: { rate: 32, depth: 0.3 }, vol: 0.6 }),
  noise({ color: "white", dur: d, env: [0.01, 0.05, 0.6, 0.04], filter: { type: "bp", cutoff: 2900, q: 6 }, vol: 0.25 }),
]
sfx("whistle_short", { vol: 0.6 }, ...whistle(0.18))
sfx("whistle_long", { vol: 0.6 }, ...whistle(0.9))
sfx("whistle_end", { vol: 0.6 }, ...whistle(0.25), at(0.35, ...whistle(0.25)), at(0.7, ...whistle(1.0)))

// ---------------------------------------------------------------- crowd
const murmur = (seed, cut, v) => noise({ color: "pink", dur: 8.4, seed, env: [0.4, 0, 1, 0.4], filter: { type: "bp", cutoff: cut, q: 0.7 }, tremolo: { rate: 0.31, depth: 0.25 }, vol: v })
sfx("crowd_calm", { dur: 8, loop: true, vol: 1.6 }, murmur(1, 700, 0.6), murmur(2, 1500, 0.35))
sfx("crowd_hot", { dur: 8, loop: true, vol: 1.6 }, murmur(3, 900, 0.6), murmur(4, 2200, 0.45),
  ...[0, 0.5, 1, 1.5, 2.5, 3, 3.5, 4.5, 5, 5.5, 6.5, 7].map((t) => at(t, noise({ color: "white", dur: 0.05, seed: 10 + t * 2, env: [0.002, 0.04, 0, 0.03], filter: { type: "bp", cutoff: 1300, q: 1.5 }, vol: 0.35 }))))
sfx("crowd_cheer", { vol: 1.5 },
  noise({ color: "pink", dur: 3.2, env: [0.25, 0.6, 0.7, 1.2], filter: { type: "bp", from: 700, to: 1900, q: 0.6 } }),
  noise({ color: "white", dur: 2.8, env: [0.3, 0.5, 0.5, 1.0], filter: { type: "bp", cutoff: 3200, q: 1 }, vol: 0.3 }))
sfx("crowd_ooh", { vol: 0.45 },
  ...[0, 3, 7, 12].map((d, i) => tone({ wave: "saw", freq: 190 + d * 6, to: 150 + d * 4, slide: 1.1, dur: 1.1, env: [0.15, 0.3, 0.7, 0.4], filter: { type: "lp", cutoff: 650 }, vibrato: { rate: 5 + i, depth: 0.2 }, vol: 0.22 })),
  noise({ color: "pink", dur: 1.1, env: [0.15, 0.3, 0.5, 0.4], filter: { type: "bp", cutoff: 800, q: 1 }, vol: 0.4 }))

// ---------------------------------------------------------------- judgement feedback
const chime = (n, d = 0.08) => tone({ wave: "square", duty: 0.25, freq: n, dur: d, env: [0.002, 0.04, 0.5, 0.06] })
// v0.4: the most repeated sounds of the game. Muted plucks and a soft wood tick in the middle
// register (no bright square chimes), short and keyed to A: the game detunes them onto a tone of
// the chord playing, so the feedback sits inside the groove instead of over it.
// v0.4.1: same family, back to the v0.3 presence (peaks about -9 dBFS): a round pluck with a little
// body (triangle + soft square) and a wooden click for the attack; brightness kept under ~3 kHz.
const pluck = (n, d = 0.06, v = 1) => [
  tone({ wave: "triangle", freq: n, dur: d, env: [0.002, 0.05, 0.35, 0.06], filter: { type: "lp", cutoff: 2800 }, vol: v }),
  tone({ wave: "square", duty: 0.5, freq: n, dur: d * 0.6, env: [0.002, 0.03, 0.2, 0.04], filter: { type: "lp", cutoff: 1600 }, vol: v * 0.3 }),
]
const wood = (v = 0.5) => noise({ color: "pink", dur: 0.018, env: [0.001, 0.014, 0, 0.01], filter: { type: "bp", cutoff: 1500, q: 1.6 }, vol: v })
const ep = (n, v = 0.5) => tone({ wave: "fm", fm: { ratio: 1, index: 1.6, decay: 0.18 }, freq: n, dur: 0.1, env: [0.002, 0.08, 0.3, 0.1], filter: { type: "lp", cutoff: 3200 }, vol: v })
// PERFEITO: click + root + fifth + a soft electric-piano octave on top (the brightest, longest)
sfx("hit_perfect", { vol: 0.54 }, wood(0.6), ...pluck("A4", 0.06), at(0.035, ...pluck("E5", 0.08, 0.85)), at(0.035, ep("A5", 0.45)))
// ÓTIMO: click + root + fifth
sfx("hit_great", { vol: 0.48 }, wood(0.45), ...pluck("A4", 0.06), at(0.035, ...pluck("E5", 0.07, 0.75)))
// BOM: one plain pluck
sfx("hit_good", { vol: 0.46 }, ...pluck("A4", 0.06))
// RUIM: the note falls and dies (loss), dull, no high end
sfx("hit_miss", { vol: 0.42 }, tone({ wave: "triangle", freq: "A3", to: "E3", slide: 0.12, dur: 0.12, env: [0.003, 0.06, 0.4, 0.06], filter: { type: "lp", cutoff: 1100 } }),
  tone({ wave: "sine", freq: "A2", to: 82, slide: 0.1, dur: 0.1, env: [0.003, 0.05, 0.4, 0.05], vol: 0.8 }),
  noise({ color: "pink", dur: 0.04, env: [0.002, 0.03, 0, 0.02], filter: { type: "lp", cutoff: 600 }, vol: 0.35 }))
// ERRO (wrong button): a muted semitone clash, buzzy but filtered
sfx("hit_wrong", { vol: 0.32 }, tone({ wave: "square", duty: 0.5, freq: "A2", dur: 0.09, env: [0.002, 0.04, 0.45, 0.05], filter: { type: "lp", cutoff: 950 } }),
  tone({ wave: "square", duty: 0.5, freq: "A#2", dur: 0.09, env: [0.002, 0.04, 0.45, 0.05], filter: { type: "lp", cutoff: 950 } }),
  noise({ color: "pink", dur: 0.03, env: [0.001, 0.02, 0, 0.01], filter: { type: "lp", cutoff: 800 }, vol: 0.4 }))
sfx("combo_up", { vol: 0.25 }, ...["C6", "E6", "G6", "C7"].map((n, i) => at(i * 0.05, chime(n, 0.06))))
sfx("goal_jingle", { vol: 0.35, fx: [reverb({ mix: 0.15 })] },
  ...[["G5", 0], ["G5", 0.12], ["C6", 0.24], ["E6", 0.42], ["G6", 0.6]].map(([n, t]) => at(t, tone({ wave: "square", duty: 0.25, freq: n, dur: t > 0.5 ? 0.5 : 0.1, env: [0.003, 0.08, 0.6, 0.1] }))),
  ...[["C4", 0], ["C4", 0.24], ["G3", 0.42], ["C4", 0.6]].map(([n, t]) => at(t, tone({ wave: "triangle", freq: n, dur: 0.15, vol: 0.8 }))))
// Arcade Rush (0.8): hold kept to the end, special ready and special start
sfx("hold_done", { vol: 0.3, fx: [reverb({ mix: 0.12 })] }, chime("G6", 0.08), at(0.06, chime("D7", 0.16)))
sfx("special_ready", { vol: 0.32, fx: [reverb({ mix: 0.15 })] }, ...["E5", "A5", "C#6", "E6"].map((n, i) => at(i * 0.06, chime(n, 0.07 + i * 0.02))))
sfx("special_go", { vol: 0.5, fx: [drive({ amount: 1.2 }), reverb({ mix: 0.18 })] },
  noise({ color: "pink", dur: 0.32, env: [0.01, 0.2, 0.4, 0.15], filter: { type: "bp", from: 600, to: 5000 } }),
  tone({ wave: "saw", freq: "A3", to: "A5", slide: 0.22, dur: 0.24, env: [0.005, 0.1, 0.6, 0.1], filter: { type: "lp", cutoff: 3500 }, vol: 0.5 }),
  at(0.22, tone({ wave: "square", duty: 0.25, freq: "A5", dur: 0.18, env: [0.002, 0.08, 0.5, 0.12], vol: 0.6 })),
  at(0.22, tone({ wave: "sine", freq: 110, to: 45, dur: 0.22, vol: 0.8 })))
sfx("special_no", { vol: 0.22 }, tone({ wave: "square", duty: 0.5, freq: 330, to: 260, slide: 0.08, dur: 0.08, env: [0.002, 0.03, 0.5, 0.04], filter: { type: "lp", cutoff: 1500 } }))
sfx("ui_click", { vol: 0.25 }, chime("A5", 0.03))
sfx("ui_back", { vol: 0.25 }, chime("E5", 0.03), at(0.04, chime("A4", 0.04)))
sfx("count", { vol: 0.25 }, chime("A5", 0.12))
sfx("count_go", { vol: 0.28 }, chime("A6", 0.3))

// ---------------------------------------------------------------- menu theme (original)
inst("lead", { wave: "square", duty: 0.25, env: [0.004, 0.1, 0.5, 0.08], vol: 0.2 })
inst("bass", { wave: "triangle", env: [0.003, 0.08, 0.8, 0.04], vol: 0.45 })
inst("pad", { wave: "saw", env: [0.05, 0.2, 0.5, 0.3], filter: { type: "lp", cutoff: 1400 }, vol: 0.07 })
song("menu_theme", { bpm: 124, vol: 0.55, fx: [reverb({ mix: 0.12 }), limiter({ ceiling: 0.9 })] },
  track("lead", "E5 . G5 . A5 - G5 . | E5 . D5 . C5 - - . | D5 . E5 . G5 - E5 . | D5 - - - . . . . | E5 . G5 . A5 - C6 . | B5 . A5 . G5 - E5 . | D5 . E5 . D5 . C5 . | C5 - - - . . . ."),
  track("bass", "A2 . A3 . A2 . A3 . | F2 . F3 . F2 . F3 . | C3 . C4 . C3 . C4 . | G2 . G3 . G2 . G3 . | A2 . A3 . A2 . A3 . | F2 . F3 . F2 . F3 . | G2 . G3 . G2 . G3 . | C3 . C4 . C3 . G2 ."),
  track("pad", [chord("Am", 4), chord("F", 4), chord("C", 4), chord("G", 4), chord("Am", 4), chord("F", 4), chord("G", 4), chord("C", 4)].map((c) => c + " - - - - - - -").join(" | ")),
  track("kick", "x . . . x . . . "), track("snare", ". . x . . . x . "), track("hat", "x x x x x x x x"))
