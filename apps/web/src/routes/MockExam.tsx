import {
  MOCK_EXAM_ANSWER_MAX,
  MOCK_EXAM_GRADES,
  type MockExam as MockExamData,
  type MockExamGrade,
  type MockExamQuestion,
  missedByLecture,
  mockExamScore,
  verdictOf,
} from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExamScore, useLecturesLabel } from '../components/ExamScore'
import { useConfirm, useToast } from '../components/FeedbackProvider'
import { Markdown } from '../components/Markdown'
import { SkeletonPage, usePageTitle } from '../components/feedback'
import { Button, ErrorNote, SectionHeader, btn, inputCls } from '../components/ui'
import { api } from '../lib/api'
import { formatCost } from '../lib/format'
import { invalidateMockExams, studyKeys } from '../lib/queryKeys'

/** One of your mock exams: answered against the clock, then reviewed. */
export function MockExam() {
  const { mockId } = useParams({ from: '/app/study/mock/$mockId' })
  const { t } = useTranslation()
  usePageTitle(t('mockExam.title'))
  const exam = useQuery({
    queryKey: studyKeys.mockExam(mockId),
    queryFn: () => api.mockExams.get(mockId),
    // The answers on screen are the ones being typed; a refetch must not replace them.
    refetchOnWindowFocus: false,
  })
  if (exam.error) return <ErrorNote error={exam.error} />
  if (!exam.data) return <SkeletonPage />
  return exam.data.submittedAt ? (
    <Review exam={exam.data} />
  ) : (
    // The time left is counted from when the server said it, so a wrong clock on this device does not matter.
    <Answering key={exam.data.id} exam={exam.data} endsAt={exam.dataUpdatedAt + exam.data.remainingMs} />
  )
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const two = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  return `${h ? `${h}:` : ''}${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`
}

function Question({ question, n }: { question: MockExamQuestion; n: number }) {
  const { t } = useTranslation()
  const c = question.calculation
  const unit = (u?: string) => (u ? ` ${u}` : '')
  return (
    <div className="flex min-w-0 flex-col gap-2 [overflow-wrap:anywhere]">
      <span className="flex flex-wrap items-center gap-x-2 text-[13px] font-semibold text-muted">
        <span>{t('mockExam.question', { n })}</span>
        {question.lectureNumber !== null && (
          <span>· {t('page.lectureNumber', { n: question.lectureNumber })}</span>
        )}
        {c?.like && <span>· {t('mockExam.like', { problem: c.like })}</span>}
        {question.pastExam && <span>· {question.pastExam}</span>}
      </span>
      {c ? (
        <>
          <strong>{c.name}</strong>
          <span>
            {t('calc.practice.given')}:{' '}
            {c.given.map((g, i) => (
              <span key={g.label}>
                {i > 0 && '; '}
                {g.label} = <span className="font-mono font-semibold">{`${g.value}${unit(g.unit)}`}</span>
              </span>
            ))}
          </span>
          <span>
            {t('calc.practice.find')}:{' '}
            {c.find.map((f) => (f.unit ? `${f.label} (${f.unit})` : f.label)).join('; ')}
          </span>
          <span className="text-sm text-muted">{t('mockExam.showWorking')}</span>
        </>
      ) : (
        <Markdown text={question.question} />
      )}
    </div>
  )
}

const SAVE_DELAY = 800
/** How long the clock waits before it is announced, in minutes left. */
const ANNOUNCE = [10, 5, 1]

