import type { CalculatorSpec } from '@nc/calc'
import { formatValue, issuesText } from '@nc/format'
import {
  type PlotConfig,
  type WidgetAttrs,
  type WidgetExample,
  fitExample,
  openingInputs,
  samplePlot,
  widgetAttrsSchema,
} from '@nc/shared'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { CalculatorRunner } from '../CalculatorRunner'
import { PredictChange } from '../calculator/PredictChange'
import { Button, ErrorNote } from '../ui'
import { PlotChart, type PlotSeries } from './PlotChart'
import { WidgetDialog } from './WidgetDialog'
import { WidgetFrame } from './WidgetFrame'

/** Rows shown in the table view: evenly spaced samples, not all of them. */
const TABLE_ROWS = 11

function PlotWidget({
  spec,
  plot,
  example,
}: { spec: CalculatorSpec; plot: PlotConfig; example?: WidgetExample | null }) {
  const { t } = useTranslation()
  const opening = useMemo(() => openingInputs(spec, example), [spec, example])
  const [values, setValues] = useState(opening)
  const [predicting, setPredicting] = useState(false)
  const [table, setTable] = useState(false)
  useEffect(() => setValues(opening), [opening])
  const changed = spec.inputs.some((i) => values[i.key] !== opening[i.key])

  const x = spec.inputs.find((i) => i.key === plot.x)
  const points = useMemo(() => samplePlot(spec, plot, values), [spec, plot, values])
  // One chart per unit: outputs with different units never share a y-axis.
  const groups = useMemo(() => {
    const byUnit = new Map<string, PlotSeries[]>()
    spec.outputs.forEach((o, slot) => {
      if (!plot.y.includes(o.key)) return
      const unit = o.unit ?? ''
      byUnit.set(unit, [...(byUnit.get(unit) ?? []), { key: o.key, label: o.label, unit: o.unit, slot }])
    })
    return [...byUnit.values()]
  }, [spec, plot])
  const plotted = groups.flat()
  const others = spec.inputs.filter((i) => i.key !== plot.x)
  const xLabel = x ? `${x.label}${x.unit ? ` (${x.unit})` : ''}` : plot.x
  const tableRows = points.filter(
    (_, i) =>
      i % Math.max(1, Math.round((points.length - 1) / (TABLE_ROWS - 1))) === 0 || i === points.length - 1,
  )

  return (
    <div className="flex flex-col gap-5 p-5">
      {(example || changed) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {example && (
            <span className="text-sm [overflow-wrap:anywhere]">
              <strong>{t('widget.example')}:</strong> {example.title}
            </span>
          )}
          {changed && (
            <Button size="sm" variant="ghost" onClick={() => setValues(opening)}>
              {t(example ? 'calc.resetExample' : 'calc.reset')}
            </Button>
          )}
        </div>
      )}
      {others.length > 0 && (
        <div className="flex flex-wrap gap-3" aria-label={t('widget.otherInputs')}>
          {others.map((inp) => (
            <label key={inp.key} className="flex min-w-36 flex-1 flex-col gap-1 text-[13px] font-semibold">
              {inp.label}
              <span className="flex items-center overflow-hidden rounded-[10px] border border-line-strong bg-surface focus-within:outline-2 focus-within:outline-accent">
                <input
                  type="number"
                  step={inp.step ?? 'any'}
                  value={Number.isFinite(values[inp.key]) ? values[inp.key] : ''}
                  onChange={(e) => setValues((v) => ({ ...v, [inp.key]: Number.parseFloat(e.target.value) }))}
                  className="h-10 min-w-0 flex-1 border-0 bg-transparent px-3 font-mono text-[15px] font-normal outline-none"
                />
                {inp.unit && (
                  <span className="px-3 font-mono text-xs font-normal text-muted">{inp.unit}</span>
                )}
              </span>
            </label>
          ))}
        </div>
      )}
      {groups.map((series) => (
        <PlotChart
          key={series.map((s) => s.key).join()}
          points={points}
          series={series}
          xLabel={xLabel}
          title={t('widget.plotAgainst', {
            outputs: series.map((s) => s.label).join(', '),
            input: x?.label ?? plot.x,
          })}
        />
      ))}
      <div className="flex flex-wrap gap-2">
        {!predicting && (
          <Button size="sm" variant="ghost" onClick={() => setPredicting(true)}>
            {t('calc.predict.title')}
          </Button>
        )}
        <Button size="sm" variant="ghost" aria-expanded={table} onClick={() => setTable((v) => !v)}>
          {table ? t('widget.hideTable') : t('widget.showTable')}
        </Button>
      </div>
      {predicting && (
        <PredictChange
          spec={spec}
          inputs={values}
          initial={{ input: plot.x, output: plot.y[0] }}
          onClose={() => setPredicting(false)}
        />
      )}
      {table && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-right font-mono text-[13px]">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-2 py-1.5 font-sans font-semibold">{xLabel}</th>
                {plotted.map((s) => (
                  <th key={s.key} className="px-2 py-1.5 font-sans font-semibold">
                    {s.label}
                    {s.unit ? ` (${s.unit})` : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableRows.map((p) => (
                <tr key={p.x} className="border-b border-line-soft">
                  <td className="px-2 py-1">{formatValue(p.x, 3)}</td>
                  {plotted.map((s) => {
                    const v = p.y[s.key]
                    return (
                      <td key={s.key} className="px-2 py-1">
                        {v == null ? '–' : formatValue(v, 3)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/**
 * A calculator or plot block (diagrams are drawn by WidgetBlock without the calculator engine). Editors can
 * change its settings or pull in the library version of its calculator.
 */
export default function CalculatorWidgetBlock({
  attrs,
  editable,
  onChange,
  onDelete,
}: {
  attrs: Record<string, unknown>
  editable: boolean
  onChange: (attrs: WidgetAttrs) => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const parsed = useMemo(() => widgetAttrsSchema.safeParse(attrs), [attrs])
  const widget = parsed.success ? parsed.data : null

  // Only calculator and plot blocks come here (diagrams have their own blocks).
  const calc = widget && 'spec' in widget ? widget : null
  const sourceCalculatorId = calc?.sourceCalculatorId ?? null
  const title = calc?.spec.name ?? t('widget.calculator')

  const updateFromLibrary = async () => {
    if (!calc || !sourceCalculatorId) return
    try {
      const latest = await api.calculators.get(sourceCalculatorId)
      const next = widgetAttrsSchema.safeParse({
        ...widget,
        spec: latest.spec,
        // An input the library version no longer has takes its example value with it.
        example: fitExample(latest.spec, calc.example),
      })
      if (!next.success) throw new Error(issuesText(next.error))
      onChange(next.data)
      setStatus({ ok: true, text: t('widget.updated') })
    } catch (e) {
      setStatus({ ok: false, text: t('widget.updateFailed', { error: (e as Error).message }) })
    }
  }

  return (
    <WidgetFrame
      title={title}
      editable={editable}
      onDelete={onDelete}
      status={status}
      actions={
        <>
          {sourceCalculatorId && (
            <Button size="sm" variant="ghost" onClick={updateFromLibrary}>
              {t('widget.updateFromLibrary')}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            {t('widget.settings')}
          </Button>
        </>
      }
    >
      {!widget && (
        <div className="p-5">
          <ErrorNote
            error={t('widget.invalid', {
              error: parsed.error && issuesText(parsed.error),
            })}
          />
        </div>
      )}
      {widget?.kind === 'calculator' && (
        <div className="p-5">
          <CalculatorRunner
            spec={widget.spec}
            calculatorId={sourceCalculatorId}
            example={widget.example}
            compact
          />
        </div>
      )}
      {widget?.kind === 'plot' && (
        <PlotWidget spec={widget.spec} plot={widget.plot} example={widget.example} />
      )}
      {editing && (
        <WidgetDialog
          initial={widget ?? undefined}
          onClose={() => setEditing(false)}
          onSubmit={(next) => {
            onChange(next)
            setEditing(false)
            setStatus(null)
          }}
        />
      )}
    </WidgetFrame>
  )
}
