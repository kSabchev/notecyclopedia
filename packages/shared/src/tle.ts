import { CENTRAL_BODIES, type OrbitalElements, meanToTrue, toDeg, toRad } from './orbit'

/**
 * Two-line element sets (TLE), as published by CelesTrak and Space-Track: the satellite's name, catalog number,
 * epoch and mean elements. They are read from fixed columns and every line's checksum is checked.
 *
 * TLE elements are SGP4 mean elements. Here they are turned into a two-body orbit (a from the mean motion, ν from
 * the mean anomaly), which is right to a few kilometres; the real satellite drifts from it within hours to days.
 */
export interface Tle {
  /** From the line before the two element lines, if given. */
  name: string | null
  /** NORAD catalog number, as written (five characters, possibly Alpha-5). */
  catalogNumber: string
  /** International designator, e.g. "98067A" (launch year, launch number, piece). */
  intlDesignator: string
  /** When the elements are valid (UTC). */
  epoch: Date
  /** Mean motion (revolutions per day). */
  meanMotion: number
  /** Mean anomaly at the epoch (deg). */
  meanAnomaly: number
  /** Drag term B* (1 / Earth radii). */
  bstar: number
  /** The elements at the epoch, around Earth. */
  elements: OrbitalElements
}

export type TleResult = { ok: true; tle: Tle } | { ok: false; error: string }

const LINE_LENGTH = 69
const EARTH_MU = (CENTRAL_BODIES.find((b) => b.key === 'earth') as { mu: number }).mu

/** The TLE checksum: the digits of the first 68 characters, with each minus sign counting 1, modulo 10. */
export function tleChecksum(line: string): number {
  let sum = 0
  for (const ch of line.slice(0, LINE_LENGTH - 1)) {
    if (ch >= '0' && ch <= '9') sum += Number(ch)
    else if (ch === '-') sum += 1
  }
  return sum % 10
}

/** Characters `from` to `to` of a line, counted from 1 as in the TLE format. */
const cols = (line: string, from: number, to: number) => line.slice(from - 1, to).trim()

/** A number in the TLE's assumed-decimal form, e.g. " 12345-4" = 0.12345e-4 and "-11606-4" = -0.11606e-4. */
function assumedDecimal(field: string): number {
  const m = /^([+-]?)(\d+)([+-]\d)$/.exec(field.replace(/\s/g, ''))
  if (!m) return Number.NaN
  return Number(`${m[1]}0.${m[2]}e${m[3]}`)
}

/** The epoch from a two-digit year (57–99 are 1957–1999, 00–56 are 2000–2056) and a day of the year with fraction. */
function epochOf(year2: number, dayOfYear: number): Date {
  const year = year2 < 57 ? 2000 + year2 : 1900 + year2
  return new Date(Date.UTC(year, 0, 1) + (dayOfYear - 1) * 86_400_000)
}

/**
 * Read a TLE from pasted text: two element lines, optionally after a name line (also "0 NAME", as Space-Track writes
 * it). Blank lines and surrounding spaces are ignored. Errors say which line and what is wrong.
 */
export function parseTle(text: string): TleResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const first = lines.findIndex((l) => l.startsWith('1 '))
  if (first < 0 || !lines[first + 1]?.startsWith('2 '))
    return {
      ok: false,
      error:
        'No TLE found: paste the two element lines, starting with "1 " and "2 " (a name line before them is optional).',
    }
  const line1 = lines[first] as string
  const line2 = lines[first + 1] as string
  const nameLine = first > 0 ? (lines[first - 1] as string) : null
  const name = nameLine ? nameLine.replace(/^0 /, '').trim() || null : null

  for (const [n, line] of [
    [1, line1],
    [2, line2],
  ] as const) {
    if (line.length !== LINE_LENGTH)
      return { ok: false, error: `Line ${n} has ${line.length} characters; a TLE line has ${LINE_LENGTH}.` }
    const expected = tleChecksum(line)
    if (Number(line[LINE_LENGTH - 1]) !== expected)
      return {
        ok: false,
        error: `Line ${n} fails its checksum (it ends in ${line[LINE_LENGTH - 1]}, the digits give ${expected}): it was changed or cut.`,
      }
  }
  const catalogNumber = cols(line1, 3, 7)
  if (cols(line2, 3, 7) !== catalogNumber)
    return { ok: false, error: 'The two lines are for different satellites (their catalog numbers differ).' }

  const year2 = Number(cols(line1, 19, 20))
  const dayOfYear = Number(cols(line1, 21, 32))
  const i = Number(cols(line2, 9, 16))
  const raan = Number(cols(line2, 18, 25))
  const e = Number(`0.${cols(line2, 27, 33)}`)
  const argp = Number(cols(line2, 35, 42))
  const meanAnomaly = Number(cols(line2, 44, 51))
  const meanMotion = Number(cols(line2, 53, 63))
  const bstar = assumedDecimal(line1.slice(53, 61))
  const fields = { year2, dayOfYear, i, raan, e, argp, meanAnomaly, meanMotion }
  const bad = Object.entries(fields).find(([, v]) => !Number.isFinite(v))
  if (bad) return { ok: false, error: `The TLE has an unreadable field (${bad[0]}).` }
  if (meanMotion <= 0) return { ok: false, error: 'The mean motion must be above zero.' }
  if (dayOfYear < 1 || dayOfYear >= 367) return { ok: false, error: 'The epoch day must be from 1 to 366.' }

  // Two-body semi-major axis from the mean motion: n² a³ = μ.
  const n = (meanMotion * 2 * Math.PI) / 86_400
  const a = Math.cbrt(EARTH_MU / (n * n))
  const nu = toDeg(meanToTrue(toRad(meanAnomaly), e))
  const round = (x: number, digits: number) => Number(x.toFixed(digits))
  return {
    ok: true,
    tle: {
      name,
      catalogNumber,
      intlDesignator: cols(line1, 10, 17),
      epoch: epochOf(year2, dayOfYear),
      meanMotion,
      meanAnomaly,
      bstar: Number.isFinite(bstar) ? bstar : 0,
      elements: { a: round(a, 3), e, i, raan, argp, nu: round(nu, 4) % 360 },
    },
  }
}
