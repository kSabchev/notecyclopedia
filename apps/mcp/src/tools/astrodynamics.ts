import { CENTRAL_BODIES, bodyByKey, orbitQuantities, parseTle, transferSummary } from '@nc/orbit'
import { orbitalElementsSchema, transferWidgetSchema } from '@nc/shared'
import { z } from 'zod'
import { orbitViewerPath, transferViewerPath } from '../format'
import type { ToolContext } from './context'

/** The astrodynamics pack's tools: orbits and transfers as key numbers and a link to the app's viewers. */
export function registerAstrodynamicsTools({ tool, open }: ToolContext) {
  tool(
    'show_orbit',
    'Show an orbit',
    "A link to the app's orbit viewer (plane and 3D, speeds, J2 drift, ground track) for Keplerian elements, or for an Earth satellite's two-line element set (TLE, e.g. from CelesTrak), with the orbit's key numbers computed exactly. Angles in degrees.",
    {
      tle: z
        .string()
        .max(1000)
        .optional()
        .describe(
          'A two-line element set, optionally after the name line, copied exactly (checksums are checked). Replaces the elements below.',
        ),
      body: z
        .enum(CENTRAL_BODIES.map((b) => b.key) as [string, ...string[]])
        .default('earth')
        .describe('The central body'),
      a: z.number().positive().optional().describe('Semi-major axis (km), from the centre of the body'),
      e: z.number().min(0).optional().describe('Eccentricity (0 to 0.99)'),
      i: z.number().default(0).describe('Inclination (deg, 0 to 180)'),
      raan: z.number().default(0).describe('Right ascension of the ascending node (deg, 0 to 360)'),
      argp: z.number().default(0).describe('Argument of periapsis (deg, 0 to 360)'),
      nu: z.number().default(0).describe('True anomaly (deg, 0 to 360)'),
    },
    async ({ tle: tleText, body: givenBody, ...givenElements }) => {
      const read = tleText ? parseTle(tleText) : null
      if (read && !read.ok) throw new Error(`This TLE cannot be read: ${read.error}`)
      const tle = read?.ok ? read.tle : null
      if (!tle && (givenElements.a === undefined || givenElements.e === undefined))
        throw new Error('Give a TLE, or at least a and e.')
      const body = tle ? 'earth' : givenBody
      const given = tle ? tle.elements : givenElements
      const parsed = orbitalElementsSchema.safeParse(given)
      if (!parsed.success)
        throw new Error(
          `These elements cannot be shown: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}.`,
        )
      const central = bodyByKey(body)
      const el = parsed.data
      const q = orbitQuantities(el, central.mu)
      const km = (x: number) => `${x.toFixed(1)} km`
      const satellite = tle && { name: tle.name ?? `NORAD ${tle.catalogNumber}`, epoch: tle.epoch }
      const lines = [
        ...(satellite
          ? [
              `${satellite.name} (NORAD ${tle?.catalogNumber}), elements of ${satellite.epoch.toISOString().slice(0, 19).replace('T', ' ')} UTC. A TLE holds SGP4 mean elements; this is the two-body orbit from them, close to the real one for hours, not for days.`,
            ]
          : []),
        `Orbit around ${central.name}: a = ${el.a} km, e = ${el.e}, i = ${el.i}°, Ω = ${el.raan}°, ω = ${el.argp}°, ν = ${el.nu}°.`,
        `Periapsis ${km(q.rp)} (altitude ${km(q.rp - central.radius)}), apoapsis ${km(q.ra)} (altitude ${km(q.ra - central.radius)}).`,
        `Period ${(q.period / 60).toFixed(2)} min; speed ${q.vp.toFixed(3)} km/s at periapsis, ${q.va.toFixed(3)} km/s at apoapsis, ${q.v.toFixed(3)} km/s now.`,
        ...(q.rp < central.radius ? [`Warning: the periapsis is below the surface of ${central.name}.`] : []),
        open(orbitViewerPath(body, { ...el }, satellite || undefined)),
      ]
      return lines.join('\n')
    },
  )

  tool(
    'show_transfer',
    'Show a Hohmann transfer',
    "A Hohmann transfer between two coplanar circular orbits: the exact Δv of both burns, the transfer time and the phase angle for meeting a target, with a link to the app's transfer viewer, which flies it to scale. Quote these numbers rather than computing them yourself.",
    {
      body: z
        .enum(CENTRAL_BODIES.map((b) => b.key) as [string, ...string[]])
        .default('earth')
        .describe('The central body'),
      r1: z
        .number()
        .positive()
        .describe('Radius of the first circular orbit (km), from the centre of the body, not altitude'),
      r2: z
        .number()
        .positive()
        .describe('Radius of the target circular orbit (km), from the centre of the body'),
    },
    async ({ body, r1, r2 }) => {
      const parsed = transferWidgetSchema.safeParse({ kind: 'transfer', body, r1, r2 })
      if (!parsed.success)
        throw new Error(
          `This transfer cannot be shown: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}.`,
        )
      return [transferSummary(body, r1, r2), open(transferViewerPath(body, r1, r2))].join('\n')
    },
  )
}
