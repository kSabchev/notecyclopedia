import {
  type AnswerCheck,
  type CalculatorSpec,
  calculationSteps,
  checkAnswers,
  newPracticeSeed,
  nextPracticeSeed,
  practiceOutcome,
  practiceProblem,
} from '@nc/calc'
import { formatValue } from '@nc/format'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { invalidatePractice } from '../../lib/queryKeys'
import { Button } from '../ui'
import { CalculationSteps } from './CalculationSteps'
import { GivenValues } from './GivenValues'
import { PracticeFeedback, StepHints } from './PracticeHelp'

/**
 * A problem like the calculator's, with new numbers (no AI): the given values, a box for each step's answer, hints a
 * step at a time, a check that marks answers right or wrong without giving them away, and the full solution on
 * request. With the id of one of your calculators tagged with a course, each problem counts once in your progress:
 * wrong at the first wrong step, right when every step is (see `practiceOutcome`), nothing after the solution was
 * shown.
 */
export function PracticeProblem({
  spec,
  calculatorId,
  onClose,
}: { spec: CalculatorSpec; calculatorId?: string | null; onClose: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [seed, setSeed] = useState(newPracticeSeed)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  // The marks of the last check; editing an answer clears its mark.
  const [checks, setChecks] = useState<Record<string, AnswerCheck>>({})
  // How much help each step shows: 0 none, 1 what it needs, 2 its formula, 3 the step worked out.
  const [hints, setHints] = useState<Record<string, number>>({})
  const [hinted, setHinted] = useState(false)
  const [shown, setShown] = useState<Record<string, boolean>>({})
  const title = useRef<HTMLHeadingElement>(null)
  const [revealed, setRevealed] = useState(false)
  const problem = useMemo(() => practiceProblem(spec, seed), [spec, seed])
  const qc = useQueryClient()
  const [counted, setCounted] = useState(false)
  const record = useMutation({
    mutationFn: (correct: boolean) => api.study.practiceResult(calculatorId as string, correct),
    onSuccess: (r) => r.recorded && invalidatePractice(qc),
    // Not kept (someone else's calculator on a shared page, or offline): practising goes on as before.
    onError: () => {},
  })

  const next = () => {
    setSeed(nextPracticeSeed(spec, problem))
    setAnswers({})
    setChecks({})
    setHints({})
    setHinted(false)
    setShown({})
    setRevealed(false)
    setCounted(false)
    record.reset()
  }
  const steps = useMemo(() => (problem ? calculationSteps(spec, problem.inputs) : []), [spec, problem])
  const answered = spec.outputs.some((o) => answers[o.key]?.trim())
  const marks = Object.values(checks)
  const right = marks.filter((c) => c.status === 'right').length
  const knownMistake = marks.some((c) => c.status === 'wrong' && c.hint)

  const edit = (key: string, text: string) => {
    setAnswers((all) => ({ ...all, [key]: text }))
    // A mark explained by an earlier answer may no longer hold once an answer changes.
    setChecks((all) =>
      Object.fromEntries(
        Object.entries(all).filter(
          ([k, c]) =>
            k !== key && !(c.status === 'wrong' && (c.reason === 'carried' || c.reason === 'rounding')),
        ),
      ),
    )
  }
  const check = () => {
    if (!problem) return
    const result = checkAnswers(spec, problem, answers)
    setChecks(result)
    if (counted) return
    const outcome = practiceOutcome(spec, result, { hinted, shown })
    if (outcome === null) return
    setCounted(true)
    if (calculatorId) record.mutate(outcome)
  }
  const help = (key: string) => {
    const level = ((hints[key] ?? 0) + 1) % 4
    setHints((all) => ({ ...all, [key]: level }))
    if (level > 0) setHinted(true)
    if (level === 3) setShown((all) => ({ ...all, [key]: true }))
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      // Inside a page the reading styles (serif, list indents) would apply; the panel keeps the calculator's look.
      className="flex flex-col gap-4 rounded-[12px] border border-line bg-bg p-5 font-sans text-[15px] leading-normal"
    >
      {/* The buttons wrap under the title rather than squeezing it in a narrow panel. */}
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-[1_1_14rem] flex-col gap-1">
          <h3 id={`${id}-title`} ref={title} tabIndex={-1} className="m-0! text-base font-bold">
            {t('calc.practice.title')}
          </h3>
          <p className="m-0 text-sm text-muted">{t('calc.practice.intro')}</p>
        </div>
        <Button size="sm" variant="secondary" onClick={next}>
          {t('calc.practice.next')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          {t('calc.practice.close')}
        </Button>
      </div>

      {!problem ? (
        <p className="m-0 text-sm text-danger">{t('calc.practice.none')}</p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <h4 className="m-0 text-sm font-bold">{t('calc.practice.given')}</h4>
            <GivenValues spec={spec} inputs={problem.inputs} label={t('calc.practice.given')} />
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="m-0 text-sm font-bold">{t('calc.practice.find')}</h4>
            <ul className="m-0 flex list-none! flex-col gap-4 p-0!">
              {spec.outputs.map((output, i) => {
                const inputId = `${id}-${output.key}`
                const mark = checks[output.key]
                const step = steps[i]
                const level = hints[output.key] ?? 0
                return (
                  <li key={output.key} className="flex flex-col items-start gap-1">
                    {/* The label and its help share a line at every width, so the button stays put as its text changes. */}
                    <div className="flex w-full items-center justify-between gap-3">
                      <label
                        id={`${inputId}-label`}
                        htmlFor={inputId}
                        className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]"
                      >
                        {output.label}
                      </label>
                      {/* Described by the step's label rather than named after it, so the field keeps that name. */}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="shrink-0"
                        aria-describedby={`${inputId}-label`}
                        aria-expanded={level > 0}
                        onClick={() => help(output.key)}
                      >
                        {t(`calc.practice.help${level as 0 | 1 | 2 | 3}`)}
                      </Button>
                    </div>
                    <div className="flex max-w-full items-center overflow-hidden rounded-[10px] border border-line-strong bg-surface focus-within:outline-2 focus-within:outline-accent">
                      <input
                        id={inputId}
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder={t('calc.practice.answer')}
                        aria-describedby={mark ? `${inputId}-mark` : undefined}
                        value={answers[output.key] ?? ''}
                        onChange={(e) => edit(output.key, e.target.value)}
                        className="h-10 w-44 min-w-0 border-0 px-3 font-mono text-base outline-none"
                      />
                      {output.unit && (
                        <span className="px-3 font-mono text-[13px] text-muted">{output.unit}</span>
                      )}
                    </div>
                    <div id={`${inputId}-mark`} className="w-full text-sm" aria-live="polite">
                      {mark && <PracticeFeedback check={mark} output={output} spec={spec} />}
                    </div>
                    {level > 0 && step && <StepHints spec={spec} step={step} level={level} />}
                    {revealed && (
                      <span className="font-mono text-[13px] text-muted">
                        {t('calc.practice.exact', {
                          value: `${formatValue(problem.values[output.key] ?? Number.NaN, output.precision ?? 3)}${output.unit ? ` ${output.unit}` : ''}`,
                        })}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="primary" disabled={!answered} onClick={check}>
              {t('calc.practice.check')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setRevealed((r) => !r)
                setCounted(true)
              }}
            >
              {revealed ? t('calc.practice.hide') : t('calc.practice.reveal')}
            </Button>
            {marks.length > 0 && (
              <span className="text-sm text-muted" aria-live="polite">
                {t('calc.practice.score', { right, total: marks.length })}
              </span>
            )}
            {record.data?.recorded && (
              <span className="text-sm text-muted">{t('calc.practice.counted')}</span>
            )}
          </div>

          {revealed && (
            <div className="flex flex-col gap-3 border-t border-line-soft pt-4">
              <h4 className="m-0 text-sm font-bold">{t('calc.practiceSteps')}</h4>
              <CalculationSteps spec={spec} inputs={problem.inputs} />
            </div>
          )}

          {(knownMistake || revealed || right === spec.outputs.length) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-soft pt-4">
              <p className="m-0 text-sm text-muted">{t('calc.practice.another')}</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  next()
                  // This button goes away with the old problem, so focus moves to the top of the new one.
                  title.current?.focus()
                }}
              >
                {t('calc.practice.anotherButton')}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
