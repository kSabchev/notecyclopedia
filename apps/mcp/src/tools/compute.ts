import { describeCalculator, newPracticeSeed, practiceProblem, runCalculator } from '@nc/calc'
import type { Calculator } from '@nc/shared'
import { z } from 'zod'
import { calculatorMatches, unit } from '../format'
import type { ToolContext } from './context'

/** Tools that compute with the app's own engine: calculators and practice problems. */
export function registerComputeTools({ api, tool, id, calculator }: ToolContext) {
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
}