function Answering({ exam, endsAt }: { exam: MockExamData; endsAt: number }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const [answers, setAnswers] = useState<Record<string, string>>(exam.answers)
  /** What the server has; an answer that differs is still to be saved. */
  const saved = useRef<Record<string, string>>({ ...exam.answers })
  const latest = useRef(answers)
  latest.current = answers
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  /** One save at a time per question, so an older text never lands after a newer one. */
  const queue = useRef(new Map<string, Promise<void>>())
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  const left = endsAt - now
  const over = left <= 0

  const save = useCallback(
    (questionId: string, keepalive = false): Promise<void> => {
      clearTimeout(timers.current.get(questionId))
      timers.current.delete(questionId)
      const run = async () => {
        const text = latest.current[questionId] ?? ''
        if (text === (saved.current[questionId] ?? '')) return
        setState('saving')
        try {
          await api.mockExams.saveAnswer(exam.id, questionId, text, keepalive)
          saved.current[questionId] = text
          setState('saved')
        } catch (error) {
          setState('failed')
          throw error
        }
      }
      // While the page closes there is no time to wait for an earlier save.
      if (keepalive) return run()
      const next = (queue.current.get(questionId) ?? Promise.resolve()).catch(() => {}).then(run)
      queue.current.set(questionId, next)
      return next
    },
    [exam.id],
  )
  const saveAll = useCallback(
    (keepalive = false) => Promise.all(exam.questions.map((q) => save(q.id, keepalive))),
    [exam.questions, save],
  )
  // Closing or leaving the tab: send what the pause after typing has not sent yet.
  useEffect(() => {
    const flush = () => void saveAll(true).catch(() => {})
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [saveAll])
  // The time is up: keep the last words, within the server's few seconds of grace.
  useEffect(() => {
    if (over) saveAll().catch(() => {})
  }, [over, saveAll])

  const submit = useMutation({
    mutationFn: async () => {
      await saveAll()
      try {
        return await api.mockExams.submit(exam.id)
      } catch (error) {
        // Submitted, but not graded: the review offers to try again.
        const after = await api.mockExams.get(exam.id)
        if (after.submittedAt) return after
        throw error
      }
    },
    onSuccess: (graded) => {
      qc.setQueryData(studyKeys.mockExam(exam.id), graded)
      invalidateMockExams(qc)
      window.scrollTo(0, 0)
    },
  })
  const remove = useMutation({
    mutationFn: () => api.mockExams.remove(exam.id),
    onSuccess: () => {
      invalidateMockExams(qc)
      navigate({ to: '/study/mock' })
    },
  })
  const empty = exam.questions.filter((q) => !answers[q.id]?.trim()).length
  const minutesLeft = Math.ceil(left / 60_000)
  const announce = over
    ? t('mockExam.timeUp')
    : ANNOUNCE.includes(minutesLeft)
      ? t('mockExam.minutesLeft', { count: minutesLeft })
      : ''

  return (
    <div className="flex flex-col gap-6 px-6 pb-18 md:px-12">
      <header className="sticky top-[65px] z-10 -mx-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-bg px-6 py-4 md:top-0 md:-mx-12 md:px-12">
        <h1 className="m-0 min-w-0 flex-1 text-xl font-extrabold">{t('mockExam.one')}</h1>
        <span className="text-sm text-muted" aria-live="polite">
          {state === 'saving' ? t('study.saving') : state === 'saved' ? t('study.saved') : ''}
        </span>
        <span
          role="timer"
          aria-label={t('mockExam.timeLeft')}
          className={`font-mono text-xl font-semibold ${left < 60_000 ? 'text-danger' : ''}`}
        >
          {clock(left)}
        </span>
        <span role="status" className="sr-only">
          {announce}
        </span>
      </header>
      {over && (
        <p className="m-0 rounded-[10px] border border-note-line bg-note px-4 py-3 text-sm">
          {t('mockExam.timeUp')} {t('mockExam.timeUpHint')}
        </p>
      )}
      {state === 'failed' && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-[10px] border border-line-strong px-4 py-3 text-sm"
        >
          <span className="flex-1 text-danger">{t('mockExam.saveFailed')}</span>
          <Button size="sm" onClick={() => saveAll().catch(() => {})}>
            {t('mockExam.saveAgain')}
          </Button>
        </div>
      )}
      <ol className="m-0 flex list-none flex-col gap-5 p-0">
        {exam.questions.map((q, i) => (
          <li key={q.id} className="flex flex-col gap-3 rounded-[14px] border border-line bg-surface p-5">
            <Question question={q} n={i + 1} />
            <textarea
              aria-label={t('mockExam.answerTo', { n: i + 1 })}
              className={`${inputCls} min-h-28 w-full resize-y py-2 [field-sizing:content]`}
              maxLength={MOCK_EXAM_ANSWER_MAX}
              readOnly={over || submit.isPending}
              value={answers[q.id] ?? ''}
              onChange={(e) => {
                setAnswers((all) => ({ ...all, [q.id]: e.target.value }))
                clearTimeout(timers.current.get(q.id))
                timers.current.set(
                  q.id,
                  setTimeout(() => save(q.id).catch(() => {}), SAVE_DELAY),
                )
              }}
              onBlur={() => save(q.id).catch(() => {})}
            />
          </li>
        ))}
      </ol>
      <ErrorNote error={submit.error ?? remove.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="ai"
          busy={submit.isPending}
          onClick={async () => {
            const ok = await confirm({
              title: t('mockExam.confirmSubmit'),
              body: `${empty ? `${t('mockExam.emptyAnswers', { count: empty })} ` : ''}${t('mockExam.final')}`,
              confirmLabel: t('mockExam.submit'),
            })
            if (ok) submit.mutate()
          }}
        >
          {submit.isPending ? t('mockExam.grading') : t('mockExam.submit')}
        </Button>
        <DeleteExam remove={remove} />
      </div>
    </div>
  )
}

function DeleteExam({ remove }: { remove: { mutate: () => void; isPending: boolean } }) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  return (
    <Button
      variant="ghost"
      busy={remove.isPending}
      onClick={async () => {
        const ok = await confirm({
          title: t('mockExam.confirmDelete'),
          confirmLabel: t('mockExam.delete'),
          danger: true,
        })
        if (ok) remove.mutate()
      }}
    >
      {t('mockExam.delete')}
    </Button>
  )
}

