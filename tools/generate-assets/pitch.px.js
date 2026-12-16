// Perfect 90 — grass tiles quantized from the generated grass material.
pal({ a: "#86a376", b: "#91ae80", c: "#9cb889", d: "#7a976c", e: "#85a274", f: "#8fab7d" })
sprite("grass_light", { w: 64, h: 64 }, image("out/grass/grass_albedo.png", 0, 0, { w: 64, palette: "abc", dither: 0.25 }))
sprite("grass_dark", { base: "grass_light", swap: { a: "d", b: "e", c: "f" } })
