import { bodyByKey, meanToTrue } from './orbit'

/**
 * A Hohmann transfer between two circular, coplanar orbits around one body, in plain code: the numbers of
 * `HOHMANN_CALCULATOR` (same keys and units; tests check they agree) plus what the transfer diagram needs to fly
 * it: where the spacecraft and a target are at any moment, and the phase angle for meeting the target.
 *
 * Angles are measured counterclockwise in the orbit plane from the first burn, which is at angle 0; the second burn
 * is half an orbit later, at angle π. Everything moves counterclockwise.
 */
export interface HohmannTransfer {
  r1: number
  r2: number
  mu: number
  /** Transfer semi-major axis (km) and eccentricity. */
  at: number
  et: number
  /** Circular speeds and the transfer speeds at r1 and r2 (km/s). */
  v1: number
  vt1: number
  v2: number
  vt2: number
  /** Δv of each burn and in total (km/s). */
  dv1: number
  dv2: number
  dv: number
  /** Transfer time: half the transfer ellipse's period (s). */
  tt: number
  /** Periods of the two circular orbits (s). */
  T1: number
  T2: number
  /**
   * Phase angle (rad): how far the target, on the second orbit, must be ahead of the spacecraft at the first burn
   * to be where the spacecraft arrives. Negative when it must be behind. In (−π, π].
   */
  phase: number
  /** Time between two chances to start the transfer (s): the synodic period of the two orbits. */
  synodic: number
}

const wrap = (angle: number) => {
  const a = angle % (2 * Math.PI)
  return a > Math.PI ? a - 2 * Math.PI : a <= -Math.PI ? a + 2 * Math.PI : a
}

export function hohmannTransfer(r1: number, r2: number, mu: number): HohmannTransfer {
  const at = (r1 + r2) / 2
  const v1 = Math.sqrt(mu / r1)
  const v2 = Math.sqrt(mu / r2)
  const vt1 = Math.sqrt(mu * (2 / r1 - 1 / at))
  const vt2 = Math.sqrt(mu * (2 / r2 - 1 / at))
  const dv1 = Math.abs(vt1 - v1)
  const dv2 = Math.abs(v2 - vt2)
  const tt = Math.PI * Math.sqrt(at ** 3 / mu)
  const n1 = Math.sqrt(mu / r1 ** 3)
  const n2 = Math.sqrt(mu / r2 ** 3)
  return {
    r1,
    r2,
    mu,
    at,
    et: Math.abs(r2 - r1) / (r1 + r2),
    v1,
    vt1,
    v2,
    vt2,
    dv1,
    dv2,
    dv: dv1 + dv2,
    tt,
    T1: (2 * Math.PI) / n1,
    T2: (2 * Math.PI) / n2,
    // The target covers n2·tt during the transfer and must end at π, where the spacecraft arrives.
    phase: wrap(Math.PI - n2 * tt),
    synodic: (2 * Math.PI) / Math.abs(n1 - n2),
  }
}

export type TransferLeg = 'before' | 'transfer' | 'after'

export interface TransferPoint {
  /** Position in the orbit plane (km), the body at the origin. */
  x: number
  y: number
  /** Distance from the body (km). */
  r: number
  leg: TransferLeg
}

const at = (r: number, angle: number, leg: TransferLeg): TransferPoint => ({
  x: r * Math.cos(angle),
  y: r * Math.sin(angle),
  r,
  leg,
})

/**
 * Where the spacecraft is `t` seconds after the first burn (negative: still on the first orbit, before it): on the
 * first orbit, on the transfer ellipse, then on the second orbit.
 */
export function spacecraftAt(tr: HohmannTransfer, t: number): TransferPoint {
  if (t < 0) return at(tr.r1, (2 * Math.PI * t) / tr.T1, 'before')
  if (t > tr.tt) return at(tr.r2, Math.PI + (2 * Math.PI * (t - tr.tt)) / tr.T2, 'after')
  // On the ellipse: going out, it leaves from periapsis; coming in, from apoapsis.
  const outward = tr.r2 >= tr.r1
  const n = Math.PI / tr.tt
  const nu = meanToTrue((outward ? 0 : Math.PI) + n * t, tr.et)
  const angle = outward ? nu : nu - Math.PI
  const r = (tr.at * (1 - tr.et ** 2)) / (1 + tr.et * Math.cos(nu))
  return at(r, angle, 'transfer')
}

/** Where a target on the second orbit is at `t`, placed so that it meets the spacecraft as it arrives. */
export function targetAt(tr: HohmannTransfer, t: number): TransferPoint {
  return at(tr.r2, tr.phase + (2 * Math.PI * t) / tr.T2, t > tr.tt ? 'after' : t < 0 ? 'before' : 'transfer')
}

/** The transfer ellipse's half that is flown, as points from the first burn to the second. */
export function transferArc(tr: HohmannTransfer, samples = 120): TransferPoint[] {
  return Array.from({ length: samples + 1 }, (_, k) => spacecraftAt(tr, (tr.tt * k) / samples))
}

/** A Hohmann transfer's key numbers in plain text, for the AI to quote (the chat and MCP tools). */
export function transferSummary(bodyKey: string, r1: number, r2: number): string {
  const body = bodyByKey(bodyKey)
  const tr = hohmannTransfer(r1, r2, body.mu)
  const kms = (v: number) => `${v.toFixed(3)} km/s`
  const hours = (s: number) => `${(s / 3600).toFixed(2)} h`
  const deg = (rad: number) => `${((rad * 180) / Math.PI).toFixed(1)}°`
  return [
    `Hohmann transfer around ${body.name} from r1 = ${r1} km (altitude ${(r1 - body.radius).toFixed(0)} km) to r2 = ${r2} km (altitude ${(r2 - body.radius).toFixed(0)} km).`,
    `Δv1 = ${kms(tr.dv1)} (${kms(tr.v1)} → ${kms(tr.vt1)}), Δv2 = ${kms(tr.dv2)} (${kms(tr.vt2)} → ${kms(tr.v2)}), total Δv = ${kms(tr.dv)}.`,
    `Transfer time ${hours(tr.tt)} (half the ellipse: a = ${tr.at.toFixed(1)} km, e = ${tr.et.toFixed(4)}).`,
    `Phase angle: the target must be ${deg(tr.phase)} ahead at the first burn (between −180° and 180°); chances to start come every ${hours(tr.synodic)} (synodic period).`,
  ].join('\n')
}
