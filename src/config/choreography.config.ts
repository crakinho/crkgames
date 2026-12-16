/**
 * 0.12 Tactical Choreography: how athletes commit to what they are doing (hysteresis, minimum
 * commitment, gaits) and each team's collective style. Metres, metres per second, milliseconds.
 * Starting values are justified against the 0.11 movement baseline in docs/REPORT_0.12.md.
 */
export const CHOREO = {
  /** The positional reference of a free athlete slides toward the spot the AI asks for at this speed (× athlete pace): no destination jumps. */
  refSpeed: 8,
  /** Stand still once this close to the reference; start again only beyond `holdOut` (no creeping, no dancing on the spot). */
  holdIn: 0.9,
  holdOut: 2.2,
  /** Gaits, as fractions of top speed, chosen by distance to the reference with hysteresis (up / down thresholds). */
  gait: {
    walk: 0.3,
    jog: 0.58,
    run: 0.9,
    jogUp: 4.5,
    jogDown: 2,
    runUp: 12,
    runDown: 7,
    /** A team without the ball recomposes running: lower thresholds while defending. */
    defend: { jogUp: 3, jogDown: 1.5, runUp: 7, runDown: 4.5 },
  },
  /** Beyond this distance from the ball a free athlete never runs (unless urgent: transition, recovering behind the ball). */
  farFromBall: 32,
  /** A presser / chaser / cover keeps the job while no other is closer by more than this margin, and at least `commitMs`. */
  stickMargin: 3.5,
  commitMs: 700,
  /** A defender keeps reading the passing lane of the same attacker until another is closer by this margin. */
  markMargin: 4,
  /** Support around the carrier: the two closest teammates offer a short option (triangles), within this reach. */
  support: { reach: 22, lateral: 9, ahead: 5, behind: 4, pull: 0.35 },
  /** Transitions and overlaps ramp in and out over this time instead of switching. */
  rampMs: 600,
}

/**
 * Collective style per team (fictional identities; every value is a small lean around 1, never a
 * stat bonus). Each field multiplies or adds to the common behaviour above.
 */
export interface ChoreoStyle {
  /** Brasil: mobility and improvisation, larger personal drift around the slot (m). */
  roam: number
  /** Overlaps more (<1) or less often (>1). */
  overlapEvery: number
  /** Pull toward the short-support spots (Argentina: triangles; Espanha: support and circulation). */
  support: number
  /** Extra push of the front line when attacking (m, Alemanha: verticality). */
  depthPush: number
  /** Defensive gaps and widths (Itália: compact block, <1). */
  compact: number
  /** Cover defender from further out (Itália). */
  coverReach: number
  /** Transition push (França: transitions and depth). */
  transition: number
  /** Width of the lines when attacking (Holanda: width and flexibility). */
  width: number
  /** Japão: disciplined pressing, two pressers from midfield while the rest hold the shape longer. */
  pressTwoMid: boolean
  holdOut: number
  /** v0.6.1: attackers who attack the box when the team gets there (Alemanha 4: verticality; Itália and Espanha 2: they keep men back / circulate). */
  boxRunners: number
}

const BASE: ChoreoStyle = { roam: 1, overlapEvery: 1, support: 1, depthPush: 0, compact: 1, coverReach: 1, transition: 1, width: 1, pressTwoMid: false, holdOut: 1, boxRunners: 3 }

export const CHOREO_STYLE: Record<string, ChoreoStyle> = {
  // mobility = more frequent overlaps. A larger personal drift (roam 1.9) was measured to cost the
  // perfect player 1.7 goals a match in Brasil × Argentina (athletes off their lanes): unfair, removed.
  bra: { ...BASE, overlapEvery: 0.7 },
  arg: { ...BASE, support: 2.1 },
  ger: { ...BASE, depthPush: 4, boxRunners: 4 },
  ita: { ...BASE, compact: 0.78, coverReach: 1.3, boxRunners: 2 },
  esp: { ...BASE, support: 1.9, width: 0.95, boxRunners: 2 },
  fra: { ...BASE, transition: 1.45 },
  jpn: { ...BASE, pressTwoMid: true, holdOut: 1.35 },
  ned: { ...BASE, width: 1.14, overlapEvery: 0.85 },
}

export const choreoStyle = (teamId: string): ChoreoStyle => CHOREO_STYLE[teamId] ?? BASE
