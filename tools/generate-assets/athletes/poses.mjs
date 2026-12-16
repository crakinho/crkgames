// Poses for every sprite frame (degrees about the model's axes, through each part's pivot).
// Conventions (figure faces +Z): leg/arm forward = negative X; knee/elbow bend: shin +X, forearm -X;
// torso/head lean forward = +X; arm out to its own side: armL +Z, armR -Z. `y` lifts the figure (m).
const M = (p) => {
  // left/right mirror of a pose
  const o = {}
  for (const [k, v] of Object.entries(p)) {
    if (k === "y") { o.y = v; continue }
    const nk = k.endsWith("L") ? k.slice(0, -1) + "R" : k.endsWith("R") ? k.slice(0, -1) + "L" : k
    o[nk] = Array.isArray(v) ? [v[0], -v[1], -v[2]] : v
  }
  return o
}
// Visual v0.2: wider arm swing in opposition to the legs, a clearer stride and a slight forward lean
const run0 = { legL: [-46, 0, 0], shinL: [20, 0, 0], legR: [36, 0, 0], shinR: [68, 0, 0], armL: [52, 0, 10], foreL: [-50, 0, 0], armR: [-52, 0, -10], foreR: [-78, 0, 0], torso: [14, 0, 0], head: [-8, 0, 0], y: 0.02 }
const run1 = { legL: [10, 0, 0], shinL: [84, 0, 0], legR: [-20, 0, 0], shinR: [12, 0, 0], armL: [12, 0, 10], foreL: [-62, 0, 0], armR: [-12, 0, -10], foreR: [-62, 0, 0], torso: [11, 0, 0], head: [-6, 0, 0], y: 0.08 }
const idle = { armL: [0, 0, 7], armR: [0, 0, -7], foreL: [-18, 0, 0], foreR: [-18, 0, 0], legL: [-3, 0, 2], legR: [3, 0, -2], shinL: [6, 0, 0], shinR: [6, 0, 0] }
// wind-up on the planted support leg (arms open for balance) → contact and long follow-through
const kick0 = { legR: [58, 0, 0], shinR: [95, 0, 0], legL: [-8, 0, 0], shinL: [16, 0, 0], armL: [-30, 0, 42], foreL: [-30, 0, 0], armR: [32, 0, -36], foreR: [-30, 0, 0], torso: [-4, 0, 0], head: [6, 0, 0], y: -0.02 }
const kick1 = { legR: [-96, 0, 0], shinR: [2, 0, 0], legL: [8, 0, 0], shinL: [20, 0, 0], armL: [-16, 0, 58], foreL: [-22, 0, 0], armR: [42, 0, -46], foreR: [-22, 0, 0], torso: [-18, 0, 0], head: [10, 0, 0] }
const guard = { legL: [-28, 0, 8], shinL: [50, 0, 0], legR: [-28, 0, -8], shinR: [50, 0, 0], torso: [24, 0, 0], head: [-14, 0, 0], armL: [-10, 0, 38], foreL: [-35, 0, 0], armR: [-10, 0, -38], foreR: [-35, 0, 0], y: -0.1 }

export const POSES = {
  idle,
  run0,
  run1,
  run2: M(run0),
  run3: M(run1),
  kick0,
  kick1,
  trap: { legR: [-38, 0, 0], shinR: [45, 0, 0], legL: [0, 0, 0], shinL: [12, 0, 0], armL: [0, 0, 28], armR: [0, 0, -28], foreL: [-30, 0, 0], foreR: [-30, 0, 0], torso: [6, 0, 0], head: [18, 0, 0] },
  slide: { body: [-62, 0, 0], legR: [-18, 0, 0], legL: [-8, 0, 0], shinL: [62, 0, 0], armL: [-20, 0, 50], armR: [-20, 0, -50], head: [30, 0, 0], y: -0.55 },
  fall: { body: [78, 0, 0], armL: [-125, 0, 15], armR: [-125, 0, -15], legL: [10, 0, 0], legR: [-5, 0, 0], shinL: [30, 0, 0], head: [-30, 0, 0], y: -0.62 },
  header: { torso: [18, 0, 0], head: [22, 0, 0], armL: [-25, 0, 55], armR: [-25, 0, -55], foreL: [-40, 0, 0], foreR: [-40, 0, 0], legL: [-22, 0, 0], shinL: [65, 0, 0], legR: [12, 0, 0], shinR: [75, 0, 0], y: 0.35 },
  dive: { body: [82, 0, 0], armL: [-172, 0, 12], armR: [-172, 0, -12], legL: [12, 0, 0], legR: [-4, 0, 0], shinL: [35, 0, 0], head: [-35, 0, 0], y: 0.35 },
  throw: { armL: [-168, 0, 14], armR: [-168, 0, -14], foreL: [-40, 0, 0], foreR: [-40, 0, 0], torso: [-12, 0, 0], legL: [-12, 0, 0], legR: [10, 0, 0], shinR: [20, 0, 0] },
  skill: { legR: [-24, 28, 0], shinR: [42, 0, 0], legL: [12, 0, 0], shinL: [20, 0, 0], armL: [0, 0, 42], armR: [0, 0, -38], foreL: [-30, 0, 0], foreR: [-30, 0, 0], torso: [10, 0, 12] },
  duel: { torso: [22, 0, -14], head: [-10, 0, 0], armL: [22, 0, 14], armR: [-25, 0, -34], foreR: [-40, 0, 0], legL: [-22, 0, 0], shinL: [34, 0, 0], legR: [26, 0, 0], shinR: [44, 0, 0], y: -0.03 },
  cel0: { armL: [-160, 0, 22], armR: [-160, 0, -22], legL: [-12, 0, 0], shinL: [40, 0, 0], torso: [-8, 0, 0], head: [-10, 0, 0], y: 0.12 },
  cel1: { armL: [-140, 0, 48], armR: [-140, 0, -48], foreL: [-45, 0, 0], foreR: [-45, 0, 0], legL: [22, 0, 0], shinL: [70, 0, 0], legR: [18, 0, 0], shinR: [65, 0, 0], y: 0.3 },
  guard,
  ready: { ...guard, armL: [-62, 0, 16], foreL: [-25, 0, 0], armR: [-62, 0, -16], foreR: [-25, 0, 0], torso: [28, 0, 0], y: -0.14 },
}

/** Frames needed by src/animation/AnimationRegistry.ts, per view. */
export const FRAMES = {
  side: ["idle", "run0", "run1", "run2", "run3", "kick0", "kick1", "trap", "slide", "fall", "header", "dive", "throw", "skill", "duel"],
  front: ["idle", "run0", "run1", "run2", "run3", "kick0", "kick1", "slide", "header", "cel0", "cel1", "guard", "ready"],
  back: ["idle", "run0", "run1", "run2", "run3", "kick0", "kick1", "slide", "header", "throw", "guard"],
}