const tone: Record<MockExamGrade, string> = {
  correct: 'text-ok',
  partly: 'text-ink',
  incorrect: 'text-danger',
}
const sign: Record<MockExamGrade, string> = { correct: '✓', partly: '~', incorrect: '✗' }

function Review({ exam }: { exam: MockExamData }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const lecturesLabel = useLecturesLabel()
  const onSaved = (next: MockExamData) => {
    qc.setQueryData(studyKeys.mockExam(exam.id), next)
    invalidateMockExams(qc)
  }
  const grade = useMutation({ mutationFn: () => api.mockExams.submit(exam.id), onSuccess: onSaved })
  const verdict = useMutation({
    mutationFn: (v: { questionId: string; grade: MockExamGrade | null }) =>
      api.mockExams.verdict(exam.id, v.questionId, v.grade),
    onSuccess: onSaved,
  })
  const remove = useMutation({
    mutationFn: () => api.mockExams.remove(exam.id),
    onSuccess: () => {
      invalidateMockExams(qc)
      toast(t('toast.deleted'))
      navigate({ to: '/study/mock' })
    },
  })
  const missed = missedByLecture(exam)
  return (
    <div className="flex flex-col gap-8 px-6 pb-18 pt-10 md:px-12">
      <header className="flex flex-col gap-2">
        <Link to="/study/mock" className="text-sm font-semibold">
          ← {t('mockExam.all')}
        </Link>
        <h1 className="m-0 text-[32px] font-extrabold tracking-[-0.02em]">{t('mockExam.review')}</h1>
        <p className="m-0 text-muted">
          {lecturesLabel(exam.lectures)} · {t('mockExam.minutesGiven', { count: exam.minutes })}
        </p>
        <ExamScore score={mockExamScore(exam.questions, exam.results)} />
        {exam.gradedAt && (
          <p className="m-0 text-sm text-muted">
            {t('mockExam.aiGraded')}
            {exam.usage?.costUsd != null && ` ≈ ${formatCost(exam.usage.costUsd)}`}
          </p>
        )}
      </header>
      {!exam.gradedAt && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-[12px] border border-note-line bg-note px-4 py-3 text-sm"
        >
          <span className="flex-[1_1_240px]">{t('mockExam.notGraded')}</span>
          <Button size="sm" variant="ai" busy={grade.isPending} onClick={() => grade.mutate()}>
            {t('mockExam.gradeAgain')}
          </Button>
        </div>
      )}
      <ErrorNote error={grade.error ?? verdict.error ?? remove.error} />

      {missed.length > 0 && (
        <section aria-labelledby="mock-missed" className="flex flex-col gap-3">
          <SectionHeader id="mock-missed" title={t('mockExam.goBackTo')} />
          <ul className="m-0 flex list-none flex-col rounded-[12px] border border-line bg-surface p-0">
            {missed.map(({ lectureNumber, questions }) => (
              <li
                key={lectureNumber ?? 'none'}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-soft px-4 py-3 last:border-b-0"
              >
                <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
                  <span className="font-semibold">
                    {lectureNumber === null
                      ? t('picks.noLecture')
                      : t('page.lectureNumber', { n: lectureNumber })}
                  </span>
                  <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {questions.map((q) => (
                      <SourceLink key={q.id} question={q} n={exam.questions.indexOf(q) + 1} />
                    ))}
                  </span>
                </div>
                <Link
                  to="/practise"
                  search={{ courseId: exam.courseId, lecture: lectureNumber ?? undefined }}
                  aria-label={`${t('practise.goPractise')}: ${lectureNumber === null ? t('picks.noLecture') : t('page.lectureNumber', { n: lectureNumber })}`}
                  className={btn('secondary', 'sm')}
                >
                  {t('practise.goPractise')}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ol className="m-0 flex list-none flex-col gap-5 p-0" aria-label={t('mockExam.answers')}>
        {exam.questions.map((q, i) => {
          const result = exam.results[q.id]
          const counts = verdictOf(result)
          const answer = exam.answers[q.id]?.trim()
          return (
            <li
              key={q.id}
              className="flex min-w-0 flex-col gap-4 rounded-[14px] border border-line bg-surface p-5"
            >
              <Question question={q} n={i + 1} />
              <div className="flex flex-col gap-1">
                <span className="text-[13px] font-semibold text-muted">{t('mockExam.yourAnswer')}</span>
                <p className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {answer || <em className="text-muted">{t('mockExam.leftEmpty')}</em>}
                </p>
              </div>
              <div role="status" className="flex flex-col gap-1">
                <span className={`font-semibold ${counts ? tone[counts] : 'text-muted'}`}>
                  {counts ? `${sign[counts]} ${t(`mockExam.grade.${counts}`)}` : t('mockExam.noGrade')}
                  {counts && (
                    <span className="font-normal text-muted">
                      {' · '}
                      {result?.override
                        ? t('mockExam.byYou')
                        : result?.feedback
                          ? t('mockExam.byAi')
                          : t('mockExam.leftEmpty')}
                    </span>
                  )}
                </span>
                {result?.ungraded && (
                  <span className="text-sm text-muted">
                    {t(result.ungraded === 'answer' ? 'mockExam.noAnswerSaved' : 'mockExam.sourceHidden')}
                  </span>
                )}
                {result?.feedback && <Markdown text={result.feedback} />}
              </div>
              <div className="flex flex-col gap-1 rounded-[10px] border border-line bg-surface-2 px-4 py-3 [overflow-wrap:anywhere]">
                <span className="text-[13px] font-semibold text-muted">{t('mockExam.expected')}</span>
                {q.calculation ? (
                  <span className="whitespace-pre-wrap font-mono text-[13px]">{q.expected}</span>
                ) : (
                  <Markdown text={q.expected ?? t('mockExam.noExpected')} />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <fieldset className="m-0 flex flex-wrap items-center gap-2 border-0 p-0">
                  <legend className="float-left mr-2 p-0 text-sm text-muted">
                    {t('mockExam.markYourself')}
                  </legend>
                  {MOCK_EXAM_GRADES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={result?.override === g}
                      disabled={verdict.isPending}
                      className={btn(result?.override === g ? 'primary' : 'secondary', 'sm')}
                      onClick={() =>
                        verdict.mutate({ questionId: q.id, grade: result?.override === g ? null : g })
                      }
                    >
                      {t(`mockExam.grade.${g}`)}
                    </button>
                  ))}
                </fieldset>
                <span className="text-sm">
                  <SourceLink question={q} />
                </span>
              </div>
            </li>
          )
        })}
      </ol>
      <div>
        <DeleteExam remove={remove} />
      </div>
    </div>
  )
}

/** Where a question comes from: its section, or its calculator. With `n`, named by its number in the exam. */
function SourceLink({ question, n }: { question: MockExamQuestion; n?: number }) {
  const { t } = useTranslation()
  const c = question.calculation
  const place = c
    ? c.name
    : question.pastExam && (n || !question.pageId)
      ? question.pastExam
      : question.nodeId
        ? `${question.pageTitle} › ${question.section}`
        : (question.pageTitle ?? '')
  const text = n ? `${n}. ${place}` : t('mockExam.open', { place })
  const cls = 'font-semibold [overflow-wrap:anywhere]'
  if (c)
    return c.calculatorId ? (
      <Link to="/calculators/$calcId" params={{ calcId: c.calculatorId }} className={cls}>
        {text}
      </Link>
    ) : (
      <span>{text}</span>
    )
  return question.pageId ? (
    <Link
      to="/pages/$pageId"
      params={{ pageId: question.pageId }}
      hash={question.nodeId ?? undefined}
      className={cls}
    >
      {text}
    </Link>
  ) : (
    <span>{text}</span>
  )
}
