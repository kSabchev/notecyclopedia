import type { LectureQuiz as Quiz, QuizRating, QuizStats } from '@nc/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { QuickCheckView } from './QuickCheck'
import { Spinner } from './feedback'
import { ErrorNote, btn } from './ui'

/**
 * "Quiz me on this lecture" on a lecture card. Questions are saved: pressing it practises saved ones first (no AI),
 * and only when none are left, or on "New questions", does AI write more. Answers stay hidden until asked for, and
 * each can be marked "Got it" (it rests for a while) or "Not yet" (it comes back first).
 */
export function LectureQuiz({
  courseId,
  lectureNumber,
  ai,
  stats,
}: {
  courseId: string
  lectureNumber: number
  /** AI is set up, so new questions can be written. */
  ai: boolean
  stats?: QuizStats
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [ratings, setRatings] = useState<Record<string, QuizRating | null>>({})
  // Bumped for each round, so its answers start hidden.
  const [round, setRound] = useState(0)
  const make = useMutation({
    mutationFn: (fresh: boolean) => api.lectures.quiz(courseId, lectureNumber, fresh),
    onSuccess: (q) => {
      setQuiz(q)
      setRatings(Object.fromEntries(q.questions.map((x) => [x.id, x.rating])))
      setRound((r) => r + 1)
      qc.invalidateQueries({ queryKey: ['quiz-stats'] })
    },
  })
  const rate = useMutation({
    mutationFn: ({ id, rating }: { id: string; rating: QuizRating | null }) =>
      api.lectures.rateQuestion(id, rating),
    onMutate: ({ id, rating }) => setRatings((r) => ({ ...r, [id]: rating })),
    onSettled: () => qc.invalidateQueries({ queryKey: ['quiz-stats'] }),
  })
  const asking = make.isPending && (
    <span role="status" className="inline-flex items-center gap-2">
      <Spinner />
      {t('lectures.quizAsking')}
    </span>
  )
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
          <span className="text-xs text-muted">
            {stats?.saved
              ? t('lectures.quizSaved', { saved: stats.saved, revisit: stats.toRevisit })
              : t('lectures.quizHint')}
          </span>
        </div>
        <ErrorNote error={make.error} />
      </div>
    )
  const rateButton = (id: string, rating: QuizRating, label: string) => (
    <button
      type="button"
      className={btn(ratings[id] === rating ? 'primary' : 'secondary', 'sm')}
      aria-pressed={ratings[id] === rating}
      onClick={() => rate.mutate({ id, rating: ratings[id] === rating ? null : rating })}
    >
      {label}
    </button>
  )
  return (
    <div className="flex flex-col gap-2">
      <QuickCheckView
        key={round}
        check={quiz}
        title={t('lectures.quizTitle')}
        note={quiz.fromBank ? t('lectures.quizFromBank') : undefined}
        afterAnswer={(i) => {
          const id = quiz.questions[i]?.id
          return (
            id && (
              <div className="flex gap-2">
                {rateButton(id, 'got', t('lectures.gotIt'))}
                {rateButton(id, 'missed', t('lectures.notYet'))}
              </div>
            )
          )
        }}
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
            <button type="button" className={btn('ghost', 'sm')} onClick={() => setQuiz(null)}>
              {t('lectures.quizClose')}
            </button>
          </>
        }
      />
      <ErrorNote error={make.error ?? rate.error} />
    </div>
  )
}
