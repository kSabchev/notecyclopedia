import type { QuickCheck } from '@nc/shared'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { QuickCheckView } from './QuickCheck'
import { Spinner } from './feedback'
import { ErrorNote, btn } from './ui'

/**
 * "Quiz me on this lecture" on a lecture card: a few questions over the lecture's pages, made by AI only when the
 * button is pressed. Answers stay hidden until asked for; nothing is saved.
 */
export function LectureQuiz({ courseId, lectureNumber }: { courseId: string; lectureNumber: number }) {
  const { t } = useTranslation()
  const [quiz, setQuiz] = useState<QuickCheck | null>(null)
  // Bumped for each new quiz, so its answers start hidden.
  const [round, setRound] = useState(0)
  const make = useMutation({
    mutationFn: (fresh: boolean) => api.lectures.quiz(courseId, lectureNumber, fresh),
    onSuccess: (q) => {
      setQuiz(q)
      setRound((r) => r + 1)
    },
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
          <span className="text-xs text-muted">{t('lectures.quizHint')}</span>
        </div>
        <ErrorNote error={make.error} />
      </div>
    )
  return (
    <div className="flex flex-col gap-2">
      <QuickCheckView
        key={round}
        check={quiz}
        title={t('lectures.quizTitle')}
        actions={
          <>
            <button
              type="button"
              className={btn('secondary', 'sm')}
              disabled={make.isPending}
              onClick={() => make.mutate(true)}
            >
              {asking || t('lectures.quizAgain')}
            </button>
            <button type="button" className={btn('ghost', 'sm')} onClick={() => setQuiz(null)}>
              {t('lectures.quizClose')}
            </button>
          </>
        }
      />
      <ErrorNote error={make.error} />
    </div>
  )
}
