import type { LectureQuiz as Quiz, QuizStats } from '@nc/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { QuizRound } from './QuizRound'
import { Spinner } from './feedback'
import { ErrorNote, btn } from './ui'

/**
 * "Quiz me on this lecture" on a lecture card. Questions are saved: pressing it practises saved ones first (no AI),
 * and only when none are left, or on "New questions", does AI write more. The saved ones are listed in Exam prep.
 */
export function LectureQuiz({
  courseId,
  lectureNumber,
  ai,
  stats,
  autoStart,
  onClose,
  compact,
}: {
  courseId: string
  lectureNumber: number
  /** AI is set up, so new questions can be written. */
  ai: boolean
  stats?: QuizStats
  /** Ask at once, without a second click: it was opened from a button that already said "Quiz me". */
  autoStart?: boolean
  /** Closing the round also closes what opened it. */
  onClose?: () => void
  /** Without the hint, to sit in a row of actions; the round, once open, takes the full width. */
  compact?: boolean
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  // Bumped for each round, so its answers start hidden.
  const [round, setRound] = useState(0)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Only the first quiz opened from an exam task should move the reader.
    if (!autoStart || round !== 1) return
    const first = panel.current?.querySelector('ol > li')
    if (first && first.getBoundingClientRect().bottom > window.innerHeight) {
      panel.current?.scrollIntoView({ block: 'start' })
    }
  }, [autoStart, round])
  const make = useMutation({
    mutationFn: (fresh: boolean) => api.lectures.quiz(courseId, lectureNumber, fresh),
    onSuccess: (q) => {
      setQuiz(q)
      setRound((r) => r + 1)
      qc.invalidateQueries({ queryKey: ['quiz-stats'] })
      qc.invalidateQueries({ queryKey: ['quiz-questions'] })
    },
  })
  const started = useRef(false)
  useEffect(() => {
    if (!autoStart || started.current) return
    started.current = true
    make.mutate(false)
  }, [autoStart, make])
  const asking = make.isPending && (
    <span role="status" className="inline-flex items-center gap-2">
      <Spinner />
      {t('lectures.quizAsking')}
    </span>
  )
  if (!quiz && autoStart && !make.isError) return asking || null
  if (!quiz)
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btn('secondary', 'sm')}
            disabled={make.isPending}
            onClick={() => make.mutate(false)}
          >
            {asking || t('lectures.quiz')}
          </button>
          {stats?.saved ? (
            <Link
              to="/practise"
              search={{ courseId, lecture: lectureNumber }}
              className="text-xs font-semibold"
            >
              {t('lectures.quizSaved', { saved: stats.saved, revisit: stats.toRevisit })}
            </Link>
          ) : (
            !compact && <span className="text-xs text-muted">{t('lectures.quizHint')}</span>
          )}
        </div>
        <ErrorNote error={make.error} />
      </div>
    )
  return (
    <div ref={panel} className="flex w-full scroll-mt-20 flex-col gap-2">
      <QuizRound
        key={round}
        quiz={quiz}
        title={t('lectures.quizTitle')}
        actions={
          <>
            {ai && (
              <button
                type="button"
                className={btn('secondary', 'sm')}
                disabled={make.isPending}
                onClick={() => make.mutate(true)}
              >
                {asking || t('lectures.quizAgain')}
              </button>
            )}
            <button
              type="button"
              className={btn('ghost', 'sm')}
              onClick={() => {
                setQuiz(null)
                onClose?.()
              }}
            >
              {t('lectures.quizClose')}
            </button>
          </>
        }
      />
      <ErrorNote error={make.error} />
    </div>
  )
}
