// Perfect 90 — provisional logo (vector master, pixelized afterwards).
pal({ k: "#29343e", K: "#1c232b", w: "#f4efde", y: "#e9cf83", g: "#91ae80", r: "#e6a0a0" })
const T = (x, y, s, f) => ({ font: "Poppins", weight: 700, size: s, fill: f, stroke: "K", sw: 3 })
sprite("logo_master", { w: 240, h: 120 },
  poly([16, 12, 232, 4, 224, 104, 8, 112], { fill: "K" }),
  poly([20, 16, 227, 9, 219, 99, 13, 107], { fill: "k" }),
  rect(13, 66, 210, 7, "g"), rect(13, 75, 210, 4, "y"),
  tf({ rot: -2, origin: [120, 40] }, text(120, 52, "PERFECT", { ...T(0, 0, 42, "w"), anchor: "middle" })),
  text(112, 108, "9", { ...T(0, 0, 56, "y"), anchor: "middle" }),
  tf({ x: 148, y: 82 }, circle(0, 0, 21, "w"), circle(0, 0, 21, { fill: "none", stroke: "K", sw: 3 }),
    ngon(0, 0, 5, 7, "K"), line([0, -7, 0, -20], { stroke: "K", sw: 2.5 }), line([7, 2, 19, -4], { stroke: "K", sw: 2.5 }),
    line([-7, 2, -19, -4], { stroke: "K", sw: 2.5 }), line([4, 6, 11, 18], { stroke: "K", sw: 2.5 }), line([-4, 6, -11, 18], { stroke: "K", sw: 2.5 })))
