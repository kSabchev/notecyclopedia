import {
  type CalculatorSpec,
  type Direction,
  evaluateCalculator,
  predictChange,
  predictFactors,
  predictRange,
} from '@nc/calc'
import { formatValue } from '@nc/format'
import { isConstantInput, samplePlot } from '@nc/shared'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, inputCls } from '../ui'
import { PlotChart } from '../widgets/PlotChart'

const DIRECTIONS: Direction[] = ['up', 'down', 'same']
const factorLabel = { 2: 'double', 0.5: 'half', 1.1: 'more', 0.9: 'less' } as const

/**
 * Predict, then compare (no AI): the student says what happens to a result when one input changes, then sees the
 * computed values, the formula and its explanation beside the plot, and varies that input to follow the line. It
 * starts from the values in the calculator and never changes them.
 */
export function PredictChange({
  spec,
  inputs,
  initial,
  onClose,
}: {
  spec: CalculatorSpec
  inputs: Record<string, number>
  /** The input and result to ask about first, e.g. the ones a plot shows. */
  initial?: { input?: string; output?: string }
  onClose: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const variable = spec.inputs.filter((i) => !isConstantInput(i))
  const choices = variable.length ? variable : spec.inputs
  const [inputKey, setInputKey] = useState(initial?.input ?? choices[0]?.key ?? '')
  const [outputKey, setOutputKey] = useState(initial?.output ?? spec.outputs[0]?.key ?? '')
  const [wanted, setWanted] = useState<number | null>(null)
  const [guess, setGuess] = useState<Direction | null>(null)
  // The value the student moved the input to after comparing; null before, and until it is moved.
  const [compared, setCompared] = useState(false)
  const [moved, setMoved] = useState<number | null>(null)

  const input = spec.inputs.find((i) => i.key === inputKey)
  const output = spec.outputs.find((o) => o.key === outputKey)
  const factors = useMemo(
    () => predictFactors(spec, inputs, inputKey, outputKey),
    [spec, inputs, inputKey, outputKey],
  )
  const factor = wanted !== null && factors.includes(wanted) ? wanted : factors[0]
  const change = useMemo(
    () => (factor === undefined ? null : predictChange(spec, inputs, inputKey, outputKey, factor)),
    [spec, inputs, inputKey, outputKey, factor],
  )
  const range = useMemo(() => input && change && predictRange(input, change), [input, change])
  const points = useMemo(
    () =>
      compared && range
        ? samplePlot(spec, { x: inputKey, y: [outputKey], from: range.from, to: range.to }, inputs)
        : [],
    [compared, range, spec, inputKey, outputKey, inputs],
  )
  const again = () => {
    setGuess(null)
    setCompared(false)
    setMoved(null)
  }
  const choose = (set: () => void) => {
    set()
    again()
  }
  if (!input || !output) return null

  const unit = (u?: string) => (u ? ` ${u}` : '')
  const show = (value: number) => `${formatValue(value, output.precision ?? 3)}${unit(output.unit)}`
  const given = (value: number) => `${formatValue(value, 6)}${unit(input.unit)}`
  const now = moved ?? change?.to
  const live = now === undefined ? null : evaluateCalculator(spec, { ...inputs, [inputKey]: now })
  const liveValue = live?.ok ? (live.values[outputKey] ?? null) : null
  const select = `${inputCls} min-h-10 min-w-0 max-w-full py-1 text-sm`
  const field = 'flex min-w-36 flex-1 flex-col gap-1 text-[13px] font-semibold text-muted'

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-[12px] border border-line bg-bg p-5 font-sans text-[15px] leading-normal"
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-[1_1_14rem] flex-col gap-1">
          <h3 id={`${id}-title`} className="m-0! text-base font-bold">
            {t('calc.predict.title')}
          </h3>
          <p className="m-0! text-sm text-muted">{t('calc.predict.intro')}</p>
        </div>
        <Button size="sm" variant="ghost" onClick={onClose}>
          {t('calc.practice.close')}
        </Button>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className={field}>
          {t('calc.predict.input')}
          <select
            className={select}
            value={inputKey}
            onChange={(e) => choose(() => setInputKey(e.target.value))}
          >
            {choices.map((i) => (
              <option key={i.key} value={i.key}>
                {i.label}
              </option>
            ))}
          </select>
        </label>
        <label className={field}>
          {t('calc.predict.change')}
          <select
            className={select}
            value={factor ?? ''}
            disabled={!factors.length}
            onChange={(e) => choose(() => setWanted(Number(e.target.value)))}
          >
            {factors.map((f) => (
              <option key={f} value={f}>
                {t(`calc.predict.factor.${factorLabel[f as keyof typeof factorLabel]}`)}
              </option>
            ))}
          </select>
        </label>
        <label className={field}>
          {t('calc.predict.output')}
          <select
            className={select}
            value={outputKey}
            onChange={(e) => choose(() => setOutputKey(e.target.value))}
          >
            {spec.outputs.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!change ? (
        <p role="status" className="m-0! text-sm text-muted">
          {t('calc.predict.none')}
        </p>
      ) : (
        <>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1 p-0 font-semibold [overflow-wrap:anywhere]">
              {t('calc.predict.question', {
                input: input.label,
                from: given(change.from),
                to: given(change.to),
                output: output.label,
              })}
            </legend>
            <div className="flex flex-wrap gap-2">
              {DIRECTIONS.map((d) => (
                <label
                  key={d}
                  className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-semibold ${guess === d ? 'border-accent bg-accent-soft text-accent' : 'border-line-strong bg-surface'}`}
                >
                  <input
                    type="radio"
                    name={`${id}-guess`}
                    className="accent-accent"
                    checked={guess === d}
                    disabled={compared}
                    onChange={() => setGuess(d)}
                  />
                  {t(`calc.predict.direction.${d}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            {compared ? (
              <Button size="sm" onClick={again}>
                {t('calc.predict.again')}
              </Button>
            ) : (
              <Button size="sm" variant="primary" disabled={!guess} onClick={() => setCompared(true)}>
                {t('calc.predict.compare')}
              </Button>
            )}
          </div>
          <div role="status" className={compared ? 'flex flex-col gap-1' : undefined}>
            {compared && (
              <>
                <p
                  className={`m-0! font-semibold ${guess === change.direction ? 'text-accent' : 'text-danger'}`}
                >
                  {guess === change.direction
                    ? `✓ ${t('calc.predict.right')}`
                    : `✗ ${t('calc.predict.wrong', { direction: t(`calc.predict.direction.${change.direction}`) })}`}
                </p>
                <p className="m-0! [overflow-wrap:anywhere]">
                  {output.label}:{' '}
                  <span className="font-mono font-semibold">
                    {show(change.before)} → {show(change.after)}
                  </span>
                  {change.ratio !== null && change.direction !== 'same' && (
                    <span className="text-muted">
                      {' '}
                      {t('calc.predict.ratio', { ratio: Number(change.ratio.toPrecision(3)) })}
                    </span>
                  )}
                </p>
              </>
            )}
          </div>
          {compared && range && (
            <>
              <div className="flex flex-col gap-1 rounded-lg border border-line-soft bg-surface p-3 text-sm [overflow-wrap:anywhere]">
                <span className="font-mono text-[13px]">
                  {output.key} = {output.expr}
                </span>
                {output.explanation && <span>{output.explanation}</span>}
              </div>
              <PlotChart
                points={points}
                series={[
                  {
                    key: output.key,
                    label: output.label,
                    unit: output.unit,
                    slot: spec.outputs.indexOf(output),
                  },
                ]}
                xLabel={`${input.label}${input.unit ? ` (${input.unit})` : ''}`}
                title={t('widget.plotAgainst', {
                  outputs: `${output.label}${output.unit ? ` (${output.unit})` : ''}`,
                  input: input.label,
                })}
                marks={[
                  { x: change.from, label: t('calc.predict.before'), y: { [outputKey]: change.before } },
                  ...(now === undefined || now === change.from
                    ? []
                    : [
                        {
                          x: now,
                          label: moved === null ? t('calc.predict.after') : t('calc.predict.now'),
                          y: { [outputKey]: liveValue },
                        },
                      ]),
                ]}
              />
              <label className="flex flex-col gap-1 text-sm font-semibold">
                {t('calc.predict.vary', { input: input.label })}
                <input
                  type="range"
                  className="w-full accent-accent"
                  min={range.from}
                  max={range.to}
                  step={(range.to - range.from) / 200}
                  value={now}
                  aria-valuetext={
                    now === undefined
                      ? undefined
                      : `${given(now)}: ${liveValue === null ? '–' : show(liveValue)}`
                  }
                  onChange={(e) => setMoved(Number(e.target.value))}
                />
              </label>
              {now !== undefined && (
                <p className="m-0! font-mono text-sm [overflow-wrap:anywhere]">
                  {input.label} = {given(now)} → {output.label} = {liveValue === null ? '–' : show(liveValue)}
                </p>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
