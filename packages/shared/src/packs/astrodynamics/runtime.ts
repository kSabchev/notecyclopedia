import { issuesText } from '@nc/format'
import { CENTRAL_BODIES, MAX_ECCENTRICITY, transferSummary } from '@nc/orbit'
import type { PackRuntime, PackTool } from '../pack'
import {
  type AstrodynamicsWidget,
  checkTransfer,
  orbitWidgetSchema,
  transferWidgetObject,
  transferWidgetSchema,
} from './widgets'

const showOrbit: PackTool = {
  name: 'show_orbit',
  description:
    'Show the user an interactive diagram of a closed (elliptical) two-body orbit from its classical elements. Use it when seeing an orbit helps: a named orbit type (e.g. geostationary, Molniya, Tundra, GTO, Sun-synchronous), the effect of an element, or an orbit from a problem. The user can then change the elements, animate the motion and rotate the 3D view. Angles are in degrees. Call it once per orbit you want to show.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['body', 'a', 'e', 'i', 'raan', 'argp', 'nu'],
    properties: {
      body: { type: 'string', enum: CENTRAL_BODIES.map((b) => b.key), description: 'Central body' },
      a: { type: 'number', description: 'Semi-major axis in km (from the body centre, not altitude)' },
      e: { type: 'number', description: `Eccentricity, 0 to ${MAX_ECCENTRICITY}` },
      i: { type: 'number', description: 'Inclination, 0 to 180°' },
      raan: { type: 'number', description: 'Right ascension of the ascending node Ω, 0 to 360°' },
      argp: { type: 'number', description: 'Argument of periapsis ω, 0 to 360°' },
      nu: { type: 'number', description: 'True anomaly ν, 0 to 360°' },
    },
  },
  run(input) {
    const { body, ...elements } = (input ?? {}) as Record<string, unknown>
    const parsed = orbitWidgetSchema.safeParse({ kind: 'orbit', body, elements })
    if (!parsed.success)
      return {
        content: `Invalid orbit: ${issuesText(parsed.error)}. Only closed orbits (e < 1) can be shown.`,
        isError: true,
      }
    return {
      content:
        'The interactive diagram is now shown to the user, who can change the elements and animate it.',
      widget: parsed.data,
    }
  },
}

const showTransfer: PackTool = {
  name: 'show_transfer',
  description:
    'Show the user an interactive Hohmann transfer between two coplanar circular orbits: both orbits to scale, the transfer ellipse flown with both burns, and the phase angle for meeting a target. Use it for orbit raising or lowering (e.g. LEO to GEO), rendezvous phasing, or a Hohmann problem. Returns the exact Δv of both burns, the transfer time and the phase angle; quote those rather than computing them yourself.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['body', 'r1', 'r2'],
    properties: {
      body: { type: 'string', enum: CENTRAL_BODIES.map((b) => b.key), description: 'Central body' },
      r1: {
        type: 'number',
        description: 'Radius of the first circular orbit in km (from the body centre, not altitude)',
      },
      r2: { type: 'number', description: 'Radius of the target circular orbit in km (from the body centre)' },
    },
  },
  run(input) {
    const { body, r1, r2 } = (input ?? {}) as Record<string, unknown>
    const parsed = transferWidgetSchema.safeParse({ kind: 'transfer', body, r1, r2 })
    if (!parsed.success) return { content: `Invalid transfer: ${issuesText(parsed.error)}.`, isError: true }
    const { data } = parsed
    return {
      content: `${transferSummary(data.body, data.r1, data.r2)}\nThe interactive diagram is now shown to the user, who can change both orbits and fly the transfer.`,
      widget: data,
    }
  },
}

export const astrodynamicsRuntime = {
  id: 'astrodynamics',
  widgetSchemas: [orbitWidgetSchema, transferWidgetObject],
  checkWidget(widget, ctx) {
    if (widget.kind === 'transfer')
      checkTransfer(widget as Extract<AstrodynamicsWidget, { kind: 'transfer' }>, ctx)
  },
  tools: [showOrbit, showTransfer],
} as const satisfies PackRuntime
