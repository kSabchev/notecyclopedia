import { describe, expect, it } from 'vitest'
import { CENTRAL_BODIES, orbitalElementsSchema } from './index'
import { parseTle, tleChecksum } from './tle'

// The ISS, as in Wikipedia's "Two-line element set" article.
const ISS = [
  'ISS (ZARYA)',
  '1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927',
  '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537',
]
const earthMu = (CENTRAL_BODIES[0] as { mu: number }).mu

describe('TLE import', () => {
  it('reads the name, catalog number, epoch and elements of the ISS', () => {
    const result = parseTle(ISS.join('\n'))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const { tle } = result
    expect(tle.name).toBe('ISS (ZARYA)')
    expect(tle.catalogNumber).toBe('25544')
    expect(tle.intlDesignator).toBe('98067A')
    // Day 264.51782528 of 2008 (a leap year) is 20 September, 12:25:40.1 UTC.
    expect(tle.epoch.toISOString().slice(0, 21)).toBe('2008-09-20T12:25:40.1')
    expect(tle.meanMotion).toBe(15.72125391)
    expect(tle.bstar).toBeCloseTo(-0.11606e-4, 10)
    const el = tle.elements
    expect(el).toMatchObject({ e: 0.0006703, i: 51.6416, raan: 247.4627, argp: 130.536 })
    // 15.72 revolutions a day is a period of 5495.7 s, so a = (μ T² / 4π²)^⅓ ≈ 6731 km, about 350 km up.
    const period = 86_400 / 15.72125391
    expect(el.a).toBeCloseTo(Math.cbrt((earthMu * period ** 2) / (4 * Math.PI ** 2)), 2)
    expect(el.a).toBeCloseTo(6731, 0)
    // Nearly circular, so ν ≈ M + 2e sin M.
    const M = 325.0288
    expect(el.nu).toBeCloseTo(M + (2 * 0.0006703 * Math.sin((M * Math.PI) / 180) * 180) / Math.PI, 3)
    expect(orbitalElementsSchema.safeParse(el).success).toBe(true)
  })

  it('accepts the lines alone, a "0 NAME" line, and extra blank lines and spaces', () => {
    const bare = parseTle(ISS.slice(1).join('\n'))
    expect(bare.ok && bare.tle.name).toBe(null)
    const spaceTrack = parseTle(`\n  0 ISS (ZARYA)\r\n\n${ISS[1]}  \r\n${ISS[2]}\n`)
    expect(spaceTrack.ok && spaceTrack.tle.name).toBe('ISS (ZARYA)')
  })

  it('counts digits and minus signs in the checksum', () => {
    expect(tleChecksum(ISS[1] as string)).toBe(7)
    expect(tleChecksum(ISS[2] as string)).toBe(7)
  })

  it('says what is wrong with a changed, cut or mixed TLE', () => {
    const changed = (ISS[2] as string).replace('51.6416', '51.6417')
    expect(parseTle([ISS[1], changed].join('\n'))).toEqual({
      ok: false,
      error: expect.stringMatching(/^Line 2 fails its checksum/),
    })
    expect(parseTle([ISS[1], (ISS[2] as string).slice(0, 60)].join('\n'))).toEqual({
      ok: false,
      error: 'Line 2 has 60 characters; a TLE line has 69.',
    })
    // Another satellite's line 2 (catalog number changed, checksum fixed to match).
    const other = (ISS[2] as string).replace('25544', '25545')
    const fixed = other.slice(0, 68) + tleChecksum(other)
    expect(parseTle([ISS[1], fixed].join('\n'))).toEqual({
      ok: false,
      error: expect.stringMatching(/different satellites/),
    })
    expect(parseTle('a = 7000 km')).toEqual({ ok: false, error: expect.stringMatching(/^No TLE found/) })
  })
})
