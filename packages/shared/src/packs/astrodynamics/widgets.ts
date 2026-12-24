import { CENTRAL_BODIES, MAX_ECCENTRICITY, type OrbitalElements, type ViewAngles, bodyByKey } from '@nc/orbit'
import { z } from 'zod'

/**
 * Schemas for orbit widgets, kept apart from the calculator schema (which checks formulas with math.js), so that
 * pages with only orbit diagrams do not load the calculator engine.
 */

const angle = z.number().finite().min(0).max(360)
export const orbitalElementsSchema = z.object({
  a: z.number().finite().positive(),
  e: z.number().finite().min(0).max(MAX_ECCENTRICITY),
  i: z.number().finite().min(0).max(180),
  raan: angle,
  argp: angle,
  nu: angle,
})

export const orbitWidgetSchema = z.object({
  kind: z.literal('orbit'),
  body: z.enum(CENTRAL_BODIES.map((b) => b.key) as [string, ...string[]]),
  elements: orbitalElementsSchema,
  // Editor nodes store unset attributes as null.
  view: z.object({ yaw: z.number().finite(), pitch: z.number().finite().min(-90).max(90) }).nullish(),
})

/**
 * A Hohmann transfer diagram: two circular orbits (radii from the body's centre, km) and the transfer between them.
 * Both orbits must clear the body, and differ by at least a kilometre.
 */
export const transferWidgetObject = z.object({
  kind: z.literal('transfer'),
  body: z.enum(CENTRAL_BODIES.map((b) => b.key) as [string, ...string[]]),
  r1: z.number().finite().positive().max(10_000_000),
  r2: z.number().finite().positive().max(10_000_000),
})

/** What the plain shape cannot check: both orbits above the surface, and different. */
export function checkTransfer(w: z.infer<typeof transferWidgetObject>, ctx: z.RefinementCtx) {
  const { radius, name } = bodyByKey(w.body)
  for (const key of ['r1', 'r2'] as const)
    if (w[key] <= radius)
      ctx.addIssue({
        code: 'custom',
        message: `The orbit must be above ${name}'s surface (radius ${radius} km)`,
        path: [key],
      })
  if (Math.abs(w.r1 - w.r2) < 1)
    ctx.addIssue({ code: 'custom', message: 'The two orbits must differ', path: ['r2'] })
}

export const transferWidgetSchema = transferWidgetObject.superRefine(checkTransfer)

/** The pack's blocks, as they are stored on a page. */
export type AstrodynamicsWidget =
  | {
      kind: 'orbit'
      /** Central body key, see CENTRAL_BODIES. */
      body: string
      elements: OrbitalElements
      /** Starting direction of the 3D view. */
      view?: ViewAngles | null
    }
  | {
      kind: 'transfer'
      /** Central body key, see CENTRAL_BODIES. */
      body: string
      /** Radii of the first and second circular orbits, from the body's centre (km). */
      r1: number
      r2: number
    }
