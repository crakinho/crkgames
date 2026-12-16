// App icon (PWA / home screen).
pal({ K: "#1c232b", k: "#29343e", w: "#f4efde", c: "#c9c3b0", y: "#e9cf83", g: "#91ae80", G: "#6f8f63" })
ramps("Kcw")
sprite("icon", { w: 64, h: 64 },
  rect(0, 0, 64, 64, "k"), rect(0, 40, 64, 4, "g"), rect(0, 45, 64, 2, "y"),
  circ(32, 26, 15, "K"), circ(32, 26, 13, "w"),
  poly([28, 22, 36, 22, 38, 28, 32, 32, 26, 28], "K"),
  line(32, 13, 32, 22, "K"), line(38, 27, 45, 24, "K"), line(26, 27, 19, 24, "K"), line(35, 31, 39, 38, "K"), line(29, 31, 25, 38, "K"),
  shade([33, 14, 13, 26]),
  text(19, 52, "90", "y", { scale: 2 }))
