import {
  CENTRAL_BODIES,
  type Calculator,
  bodyByKey,
  describeCalculator,
  newPracticeSeed,
  orbitQuantities,
  orbitalElementsSchema,
  parseTle,
  practiceProblem,
  runCalculator,
  transferSummary,
  transferWidgetSchema,
} from '@nc/shared'
import { z } from 'zod'
import { calculatorMatches, orbitViewerPath, transferViewerPath, unit } from '../format'
import type { ToolContext } from './context'

/** Tools that compute with the app's own engine: calculators, practice problems and orbits. */
export function registerComputeTools({ api, tool, open, id, lectureArg, calculator }: ToolContext) {
  tool(
    'find_calculators',
    'Find calculators',
    "The student's calculators matching a topic or quantity (all of them without a query), with each one's calculatorId, inputs (keys, units, defaults), outputs, and when it was created and last modified. Use before run_calculator, practice_problem, update_calculator or archive_calculator.",
    {
      query: z.string().trim().max(200).optional().describe('e.g. "orbital period" or "vis-viva"'),
      archived: z.boolean().default(false).describe('true to look among archived calculators instead'),
    },
    async ({ query, archived }) => {
      const found = (await api.get<Calculator[]>('/calculators')).filter(
        (c) => !c.archivedAt === !archived && (!query || calculatorMatches(c, query)),
      )
      if (!found.length)
        return 'No calculator matches. Say so rather than computing the numbers yourself; the student can build one in the app.'
      return JSON.stringify(
        found.slice(0, 15).map((c) => ({
          ...describeCalculator(c),
          lectureNumber: c.lectureNumber,
          createdAt: c.createdAt,
          modifiedAt: c.updatedAt,
        })),
        null,
        1,
      )
    },
  )

  tool(
    'run_calculator',
    'Run a calculator',
    "Run one of the student's calculators: every output with its step-by-step working. Give values in the units the calculator expects (convert first); inputs left out use its defaults.",
    {
      calculatorId: id('From find_calculators'),
      inputs: z.array(z.object({ key: z.string(), value: z.number() })).describe('Input keys and values'),
    },
    async ({ calculatorId, inputs }) => {
      const run = runCalculator((await calculator(calculatorId)).spec, inputs)
      if (!run.ok) throw new Error(run.error)
      return run.text
    },
  )

  tool(
    'practice_problem',
    'Practice problem',
    "A problem like the calculator's own, with new numbers in its usual ranges, and its exact answer and working for you (the tutor). The same seed gives the same problem.",
    {
      calculatorId: id('From find_calculators'),
      seed: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe('To repeat a problem; leave out for a new one'),
    },
    async ({ calculatorId, seed }) => {
      const { spec } = await calculator(calculatorId)
      const problem = practiceProblem(spec, seed ?? newPracticeSeed())
      if (!problem) throw new Error('This calculator gave no valid problem: its inputs have no usable range.')
      const answer = runCalculator(
        spec,
        Object.entries(problem.inputs).map(([key, value]) => ({ key, value })),
      )
      return [
        `A problem from "${spec.name}" (seed ${problem.seed}: give it again for the same numbers).`,
        `Given: ${spec.inputs.map((i) => `${i.label} ${i.key} = ${problem.inputs[i.key]}${unit(i.unit)}`).join('; ')}.`,
        `Find: ${spec.outputs.map((o) => `${o.label} ${o.key}${o.unit ? ` in ${o.unit}` : ''}`).join('; ')}.`,
        '',
        'For you only, until the student has answered (answers within 1% count as right):',
        answer.ok ? answer.text : answer.error,
      ].join('\n')
    },
  )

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
