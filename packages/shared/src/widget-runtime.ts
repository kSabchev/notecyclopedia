import { type CalculatorSpec, calculatorSpecSchema, defaultInputs, evaluateCalculator } from '@nc/calc'
import type { DocJSON } from '@nc/doc'
import { z } from 'zod'
import { PACK_RUNTIMES, PACK_WIDGET_SCHEMAS } from './packs/runtime'
import type { PlotConfig, WidgetExample } from './widget'

export const MAX_PLOT_SERIES = 4

const plotConfigSchema = z
  .object({
    x: z.string().min(1),
    y: z.array(z.string().min(1)).min(1).max(MAX_PLOT_SERIES),
    from: z.number().finite(),
    to: z.number().finite(),
    samples: z.number().int().min(10).max(500).optional(),
  })
  .refine((p) => p.from < p.to, { message: 'The plot range must start below where it ends', path: ['to'] })

const example = z
  .object({ title: z.string().trim().min(1).max(120), values: z.record(z.string(), z.number().finite()) })
  .nullable()
  .optional()
const sourceCalculatorId = z.string().uuid().nullable().default(null)

export const widgetAttrsSchema = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('calculator'), spec: calculatorSpecSchema, sourceCalculatorId, example }),
    z.object({
      kind: z.literal('plot'),
      spec: calculatorSpecSchema,
      sourceCalculatorId,
      plot: plotConfigSchema,
      example,
    }),
    ...PACK_WIDGET_SCHEMAS,
  ])
  .superRefine((w, ctx) => {
    if (w.kind !== 'calculator' && w.kind !== 'plot') {
      for (const pack of PACK_RUNTIMES) pack.checkWidget?.(w, ctx)
      return
    }
    for (const key of Object.keys(w.example?.values ?? {}))
      if (!w.spec.inputs.some((i) => i.key === key))
        ctx.addIssue({ code: 'custom', message: `Unknown input "${key}"`, path: ['example', 'values'] })
    if (w.kind !== 'plot') return
    if (!w.spec.inputs.some((i) => i.key === w.plot.x))
      ctx.addIssue({ code: 'custom', message: `Unknown input "${w.plot.x}"`, path: ['plot', 'x'] })
    for (const key of w.plot.y)
      if (!w.spec.outputs.some((o) => o.key === key))
        ctx.addIssue({ code: 'custom', message: `Unknown output "${key}"`, path: ['plot', 'y'] })
  })

type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[] }

/** The first problem with a widget block in the document, or null when every widget is valid. */
export function invalidWidget(doc: DocJSON): string | null {
  const walk = (n: Node): string | null => {
    if (n.type === 'widget') {
      const parsed = widgetAttrsSchema.safeParse(n.attrs ?? {})
      if (!parsed.success) {
        const issue = parsed.error.issues[0]
        return `Invalid widget: ${issue ? `${issue.path.join('.')} ${issue.message}`.trim() : 'unknown error'}`
      }
    }
    for (const c of n.content ?? []) {
      const found = walk(c)
      if (found) return found
    }
    return null
  }
  for (const n of (doc.content ?? []) as Node[]) {
    const found = walk(n)
    if (found) return found
  }
  return null
}

/** The values a block opens with, and goes back to on reset: its example's, with the defaults for the rest. */
export function openingInputs(spec: CalculatorSpec, example?: WidgetExample | null): Record<string, number> {
  const values = defaultInputs(spec)
  for (const input of spec.inputs) {
    const own = example?.values[input.key]
    if (own !== undefined) values[input.key] = own
  }
  return values
}

/** The example with only the values of inputs the calculator (still) has. */
export function fitExample(spec: CalculatorSpec, example?: WidgetExample | null): WidgetExample | null {
  if (!example) return null
  const values = Object.fromEntries(
    Object.entries(example.values).filter(([key]) => spec.inputs.some((i) => i.key === key)),
  )
  return Object.keys(values).length ? { ...example, values } : null
}

/** A sensible sweep for an input: its min..max, or 0..2× its default. */
export function defaultPlotRange(spec: CalculatorSpec, inputKey: string): { from: number; to: number } {
  const input = spec.inputs.find((i) => i.key === inputKey)
  if (input?.min !== undefined && input.max !== undefined && input.min < input.max)
    return { from: input.min, to: input.max }
  const base = Math.abs(input?.default ?? 1) || 1
  return { from: input?.min ?? 0, to: Math.max((input?.min ?? 0) + base, base * 2) }
}

export interface PlotPoint {
  x: number
  /** One value per plotted output; null where the calculator cannot be evaluated (a gap in the line). */
  y: Record<string, number | null>
}

/** Evaluate the calculator across the plot range, holding the other inputs at `inputs`. */
export function samplePlot(
  spec: CalculatorSpec,
  plot: PlotConfig,
  inputs: Record<string, number>,
): PlotPoint[] {
  const n = plot.samples ?? 120
  const points: PlotPoint[] = []
  for (let i = 0; i < n; i++) {
    const x = plot.from + ((plot.to - plot.from) * i) / (n - 1)
    const result = evaluateCalculator(spec, { ...inputs, [plot.x]: x })
    points.push({
      x,
      y: Object.fromEntries(plot.y.map((key) => [key, result.ok ? (result.values[key] ?? null) : null])),
    })
  }
  return points
}
