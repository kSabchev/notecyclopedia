import type { CalculatorSpec } from './calculator'
import { type OrbitalElements, type ViewAngles, bodyByKey } from './orbit'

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

export type WidgetKind = WidgetAttrs['kind']

/** Diagrams are drawn without a calculator; the other widgets carry a calculator spec. */
export const isDiagram = (kind: unknown): kind is 'orbit' | 'transfer' =>
  kind === 'orbit' || kind === 'transfer'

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
  if (attrs?.kind === 'orbit') {
    const el = attrs.elements as OrbitalElements | undefined
    if (!el) return 'Orbit diagram'
    return `Orbit diagram around ${bodyByKey(attrs.body as string).name}: semi-major axis a = ${el.a} km, eccentricity e = ${el.e}, inclination i = ${el.i}°, right ascension of the ascending node Ω = ${el.raan}°, argument of periapsis ω = ${el.argp}°, true anomaly ν = ${el.nu}°`
  }
  if (attrs?.kind === 'transfer') {
    const { r1, r2 } = attrs as { r1?: number; r2?: number }
    const body = bodyByKey(attrs.body as string)
    if (!r1 || !r2) return 'Hohmann transfer diagram'
    return `Hohmann transfer diagram around ${body.name}: from a circular orbit of radius r1 = ${r1} km (altitude ${Math.round(r1 - body.radius)} km) to one of r2 = ${r2} km (altitude ${Math.round(r2 - body.radius)} km), with both burns and the phase angle for meeting a target`
  }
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
