import { type CalculatorSpec, calculationSteps } from '@nc/calc'
import { formatValue } from '@nc/format'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../ui'

/** The step-by-step solution of a calculator for the given inputs: each formula, with the values, and the result. */
export function CalculationSteps({
  spec,
  inputs,
  guided = false,
}: { spec: CalculatorSpec; inputs: Record<string, number>; guided?: boolean }) {
  const { t } = useTranslation()
  const steps = useMemo(() => calculationSteps(spec, inputs), [spec, inputs])
  const [index, setIndex] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const interactive = guided && steps.length > 1
  const current = Math.min(index, steps.length - 1)
  const visible = interactive && !showAll ? steps.slice(current, current + 1) : steps
  return (
    <>
      {interactive && (
        <div className="flex flex-wrap items-center gap-2">
          {!showAll && (
            <>
              <span role="status" className="w-full text-sm font-semibold text-muted">
                {t('calc.stepProgress', { position: current + 1, total: steps.length })}
              </span>
              <Button disabled={current === 0} onClick={() => setIndex(current - 1)}>
                {t('calc.previousStep')}
              </Button>
              <Button
                variant="primary"
                disabled={current === steps.length - 1}
                onClick={() => setIndex(current + 1)}
              >
                {t('calc.nextStep')}
              </Button>
            </>
          )}
          <Button variant="ghost" onClick={() => setShowAll(!showAll)}>
            {t(showAll ? 'calc.oneStep' : 'calc.allSteps')}
          </Button>
        </div>
      )}
      <ol
        className="m-0 flex flex-col gap-4 pl-0 [overflow-wrap:anywhere]"
        aria-live={interactive ? 'polite' : undefined}
      >
        {visible.map((step) => (
          <li key={step.key} className="flex flex-col gap-1">
            <span className="font-semibold">{step.label}</span>
            {step.explanation && <span className="text-sm text-muted">{step.explanation}</span>}
            <span className="font-mono text-[13px] [overflow-wrap:anywhere]">{step.formula}</span>
            {step.substituted !== null ? (
              <span className="font-mono text-[13px] [overflow-wrap:anywhere]">= {step.substituted}</span>
            ) : (
              <span className="text-sm text-muted">{t('calc.stepUnavailable')}</span>
            )}
            {step.value !== null && (
              <span className="font-mono text-[13px] font-semibold">
                = {formatValue(step.value, spec.outputs.find((o) => o.key === step.key)?.precision ?? 3)}
                {step.unit ? ` ${step.unit}` : ''}
              </span>
            )}
          </li>
        ))}
      </ol>
      {steps.length > 1 && <p className="m-0 text-sm text-muted">{t('calc.rounding')}</p>}
    </>
  )
}
