import Phaser from "phaser"

/**
 * Small textures for the Reverse Highway notes, drawn once at 2x detail (shown at half scale like
 * the rest of the arcade art):
 * - nsym_0..3: a white symbol per column (diamond, square, circle, plus) with a navy outline, so a
 *   note reads by shape as well as by color;
 * - nglow: soft round glow behind the notes (additive, tinted with the lane color);
 * - nstar / nspecial: the star and the gold outline of special notes;
 * - nchance (0.11 P2): a small pixel ball on a defensive note that can win the ball back.
 */
export function ensureNoteTextures(scene: Phaser.Scene): void {
  ensureChanceTexture(scene)
  if (scene.textures.exists("nsym_0")) return
  const g = scene.make.graphics({}, false)
  const NAVY = 0x0d1430
  const S = 24
  const c = S / 2
  const shapes: ((fill: number, grow: number) => void)[] = [
    (f, k) => g.fillStyle(f, 1).fillPoints([{ x: c, y: c - 8 - k }, { x: c + 8 + k, y: c }, { x: c, y: c + 8 + k }, { x: c - 8 - k, y: c }] as Phaser.Math.Vector2[], true),
    (f, k) => g.fillStyle(f, 1).fillRect(c - 6 - k, c - 6 - k, 12 + 2 * k, 12 + 2 * k),
    (f, k) => g.fillStyle(f, 1).fillCircle(c, c, 7 + k),
    (f, k) => g.fillStyle(f, 1).fillRect(c - 2.5 - k, c - 8 - k, 5 + 2 * k, 16 + 2 * k).fillRect(c - 8 - k, c - 2.5 - k, 16 + 2 * k, 5 + 2 * k),
  ]
  shapes.forEach((draw, i) => {
    g.clear()
    draw(NAVY, 2)
    draw(0xffffff, 0)
    g.generateTexture(`nsym_${i}`, S, S)
  })
  // star (special notes)
  g.clear()
  const star = (r1: number, r2: number) => {
    const pts: { x: number; y: number }[] = []
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5
      const r = k % 2 ? r2 : r1
      pts.push({ x: 14 + Math.cos(a) * r, y: 14 + Math.sin(a) * r })
    }
    return pts as Phaser.Math.Vector2[]
  }
  g.fillStyle(NAVY, 1).fillPoints(star(13, 6.2), true)
  g.fillStyle(0xffe36b, 1).fillPoints(star(10.5, 4.6), true)
  g.fillStyle(0xffffff, 1).fillRect(12, 7, 3, 4)
  g.generateTexture("nstar", 28, 28)
  // gold outline of a special note (gem is 72x46 at 2x)
  g.clear()
  g.lineStyle(6, NAVY, 1).strokeEllipse(42, 28, 80, 50)
  g.lineStyle(3, 0xffc61f, 1).strokeEllipse(42, 28, 80, 50)
  g.lineStyle(1, 0xfff2a0, 1).strokeEllipse(42, 27, 74, 44)
  g.generateTexture("nspecial", 84, 56)
  g.destroy()
  // soft glow: a canvas radial gradient (white, tinted per lane)
  const tex = scene.textures.createCanvas("nglow", 64, 40)
  if (tex) {
    const ctx = tex.getContext()
    // a round gradient squashed into an ellipse (the notes are wider than tall)
    ctx.setTransform(1, 0, 0, 40 / 64, 0, 0)
    const grd = ctx.createRadialGradient(32, 32, 2, 32, 32, 31)
    grd.addColorStop(0, "rgba(255,255,255,0.9)")
    grd.addColorStop(0.45, "rgba(255,255,255,0.35)")
    grd.addColorStop(1, "rgba(255,255,255,0)")
    ctx.fillStyle = grd
    ctx.fillRect(0, 0, 64, 64)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    tex.refresh()
  }
}

/** 0.11 P2: a white pixel ball with a navy outline and panels, 20x20 at 2x detail. */
export function ensureChanceTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists("nchance")) return
  const NAVY = 0x0d1430
  const g = scene.make.graphics({}, false)
  g.fillStyle(NAVY, 1).fillCircle(10, 10, 9.5)
  g.fillStyle(0xffffff, 1).fillCircle(10, 10, 7)
  // panels: a centre pentagon and four cut edges, in navy
  g.fillStyle(NAVY, 1).fillRect(8, 8, 4, 4)
  g.fillRect(9, 3, 2, 2).fillRect(9, 15, 2, 2).fillRect(3, 9, 2, 2).fillRect(15, 9, 2, 2)
  g.fillStyle(0xffffff, 1).fillRect(6, 5, 2, 1)
  g.generateTexture("nchance", 20, 20)
  g.destroy()
}
