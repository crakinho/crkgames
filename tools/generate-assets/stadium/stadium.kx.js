// Perfect 90 — the stand behind the goal, modeled low-poly and rendered as the Reverse Highway backdrop.
pal({
  concrete: "#34466e", concreteD: "#283657", seat: "#2f6fd6", seatB: "#d8243a", roof: "#1b2340", roofL: "#2c3a66", steel: "#9aa6bf",
  shirtY: "#ffd422", shirtB: "#6cbdff", shirtW: "#ffffff", shirtG: "#16a34f", shirtR: "#ff4d5e", shirtK: "#1c2340", shirtP: "#ff3f8f", shirtO: "#ff9a1f",
  skinA: "#f6c49c", skinB: "#c98e6c", skinC: "#8d5a3b", hairK: "#2a1d15",
  flag1: "#ffd422", flag2: "#16a34f", flag3: "#6cbdff", flag4: "#ffffff",
  lamp: { color: "#ffffff", emit: "#fffbe8", glow: 4 },
  boardA: "#0d1430", boardB: "#ffc61f", boardC: "#1d55c9", boardD: "#d8243a",
})

// one fan: torso + head (+ raised arms on some)
const SHIRTS = ["shirtY", "shirtB", "shirtW", "shirtG", "shirtR", "shirtY", "shirtB", "shirtP", "shirtO", "shirtW"]
const SKINS = ["skinA", "skinB", "skinC"]
for (let i = 0; i < SHIRTS.length; i++) {
  for (let k = 0; k < 2; k++) {
    model(`_fan${i}_${k}`,
      box(0.36, 0.42, 0.24, { mat: SHIRTS[i], bevel: 0.05 }),
      sphere(0.13, { mat: SKINS[(i + k) % 3], detail: 1, pos: [0, 0.56, 0] }),
      sphere(0.12, { mat: "hairK", detail: 1, pos: [0, 0.62, -0.03], scale: [1, 0.6, 1] }),
      k ? [box(0.08, 0.36, 0.08, { mat: SHIRTS[i], pos: [0.2, 0.36, 0], rot: [0, 0, -12] }), box(0.08, 0.36, 0.08, { mat: SHIRTS[i], pos: [-0.2, 0.36, 0], rot: [0, 0, 12] })] : [])
  }
}
group("fansDown", SHIRTS.map((_, i) => `_fan${i}_0`))
group("fansUp", SHIRTS.map((_, i) => `_fan${i}_1`))

const ROWS = 9, STEP = 1.7, RISE = 1.25, WIDTH = 96
function stand(up) {
  const items = []
  for (let r = 0; r < ROWS; r++) {
    const z = -r * STEP
    const y = r * RISE
    items.push(box(WIDTH, RISE + 0.02, STEP, { mat: r % 2 ? "concrete" : "concreteD", pos: [0, y, z] }))
    items.push(box(WIDTH, 0.18, 0.3, { mat: r % 2 ? "seat" : "seatB", pos: [0, y + RISE, z + 0.1] }))
    items.push(scatter(up ? (r % 3 === 1 ? "fansUp" : "fansDown") : (r % 3 === 2 ? "fansUp" : "fansDown"), { area: [-WIDTH / 2 + 0.5, z - 0.05, WIDTH / 2 - 0.5, z + 0.05], count: 115, y: y + RISE + 0.1, seed: r * 7 + (up ? 3 : 1), scale: [2.0, 2.4] }))
  }
  // roof and floodlight masts
  items.push(box(WIDTH + 4, 0.7, ROWS * STEP * 0.7, { mat: "roof", pos: [0, ROWS * RISE + 4.2, -ROWS * STEP * 0.75] }))
  items.push(box(WIDTH + 4, 0.9, 0.4, { mat: "roofL", pos: [0, ROWS * RISE + 4.0, -ROWS * STEP * 0.4] }))
  // back wall closing the stand
  items.push(box(WIDTH + 4, ROWS * RISE + 4.5, 0.6, { mat: "roof", pos: [0, 0, -ROWS * STEP - 0.4] }))
  for (const x of [-30, -10, 10, 30]) items.push(box(0.4, 4.3, 0.4, { mat: "steel", pos: [x, ROWS * RISE, -ROWS * STEP + 0.6] }))
  for (const x of [-WIDTH / 2 + 4, WIDTH / 2 - 4]) {
    items.push(box(0.8, 14, 0.8, { mat: "steel", pos: [x, ROWS * RISE, -ROWS * STEP - 1] }))
    items.push(box(4.2, 2.4, 0.6, { mat: "steel", pos: [x, ROWS * RISE + 13.6, -ROWS * STEP - 1], rot: [12, 0, 0] }))
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) items.push(box(1.1, 0.9, 0.3, { mat: "lamp", pos: [x - 1.3 + i * 1.3, ROWS * RISE + 13.9 + j * 1.05, -ROWS * STEP - 0.7], rot: [12, 0, 0] }))
  }
  // flags waving over the first rows
  for (let i = 0; i < 9; i++) items.push(box(4.2, 2.4, 0.06, { mat: ["flag1", "flag2", "flag3", "flag4"][i % 4], pos: [-40 + i * 10 + (up ? 0.8 : 0), 3.6 + (i % 2) * 2.2, -2.4 - (i % 3) * 1.6], rot: [0, 0, up ? 8 : -8] }))
  // advertising boards at the front
  for (let i = 0; i < 12; i++) items.push(box(8, 1.0, 0.25, { mat: ["boardA", "boardB", "boardC", "boardD"][i % 4], bevel: 0.05, pos: [-WIDTH / 2 + 4 + i * 8, -1.2, 2.2] }))
  return items
}
model("stand_a", { pivot: "origin" }, ...stand(false))
model("stand_b", { pivot: "origin" }, ...stand(true))
