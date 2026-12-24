import { evaluateCalculator } from '@nc/calc'
import { CENTRAL_BODIES, hohmannTransfer, spacecraftAt, targetAt, transferArc } from '@nc/orbit'
import { describe, expect, it } from 'vitest'
import { describeWidget } from '../../widget'
import { widgetAttrsSchema } from '../../widget-runtime'
import { HOHMANN_CALCULATOR } from './calculators'

const earth = CENTRAL_BODIES[0] as { mu: number }
const toDeg = (rad: number) => (rad * 180) / Math.PI
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y)

describe('Hohmann transfer for the diagram', () => {
  it('gives the same numbers as the Hohmann calculator', () => {
    for (const [r1, r2] of [
      [6678, 42164],
      [42164, 6678],
      [7000, 7500],
    ] as const) {
      const calc = evaluateCalculator({ ...HOHMANN_CALCULATOR, constants: { mu: earth.mu } }, { r1, r2 })
      expect(calc.ok).toBe(true)
      if (!calc.ok) return
      const tr = hohmannTransfer(r1, r2, earth.mu)
      for (const key of ['at', 'v1', 'vt1', 'v2', 'vt2', 'dv1', 'dv2', 'dv', 'tt'] as const)
        expect(tr[key]).toBeCloseTo(calc.values[key] as number, 9)
    }
  })

  it('LEO to GEO: Δv 3.893 km/s in 5.28 h, with the target about 100.7° ahead (Curtis, Example 6.1)', () => {
    const tr = hohmannTransfer(6678, 42164, earth.mu)
    expect(tr.dv).toBeCloseTo(3.893, 3)
    expect(tr.tt / 3600).toBeCloseTo(5.275, 2)
    // GEO turns 360° in a sidereal day; during the 5.28 h transfer it covers about 79.3°, so it must lead by the rest.
    expect(toDeg(tr.phase)).toBeCloseTo(100.7, 1)
    expect(tr.T2 / 3600).toBeCloseTo(23.93, 2)
    // Going down, the target on the faster inner orbit laps it several times during the transfer: only the angle
    // left over counts, from −180° to 180°.
    const down = hohmannTransfer(42164, 6678, earth.mu)
    expect(toDeg(down.phase)).toBeCloseTo(1.2, 0)
    expect(Math.abs(down.phase)).toBeLessThanOrEqual(Math.PI)
  })

  it('flies from the first orbit, along the ellipse, onto the second, and meets the target there', () => {
    for (const [r1, r2] of [
      [6678, 42164],
      [42164, 6678],
    ] as const) {
      const tr = hohmannTransfer(r1, r2, earth.mu)
      // Continuous at both burns.
      expect(distance(spacecraftAt(tr, -1e-6), spacecraftAt(tr, 1e-6))).toBeLessThan(1e-3)
      expect(distance(spacecraftAt(tr, tr.tt - 1e-6), spacecraftAt(tr, tr.tt + 1e-6))).toBeLessThan(1e-3)
      // Starts at r1 on the right, arrives at r2 on the left, half an orbit later.
      expect(spacecraftAt(tr, 0)).toMatchObject({ r: expect.closeTo(r1, 6), leg: 'transfer' })
      const arrival = spacecraftAt(tr, tr.tt)
      expect(arrival.r).toBeCloseTo(r2, 6)
      expect(arrival.x).toBeCloseTo(-r2, 6)
      expect(Math.abs(arrival.y)).toBeLessThan(1e-6)
      expect(spacecraftAt(tr, -10).leg).toBe('before')
      expect(spacecraftAt(tr, tr.tt + 10).leg).toBe('after')
      // The target is where the spacecraft arrives, and then they fly together.
      expect(distance(targetAt(tr, tr.tt), arrival)).toBeLessThan(1e-6)
      expect(distance(targetAt(tr, tr.tt + 5000), spacecraftAt(tr, tr.tt + 5000))).toBeLessThan(1e-6)
      // The flown half of the ellipse stays between the two orbits, on the upper side (counterclockwise).
      const arc = transferArc(tr, 60)
      for (const p of arc) {
        expect(p.r).toBeGreaterThanOrEqual(Math.min(r1, r2) - 1e-6)
        expect(p.r).toBeLessThanOrEqual(Math.max(r1, r2) + 1e-6)
        expect(p.y).toBeGreaterThanOrEqual(-1e-6)
      }
    }
  })
})

describe('transfer diagram blocks', () => {
  it('need both orbits above the surface and different, and describe themselves for search and the AI', () => {
    const block = { kind: 'transfer', body: 'earth', r1: 6678, r2: 42164 }
    expect(widgetAttrsSchema.safeParse(block).success).toBe(true)
    const below = widgetAttrsSchema.safeParse({ ...block, r1: 6000 })
    expect(below.success).toBe(false)
    expect(below.error?.issues[0]?.message).toMatch(/above Earth's surface/)
    expect(widgetAttrsSchema.safeParse({ ...block, r2: 6678 }).success).toBe(false)
    expect(widgetAttrsSchema.safeParse({ ...block, body: 'pluto' }).success).toBe(false)
    expect(describeWidget(block)).toBe(
      'Hohmann transfer diagram around Earth: from a circular orbit of radius r1 = 6678 km (altitude 300 km) to one of r2 = 42164 km (altitude 35786 km), with both burns and the phase angle for meeting a target',
    )
  })
})
