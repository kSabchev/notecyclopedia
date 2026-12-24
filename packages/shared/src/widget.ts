import type { CalculatorSpec } from '@nc/calc'
import { SUBJECT_PACKS } from './packs'
import type { AstrodynamicsWidget } from './packs/astrodynamics/widgets'

/**
 * Widgets are interactive blocks inside a page. Each one stores a copy of the calculator spec it was
 * made from, so it works for every reader of the page (even when the library calculator is personal),
 * survives backups, and is visible to search and the AI. `sourceCalculatorId` links back to the
 * library calculator so editors can pull in later changes.
 *
 * This module has no runtime dependencies; validation and sampling live in `widget-runtime.ts`.
 */
export interface PlotConfig {
  /** Input swept along the x-axis. */
  x: string
  /** Outputs drawn as lines; outputs with different units are drawn as separate charts. */
  y: string[]
  from: number
  to: number
  samples?: number
}

/**
 * A worked example a calculator or plot block opens with: its own values for some inputs, in the calculator's units
 * (the rest use their defaults). It belongs to the block, so the calculator's saved defaults are not changed.
 */
export interface WidgetExample {
  title: string
  values: Record<string, number>
}

export type WidgetAttrs =
  | {
      kind: 'calculator'
      spec: CalculatorSpec
      sourceCalculatorId: string | null
      example?: WidgetExample | null
    }
  | {
      kind: 'plot'
      spec: CalculatorSpec
      sourceCalculatorId: string | null
      plot: PlotConfig
      example?: WidgetExample | null
    }
  /** Each subject pack's own blocks. */
  | AstrodynamicsWidget

export type WidgetKind = WidgetAttrs['kind']

/** A subject pack's diagrams are drawn without a calculator; the other widgets carry a calculator spec. */
export const isDiagram = (kind: unknown): kind is AstrodynamicsWidget['kind'] =>
  SUBJECT_PACKS.some((pack) => pack.widgets.some((w) => w.kind === kind))

const withUnit = (label: string, unit?: string) => (unit ? `${label} [${unit}]` : label)

/** The example's values as text, e.g. `. Example "ISS": Orbit radius = 6778 km`; empty without one. */
function describeExample(spec: CalculatorSpec, example: WidgetExample | null | undefined): string {
  if (!example?.values) return ''
  const given = spec.inputs.flatMap((i) => {
    const value = example.values[i.key]
    return value === undefined ? [] : [`${i.label} = ${value}${i.unit ? ` ${i.unit}` : ''}`]
  })
  return `. Example "${example.title}": ${given.join(', ')}`
}

/** A plain-text description of a widget for search, AI context and revision diffs. */
export function describeWidget(attrs: Record<string, unknown> | undefined): string {
  const own = SUBJECT_PACKS.flatMap((pack) => pack.widgets).find((w) => w.kind === attrs?.kind)
  if (own) return own.describe(attrs ?? {})
  const spec = attrs?.spec as CalculatorSpec | undefined
  if (!spec?.inputs || !spec.outputs) return 'Widget'
  const example = describeExample(spec, attrs?.example as WidgetExample | null | undefined)
  if (attrs?.kind === 'plot') {
    const plot = attrs.plot as PlotConfig | undefined
    const x = spec.inputs.find((i) => i.key === plot?.x)
    const ys = spec.outputs.filter((o) => plot?.y.includes(o.key))
    if (plot && x && ys.length)
      return `Plot of ${ys.map((o) => withUnit(o.label, o.unit)).join(', ')} against ${withUnit(x.label, x.unit)} from ${plot.from} to ${plot.to} (calculator "${spec.name}")${example}`
  }
  const inputs = spec.inputs.map((i) => withUnit(i.label, i.unit)).join(', ')
  const outputs = spec.outputs.map((o) => `${withUnit(o.label, o.unit)} = ${o.expr}`).join('; ')
  return `Calculator "${spec.name}". Inputs: ${inputs}. Outputs: ${outputs}${example}`
}
