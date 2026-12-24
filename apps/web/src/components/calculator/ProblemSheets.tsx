import type { CalculatorSpec, ProblemSetVariant } from '@nc/calc'
import { formatValue } from '@nc/format'
import { useTranslation } from 'react-i18next'
import { CalculationSteps } from './CalculationSteps'
import { GivenValues } from './GivenValues'

/**
 * A problem set as sheets, one per variant (a printed page each): the problems with blanks for the answers, or the
 * answer key with the exact answers and, if asked, the steps.
 */
export function ProblemSheets({
  title,
  setCode,
  specs,
  variants,
  view,
  steps,
}: {
  title: string
  setCode: number
  specs: CalculatorSpec[]
  variants: ProblemSetVariant[]
  view: 'sheets' | 'key'
  /** Show the step-by-step solution in the key. */
  steps: boolean
}) {
  const { t } = useTranslation()
  const heading = title.trim() || t('sets.untitled')
  return (
    <div className="flex flex-col gap-6 print:gap-0">
      {variants.map((variant, v) => (
        <article
          // biome-ignore lint/suspicious/noArrayIndexKey: a set's variants never reorder, and two students may share a name
          key={v}
          aria-label={`${heading}: ${variant.label}`}
          className="print-sheet flex flex-col gap-5 rounded-[12px] border border-line bg-surface p-6 print:rounded-none print:border-0 print:p-0"
        >
          <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line pb-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="m-0 text-xl font-bold">{heading}</h2>
              <p className="m-0 text-sm text-muted">
                {view === 'key' ? t('sets.keyOf', { variant: variant.label }) : variant.label} ·{' '}
                {t('sets.codeShort', { code: setCode })}
              </p>
            </div>
            {view === 'sheets' && (
              <span className="text-sm">{t('sets.nameLine')} ________________________</span>
            )}
          </header>
          <ol className="m-0 flex list-none! flex-col gap-6 p-0!">
            {specs.map((spec, i) => {
              const problem = variant.problems[i]
              return (
                <li key={`${i}-${spec.name}`} className="print-keep flex flex-col gap-2">
                  <h3 className="m-0 text-base font-bold">
                    {i + 1}. {spec.name}
                  </h3>
                  {!problem ? (
                    <p className="m-0 text-sm text-danger">{t('calc.practice.none')}</p>
                  ) : (
                    <>
                      <span className="text-sm font-semibold text-muted">{t('calc.practice.given')}</span>
                      <GivenValues spec={spec} inputs={problem.inputs} label={t('calc.practice.given')} />
                      <span className="text-sm font-semibold text-muted">
                        {view === 'key' ? t('sets.answers') : t('calc.practice.find')}
                      </span>
                      <ul className="m-0 flex list-none! flex-col gap-1.5 p-0!">
                        {spec.outputs.map((output) => (
                          <li key={output.key} className="flex flex-wrap items-baseline gap-x-2">
                            <span>{output.label}:</span>
                            {view === 'key' ? (
                              <span className="font-mono font-semibold">
                                {formatValue(problem.values[output.key] ?? Number.NaN, output.precision ?? 3)}
                                {output.unit ? ` ${output.unit}` : ''}
                              </span>
                            ) : (
                              <span className="flex items-baseline gap-1.5">
                                <span aria-hidden className="inline-block w-36 border-b border-ink" />
                                {output.unit && <span className="font-mono text-sm">{output.unit}</span>}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                      {view === 'key' && steps && (
                        <div className="flex flex-col gap-2 pt-1">
                          <span className="text-sm font-semibold text-muted">{t('calc.steps')}</span>
                          <CalculationSteps spec={spec} inputs={problem.inputs} />
                        </div>
                      )}
                    </>
                  )}
                </li>
              )
            })}
          </ol>
        </article>
      ))}
    </div>
  )
}
