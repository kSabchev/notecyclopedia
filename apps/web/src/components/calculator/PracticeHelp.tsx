import {
  type AnswerCheck,
  type CalculationStep,
  type CalculatorOutput,
  type CalculatorSpec,
  stepNeeds,
} from '@nc/calc'
import { formatValue } from '@nc/format'
import { useTranslation } from 'react-i18next'

/** The mark of a checked answer, and why it is wrong when the calculator can tell. Never gives the answer. */
export function PracticeFeedback({
  check,
  output,
  spec,
}: { check: AnswerCheck; output: CalculatorOutput; spec: CalculatorSpec }) {
  const { t } = useTranslation()
  const unit = output.unit
  if (check.status === 'unreadable')
    return (
      <span className="text-danger">
        {check.reason === 'number'
          ? t('calc.practice.unreadable')
          : unit
            ? t('calc.practice.unitUnknown', { unit })
            : t('calc.practice.unitNone')}
      </span>
    )
  if (check.status === 'right')
    return (
      <>
        <span className="font-semibold text-accent">✓ {t('calc.practice.correct')}</span>
        {check.rounded && <p className="m-0 mt-1 text-muted">{t('calc.practice.rounded')}</p>}
      </>
    )
  const from = spec.outputs.find((o) => o.key === check.from)?.label
  const why =
    check.reason === 'dimension'
      ? t('calc.practice.unitWrong', { unit })
      : check.reason === 'carried'
        ? t('calc.practice.carried', { step: from })
        : check.reason === 'rounding'
          ? t('calc.practice.rounding')
          : check.hint
  return (
    <>
      <span className="font-semibold text-danger">✗ {t('calc.practice.wrong')}</span>
      {why && (
        <p className="m-0 mt-1 rounded-lg bg-accent-soft p-3 [overflow-wrap:anywhere]">
          {check.hint && <strong>{t('calc.tryAgain')} </strong>}
          {why}
        </p>
      )}
    </>
  )
}

/** Help with one step, more at each level: why and what it needs, its formula, then the step worked out. */
export function StepHints({
  spec,
  step,
  level,
}: { spec: CalculatorSpec; step: CalculationStep; level: number }) {
  const { t } = useTranslation()
  const needs = stepNeeds(spec, step.key)
  const precision = spec.outputs.find((o) => o.key === step.key)?.precision ?? 3
  return (
    <div
      role="status"
      className="flex w-full min-w-0 flex-col gap-2 rounded-lg border border-line-soft bg-surface p-3 text-sm [overflow-wrap:anywhere]"
    >
      {step.explanation && <p className="m-0">{step.explanation}</p>}
      {needs.length > 0 && (
        <div>
          <p className="m-0 text-muted">{t('calc.practice.needs')}</p>
          <ul className="m-0 flex list-none! flex-col gap-0.5 p-0!">
            {needs.map((need) => (
              <li key={need.key}>
                {need.label} (<span className="font-mono text-[13px]">{need.key}</span>)
                {need.value !== undefined && (
                  <span className="font-mono text-[13px]">
                    {' '}
                    = {formatValue(need.value, 6)}
                    {need.unit ? ` ${need.unit}` : ''}
                  </span>
                )}
                {need.kind === 'step' && <span className="text-muted"> · {t('calc.practice.fromStep')}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {level >= 2 && <span className="font-mono text-[13px]">{step.formula}</span>}
      {level >= 3 && step.substituted !== null && step.value !== null && (
        <>
          <span className="font-mono text-[13px]">= {step.substituted}</span>
          <span className="font-mono text-[13px] font-semibold">
            = {formatValue(step.value, precision)}
            {step.unit ? ` ${step.unit}` : ''}
          </span>
        </>
      )}
    </div>
  )
}
