import type { LectureQuiz, QuizRating } from '@nc/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { QuickCheckView } from './QuickCheck'
import { ErrorNote, btn } from './ui'

/**
 * A round of saved quiz questions: answers hidden until asked for, then "Got it" (it rests for a while) or
 * "Not yet" (it comes back first); pressing the chosen one again clears it. Give each round its own `key`.
 */
export function QuizRound({
  quiz,
  title,
  actions,
}: {
  quiz: LectureQuiz
  title: string
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [ratings, setRatings] = useState<Record<string, QuizRating | null>>(() =>
    Object.fromEntries(quiz.questions.map((q) => [q.id, q.rating])),
  )
  const rate = useMutation({
    mutationFn: ({ id, rating }: { id: string; rating: QuizRating | null }) =>
      api.lectures.rateQuestion(id, rating),
    onMutate: ({ id, rating }) => setRatings((r) => ({ ...r, [id]: rating })),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['quiz-stats'] })
      qc.invalidateQueries({ queryKey: ['quiz-questions'] })
    },
  })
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
        check={quiz}
        title={title}
        note={quiz.fromBank ? t('lectures.quizFromBank') : undefined}
        aboutQuestion={(i) => quiz.questions[i]?.notesChanged && <NotesChanged />}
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
        actions={actions}
      />
      <ErrorNote error={rate.error} />
    </div>
  )
}

/** On a saved question whose section has changed since it was made: its answer may be out of date. */
export function NotesChanged() {
  const { t } = useTranslation()
  return (
    <span className="self-start rounded-md border border-note-line bg-note px-2 py-0.5 text-xs font-semibold text-ink">
      {t('lectures.notesChanged')}
    </span>
  )
}
