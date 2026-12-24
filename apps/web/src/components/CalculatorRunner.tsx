import { type CalculatorSpec, evaluateCalculator } from '@nc/calc'
import { formatValue } from '@nc/format'
import { type WidgetExample, openingInputs } from '@nc/shared'
import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalculationSteps } from './calculator/CalculationSteps'
import { GivenValues } from './calculator/GivenValues'
import { PracticeProblem } from './calculator/PracticeProblem'
import { PredictChange } from './calculator/PredictChange'
import { Button, Eyebrow } from './ui'

const asText = (values: Record<string, number>) =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)]))

/**
 * Live calculator UI for any spec. The full view also shows the theory and a step-by-step solution. Both offer a
 * practice problem: the same calculation with new numbers, and a change to predict. With an `example` it opens with
 * the example's values, and *Reset* goes back to them.
 */
export function CalculatorRunner({
  spec,
  compact = false,
  calculatorId,
  example,
}: {
  spec: CalculatorSpec
  compact?: boolean
  /** Your saved calculator this runs, so practice problems count in your progress. */
  calculatorId?: string | null
  example?: WidgetExample | null
}) {
  const { t } = useTranslation()
  const runnerId = useId()
  const [showSteps, setShowSteps] = useState(false)
  const [practicing, setPracticing] = useState(false)
  const [predicting, setPredicting] = useState(false)
  const opening = useMemo(() => asText(openingInputs(spec, example)), [spec, example])
  const [values, setValues] = useState<Record<string, string>>(opening)
  useEffect(() => setValues(opening), [opening])
  const changed = spec.inputs.some((i) => values[i.key] !== opening[i.key])

  const numbers = useMemo(
    () => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number.parseFloat(v)])),
    [values],
  )
  const result = useMemo(() => evaluateCalculator(spec, numbers), [spec, numbers])
  const theory = (spec.theory ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)

  const reset = (example || changed) && (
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
  )
  const runner = (
    <div className={`flex flex-wrap ${compact ? 'gap-5' : ''}`}>
      <div
        className={`flex flex-col gap-4 ${compact ? 'flex-[2_1_320px] flex-row flex-wrap' : 'flex-[1_1_240px] border-line-soft p-6 sm:border-r'}`}
      >
        {!compact && <Eyebrow>{t('calc.inputs')}</Eyebrow>}
        {spec.inputs.map((inp) => {
          const id = `${runnerId}-${inp.key}`
          const value = numbers[inp.key] ?? Number.NaN
          const unit = inp.unit ? `\u00a0${inp.unit}` : ''
          // Practice limits need not be hard limits on an exploratory calculation.
          let warning = ''
          if (inp.min !== undefined && value < inp.min)
            warning = t('calc.belowMinimum', { limit: inp.min + unit })
          else if (inp.max !== undefined && value > inp.max)
            warning = t('calc.aboveMaximum', { limit: inp.max + unit })
          return (
            <div key={inp.key} className={`flex flex-col gap-1.5 ${compact ? 'min-w-40 flex-1' : ''}`}>
              <label htmlFor={id} className="text-sm font-semibold">
                {inp.label}
              </label>
              <div className="flex items-center overflow-hidden rounded-[10px] border border-line-strong bg-surface focus-within:outline-2 focus-within:outline-accent">
                <input
                  id={id}
                  aria-describedby={warning ? `${id}-range` : undefined}
                  type="number"
                  step={inp.step ?? 'any'}
                  min={inp.min}
                  max={inp.max}
                  value={values[inp.key] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [inp.key]: e.target.value }))}
                  className="h-11 min-w-0 flex-1 border-0 px-3 font-mono text-base outline-none"
                />
                {inp.unit && <span className="px-3 font-mono text-[13px] text-muted">{inp.unit}</span>}
              </div>
              {warning && (
                <p
                  id={`${id}-range`}
                  role="status"
                  className="m-0 max-w-xs text-sm text-danger [overflow-wrap:anywhere]"
                >
                  {warning}
                </p>
              )}
            </div>
          )
        })}
      </div>
      <div className={`flex flex-col gap-4 ${compact ? 'flex-[1_1_240px]' : 'flex-[2_1_320px] p-6'}`}>
        {!compact && <Eyebrow>{t('calc.results')}</Eyebrow>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3" aria-live="polite">
          {spec.outputs.map((out, i) => (
            <div
              key={out.key}
              className={`flex flex-col gap-1 rounded-[10px] p-3.5 ${i === spec.outputs.length - 1 ? 'bg-accent-soft' : 'bg-bg'}`}
            >
              <span
                className={`text-[13px] font-semibold ${i === spec.outputs.length - 1 ? 'text-accent-hover' : 'text-muted'}`}
              >
                {out.label}
              </span>
              <span className="font-mono text-2xl font-medium">
                {result.ok ? formatValue(result.values[out.key] ?? Number.NaN, out.precision ?? 3) : '–'}
                {out.unit && <span className="text-sm"> {out.unit}</span>}
              </span>
            </div>
          ))}
        </div>
        {!result.ok && <p className="m-0 text-sm text-danger">{result.error}</p>}
      </div>
    </div>
  )
  const solution = result.ok ? (
    <CalculationSteps guided spec={spec} inputs={numbers} />
  ) : (
    <p role="status" className="m-0 text-sm text-danger">
      {t('calc.invalidSteps')} {result.error}
    </p>
  )
  const practice = practicing ? (
    <PracticeProblem spec={spec} calculatorId={calculatorId} onClose={() => setPracticing(false)} />
  ) : predicting ? (
    <PredictChange spec={spec} inputs={numbers} onClose={() => setPredicting(false)} />
  ) : (
    <div className="flex flex-wrap gap-2">
      {compact && (
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={showSteps}
          aria-controls={`${runnerId}-steps`}
          onClick={() => setShowSteps(!showSteps)}
        >
          {t(showSteps ? 'calc.hideSteps' : 'calc.showSteps')}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={() => setPracticing(true)}>
        {t('calc.practice.button')}
      </Button>
      <Button size="sm" variant="ghost" disabled={!result.ok} onClick={() => setPredicting(true)}>
        {t('calc.predict.title')}
      </Button>
    </div>
  )
  if (compact)
    return (
      <div className="flex flex-col gap-4">
        {reset}
        {runner}
        {practice}
        <section
          id={`${runnerId}-steps`}
          aria-label={t('calc.steps')}
          hidden={!showSteps || practicing}
          className="min-w-0 [overflow-wrap:anywhere]"
        >
          {showSteps && solution}
        </section>
      </div>
    )

  return (
    <div className="flex flex-col">
      {runner}
      {reset && <div className="px-6 pb-4">{reset}</div>}
      <div className="border-t border-line-soft px-6 py-4">{practice}</div>
      {theory.length > 0 && (
        <section
          aria-labelledby="calc-theory"
          className="flex flex-col gap-2 border-t border-line-soft px-6 py-5"
        >
          <h3 id="calc-theory" className="m-0 text-base font-bold">
            {t('calc.theory')}
          </h3>
          {theory.map((paragraph) => (
            <p
              key={paragraph}
              className="m-0 max-w-[70ch] whitespace-pre-line font-serif text-[16px] leading-relaxed"
            >
              {paragraph}
            </p>
          ))}
        </section>
      )}
      <section
        aria-labelledby="calc-steps"
        className="flex flex-col gap-3 border-t border-line-soft px-6 py-5"
      >
        <h3 id="calc-steps" className="m-0 text-base font-bold">
          {t(practicing ? 'calc.calculatorSteps' : 'calc.steps')}
        </h3>
        {practicing && <GivenValues spec={spec} inputs={numbers} label={t('calc.inputs')} />}
        {solution}
      </section>
    </div>
  )
}
